import {
  NonCustodialEscrowMachine,
  EscrowContract,
  InvalidStateTransitionError,
} from '../lib/escrow/nonCustodialEscrowMachine';

describe('Non-Custodial Escrow Finite State Machine', () => {
  const initialDraftContract: EscrowContract = {
    contract_id: 'escrow_cff_2026_091',
    buyer_id: 'buyer_antwerp_coffee_importers',
    seller_id: 'coop_kilimanjaro_central',
    crop: 'coffee_arabica',
    agreed_grade: 'AA',
    total_kg: 19200.0,
    price_per_kg_tzs: 7500,
    total_amount_tzs: 144_000_000, // 144M TZS
    state: 'DRAFT',
    bank_partner: 'STANBIC_TZ',
    created_at: 1794110000,
  };

  it('orchestrates complete happy path from DRAFT to SETTLED with bank instruction generation', () => {
    const machine = new NonCustodialEscrowMachine(initialDraftContract);

    // 1. Confirm funding
    const funded = machine.confirmFunding('STANBIC_DEP_99214', 1794110100);
    expect(funded.state).toBe('FUNDED');
    expect(funded.bank_reference).toBe('STANBIC_DEP_99214');

    // 2. Dispatch Waybill
    const inTransit = machine.dispatchWaybill('wb_01j7x2k9m4p8q1v');
    expect(inTransit.state).toBe('IN_TRANSIT');
    expect(inTransit.waybill_id).toBe('wb_01j7x2k9m4p8q1v');

    // 3. Confirm Delivery
    const delivered = machine.confirmDelivery(19200.0, 1794110500);
    expect(delivered.state).toBe('DELIVERED');
    expect(delivered.delivered_kg).toBe(19200.0);

    // 4. Pass Quality Inspection
    const inspected = machine.passInspection('AA');
    expect(inspected.state).toBe('INSPECTION_PASSED');
    expect(inspected.inspected_grade).toBe('AA');

    // 5. Authorize Release and generate Bank Instruction
    const { contract: approved, instruction } = machine.authorizeRelease(
      '014098231001',
      'Kilimanjaro Central Coffee Cooperative Society',
      1794110800
    );
    expect(approved.state).toBe('RELEASE_APPROVED');
    expect(instruction.amount_tzs).toBe(144_000_000);
    expect(instruction.action).toBe('RELEASE_FUNDS');
    expect(instruction.beneficiary_account).toBe('014098231001');

    // 6. Bank confirms settlement
    const settled = machine.markSettled(1794110900);
    expect(settled.state).toBe('SETTLED');
    expect(settled.settled_at).toBe(1794110900);
  });

  it('rejects illegal state transitions with InvalidStateTransitionError', () => {
    const machine = new NonCustodialEscrowMachine(initialDraftContract);

    // Cannot dispatch before funding
    expect(() => machine.dispatchWaybill('wb_test')).toThrow(InvalidStateTransitionError);
    expect(() => machine.dispatchWaybill('wb_test')).toThrow(/must be FUNDED before dispatch/);

    // Cannot mark settled directly from DRAFT
    expect(() => machine.markSettled()).toThrow(InvalidStateTransitionError);
  });

  it('handles delivery disputes when quality grading fails', () => {
    const machine = new NonCustodialEscrowMachine({
      ...initialDraftContract,
      state: 'DELIVERED',
      bank_reference: 'STANBIC_DEP_99214',
      waybill_id: 'wb_01j7x2k9m4p8q1v',
    });

    const disputed = machine.raiseDispute(
      'Moisture content 15.2% exceeds maximum 12.5% export limit'
    );
    expect(disputed.state).toBe('DISPUTED');
    expect(disputed.dispute_reason).toContain('Moisture content 15.2%');

    // Cannot authorize release while in dispute
    expect(() => machine.authorizeRelease('acc_1', 'name_1')).toThrow(InvalidStateTransitionError);
  });
});
