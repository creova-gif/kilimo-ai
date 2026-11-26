/**
 * Kilimo AI — End-to-End Field Deployment Simulation Run
 *
 * Full integration test simulating real-world smallholder delivery at a rural wet mill:
 * 1. Digital Scale Weighbridge Intake (Multi-terminal monotonic sequencing)
 * 2. 58mm ESC/POS Thermal Receipt Generation & BLE Chunk Slicing
 * 3. Supervisor-Approved Instant M-Pesa B2C Mobile Money Payout
 * 4. WhatsApp & GSM-7 SMS Dual Receipt Dispatch
 * 5. Rural 2G EDGE Bandwidth-Profiled Transactional Outbox Flush
 */

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('../lib/supabase', () => ({
  supabase: {
    from: jest.fn((table: string) => {
      if (table === 'organizations') {
        return {
          select: jest.fn(() => ({
            eq: jest.fn(() => ({
              maybeSingle: jest
                .fn()
                .mockResolvedValue({ data: { id: 'org-uuid-0001' }, error: null }),
            })),
          })),
        };
      }
      return {
        upsert: jest.fn().mockResolvedValue({ error: null }),
        insert: jest.fn().mockResolvedValue({ error: null }),
        update: jest.fn().mockReturnValue({ eq: jest.fn().mockResolvedValue({ error: null }) }),
      };
    }),
    auth: {
      getUser: jest.fn().mockResolvedValue({ data: { user: { id: 'field-clerk-uuid-001' } } }),
    },
  },
}));

import { useKilimoStore } from '../store/useKilimoStore';
import { useEnterpriseStore } from '../store/useEnterpriseStore';
import {
  getNextTicketNumber,
  generateUuidV7,
  resolveServerSyncKey,
} from '../lib/enterprise/multiTerminalSequencer';
import { formatReceipt58mm, sliceEscPosChunks } from '../lib/hardware/thermalPrinter';
import {
  defaultMobileMoneyGateway as _defaultMobileMoneyGateway,
  MobileMoneyGateway,
} from '../lib/payments/mobileMoneyGateway';
import {
  dispatchIntakeReceiptNotification,
  formatReceiptForSmsGsm7,
  formatReceiptForWhatsApp as _formatReceiptForWhatsApp,
} from '../lib/comms/intakeReceiptComms';
import {
  verifyBandwidthBudget,
  benchmarkOutboxSync,
  measurePayloadSizeBytes,
  MAX_2G_BANDWIDTH_BUDGET_BYTES as _MAX_2G_BANDWIDTH_BUDGET_BYTES,
} from '../lib/network/outboxProfiler';
import { processSyncQueue } from '../lib/offline';

