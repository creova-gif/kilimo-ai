import { MobileMoneyGateway, B2CPaymentRequest } from '../lib/payments/mobileMoneyGateway';
import {
  FieldNetworkSimulator,
  NETWORK_PROFILES as _NETWORK_PROFILES,
} from '../lib/network/fieldNetworkSimulator';

describe('Unified Sub-Saharan Africa Mobile Money Gateway', () => {
  let gateway: MobileMoneyGateway;

  beforeEach(() => {
    gateway = new MobileMoneyGateway('test_webhook_secret_2026');
  });

  test('normalizes diverse regional phone numbers to E.164 without leading +', () => {
    expect(gateway.normalizePhoneNumber('0712345678', 'KE')).toBe('254712345678');
    expect(gateway.normalizePhoneNumber('+254 712 345 678', 'KE')).toBe('254712345678');
    expect(gateway.normalizePhoneNumber('0754123456', 'TZ')).toBe('255754123456');
    expect(gateway.normalizePhoneNumber('0772123456', 'UG')).toBe('256772123456');
    expect(gateway.normalizePhoneNumber('08031234567', 'NG')).toBe('2348031234567');
  });

  test('resolves correct Mobile Network Operator from MSISDN prefix', () => {
    expect(gateway.resolveProvider('254712000000')).toBe('MPESA_KE');
    expect(gateway.resolveProvider('254733000000')).toBe('AIRTEL_KE');
    expect(gateway.resolveProvider('255754000000')).toBe('VODACOM_TZ');
    expect(gateway.resolveProvider('255713000000')).toBe('TIGO_TZ');
    expect(gateway.resolveProvider('256772000000')).toBe('MTN_UG');
    expect(gateway.resolveProvider('233240000000')).toBe('MTN_GH');
    expect(gateway.resolveProvider('2348030000000')).toBe('MTN_NG');
  });

  test('calculates accurate tiered telco disbursement fees', () => {
    expect(gateway.calculateFee(50, 'MPESA_KE')).toBe(0);
    expect(gateway.calculateFee(500, 'MPESA_KE')).toBe(6);
    expect(gateway.calculateFee(3000, 'MPESA_KE')).toBe(33);
    expect(gateway.calculateFee(15000, 'MPESA_KE')).toBe(75);
    expect(gateway.calculateFee(5000, 'VODACOM_TZ')).toBe(250);
  });

  test('enforces idempotency on duplicate B2C payment requests', () => {
    const request: B2CPaymentRequest = {
      paymentId: 'pay_001',
      coopId: 'coop_othaya',
      deliveryId: 'del_1001',
      recipient: {
        phoneNumber: '0712345678',
        name: 'Wanjiku Mwangi',
        memberNumber: 'OTH-402',
      },
      amount: 4500,
      currency: 'KES',
      remarks: 'Cherry Advance Payout',
      idempotencyKey: 'idemp_othaya_del_1001',
    };

    const res1 = gateway.queuePayment(request);
    expect(res1.success).toBe(true);
    expect(res1.record?.status).toBe('QUEUED');
    expect(res1.record?.netDisbursed).toBe(4500 - 33);

    // Duplicate submission with identical idempotencyKey
    const res2 = gateway.queuePayment(request);
    expect(res2.success).toBe(true);
    expect(res2.record?.paymentId).toBe('pay_001');
    expect(gateway.getAllPayments().length).toBe(1);
  });

  test('trips circuit breaker when daily limit is exceeded', () => {
    gateway.setCircuitBreaker('coop_small', {
      maxDailyAmount: 50000,
      maxSingleTransaction: 30000,
    });

    // Request 1: 25,000 -> succeeds
    const res1 = gateway.queuePayment({
      paymentId: 'p1',
      coopId: 'coop_small',
      recipient: { phoneNumber: '0712345678', name: 'Farmer A', memberNumber: 'M1' },
      amount: 25000,
      currency: 'KES',
      remarks: 'Payout 1',
    });
    expect(res1.success).toBe(true);

    // Request 2: 35,000 -> fails maxSingleTransaction
    const res2 = gateway.queuePayment({
      paymentId: 'p2',
      coopId: 'coop_small',
      recipient: { phoneNumber: '0712345678', name: 'Farmer B', memberNumber: 'M2' },
      amount: 35000,
      currency: 'KES',
      remarks: 'Payout 2',
    });
    expect(res2.success).toBe(false);
    expect(res2.error).toContain('EXCEEDS_SINGLE_LIMIT');

    // Request 3: 28,000 -> 25k + 28k = 53k > 50k max daily cap -> trips circuit breaker
    const res3 = gateway.queuePayment({
      paymentId: 'p3',
      coopId: 'coop_small',
      recipient: { phoneNumber: '0712345678', name: 'Farmer C', memberNumber: 'M3' },
      amount: 28000,
      currency: 'KES',
      remarks: 'Payout 3',
    });
    expect(res3.success).toBe(false);
    expect(res3.error).toContain('EXCEEDS_DAILY_LIMIT');
    expect(gateway.getCircuitBreaker('coop_small').tripped).toBe(true);
  });

  test('dispatches batch payments and transitions status to DISPATCHED', async () => {
    gateway.queuePayment({
      paymentId: 'batch_p1',
      coopId: 'coop_batch',
      recipient: { phoneNumber: '0712345678', name: 'Farmer 1', memberNumber: 'B1' },
      amount: 1200,
      currency: 'KES',
      remarks: 'P1',
    });
    gateway.queuePayment({
      paymentId: 'batch_p2',
      coopId: 'coop_batch',
      recipient: { phoneNumber: '0722000000', name: 'Farmer 2', memberNumber: 'B2' },
      amount: 1800,
      currency: 'KES',
      remarks: 'P2',
    });

    const batch = await gateway.dispatchBatch('coop_batch', 10);
    expect(batch.dispatchedCount).toBe(2);
    expect(batch.totalAmount).toBe(3000);
    expect(batch.records[0].status).toBe('DISPATCHED');
    expect(batch.records[1].status).toBe('DISPATCHED');
  });

  test('verifies HMAC-SHA256 inbound webhook signature and finalizes payment status', () => {
    const rawPayload = JSON.stringify({
      transactionId: 'MPESA_REC_89102',
      status: 'SUCCESS',
      amount: 1200,
    });

    // Compute expected signature
    const { hmac } = require('@noble/hashes/hmac');
    const { sha256 } = require('@noble/hashes/sha256');
    const validSig = Buffer.from(
      hmac(sha256, Buffer.from('test_webhook_secret_2026'), Buffer.from(rawPayload))
    ).toString('hex');

    expect(gateway.verifyWebhookSignature(rawPayload, validSig)).toBe(true);
    expect(gateway.verifyWebhookSignature(rawPayload, 'invalid_sig')).toBe(false);

    // Queue & dispatch
    gateway.queuePayment({
      paymentId: 'conv_1234',
      coopId: 'coop_cb',
      recipient: { phoneNumber: '0712345678', name: 'Farmer X', memberNumber: 'X1' },
      amount: 1200,
      currency: 'KES',
      remarks: 'Test Callback',
    });

    const cbResult = gateway.handleWebhookCallback({
      provider: 'MPESA_KE',
      transactionId: 'MPESA_REC_89102',
      conversationId: 'conv_1234',
      originatorConversationId: 'orig_1234',
      amount: 1200,
      currency: 'KES',
      receiverMsisdn: '254712345678',
      status: 'SUCCESS',
      resultCode: '0',
      resultDesc: 'The service request is processed successfully.',
      timestamp: '2026-11-10T16:00:00Z',
    });

    expect(cbResult.success).toBe(true);
    expect(cbResult.record?.status).toBe('SETTLED');
    expect(cbResult.record?.externalTransactionId).toBe('MPESA_REC_89102');
  });
});

