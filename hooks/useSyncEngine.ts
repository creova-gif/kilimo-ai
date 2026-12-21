/**
 * RillField — Offline Sync Engine
 *
 * Thin hook over the real sync path in lib/offline.ts (processSyncQueue).
 * Connectivity monitoring + reconnect handling live in
 * initializeOfflineManager (mounted in app/_layout.tsx); this hook exists
 * so screens can read pending state and force a sync pass.
 *
 * History: this hook previously ran a second, competing drain that wrote
 * every queue item to a sync-logs table and dequeued it — discarding the
 * real work (market_listings inserts, deliveries, scans). It now delegates
 * to processSyncQueue, which is type-aware, coalesced, and backoff-gated.
 *
 * Usage:
 *   const { isOnline, pendingCount, forceSync } = useSyncEngine();
 */

import { useRef, useCallback } from 'react';
import { useKilimoStore } from '../store/useKilimoStore';
import { processSyncQueue } from '../lib/offline';

export function useSyncEngine() {
  const { isOffline, syncQueue, setLastSyncedAt, addNotification } = useKilimoStore();

  const isSyncing = useRef(false);

  // ── Drain the sync queue via the real, type-aware processor ────────────
  const drainQueue = useCallback(async () => {
    if (isSyncing.current) return;
    const pending = useKilimoStore.getState().syncQueue.length;
    if (pending === 0) return;
    isSyncing.current = true;

    try {
      await processSyncQueue();
    } catch {
      // Individual item failures are recorded on the queue (backoff) —
      // the run itself should not throw, but guard anyway.
    } finally {
      isSyncing.current = false;
    }

    const synced = pending - useKilimoStore.getState().syncQueue.length;
    if (synced > 0) {
      setLastSyncedAt(new Date().toISOString());
      addNotification({
        title: `Sync Imekamilika ✓`,
        body: `${synced} record(s) synced to your RillBadge cloud.`,
        type: 'success',
      });
    }
  }, [setLastSyncedAt, addNotification]);

  return {
    isOnline: !isOffline,
    pendingCount: syncQueue.length,
    forceSync: drainQueue,
  };
}
