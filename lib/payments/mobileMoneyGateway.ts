/**
 * Kilimo AI — Unified Sub-Saharan Africa Mobile Money Gateway
 * Supports Safaricom Daraja M-Pesa (Kenya), Vodacom/Tigo (Tanzania),
 * MTN MoMo / Airtel Money (Uganda, Ghana, Nigeria), and PawaPay aggregator.
 */

import { hmac } from '@noble/hashes/hmac';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex, utf8ToBytes } from '../utils/bytes';

export type MobileMoneyProvider =
  | 'MPESA_KE'
  | 'AIRTEL_KE'
  | 'VODACOM_TZ'
  | 'TIGO_TZ'
  | 'AIRTEL_TZ'
  | 'MTN_UG'
  | 'AIRTEL_UG'
  | 'MTN_GH'
  | 'MTN_NG'
  | 'PAWAPAY_B2C';

export type PaymentStatus =
  | 'QUEUED'
  | 'DISPATCHED'
  | 'PROCESSING'
  | 'SETTLED'
  | 'COMPLETED'
  | 'FAILED'
  | 'REVERSED';

export interface MobileMoneyRecipient {
  phoneNumber: string; // Any format: 0712345678, +254..., 254...
  name?: string;
  fullName?: string;
  memberNumber: string;
}

export interface B2CPaymentRequest {
  paymentId: string;
  coopId: string;
  deliveryId?: string;
  recipient: MobileMoneyRecipient;
  amount: number;
  currency: 'KES' | 'TZS' | 'UGX' | 'GHS' | 'NGN' | 'USD';
  commandId?: 'SalaryPayment' | 'BusinessPayment' | 'PromotionPayment';
  remarks?: string;
  idempotencyKey?: string;
  initiatedBySupervisor?: string;
}

export interface B2CPaymentRecord extends B2CPaymentRequest {
  provider: MobileMoneyProvider;
  normalizedMsisdn: string;
  status: PaymentStatus;
  idempotencyKey: string;
  externalTransactionId?: string;
  transactionId?: string;
  feeAmount: number;
  netDisbursed: number;
  queuedAt: string;
  dispatchedAt?: string;
  settledAt?: string;
  failureReason?: string;
}

export interface ProviderWebhookPayload {
  provider: MobileMoneyProvider;
  transactionId: string;
  conversationId: string;
  originatorConversationId: string;
  amount: number;
  currency: string;
  receiverMsisdn: string;
  status: 'SUCCESS' | 'FAILED';
  resultCode: string;
  resultDesc: string;
  signature?: string;
  timestamp: string;
}

export interface CircuitBreakerConfig {
  maxDailyAmount: number;
  maxSingleTransaction: number;
  currentDailyTotal: number;
  tripped: boolean;
}

export class MobileMoneyGateway {
  private _payments: Map<string, B2CPaymentRecord> = new Map();
  private _webhookSecret: string;
  private _circuitBreakers: Map<string, CircuitBreakerConfig> = new Map();

  constructor(webhookSecret: string = 'kilimo_b2c_secret_test_2026') {
    this._webhookSecret = webhookSecret;
  }

  /**
   * Normalizes regional telephone numbers to international E.164 MSISDN format without leading +.
   */
  public normalizePhoneNumber(
    phone: string,
    defaultCountry: 'KE' | 'TZ' | 'UG' | 'GH' | 'NG' = 'KE'
  ): string {
    const cleaned = phone.replace(/[\s\-()+]/g, '');

    // Kenya (+254)
    if (cleaned.startsWith('254') && cleaned.length === 12) return cleaned;
    if (cleaned.startsWith('0') && cleaned.length === 10 && defaultCountry === 'KE') {
      return `254${cleaned.substring(1)}`;
    }
    if (
      (cleaned.startsWith('7') || cleaned.startsWith('1')) &&
      cleaned.length === 9 &&
      defaultCountry === 'KE'
    ) {
      return `254${cleaned}`;
    }

    // Tanzania (+255)
    if (cleaned.startsWith('255') && cleaned.length === 12) return cleaned;
    if (cleaned.startsWith('0') && cleaned.length === 10 && defaultCountry === 'TZ') {
      return `255${cleaned.substring(1)}`;
    }

    // Uganda (+256)
    if (cleaned.startsWith('256') && cleaned.length === 12) return cleaned;
    if (cleaned.startsWith('0') && cleaned.length === 10 && defaultCountry === 'UG') {
      return `256${cleaned.substring(1)}`;
    }

    // Ghana (+233)
    if (cleaned.startsWith('233') && cleaned.length >= 11) return cleaned;
    if (cleaned.startsWith('0') && cleaned.length === 10 && defaultCountry === 'GH') {
      return `233${cleaned.substring(1)}`;
    }

    // Nigeria (+234)
    if (cleaned.startsWith('234') && cleaned.length === 13) return cleaned;
    if (cleaned.startsWith('0') && cleaned.length === 11 && defaultCountry === 'NG') {
      return `234${cleaned.substring(1)}`;
    }

    return cleaned;
  }

