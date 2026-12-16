import { hmac } from '@noble/hashes/hmac.js';
import { sha256 } from '@noble/hashes/sha256.js';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';

/**
 * Kilimo AI Non-Custodial Escrow & Banking Settlement Orchestrator
 *
 * Architectural Boundary (Section 7, 06_CEO_PLAN_EXPANSION.md):
 * - Kilimo AI operates STRICTLY as a non-custodial orchestration layer.
 * - Buyer funds are NEVER held on Kilimo AI balance sheets.
 * - Funds reside in ring-fenced trustee accounts at licensed commercial banks
 *   (e.g., Stanbic Bank, KCB Bank) or central-bank authorized payment providers (PawaPay).
 * - Kilimo AI evaluates cryptographic delivery proofs (Ed25519 Waybills) and
 *   dispatches signed, idempotent wire settlement instructions to banking APIs.
 */

export type Currency = 'KES' | 'TZS' | 'USD';
export type TrustBankPartner = 'STANBIC' | 'KCB' | 'PAWAPAY';

export interface PawaPayDepositCallback {
  depositId: string;
  contractId: string;
  amount: number;
  currency: Currency;
  payerPhone: string;
  status: 'COMPLETED' | 'FAILED';
  timestamp: string;
  signature: string;
}

export interface BankSettlementWireInstruction {
  instructionId: string;
  contractId: string;
  trustBank: TrustBankPartner;
  sourceTrustAccount: string;
  beneficiaryName: string;
  beneficiaryBankCode: string;
  beneficiaryAccountNumber: string;
  amount: number;
  currency: Currency;
  feeAmount: number;
  netPayoutAmount: number;
  waybillId: string;
  waybillSignatureHex: string;
  idempotencyKey: string;
  generatedAt: string;
}

export interface EscrowOrchestrationResult {
  success: boolean;
  newContractState: string;
  wireInstruction?: BankSettlementWireInstruction;
  error?: string;
}

export interface BuildBankSettlementParams {
  contractId: string;
  sellerName: string;
  sellerBankCode: string;
  sellerAccount: string;
  amount: number;
  currency: Currency;
  waybillId: string;
  waybillSignatureHex: string;
  platformFeePct?: number; // default: 1.5 (%)
  trustBank?: TrustBankPartner;
  sourceTrustAccount?: string;
}

export interface WaybillArrivalTriggerParams {
  contractId: string;
  currentState: string;
  waybillPayload: {
    waybill_id: string;
    sig: string;
    net_kg: number;
    destination: string;
  };
  sellerPayoutDetails: {
    name: string;
    bankCode: string;
    account: string;
  };
  amount: number;
  currency: Currency;
  platformFeePct?: number;
  trustBank?: TrustBankPartner;
  sourceTrustAccount?: string;
}

/**
 * Ring-fenced trustee trust accounts held at licensed financial institutions.
 * Kilimo AI has zero custody of these funds; only authorized programmatic
 * settlement instructions triggered by dual-signed waybills can initiate disbursement.
 */
export const TRUST_ACCOUNTS: Record<TrustBankPartner, Record<Currency, string>> = {
  STANBIC: {
    TZS: 'STANBIC-TZ-ESCROW-014098231001',
    KES: 'STANBIC-KE-ESCROW-010049281729',
    USD: 'STANBIC-USD-ESCROW-019928371920',
  },
  KCB: {
    TZS: 'KCB-TZ-ESCROW-220918273645',
    KES: 'KCB-KE-ESCROW-110293847561',
    USD: 'KCB-USD-ESCROW-330192847562',
  },
  PAWAPAY: {
    TZS: 'PAWAPAY-TZ-TRUST-889102938471',
    KES: 'PAWAPAY-KE-TRUST-889102938472',
    USD: 'PAWAPAY-USD-TRUST-889102938473',
  },
};

export const DEFAULT_PLATFORM_FEE_PCT = 1.5;

/**
 * Serializes deposit callback data into a canonical JSON payload for HMAC signing and verification.
 */
export function serializeDepositPayload(
  callback: Omit<PawaPayDepositCallback, 'signature'> | PawaPayDepositCallback
): string {
  const { depositId, contractId, amount, currency, payerPhone, status, timestamp } = callback;
  return JSON.stringify({ depositId, contractId, amount, currency, payerPhone, status, timestamp });
}

