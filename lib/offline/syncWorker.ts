/**
 * Kilimo AI - Resilient Offline Synchronization Worker
 * Features exponential backoff, jitter, prioritized queues, idempotency, and Dead-Letter Queue (DLQ).
 * Designed for erratic 2G/3G/4G connectivity across rural East African collection centers.
 */

export type SyncPriority = 'CRITICAL' | 'HIGH' | 'NORMAL' | 'LOW';

export interface SyncQueueItem<T = any> {
  id: string;
  type: string;
  payload: T;
  idempotencyKey: string;
  priority: SyncPriority;
  attempts: number;
  maxAttempts: number;
  lastAttemptAt?: number;
  nextAttemptAt: number;
  lastError?: string;
  createdAt: number;
}

export interface DeadLetterItem<T = any> {
  item: SyncQueueItem<T>;
  failedAt: number;
  reason: string;
  stackTrace?: string;
}

export interface SyncWorkerConfig {
  initialDelayMs: number;
  maxDelayMs: number;
  backoffMultiplier: number;
  jitterFactor: number;
  defaultMaxAttempts: number;
  batchSize: number;
}

export const DEFAULT_SYNC_CONFIG: SyncWorkerConfig = {
  initialDelayMs: 1500, // 1.5s
  maxDelayMs: 60000, // 60s
  backoffMultiplier: 2.0,
  jitterFactor: 0.2, // +/- 20% jitter
  defaultMaxAttempts: 5,
  batchSize: 10,
};

export type SyncHandler = (item: SyncQueueItem) => Promise<{ success: boolean; error?: string }>;

export class ResilientSyncWorker {
  private _queue: SyncQueueItem[] = [];
  private _dlq: DeadLetterItem[] = [];
  private _handlers: Map<string, SyncHandler> = new Map();
  private _config: SyncWorkerConfig;
  private _isRunning: boolean = false;
  private _isOnline: boolean = true;
  private _processedIds: Set<string> = new Set();
  private _lastSyncAt: number | null = null;

  constructor(config: Partial<SyncWorkerConfig> = {}) {
    this._config = { ...DEFAULT_SYNC_CONFIG, ...config };
  }

  public registerHandler(type: string, handler: SyncHandler): void {
    this._handlers.set(type, handler);
  }

  public setOnlineStatus(online: boolean): void {
    this._isOnline = online;
    if (this._isOnline && this._queue.length > 0) {
      this.triggerBatchSync();
    }
  }

  public isOnline(): boolean {
    return this._isOnline;
  }

