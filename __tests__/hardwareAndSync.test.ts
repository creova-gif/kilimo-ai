import {
  ThermalPrinterDriver,
  IntakeReceiptData,
  ESC_POS_COMMANDS,
} from '../lib/hardware/thermalPrinter';
import { ResilientSyncWorker, SyncQueueItem as _SyncQueueItem } from '../lib/offline/syncWorker';

describe('Option A: Thermal Receipt Printer Driver & ESC/POS Simulator', () => {
  const mockReceipt: IntakeReceiptData = {
    ticketNumber: 'STA-20261110-0042',
    stationTerminalId: 'STA-Scale-01',
    cooperativeName: 'Kilimanjaro Native Co-op Union',
    centerName: 'Moshi Wet Mill Collection Center',
    farmerName: 'Juma Selemani Mangi',
    farmerMemberNo: 'KNCU-2026-8819',
    crop: 'Coffee Arabica',
    grade: 'AA Cherry',
    grossWeightKg: 125.5,
    tareWeightKg: 15.0,
    netWeightKg: 110.5,
    moisturePercent: 12.1,
    timestampIso: '2026-11-10T06:30:00.000Z',
    operatorId: 'OP_MOSHI_04',
    currency: 'TZS',
    estimatedPayout: 276250,
    integrityHash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
  };

  test('initializes with default 58mm line width (32 chars) and disconnected status', () => {
    const driver = new ThermalPrinterDriver('58mm');
    expect(driver.lineWidth).toBe(32);
    expect(driver.getStatus().connected).toBe(false);
  });

  test('80mm configuration provides 48 character line width', () => {
    const driver = new ThermalPrinterDriver('80mm');
    expect(driver.lineWidth).toBe(48);
  });

  test('generates formatted bilingual Swahili/English ASCII receipt', () => {
    const driver = new ThermalPrinterDriver('58mm');
    const ascii = driver.generateAsciiReceipt(mockReceipt);

    expect(ascii).toContain('KILIMANJARO NATIVE CO-OP UNION');
    expect(ascii).toContain('RISITI YA UPIMAJI');
    expect(ascii).toContain('STA-20261110-0042');
    expect(ascii).toContain('KNCU-2026-8819');
    expect(ascii).toContain('125.50 KG');
    expect(ascii).toContain('110.50 KG');
    expect(ascii).toContain('12.1%');
    expect(ascii).toContain('TZS 276,250');
    expect(ascii).toContain('Powered by Kilimo AI');
  });

  test('compiles binary ESC/POS control stream with INIT and cut codes', () => {
    const driver = new ThermalPrinterDriver('58mm');
    const binary = driver.compileEscPosBuffer(mockReceipt);

    expect(binary).toBeInstanceOf(Uint8Array);
    expect(binary.length).toBeGreaterThan(100);

    // Initial ESC @
    expect(binary[0]).toBe(ESC_POS_COMMANDS.INIT[0]);
    expect(binary[1]).toBe(ESC_POS_COMMANDS.INIT[1]);

    // Ends with partial cut (GS V 1)
    const len = binary.length;
    expect(binary[len - 3]).toBe(0x1d); // GS
    expect(binary[len - 2]).toBe(0x56); // V
    expect(binary[len - 1]).toBe(0x01); // 1
  });

  test('rejects printing when disconnected', async () => {
    const driver = new ThermalPrinterDriver();
    const result = await driver.printReceipt(mockReceipt);

    expect(result.success).toBe(false);
    expect(result.error).toBe('PRINTER_NOT_CONNECTED');
  });

  test('rejects printing when paper out or cover open', async () => {
    const driver = new ThermalPrinterDriver();
    await driver.connect('BT_SCALE_PRINTER_01');

    driver.setPaperStatus(false);
    const paperOut = await driver.printReceipt(mockReceipt);
    expect(paperOut.success).toBe(false);
    expect(paperOut.error).toBe('PAPER_OUT');

    driver.setPaperStatus(true);
    driver.setCoverStatus(false);
    const coverOpen = await driver.printReceipt(mockReceipt);
    expect(coverOpen.success).toBe(false);
    expect(coverOpen.error).toBe('COVER_OPEN');
  });

  test('executes successful print, tracks buffer and history', async () => {
    const driver = new ThermalPrinterDriver();
    await driver.connect('BT_SCALE_PRINTER_01');

    const result = await driver.printReceipt(mockReceipt);
    expect(result.success).toBe(true);
    expect(result.byteLength).toBeGreaterThan(0);
    expect(driver.getLastPrintedBuffer()).not.toBeNull();
    expect(driver.getPrintHistory()).toContain('STA-20261110-0042');
  });
});