describe('Field Network Simulation Harness', () => {
  test('initializes with default 2G EDGE rural profile', () => {
    const sim = new FieldNetworkSimulator('2G_EDGE');
    const profile = sim.getProfile();

    expect(profile.type).toBe('2G_EDGE');
    expect(profile.bandwidthKbps).toBe(50);
    expect(profile.packetLossRate).toBe(0.12);
  });

  test('calculates transfer time inversely proportional to bandwidth', () => {
    const sim2G = new FieldNetworkSimulator('2G_EDGE'); // 50 kbps
    const sim4G = new FieldNetworkSimulator('4G_URBAN'); // 12000 kbps

    const payloadBytes = 10000; // 10 KB
    const time2G = sim2G.calculateTransferTimeMs(payloadBytes);
    const time4G = sim4G.calculateTransferTimeMs(payloadBytes);

    expect(time2G).toBeGreaterThan(time4G * 50);
  });

  test('handles OFFLINE mode with zero connectivity and 100% dropped requests', async () => {
    const sim = new FieldNetworkSimulator('OFFLINE');
    const mockRequest = jest.fn().mockResolvedValue({ ok: true });

    const result = await sim.executeRequest(mockRequest);
    expect(result.success).toBe(false);
    expect(result.error).toContain('NETWORK_UNREACHABLE');
    expect(mockRequest).not.toHaveBeenCalled();

    const metrics = sim.getMetrics();
    expect(metrics.totalRequests).toBe(1);
    expect(metrics.droppedRequests).toBe(1);
  });

  test('successfully executes requests under 4G URBAN profile and tracks airtime metrics', async () => {
    const sim = new FieldNetworkSimulator('4G_URBAN');
    // Ensure 0% packet loss for deterministic unit test
    sim.getProfile().packetLossRate = 0;

    const mockRequest = jest.fn().mockResolvedValue({ status: '200_OK' });
    const result = await sim.executeRequest(mockRequest, 2048);

    expect(result.success).toBe(true);
    expect(result.data).toEqual({ status: '200_OK' });
    expect(mockRequest).toHaveBeenCalledTimes(1);

    const metrics = sim.getMetrics();
    expect(metrics.successfulRequests).toBe(1);
    expect(metrics.totalBytesTransferred).toBe(2048);
    expect(metrics.estimatedAirtimeCostKes).toBeGreaterThan(0);
  });
});