  public enqueue<T = any>(
    type: string,
    payload: T,
    options: {
      id?: string;
      idempotencyKey?: string;
      priority?: SyncPriority;
      maxAttempts?: number;
    } = {}
  ): SyncQueueItem<T> {
    const id = options.id || `sync_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const idempotencyKey = options.idempotencyKey || `idemp_${id}`;

    // Deduplicate if already queued with identical idempotency key
    const existing = this._queue.find((item) => item.idempotencyKey === idempotencyKey);
    if (existing) {
      return existing;
    }

    const item: SyncQueueItem<T> = {
      id,
      type,
      payload,
      idempotencyKey,
      priority: options.priority || 'NORMAL',
      attempts: 0,
      maxAttempts: options.maxAttempts || this._config.defaultMaxAttempts,
      nextAttemptAt: Date.now(),
      createdAt: Date.now(),
    };

    this._queue.push(item);
    this.sortQueue();
    return item;
  }

  private sortQueue(): void {
    const priorityWeight: Record<SyncPriority, number> = {
      CRITICAL: 4,
      HIGH: 3,
      NORMAL: 2,
      LOW: 1,
    };

    this._queue.sort((a, b) => {
      // First by priority
      const pDiff = priorityWeight[b.priority] - priorityWeight[a.priority];
      if (pDiff !== 0) return pDiff;
      // Second by scheduled attempt time
      return a.nextAttemptAt - b.nextAttemptAt;
    });
  }

  public calculateNextDelay(attemptCount: number): number {
    const baseDelay = Math.min(
      this._config.initialDelayMs * Math.pow(this._config.backoffMultiplier, attemptCount - 1),
      this._config.maxDelayMs
    );
    // Add deterministic/pseudo-random jitter
    const jitter = (Math.random() * 2 - 1) * this._config.jitterFactor * baseDelay;
    return Math.max(100, Math.round(baseDelay + jitter));
  }

  public async triggerBatchSync(): Promise<{
    processed: number;
    succeeded: number;
    failed: number;
    deadLettered: number;
  }> {
    if (this._isRunning || !this._isOnline || this._queue.length === 0) {
      return { processed: 0, succeeded: 0, failed: 0, deadLettered: 0 };
    }

    this._isRunning = true;

    let processed = 0;
    let succeeded = 0;
    let failed = 0;
    let deadLettered = 0;

    // Drain ready items in batches rather than stopping after one batchSize
    // slice — a queue deeper than batchSize otherwise waits for another
    // trigger even though connectivity is already available. Terminates
    // because every processed item leaves the ready set (synced → removed,
    // failed → future nextAttemptAt, unhandled/exhausted → DLQ).
    while (true) {
      const now = Date.now();
      const readyItems = this._queue
        .filter((item) => item.nextAttemptAt <= now)
        .slice(0, this._config.batchSize);
      if (readyItems.length === 0) break;

      for (const item of readyItems) {
        const handler = this._handlers.get(item.type);
        if (!handler) {
          // Unhandled message moves straight to DLQ
          this.moveToDlq(item, `No handler registered for item type: ${item.type}`);
          deadLettered++;
          continue;
        }

        item.attempts += 1;
        item.lastAttemptAt = Date.now();

        try {
          const result = await handler(item);
          if (result.success) {
            // Remove from queue
            this._queue = this._queue.filter((q) => q.id !== item.id);
            this._processedIds.add(item.idempotencyKey);
            succeeded++;
          } else {
            failed++;
            item.lastError = result.error || 'Handler returned failure';
            this.handleFailedItem(item);
            if (item.attempts >= item.maxAttempts) deadLettered++;
          }
        } catch (err: any) {
          failed++;
          item.lastError = err?.message || String(err);
          this.handleFailedItem(item);
          if (item.attempts >= item.maxAttempts) deadLettered++;
        }
      }
      processed += readyItems.length;
    }

    this._lastSyncAt = Date.now();
    this._isRunning = false;

    return {
      processed,
      succeeded,
      failed,
      deadLettered,
    };
  }

  private handleFailedItem(item: SyncQueueItem): void {
    if (item.attempts >= item.maxAttempts) {
      this.moveToDlq(item, item.lastError || 'Max retry attempts exceeded');
    } else {
      const delay = this.calculateNextDelay(item.attempts);
      item.nextAttemptAt = Date.now() + delay;
      this.sortQueue();
    }
  }

  private moveToDlq(item: SyncQueueItem, reason: string): void {
    this._queue = this._queue.filter((q) => q.id !== item.id);
    this._dlq.push({
      item,
      failedAt: Date.now(),
      reason,
    });
  }

  public retryDlqItem(id: string): boolean {
    const dlqIndex = this._dlq.findIndex((d) => d.item.id === id);
    if (dlqIndex === -1) return false;

    const [dlqEntry] = this._dlq.splice(dlqIndex, 1);
    const item = dlqEntry.item;
    item.attempts = 0;
    item.nextAttemptAt = Date.now();
    delete item.lastError;

    this._queue.push(item);
    this.sortQueue();
    return true;
  }

  public purgeDlq(): void {
    this._dlq = [];
  }

  public getQueueStats() {
    return {
      pendingCount: this._queue.length,
      dlqCount: this._dlq.length,
      isOnline: this._isOnline,
      isRunning: this._isRunning,
      lastSyncAt: this._lastSyncAt,
    };
  }

  public getPendingQueue(): SyncQueueItem[] {
    return [...this._queue];
  }

  public getDlqItems(): DeadLetterItem[] {
    return [...this._dlq];
  }
}