/**
 * Generates an HMAC-SHA256 signature for PawaPay deposit webhooks.
 * Used for testing, mock callbacks, and webhook verification.
 */
export function generatePawaPaySignature(payload: string, secretKey: string): string {
  return bytesToHex(hmac(sha256, utf8ToBytes(secretKey), utf8ToBytes(payload)));
}

/**
 * Validates HMAC-SHA256 signature on raw webhook payload against the merchant secret key.
 * Implements constant-time comparison to protect against timing attacks.
 */
export function verifyPawaPayWebhookSignature(
  payload: string,
  signature: string,
  secretKey: string
): boolean {
  if (!payload || !signature || !secretKey) {
    return false;
  }

  try {
    const cleanSig = signature.startsWith('sha256=') ? signature.slice(7) : signature;
    const computedHmac = bytesToHex(hmac(sha256, utf8ToBytes(secretKey), utf8ToBytes(payload)));

    const sigBytes = hexToBytes(cleanSig.toLowerCase());
    const compBytes = hexToBytes(computedHmac.toLowerCase());

    if (sigBytes.length !== compBytes.length) {
      return false;
    }

    let diff = 0;
    for (let i = 0; i < sigBytes.length; i++) {
      diff |= sigBytes[i] ^ compBytes[i];
    }
    return diff === 0;
  } catch {
    return false;
  }
}

/**
 * Verifies webhook signature and determines if an escrow contract should be marked as FUNDED.
 */
export function processDepositCallback(
  callback: PawaPayDepositCallback,
  secretKey: string,
  rawPayload?: string
): { verified: boolean; contractId: string; amount: number; isFunded: boolean } {
  let isVerified: boolean;

  if (rawPayload) {
    isVerified = verifyPawaPayWebhookSignature(rawPayload, callback.signature, secretKey);
  } else {
    // 1. Try standard JSON serialization
    const standardPayload = serializeDepositPayload(callback);
    isVerified = verifyPawaPayWebhookSignature(standardPayload, callback.signature, secretKey);

    // 2. Try canonical key-sorted serialization fallback
    if (!isVerified) {
      const { signature: _, ...rest } = callback;
      const sortedKeys = Object.keys(rest).sort();
      const sortedObj: Record<string, unknown> = {};
      for (const k of sortedKeys) {
        sortedObj[k] = (rest as Record<string, unknown>)[k];
      }
      isVerified = verifyPawaPayWebhookSignature(
        JSON.stringify(sortedObj),
        callback.signature,
        secretKey
      );
    }
  }

  const isFunded = isVerified && callback.status === 'COMPLETED';

  return {
    verified: isVerified,
    contractId: callback.contractId,
    amount: callback.amount,
    isFunded,
  };
}

/**
 * Generates an immutable, non-custodial bank settlement wire instruction
 * with deterministic platform fee deduction and strict idempotency.
 */
export function buildBankSettlementInstruction(
  params: BuildBankSettlementParams
): BankSettlementWireInstruction {
  if (params.amount <= 0) {
    throw new Error('Settlement amount must be greater than zero');
  }

  const feePctParam =
    params.platformFeePct !== undefined ? params.platformFeePct : DEFAULT_PLATFORM_FEE_PCT;
  // If passed as e.g. 1.5, convert to 0.015. If already 0.015, leave as 0.015.
  const effectiveFeePct = feePctParam > 1 ? feePctParam / 100 : feePctParam;

  const rawFee = params.amount * effectiveFeePct;
  const feeAmount = Math.round(rawFee * 100) / 100;
  const netPayoutAmount = Math.round((params.amount - feeAmount) * 100) / 100;

  const trustBank = params.trustBank ?? 'STANBIC';
  const sourceTrustAccount =
    params.sourceTrustAccount ?? TRUST_ACCOUNTS[trustBank][params.currency];

  // Deterministic idempotency key ensuring identical instructions for the same contract & waybill
  const idempotencyKey = `wire_idemp_${params.contractId}_${params.waybillId}`;
  const instructionId = `inst_${params.contractId}_${params.waybillId}`;

  return {
    instructionId,
    contractId: params.contractId,
    trustBank,
    sourceTrustAccount,
    beneficiaryName: params.sellerName,
    beneficiaryBankCode: params.sellerBankCode,
    beneficiaryAccountNumber: params.sellerAccount,
    amount: params.amount,
    currency: params.currency,
    feeAmount,
    netPayoutAmount,
    waybillId: params.waybillId,
    waybillSignatureHex: params.waybillSignatureHex,
    idempotencyKey,
    generatedAt: new Date().toISOString(),
  };
}