  /**
   * Resolves mobile network operator from normalized MSISDN prefix.
   */
  public resolveProvider(normalizedMsisdn: string): MobileMoneyProvider {
    if (normalizedMsisdn.startsWith('254')) {
      // Kenya: Safaricom prefixes: 70, 71, 72, 74, 79, 11
      const prefix = normalizedMsisdn.substring(3, 5);
      if (['70', '71', '72', '74', '79', '11'].includes(prefix)) {
        return 'MPESA_KE';
      }
      return 'AIRTEL_KE';
    }

    if (normalizedMsisdn.startsWith('255')) {
      const prefix = normalizedMsisdn.substring(3, 5);
      if (['74', '75', '76'].includes(prefix)) return 'VODACOM_TZ';
      if (['71', '65', '67'].includes(prefix)) return 'TIGO_TZ';
      return 'AIRTEL_TZ';
    }

    if (normalizedMsisdn.startsWith('256')) {
      const prefix = normalizedMsisdn.substring(3, 5);
      if (['77', '78', '76'].includes(prefix)) return 'MTN_UG';
      return 'AIRTEL_UG';
    }

    if (normalizedMsisdn.startsWith('233')) return 'MTN_GH';
    if (normalizedMsisdn.startsWith('234')) return 'MTN_NG';

    return 'PAWAPAY_B2C';
  }

  /**
   * Calculates telco / gateway transaction fee based on standard tiered pricing.
   */
  public calculateFee(amount: number, provider: MobileMoneyProvider): number {
    if (amount <= 0) return 0;

    switch (provider) {
      case 'MPESA_KE':
        // Standard Safaricom B2C fee tiers
        if (amount <= 100) return 0;
        if (amount <= 500) return 6;
        if (amount <= 1000) return 12;
        if (amount <= 2500) return 22;
        if (amount <= 5000) return 33;
        if (amount <= 10000) return 55;
        return 75;
      case 'VODACOM_TZ':
      case 'TIGO_TZ':
      case 'AIRTEL_TZ':
        if (amount <= 1000) return 50;
        if (amount <= 10000) return 250;
        if (amount <= 50000) return 500;
        return 1000;
      case 'MTN_UG':
      case 'AIRTEL_UG':
        if (amount <= 5000) return 100;
        if (amount <= 50000) return 500;
        return 1200;
      default:
        // PawaPay 1.2% flat aggregator fee
        return Math.round(amount * 0.012);
    }
  }

  /**
   * Sets or gets circuit breaker for an organization.
   */
  public getCircuitBreaker(coopId: string): CircuitBreakerConfig {
    if (!this._circuitBreakers.has(coopId)) {
      this._circuitBreakers.set(coopId, {
        maxDailyAmount: 1000000, // 1M KES default daily cap
        maxSingleTransaction: 150000, // Safaricom 150k single transaction limit
        currentDailyTotal: 0,
        tripped: false,
      });
    }
    return this._circuitBreakers.get(coopId)!;
  }

  public setCircuitBreaker(coopId: string, config: Partial<CircuitBreakerConfig>): void {
    const current = this.getCircuitBreaker(coopId);
    this._circuitBreakers.set(coopId, { ...current, ...config });
  }

  /**
   * Queues a B2C payment with circuit breaker and idempotency protection.
   */
  public queuePayment(request: B2CPaymentRequest): {
    success: boolean;
    record?: B2CPaymentRecord;
    error?: string;
  } {
    const normalized = this.normalizePhoneNumber(request.recipient.phoneNumber);
    const provider = this.resolveProvider(normalized);
    const fee = this.calculateFee(request.amount, provider);
    const idempotencyKey =
      request.idempotencyKey ||
      `idemp_b2c_${request.coopId}_${request.deliveryId || request.paymentId}_${request.amount}`;

    // Check idempotency: if already processed or queued, return existing
    const existing = Array.from(this._payments.values()).find(
      (p) => p.idempotencyKey === idempotencyKey
    );
    if (existing) {
      return { success: true, record: existing };
    }

    // Circuit Breaker Evaluation
    const cb = this.getCircuitBreaker(request.coopId);
    if (cb.tripped) {
      return {
        success: false,
        error: 'CIRCUIT_BREAKER_TRIPPED: Daily limit exceeded or manual lock',
      };
    }
    if (request.amount > cb.maxSingleTransaction) {
      return {
        success: false,
        error: `EXCEEDS_SINGLE_LIMIT: Amount ${request.amount} exceeds max single limit of ${cb.maxSingleTransaction}`,
      };
    }
    if (cb.currentDailyTotal + request.amount > cb.maxDailyAmount) {
      cb.tripped = true;
      return {
        success: false,
        error: `EXCEEDS_DAILY_LIMIT: Total ${cb.currentDailyTotal + request.amount} exceeds max daily cap of ${cb.maxDailyAmount}`,
      };
    }

    const recipientName = request.recipient.name || request.recipient.fullName || 'Member';
    const normalizedRecipient = {
      ...request.recipient,
      name: recipientName,
      fullName: recipientName,
    };
    const remarks = request.remarks || 'Weighbridge intake payment';

    const record: B2CPaymentRecord = {
      ...request,
      recipient: normalizedRecipient,
      remarks,
      provider,
      normalizedMsisdn: normalized,
      status: 'QUEUED',
      idempotencyKey,
      feeAmount: fee,
      netDisbursed: request.amount - fee,
      queuedAt: new Date().toISOString(),
    };

    this._payments.set(request.paymentId, record);
    cb.currentDailyTotal += request.amount;

    return { success: true, record };
  }

