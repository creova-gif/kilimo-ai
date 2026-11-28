import crypto from 'crypto';
import {
  verifyPawaPayWebhookSignature,
  processDepositCallback,
  buildBankSettlementInstruction,
  handleWaybillArrivalTrigger,
  generatePawaPaySignature,
  serializeDepositPayload,
  TRUST_ACCOUNTS,
  PawaPayDepositCallback,
} from '../lib/escrow/pawaPayOrchestrator';

describe('PawaPay / Bank Trust Non-Custodial Escrow Orchestration', () => {
  const TEST_SECRET_KEY = 'pawapay_test_secret_key_8f9e1d2c3b4a5e6f';
  const WRONG_SECRET_KEY = 'pawapay_wrong_secret_key_0000000000000000';

  describe('HMAC-SHA256 Webhook Signature Verification', () => {
    const rawPayload = JSON.stringify({
      depositId: 'pawapay_dep_01j7x992',
      contractId: 'escrow_cff_2026_091',
      amount: 144000000,
      currency: 'TZS',
      status: 'COMPLETED',
      timestamp: '2026-11-10T12:00:00Z',
    });

    it('verifies a valid HMAC-SHA256 signature against the raw payload', () => {
      const validSignature = crypto
        .createHmac('sha256', TEST_SECRET_KEY)
        .update(rawPayload)
        .digest('hex');

      const isValid = verifyPawaPayWebhookSignature(rawPayload, validSignature, TEST_SECRET_KEY);
      expect(isValid).toBe(true);
    });

    it('supports signatures formatted with the "sha256=" prefix', () => {
      const validSignature = `sha256=${crypto
        .createHmac('sha256', TEST_SECRET_KEY)
        .update(rawPayload)
        .digest('hex')}`;

      const isValid = verifyPawaPayWebhookSignature(rawPayload, validSignature, TEST_SECRET_KEY);
      expect(isValid).toBe(true);
    });

    it('rejects verification if the payload is tampered', () => {
      const validSignature = crypto
        .createHmac('sha256', TEST_SECRET_KEY)
        .update(rawPayload)
        .digest('hex');

      const tamperedPayload = rawPayload.replace('144000000', '1000000');
      const isValid = verifyPawaPayWebhookSignature(
        tamperedPayload,
        validSignature,
        TEST_SECRET_KEY
      );
      expect(isValid).toBe(false);
    });

    it('rejects verification if signed with a wrong secret key', () => {
      const invalidSignature = crypto
        .createHmac('sha256', WRONG_SECRET_KEY)
        .update(rawPayload)
        .digest('hex');

      const isValid = verifyPawaPayWebhookSignature(rawPayload, invalidSignature, TEST_SECRET_KEY);
      expect(isValid).toBe(false);
    });

    it('returns false safely when signature or payload is empty or invalid hex', () => {
      expect(verifyPawaPayWebhookSignature('', 'abcd', TEST_SECRET_KEY)).toBe(false);
      expect(verifyPawaPayWebhookSignature(rawPayload, '', TEST_SECRET_KEY)).toBe(false);
      expect(verifyPawaPayWebhookSignature(rawPayload, 'not-valid-hex-gg', TEST_SECRET_KEY)).toBe(
        false
      );
      expect(verifyPawaPayWebhookSignature(rawPayload, '1234', TEST_SECRET_KEY)).toBe(false);
    });
  });

  describe('processDepositCallback', () => {
    it('marks escrow contract as verified and funded on COMPLETED deposit status', () => {
      const depositData: Omit<PawaPayDepositCallback, 'signature'> = {
        depositId: 'dep_pawa_98124',
        contractId: 'escrow_cff_2026_091',
        amount: 144_000_000,
        currency: 'TZS',
        payerPhone: '+255754123456',
        status: 'COMPLETED',
        timestamp: '2026-11-10T12:05:00Z',
      };

      const payload = serializeDepositPayload(depositData);
      const signature = generatePawaPaySignature(payload, TEST_SECRET_KEY);

      const callback: PawaPayDepositCallback = {
        ...depositData,
        signature,
      };

      const result = processDepositCallback(callback, TEST_SECRET_KEY);
      expect(result.verified).toBe(true);
      expect(result.isFunded).toBe(true);
      expect(result.contractId).toBe('escrow_cff_2026_091');
      expect(result.amount).toBe(144_000_000);
    });

    it('marks contract as verified but NOT funded on FAILED deposit status', () => {
      const depositData: Omit<PawaPayDepositCallback, 'signature'> = {
        depositId: 'dep_pawa_failed_101',
        contractId: 'escrow_cff_2026_091',
        amount: 144_000_000,
        currency: 'TZS',
        payerPhone: '+255754123456',
        status: 'FAILED',
        timestamp: '2026-11-10T12:06:00Z',
      };

      const payload = serializeDepositPayload(depositData);
      const signature = generatePawaPaySignature(payload, TEST_SECRET_KEY);

      const callback: PawaPayDepositCallback = {
        ...depositData,
        signature,
      };

      const result = processDepositCallback(callback, TEST_SECRET_KEY);
      expect(result.verified).toBe(true);
      expect(result.isFunded).toBe(false);
      expect(result.contractId).toBe('escrow_cff_2026_091');
    });

    it('rejects deposit callback with invalid signature', () => {
      const callback: PawaPayDepositCallback = {
        depositId: 'dep_pawa_fraud_001',
        contractId: 'escrow_cff_2026_091',
        amount: 144_000_000,
        currency: 'TZS',
        payerPhone: '+255754123456',
        status: 'COMPLETED',
        timestamp: '2026-11-10T12:07:00Z',
        signature: 'deadbeef1234567890abcdefdeadbeef1234567890abcdefdeadbeef12345678',
      };

      const result = processDepositCallback(callback, TEST_SECRET_KEY);
      expect(result.verified).toBe(false);
      expect(result.isFunded).toBe(false);
    });

    it('verifies correctly when raw payload string is provided directly', () => {
      const depositData: Omit<PawaPayDepositCallback, 'signature'> = {
        depositId: 'dep_pawa_raw_77',
        contractId: 'escrow_cff_2026_091',
        amount: 50_000,
        currency: 'KES',
        payerPhone: '+254712345678',
        status: 'COMPLETED',
        timestamp: '2026-11-10T12:10:00Z',
      };
      const rawString = JSON.stringify(depositData);
      const signature = generatePawaPaySignature(rawString, TEST_SECRET_KEY);

      const callback: PawaPayDepositCallback = {
        ...depositData,
        signature,
      };

      const result = processDepositCallback(callback, TEST_SECRET_KEY, rawString);
      expect(result.verified).toBe(true);
      expect(result.isFunded).toBe(true);
    });
  });

  describe('buildBankSettlementInstruction', () => {
    it('calculates net payout and 1.5% default platform fee accurately', () => {
      const amount = 100_000;
      const instruction = buildBankSettlementInstruction({
        contractId: 'escrow_001',
        sellerName: 'Kilimanjaro Central Coffee Coop',
        sellerBankCode: 'STANTZTZ',
        sellerAccount: '014098231001',
        amount,
        currency: 'TZS',
        waybillId: 'wb_01j7x2k9m4p8q1v',
        waybillSignatureHex: 'ed25519_sig_abc123',
      });

      // Default fee: 1.5%
      expect(instruction.feeAmount).toBe(1500);
      expect(instruction.netPayoutAmount).toBe(98500);
      expect(instruction.amount).toBe(100_000);
      expect(instruction.trustBank).toBe('STANBIC');
      expect(instruction.sourceTrustAccount).toBe(TRUST_ACCOUNTS.STANBIC.TZS);
      expect(instruction.idempotencyKey).toBe('wire_idemp_escrow_001_wb_01j7x2k9m4p8q1v');
      expect(instruction.beneficiaryName).toBe('Kilimanjaro Central Coffee Coop');
      expect(instruction.beneficiaryBankCode).toBe('STANTZTZ');
      expect(instruction.beneficiaryAccountNumber).toBe('014098231001');
      expect(instruction.waybillId).toBe('wb_01j7x2k9m4p8q1v');
      expect(instruction.waybillSignatureHex).toBe('ed25519_sig_abc123');
    });

    it('calculates custom fee percentages accurately (e.g. 2.5% and 0%)', () => {
      const instruction25 = buildBankSettlementInstruction({
        contractId: 'escrow_002',
        sellerName: 'Moshi Farmers Group',
        sellerBankCode: 'KCBLTZTX',
        sellerAccount: '220918273645',
        amount: 200_000,
        currency: 'KES',
        waybillId: 'wb_test_25',
        waybillSignatureHex: 'sig_25',
        platformFeePct: 2.5,
        trustBank: 'KCB',
      });

      expect(instruction25.feeAmount).toBe(5000);
      expect(instruction25.netPayoutAmount).toBe(195000);
      expect(instruction25.trustBank).toBe('KCB');
      expect(instruction25.sourceTrustAccount).toBe(TRUST_ACCOUNTS.KCB.KES);

      const instructionZero = buildBankSettlementInstruction({
        contractId: 'escrow_003',
        sellerName: 'Moshi Farmers Group',
        sellerBankCode: 'KCBLTZTX',
        sellerAccount: '220918273645',
        amount: 200_000,
        currency: 'USD',
        waybillId: 'wb_test_zero',
        waybillSignatureHex: 'sig_zero',
        platformFeePct: 0,
        trustBank: 'PAWAPAY',
      });

      expect(instructionZero.feeAmount).toBe(0);
      expect(instructionZero.netPayoutAmount).toBe(200000);
      expect(instructionZero.trustBank).toBe('PAWAPAY');
      expect(instructionZero.sourceTrustAccount).toBe(TRUST_ACCOUNTS.PAWAPAY.USD);
    });

    it('guarantees deterministic idempotencyKey generation across multiple invocations', () => {
      const params = {
        contractId: 'escrow_idem_99',
        sellerName: 'Arusha Organic Estate',
        sellerBankCode: 'STANTZTZ',
        sellerAccount: '019928371920',
        amount: 50_000_000,
        currency: 'TZS' as const,
        waybillId: 'wb_idem_001',
        waybillSignatureHex: 'deadbeefcafe01020304',
      };

      const instruction1 = buildBankSettlementInstruction(params);
      const instruction2 = buildBankSettlementInstruction(params);

      expect(instruction1.idempotencyKey).toBe(instruction2.idempotencyKey);
      expect(instruction1.instructionId).toBe(instruction2.instructionId);
      expect(instruction1.idempotencyKey).toBe('wire_idemp_escrow_idem_99_wb_idem_001');
    });

    it('throws error when amount is zero or negative', () => {
      expect(() =>
        buildBankSettlementInstruction({
          contractId: 'escrow_neg',
          sellerName: 'Test',
          sellerBankCode: 'TEST',
          sellerAccount: '123',
          amount: 0,
          currency: 'TZS',
          waybillId: 'wb_1',
          waybillSignatureHex: 'sig_1',
        })
      ).toThrow('Settlement amount must be greater than zero');

      expect(() =>
        buildBankSettlementInstruction({
          contractId: 'escrow_neg',
          sellerName: 'Test',
          sellerBankCode: 'TEST',
          sellerAccount: '123',
          amount: -500,
          currency: 'TZS',
          waybillId: 'wb_1',
          waybillSignatureHex: 'sig_1',
        })
      ).toThrow('Settlement amount must be greater than zero');
    });
  });

  describe('handleWaybillArrivalTrigger', () => {
    const validWaybillPayload = {
      waybill_id: 'wb_01j7x2k9m4p8q1v',
      sig: 'b1f62c8091823746192837465019283746501928374650192837465019283746501928374650192837465019283746501928374650192837465019283746501a',
      net_kg: 19200.0,
      destination: 'dar_es_salaam_port_terminal_1',
    };

    const validSellerPayout = {
      name: 'Kilimanjaro Central Coffee Cooperative Society',
      bankCode: 'STANTZTZ',
      account: '014098231001',
    };

    it('successfully transitions from IN_TRANSIT to SETTLED upon waybill arrival', () => {
      const result = handleWaybillArrivalTrigger({
        contractId: 'escrow_cff_2026_091',
        currentState: 'IN_TRANSIT',
        waybillPayload: validWaybillPayload,
        sellerPayoutDetails: validSellerPayout,
        amount: 144_000_000,
        currency: 'TZS',
      });

      expect(result.success).toBe(true);
      expect(result.newContractState).toBe('SETTLED');
      expect(result.wireInstruction).toBeDefined();
      expect(result.wireInstruction?.amount).toBe(144_000_000);
      expect(result.wireInstruction?.feeAmount).toBe(2_160_000); // 1.5%
      expect(result.wireInstruction?.netPayoutAmount).toBe(141_840_000);
      expect(result.wireInstruction?.waybillId).toBe(validWaybillPayload.waybill_id);
      expect(result.wireInstruction?.waybillSignatureHex).toBe(validWaybillPayload.sig);
      expect(result.wireInstruction?.trustBank).toBe('STANBIC');
    });

    it('successfully transitions from DELIVERED to SETTLED upon arrival verification', () => {
      const result = handleWaybillArrivalTrigger({
        contractId: 'escrow_cff_2026_091',
        currentState: 'DELIVERED',
        waybillPayload: validWaybillPayload,
        sellerPayoutDetails: validSellerPayout,
        amount: 144_000_000,
        currency: 'TZS',
      });

      expect(result.success).toBe(true);
      expect(result.newContractState).toBe('SETTLED');
      expect(result.wireInstruction).toBeDefined();
    });

    it('rejects settlement when contract is in DRAFT state', () => {
      const result = handleWaybillArrivalTrigger({
        contractId: 'escrow_cff_2026_091',
        currentState: 'DRAFT',
        waybillPayload: validWaybillPayload,
        sellerPayoutDetails: validSellerPayout,
        amount: 144_000_000,
        currency: 'TZS',
      });

      expect(result.success).toBe(false);
      expect(result.newContractState).toBe('DRAFT');
      expect(result.wireInstruction).toBeUndefined();
      expect(result.error).toContain('Cannot settle contract in DRAFT state');
    });

    it('rejects settlement when contract is in DISPUTED state', () => {
      const result = handleWaybillArrivalTrigger({
        contractId: 'escrow_cff_2026_091',
        currentState: 'DISPUTED',
        waybillPayload: validWaybillPayload,
        sellerPayoutDetails: validSellerPayout,
        amount: 144_000_000,
        currency: 'TZS',
      });

      expect(result.success).toBe(false);
      expect(result.newContractState).toBe('DISPUTED');
      expect(result.wireInstruction).toBeUndefined();
      expect(result.error).toContain('Cannot settle contract in DISPUTED state');
    });

    it('rejects settlement when contract is in REFUNDED state', () => {
      const result = handleWaybillArrivalTrigger({
        contractId: 'escrow_cff_2026_091',
        currentState: 'REFUNDED',
        waybillPayload: validWaybillPayload,
        sellerPayoutDetails: validSellerPayout,
        amount: 144_000_000,
        currency: 'TZS',
      });

      expect(result.success).toBe(false);
      expect(result.newContractState).toBe('REFUNDED');
      expect(result.wireInstruction).toBeUndefined();
      expect(result.error).toContain('REFUNDED state');
    });

    it('rejects settlement when contract is already SETTLED', () => {
      const result = handleWaybillArrivalTrigger({
        contractId: 'escrow_cff_2026_091',
        currentState: 'SETTLED',
        waybillPayload: validWaybillPayload,
        sellerPayoutDetails: validSellerPayout,
        amount: 144_000_000,
        currency: 'TZS',
      });

      expect(result.success).toBe(false);
      expect(result.newContractState).toBe('SETTLED');
      expect(result.wireInstruction).toBeUndefined();
      expect(result.error).toContain('already settled');
    });

    it('rejects settlement if waybill payload is missing signature or has invalid weight', () => {
      const missingSig = handleWaybillArrivalTrigger({
        contractId: 'escrow_cff_2026_091',
        currentState: 'IN_TRANSIT',
        waybillPayload: { ...validWaybillPayload, sig: '' },
        sellerPayoutDetails: validSellerPayout,
        amount: 144_000_000,
        currency: 'TZS',
      });

      expect(missingSig.success).toBe(false);
      expect(missingSig.error).toContain('Missing Ed25519 signature');

      const zeroWeight = handleWaybillArrivalTrigger({
        contractId: 'escrow_cff_2026_091',
        currentState: 'IN_TRANSIT',
        waybillPayload: { ...validWaybillPayload, net_kg: 0 },
        sellerPayoutDetails: validSellerPayout,
        amount: 144_000_000,
        currency: 'TZS',
      });

      expect(zeroWeight.success).toBe(false);
      expect(zeroWeight.error).toContain('net quantity delivered must be greater than zero');
    });

    it('rejects settlement if seller payout details are missing', () => {
      const result = handleWaybillArrivalTrigger({
        contractId: 'escrow_cff_2026_091',
        currentState: 'IN_TRANSIT',
        waybillPayload: validWaybillPayload,
        sellerPayoutDetails: { name: '', bankCode: '', account: '' },
        amount: 144_000_000,
        currency: 'TZS',
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('Incomplete seller payout details');
    });

    it('guarantees identical idempotencyKey when called twice with the same waybill', () => {
      const params = {
        contractId: 'escrow_repeat_01',
        currentState: 'IN_TRANSIT',
        waybillPayload: validWaybillPayload,
        sellerPayoutDetails: validSellerPayout,
        amount: 50_000_000,
        currency: 'TZS' as const,
      };

      const run1 = handleWaybillArrivalTrigger(params);
      const run2 = handleWaybillArrivalTrigger(params);

      expect(run1.success).toBe(true);
      expect(run2.success).toBe(true);
      expect(run1.wireInstruction?.idempotencyKey).toBe(run2.wireInstruction?.idempotencyKey);
      expect(run1.wireInstruction?.instructionId).toBe(run2.wireInstruction?.instructionId);
      expect(run1.wireInstruction?.netPayoutAmount).toBe(run2.wireInstruction?.netPayoutAmount);
    });
  });
});