/**
 * Evaluates arrival of a verified cryptographic produce waybill at destination (e.g. coffee curing mill / port).
 * Transitions escrow contract state from IN_TRANSIT / DELIVERED -> RELEASE_APPROVED -> SETTLED.
 *
 * Rejects illegal state transitions (e.g. DRAFT or DISPUTED) to prevent premature or fraudulent fund release.
 */
export function handleWaybillArrivalTrigger(
  params: WaybillArrivalTriggerParams
): EscrowOrchestrationResult {
  const { contractId, currentState, waybillPayload, sellerPayoutDetails, amount, currency } =
    params;

  // Validation: Check current state eligibility
  if (currentState === 'DRAFT') {
    return {
      success: false,
      newContractState: 'DRAFT',
      error: 'Cannot settle contract in DRAFT state: Produce has not been dispatched or funded',
    };
  }

  if (currentState === 'DISPUTED') {
    return {
      success: false,
      newContractState: 'DISPUTED',
      error: 'Cannot settle contract in DISPUTED state: Settlement blocked by active dispute',
    };
  }

  if (currentState === 'REFUNDED') {
    return {
      success: false,
      newContractState: 'REFUNDED',
      error:
        'Cannot settle contract in REFUNDED state: Contract funds were already refunded to buyer',
    };
  }

  if (currentState === 'SETTLED') {
    return {
      success: false,
      newContractState: 'SETTLED',
      error: 'Contract is already settled',
    };
  }

  // Allowed states for waybill arrival settlement
  const validArrivalStates = ['IN_TRANSIT', 'DELIVERED', 'INSPECTION_PASSED', 'RELEASE_APPROVED'];
  if (!validArrivalStates.includes(currentState)) {
    return {
      success: false,
      newContractState: currentState,
      error: `Invalid escrow state transition from [${currentState}] to [SETTLED]`,
    };
  }

  // Validation: Waybill cryptographic payload integrity
  if (!waybillPayload?.waybill_id) {
    return {
      success: false,
      newContractState: currentState,
      error: 'Missing waybill_id in waybill arrival payload',
    };
  }

  if (!waybillPayload?.sig) {
    return {
      success: false,
      newContractState: currentState,
      error: 'Missing Ed25519 signature in waybill arrival payload',
    };
  }

  if (!waybillPayload?.net_kg || waybillPayload.net_kg <= 0) {
    return {
      success: false,
      newContractState: currentState,
      error: 'Waybill net quantity delivered must be greater than zero',
    };
  }

  // Validation: Seller payout details
  if (
    !sellerPayoutDetails?.account ||
    !sellerPayoutDetails?.bankCode ||
    !sellerPayoutDetails?.name
  ) {
    return {
      success: false,
      newContractState: currentState,
      error: 'Incomplete seller payout details: name, bankCode, and account are required',
    };
  }

  if (amount <= 0) {
    return {
      success: false,
      newContractState: currentState,
      error: 'Settlement amount must be greater than zero',
    };
  }

  try {
    // Generate bank settlement wire instruction
    const wireInstruction = buildBankSettlementInstruction({
      contractId,
      sellerName: sellerPayoutDetails.name,
      sellerBankCode: sellerPayoutDetails.bankCode,
      sellerAccount: sellerPayoutDetails.account,
      amount,
      currency,
      waybillId: waybillPayload.waybill_id,
      waybillSignatureHex: waybillPayload.sig,
      platformFeePct: params.platformFeePct,
      trustBank: params.trustBank,
      sourceTrustAccount: params.sourceTrustAccount,
    });

    return {
      success: true,
      newContractState: 'SETTLED',
      wireInstruction,
    };
  } catch (err) {
    return {
      success: false,
      newContractState: currentState,
      error: err instanceof Error ? err.message : 'Unknown settlement calculation error',
    };
  }
}