describe('Option B: Resilient Offline Synchronization Worker & Dead-Letter Queue', () => {
  test('enqueues items and deduplicates by idempotency key', () => {
    const worker = new ResilientSyncWorker();
    const item1 = worker.enqueue('scale_ticket', { weight: 50 }, { idempotencyKey: 'idemp_01' });
    const item2 = worker.enqueue('scale_ticket', { weight: 60 }, { idempotencyKey: 'idemp_01' });

    expect(item1.id).toBe(item2.id);
    expect(worker.getQueueStats().pendingCount).toBe(1);
  });

  test('prioritizes CRITICAL and HIGH items before NORMAL and LOW', () => {
    const worker = new ResilientSyncWorker();
    worker.enqueue('log_event', { data: 1 }, { priority: 'LOW', id: 'i_low' });
    worker.enqueue('scale_ticket', { data: 2 }, { priority: 'CRITICAL', id: 'i_crit' });
    worker.enqueue('survey', { data: 3 }, { priority: 'NORMAL', id: 'i_norm' });
    worker.enqueue('escrow_wire', { data: 4 }, { priority: 'HIGH', id: 'i_high' });

    const queue = worker.getPendingQueue();
    expect(queue[0].id).toBe('i_crit');
    expect(queue[1].id).toBe('i_high');
    expect(queue[2].id).toBe('i_norm');
    expect(queue[3].id).toBe('i_low');
  });

  test('processes batch successfully and dequeues on handler success', async () => {
    const worker = new ResilientSyncWorker();
    const handler = jest.fn().mockResolvedValue({ success: true });
    worker.registerHandler('scale_ticket', handler);

    worker.enqueue('scale_ticket', { ticket: 'STA-001' });
    worker.enqueue('scale_ticket', { ticket: 'STA-002' });

    const result = await worker.triggerBatchSync();
    expect(result.processed).toBe(2);
    expect(result.succeeded).toBe(2);
    expect(worker.getQueueStats().pendingCount).toBe(0);
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('drains all ready items beyond batchSize in a single trigger', async () => {
    const worker = new ResilientSyncWorker({ batchSize: 3 });
    const handler = jest.fn().mockResolvedValue({ success: true });
    worker.registerHandler('scale_ticket', handler);

    for (let i = 0; i < 7; i++) {
      worker.enqueue('scale_ticket', { ticket: `STA-${i}` });
    }

    const result = await worker.triggerBatchSync();
    expect(result.processed).toBe(7);
    expect(result.succeeded).toBe(7);
    expect(worker.getQueueStats().pendingCount).toBe(0);
    expect(handler).toHaveBeenCalledTimes(7);
  });

  test('moves unknown types immediately to Dead-Letter Queue (DLQ)', async () => {
    const worker = new ResilientSyncWorker();
    worker.enqueue('unknown_format_payload', { foo: 'bar' });

    const result = await worker.triggerBatchSync();
    expect(result.deadLettered).toBe(1);
    expect(worker.getQueueStats().dlqCount).toBe(1);
    expect(worker.getDlqItems()[0].reason).toContain('No handler registered');
  });

  test('applies exponential backoff on retryable failures', async () => {
    const worker = new ResilientSyncWorker({ initialDelayMs: 1000, backoffMultiplier: 2.0 });
    const delay1 = worker.calculateNextDelay(1);
    const delay2 = worker.calculateNextDelay(2);
    const delay3 = worker.calculateNextDelay(3);

    expect(delay1).toBeGreaterThanOrEqual(800);
    expect(delay2).toBeGreaterThanOrEqual(1600);
    expect(delay3).toBeGreaterThanOrEqual(3200);
  });

  test('moves item to DLQ after exceeding maxAttempts and allows DLQ retry re-queueing', async () => {
    const worker = new ResilientSyncWorker({ defaultMaxAttempts: 2, initialDelayMs: 10 });
    worker.registerHandler('flaky_api', async () => ({
      success: false,
      error: '503 Gateway Timeout',
    }));

    const item = worker.enqueue('flaky_api', { payload: 'xyz' });

    // Attempt 1 -> fails, remains in queue
    await worker.triggerBatchSync();
    expect(worker.getQueueStats().pendingCount).toBe(1);
    expect(worker.getQueueStats().dlqCount).toBe(0);

    // Fast-forward next attempt time
    const pending = worker.getPendingQueue();
    pending[0].nextAttemptAt = Date.now() - 100;

    // Attempt 2 -> fails, reaches max attempts, moved to DLQ
    const res2 = await worker.triggerBatchSync();
    expect(res2.deadLettered).toBe(1);
    expect(worker.getQueueStats().pendingCount).toBe(0);
    expect(worker.getQueueStats().dlqCount).toBe(1);

    // Re-queue from DLQ
    const retried = worker.retryDlqItem(item.id);
    expect(retried).toBe(true);
    expect(worker.getQueueStats().pendingCount).toBe(1);
    expect(worker.getQueueStats().dlqCount).toBe(0);
  });
});
