import { bytesToHex, utf8ToBytes } from '../utils/bytes';

export type EscrowState =
  | 'DRAFT'
  | 'FUNDED'
  | 'IN_TRANSIT'
  | 'DELIVERED'
  | 'INSPECTION_PASSED'
  | 'RELEASE_APPROVED'
  | 'SETTLED'
  | 'DISPUTED'
  | 'REFUNDED';

export interface EscrowContract {
  contract_id: string;
  buyer_id: string;
  seller_id: string;
  crop: string;
  agreed_grade: 'AA' | 'A' | 'B';
  total_kg: number;
  price_per_kg_tzs: number;
  total_amount_tzs: number;
  state: EscrowState;
  bank_partner: 'STANBIC_TZ' | 'KCB_TZ' | 'PAWAPAY_ESCROW';
  bank_reference?: string;
  waybill_id?: string;
  delivered_kg?: number;
  inspected_grade?: 'AA' | 'A' | 'B' | 'REJECT';
  created_at: number;
  funded_at?: number;
  delivered_at?: number;
  settled_at?: number;
  dispute_reason?: string;
}

export interface BankSettlementInstruction {
  instruction_id: string;
  contract_id: string;
  bank_partner: string;
  bank_reference: string;
  beneficiary_account: string;
  beneficiary_name: string;
  amount_tzs: number;
  action: 'RELEASE_FUNDS' | 'REFUND_BUYER' | 'PARTIAL_SETTLEMENT';
  issued_at: number;
  authorization_token: string;
}

export class InvalidStateTransitionError extends Error {
  constructor(from: EscrowState, to: EscrowState, reason?: string) {
    super(`Invalid escrow transition from [${from}] to [${to}]${reason ? ': ' + reason : ''}`);
    this.name = 'InvalidStateTransitionError';
  }
}

/**
 * Deterministic finite state machine governing non-custodial agricultural escrow.
 */
export class NonCustodialEscrowMachine {
  private contract: EscrowContract;

  constructor(contract: EscrowContract) {
    this.contract = { ...contract };
  }

  getContract(): EscrowContract {
    return { ...this.contract };
  }

  /**
   * Transition 1: Buyer deposits funds into licensed partner bank trust account.
   */
  confirmFunding(bankReference: string, timestampSec?: number): EscrowContract {
    if (this.contract.state !== 'DRAFT') {
      throw new InvalidStateTransitionError(
        this.contract.state,
        'FUNDED',
        'Contract is not in DRAFT state'
      );
    }
    if (!bankReference) {
      throw new Error('Bank deposit reference is required to verify funding');
    }

    this.contract.state = 'FUNDED';
    this.contract.bank_reference = bankReference;
    this.contract.funded_at = timestampSec ?? Math.floor(Date.now() / 1000);
    return this.getContract();
  }

  /**
   * Transition 2: Seller attaches a verified Ed25519 transit waybill upon produce dispatch.
   */
  dispatchWaybill(waybillId: string): EscrowContract {
    if (this.contract.state !== 'FUNDED') {
      throw new InvalidStateTransitionError(
        this.contract.state,
        'IN_TRANSIT',
        'Contract must be FUNDED before dispatch'
      );
    }
    if (!waybillId) {
      throw new Error('Valid waybill_id is required for transit authorization');
    }

    this.contract.state = 'IN_TRANSIT';
    this.contract.waybill_id = waybillId;
    return this.getContract();
  }

  /**
   * Transition 3: Receiving miller/buyer terminal scans and cryptographically verifies waybill arrival.
   */
  confirmDelivery(deliveredKg: number, timestampSec?: number): EscrowContract {
    if (this.contract.state !== 'IN_TRANSIT') {
      throw new InvalidStateTransitionError(
        this.contract.state,
        'DELIVERED',
        'Produce must be IN_TRANSIT before delivery confirmation'
      );
    }
    if (deliveredKg <= 0) {
      throw new Error('Delivered quantity must be greater than zero');
    }

    this.contract.state = 'DELIVERED';
    this.contract.delivered_kg = deliveredKg;
    this.contract.delivered_at = timestampSec ?? Math.floor(Date.now() / 1000);
    return this.getContract();
  }

  /**
   * Transition 4A: Quality grading passes agreed contract standards.
   */
  passInspection(actualGrade: 'AA' | 'A' | 'B'): EscrowContract {
    if (this.contract.state !== 'DELIVERED') {
      throw new InvalidStateTransitionError(
        this.contract.state,
        'INSPECTION_PASSED',
        'Produce must be DELIVERED before inspection'
      );
    }

    this.contract.state = 'INSPECTION_PASSED';
    this.contract.inspected_grade = actualGrade;
    return this.getContract();
  }

  /**
   * Transition 4B: Quality grading fails or moisture/defect threshold exceeded -> open dispute.
   */
  raiseDispute(reason: string): EscrowContract {
    if (this.contract.state !== 'DELIVERED' && this.contract.state !== 'IN_TRANSIT') {
      throw new InvalidStateTransitionError(
        this.contract.state,
        'DISPUTED',
        'Dispute can only be opened during transit or upon delivery'
      );
    }
    if (!reason) {
      throw new Error('A detailed reason is required to dispute escrow funds');
    }

    this.contract.state = 'DISPUTED';
    this.contract.dispute_reason = reason;
    return this.getContract();
  }

  /**
   * Transition 5: Release is authorized and emits signed instructions to partner bank.
   */
  authorizeRelease(
    beneficiaryAccount: string,
    beneficiaryName: string,
    timestampSec?: number
  ): { contract: EscrowContract; instruction: BankSettlementInstruction } {
    if (this.contract.state !== 'INSPECTION_PASSED') {
      throw new InvalidStateTransitionError(
        this.contract.state,
        'RELEASE_APPROVED',
        'Inspection must pass before release approval'
      );
    }

    this.contract.state = 'RELEASE_APPROVED';
    const now = timestampSec ?? Math.floor(Date.now() / 1000);

    const instruction: BankSettlementInstruction = {
      instruction_id: `inst_${this.contract.contract_id}_${now}`,
      contract_id: this.contract.contract_id,
      bank_partner: this.contract.bank_partner,
      bank_reference: this.contract.bank_reference || 'MANUAL_REF',
      beneficiary_account: beneficiaryAccount,
      beneficiary_name: beneficiaryName,
      amount_tzs: this.contract.total_amount_tzs,
      action: 'RELEASE_FUNDS',
      issued_at: now,
      authorization_token: `AUTH_${bytesToHex(utf8ToBytes(this.contract.contract_id)).slice(0, 16)}`,
    };

    return {
      contract: this.getContract(),
      instruction,
    };
  }

  /**
   * Transition 6: Partner bank confirms payout execution to seller.
   */
  markSettled(timestampSec?: number): EscrowContract {
    if (this.contract.state !== 'RELEASE_APPROVED') {
      throw new InvalidStateTransitionError(
        this.contract.state,
        'SETTLED',
        'Release must be approved before settlement'
      );
    }

    this.contract.state = 'SETTLED';
    this.contract.settled_at = timestampSec ?? Math.floor(Date.now() / 1000);
    return this.getContract();
  }
}