describe('Field Deployment Simulation: End-to-End Rural Wet Mill Intake', () => {
  const STATION_TERMINAL = 'STA'; // Terminal station A
  const COOP_NAME = 'Nyeri Farmers Co-op Society';
  const FARMER_NAME = 'Mama Zawadi Otieno';
  const MEMBER_NUMBER = 'MBR-NYERI-0412';
  const FARMER_PHONE = '0712345678';
  const GROSS_WEIGHT_KG = 250.0;
  const TARE_WEIGHT_KG = 1.5;
  const NET_WEIGHT_KG = 248.5;
  const ADVANCE_RATE_KES = 110.0;
  const TOTAL_ADVANCE_KES = NET_WEIGHT_KG * ADVANCE_RATE_KES; // KES 27,335.00

  beforeEach(() => {
    useKilimoStore.getState().resetOnboarding();
    useKilimoStore.setState({ syncQueue: [], isOnline: true, isOffline: false });
    useEnterpriseStore.getState().resetToDefaults();
  });

  it('executes the full field intake lifecycle seamlessly from scale to cloud sync', async () => {
    // ═════════════════════════════════════════════════════════════════════════
    // PHASE 1: Scale Weighbridge Intake & Monotonic Sequencing
    // ═════════════════════════════════════════════════════════════════════════
    const ticketNumber = getNextTicketNumber(STATION_TERMINAL);
    const deliveryUuid = generateUuidV7();
    const serverSyncKey = resolveServerSyncKey(ticketNumber);

    expect(ticketNumber).toMatch(/^STA-\d{8}-\d{4}$/);
    expect(deliveryUuid.length).toBe(36);
    expect(serverSyncKey).toMatch(/^sync_STA_\d{4}_\d{8}$/);

    // Record delivery into local enterprise store
    const enterpriseStore = useEnterpriseStore.getState();
    const delivery = enterpriseStore.recordDelivery({
      memberNumber: MEMBER_NUMBER,
      farmerName: FARMER_NAME,
      farmerPhone: '+254712345678',
      variety: 'SL28',
      grade: 'grade_1_cherry',
      grossWeightKg: GROSS_WEIGHT_KG,
      tareWeightKg: TARE_WEIGHT_KG,
      unitPriceAdvanceKes: ADVANCE_RATE_KES,
    });

    expect(delivery.syncStatus).toBe('queued');
    expect(delivery.netWeightKg).toBe(248.5);
    expect(delivery.receiptChecksum).toBeDefined();

    // ═════════════════════════════════════════════════════════════════════════
    // PHASE 2: 58mm ESC/POS Thermal Receipt Formatting & BLE Slicing
    // ═════════════════════════════════════════════════════════════════════════
    const timestampIso = new Date().toISOString();
    const thermalReceipt = formatReceipt58mm({
      coopName: COOP_NAME,
      ticketNumber,
      stationTerminalId: STATION_TERMINAL,
      memberNumber: MEMBER_NUMBER,
      farmerName: FARMER_NAME,
      crop: 'Arabica Coffee (SL28)',
      grade: 'Grade 1 Cherry',
      grossWeightKg: GROSS_WEIGHT_KG,
      tareWeightKg: TARE_WEIGHT_KG,
      netWeightKg: NET_WEIGHT_KG,
      unitPriceAdvanceKes: ADVANCE_RATE_KES,
      totalAdvanceKes: TOTAL_ADVANCE_KES,
      timestampIso,
      checksum: delivery.receiptChecksum,
    });

    // Check receipt contains critical smallholder audit markers
    expect(thermalReceipt.rawText).toContain('NYERI FARMERS CO-OP');
    expect(thermalReceipt.rawText).toContain(ticketNumber);
    expect(thermalReceipt.rawText).toContain('Mama Zawadi Otieno');
    expect(thermalReceipt.rawText).toContain('248.50 KG');
    expect(thermalReceipt.rawText).toContain('KES 27,335.00');

    // Slice for BLE micro-buffer transmission (128 bytes max chunk)
    const bleChunks = sliceEscPosChunks(thermalReceipt.bytes, 128);
    expect(bleChunks.length).toBeGreaterThan(0);
    for (const chunk of bleChunks) {
      expect(chunk.length).toBeLessThanOrEqual(128);
    }

    // ═════════════════════════════════════════════════════════════════════════
    // PHASE 3: Supervisor-Approved Instant M-Pesa B2C Payout
    // ═════════════════════════════════════════════════════════════════════════
    const gateway = new MobileMoneyGateway('nyeri_coop_secret_2026');

    // Queue payout instruction with idempotency key
    const paymentQueueResult = gateway.queuePayment({
      paymentId: `pay_${ticketNumber}`,
      deliveryId: delivery.id,
      coopId: 'coop_nyeri_01',
      recipient: {
        memberNumber: MEMBER_NUMBER,
        fullName: FARMER_NAME,
        phoneNumber: FARMER_PHONE,
      },
      amount: TOTAL_ADVANCE_KES,
      currency: 'KES',
      initiatedBySupervisor: 'sup_kariuki_8492',
      idempotencyKey: `idemp_${ticketNumber}_${TOTAL_ADVANCE_KES}`,
    });

    expect(paymentQueueResult.success).toBe(true);
    expect(paymentQueueResult.record).toBeDefined();
    expect(paymentQueueResult.record?.provider).toBe('MPESA_KE');
    expect(paymentQueueResult.record?.normalizedMsisdn).toBe('254712345678');
    expect(paymentQueueResult.record?.status).toBe('QUEUED');
    expect(paymentQueueResult.record?.feeAmount).toBe(75); // Tier fee for >10k KES
    expect(paymentQueueResult.record?.netDisbursed).toBe(TOTAL_ADVANCE_KES - 75);

    // Dispatch batch to Safaricom B2C rail
    const dispatchResult = await gateway.dispatchBatch('coop_nyeri_01', 10);
    expect(dispatchResult.dispatchedCount).toBe(1);
    expect(dispatchResult.totalAmount).toBe(TOTAL_ADVANCE_KES);
    expect(dispatchResult.records[0].status).toBe('DISPATCHED');

    // Simulate instant Safaricom B2C callback confirmation
    const webhookResult = gateway.processWebhook({
      paymentId: `pay_${ticketNumber}`,
      transactionId: 'RKB492XQ87',
      status: 'SUCCESS',
      provider: 'MPESA_KE',
      completedAt: new Date().toISOString(),
    });
    expect(webhookResult.success).toBe(true);
    expect(webhookResult.record?.status).toBe('COMPLETED');
    expect(webhookResult.record?.transactionId).toBe('RKB492XQ87');

    // ═════════════════════════════════════════════════════════════════════════
    // PHASE 4: Dual WhatsApp & GSM-7 SMS Receipt Dispatch
    // ═════════════════════════════════════════════════════════════════════════
    const waPayload = {
      ticketNumber,
      coopName: COOP_NAME,
      farmerName: FARMER_NAME,
      farmerPhone: '+254712345678',
      crop: 'Kahawa (SL28)',
      grade: 'Daraja 1',
      netWeightKg: NET_WEIGHT_KG,
      advanceAmountKes: TOTAL_ADVANCE_KES,
      stationTerminalId: STATION_TERMINAL,
      timestampIso,
      receiptChecksum: delivery.receiptChecksum,
      preferredChannel: 'WHATSAPP' as const,
      language: 'sw' as const,
    };

    const waDispatch = await dispatchIntakeReceiptNotification(waPayload, { isOnline: true });
    expect(waDispatch.channelUsed).toBe('WHATSAPP');
    expect(waDispatch.status).toBe('SENT');
    expect(waDispatch.messageBody).toContain('UTHIBITISHO WA MAPOKEZI');
    expect(waDispatch.messageBody).toContain('Mama Zawadi Otieno');
    expect(waDispatch.messageBody).toContain('248.5 kg');
    expect(waDispatch.verificationUrl).toContain(`verify.kilimo.ai/t/${ticketNumber}`);

    // Single-part GSM-7 SMS verification (< 160 characters)
    const smsText = formatReceiptForSmsGsm7(waPayload);
    expect(smsText.length).toBeLessThanOrEqual(160);
    expect(smsText).toContain('KILIMO AI:');
    expect(smsText).toContain('248.5');
    expect(smsText).toContain('27,335');

    // ═════════════════════════════════════════════════════════════════════════
    // PHASE 5: Rural 2G EDGE Bandwidth-Profiled Transactional Outbox Flush
    // ═════════════════════════════════════════════════════════════════════════
    const deliveryPayload = {
      deliveryId: delivery.id,
      organizationId: delivery.organizationId,
      memberNumber: delivery.memberNumber,
      farmerName: delivery.farmerName,
      grossWeightKg: delivery.grossWeightKg,
      tareWeightKg: delivery.tareWeightKg,
      netWeightKg: delivery.netWeightKg,
      grade: delivery.grade,
      receiptChecksum: delivery.receiptChecksum,
    };

    // Budget verification: Ensure payload is well under 25KB budget
    const payloadBytes = measurePayloadSizeBytes(deliveryPayload);
    const budgetCheck = verifyBandwidthBudget(payloadBytes);
    expect(budgetCheck.withinBudget).toBe(true);
    expect(budgetCheck.batchBytes).toBeLessThan(1024); // Under 1KB!
    expect(budgetCheck.usagePercentage).toBeLessThan(5);

    // Profile sync transmission through simulated 2G EDGE network
    const benchmark = await benchmarkOutboxSync(
      [{ id: delivery.id, type: 'enterprise_delivery', ...deliveryPayload }],
      '2G_EDGE',
      { deterministic: true }
    );
    expect(benchmark.profileType).toBe('2G_EDGE');
    expect(benchmark.successfulItems).toBe(1);
    expect(benchmark.failedItems).toBe(0);
    expect(benchmark.budgetCheck.withinBudget).toBe(true);

    // Enqueue the delivery into the outbox queue
    const kilimoStore = useKilimoStore.getState();
    kilimoStore.addToSyncQueue({
      type: 'enterprise_delivery',
      payload: deliveryPayload,
    });
    expect(useKilimoStore.getState().syncQueue.length).toBe(1);

    // Flush sync queue via processSyncQueue
    await processSyncQueue();

    // Verify outbox queue is flushed
    expect(useKilimoStore.getState().syncQueue.length).toBe(0);

    // Verify delivery state is now synced in the enterprise store
    const updatedDelivery = useEnterpriseStore
      .getState()
      .deliveries.find((d) => d.id === delivery.id);
    expect(updatedDelivery?.syncStatus).toBe('synced');
  });
});