  /**
   * Dispatches a batch of queued payments (respects maximum batch size, e.g. 50).
   */
  public async dispatchBatch(
    coopId: string,
    batchSize: number = 50
  ): Promise<{
    dispatchedCount: number;
    totalAmount: number;
    records: B2CPaymentRecord[];
  }> {
    const queued = Array.from(this._payments.values())
      .filter((p) => p.coopId === coopId && p.status === 'QUEUED')
      .slice(0, batchSize);

    const now = new Date().toISOString();
    let totalAmount = 0;

    for (const record of queued) {
      record.status = 'DISPATCHED';
      record.dispatchedAt = now;
      totalAmount += record.amount;
    }

    return {
      dispatchedCount: queued.length,
      totalAmount,
      records: queued,
    };
  }

  /**
   * Cryptographically validates inbound provider webhook callback signatures.
   */
  public verifyWebhookSignature(payloadRaw: string, signatureHex: string): boolean {
    const hmacBytes = hmac(sha256, utf8ToBytes(this._webhookSecret), utf8ToBytes(payloadRaw));
    const expected = bytesToHex(hmacBytes);
    return expected.toLowerCase() === signatureHex.toLowerCase();
  }

  /**
   * Ingests provider callback to finalize payment status.
   */
  public handleWebhookCallback(callback: ProviderWebhookPayload): {
    success: boolean;
    record?: B2CPaymentRecord;
    error?: string;
  } {
    // Locate matching payment by transactionId or conversationId
    let match = this._payments.get(callback.conversationId);
    if (!match) {
      match = Array.from(this._payments.values()).find(
        (p) => p.externalTransactionId === callback.transactionId
      );
    }

    if (!match) {
      return { success: false, error: 'PAYMENT_RECORD_NOT_FOUND' };
    }

    match.externalTransactionId = callback.transactionId;
    match.settledAt = callback.timestamp || new Date().toISOString();

    if (callback.status === 'SUCCESS' && callback.resultCode === '0') {
      match.status = 'SETTLED';
    } else {
      match.status = 'FAILED';
      match.failureReason = callback.resultDesc || 'MNO rejected transaction';
      // Roll back circuit breaker total on failure
      const cb = this.getCircuitBreaker(match.coopId);
      cb.currentDailyTotal = Math.max(0, cb.currentDailyTotal - match.amount);
    }

    return { success: true, record: match };
  }

  /**
   * Processes an M-Pesa / telco direct webhook confirmation and transitions payment to COMPLETED.
   */
  public processWebhook(input: {
    paymentId: string;
    transactionId: string;
    status: 'SUCCESS' | 'FAILED';
    provider?: MobileMoneyProvider;
    completedAt?: string;
    resultCode?: string;
    resultDesc?: string;
  }): {
    success: boolean;
    record?: B2CPaymentRecord;
    error?: string;
  } {
    const match =
      this._payments.get(input.paymentId) ||
      Array.from(this._payments.values()).find(
        (p) => p.paymentId === input.paymentId || p.externalTransactionId === input.transactionId
      );

    if (!match) {
      return { success: false, error: 'PAYMENT_RECORD_NOT_FOUND' };
    }

    match.externalTransactionId = input.transactionId;
    match.transactionId = input.transactionId;
    match.settledAt = input.completedAt || new Date().toISOString();

    if (input.status === 'SUCCESS') {
      match.status = 'COMPLETED';
    } else {
      match.status = 'FAILED';
      match.failureReason = input.resultDesc || 'MNO rejected transaction';
      const cb = this.getCircuitBreaker(match.coopId);
      cb.currentDailyTotal = Math.max(0, cb.currentDailyTotal - match.amount);
    }

    return { success: true, record: match };
  }

  public getPayment(paymentId: string): B2CPaymentRecord | undefined {
    return this._payments.get(paymentId);
  }

  public getAllPayments(): B2CPaymentRecord[] {
    return Array.from(this._payments.values());
  }
}

export const defaultMobileMoneyGateway = new MobileMoneyGateway();
