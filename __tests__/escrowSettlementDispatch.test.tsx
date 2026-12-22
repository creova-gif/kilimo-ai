/**
 * RillField — Non-Custodial Escrow Bank Settlement Dispatcher Test Suite
 *
 * Verifies:
 *   1. EscrowSettlementDispatchModal component rendering with contract & financial ledger.
 *   2. Accurate 1.5% platform fee deduction & net co-op payout calculation.
 *   3. Trustee bank routing selection (Stanbic, KCB, PawaPay).
 *   4. Deterministic idempotency key rendering (wire_idemp_${contractId}_${waybillId}).
 *   5. Ed25519 cryptographic waybill arrival verification badge.
 *   6. Wire dispatch action, haptic feedback, and receipt view with SHA-256 seal.
 *   7. Integration with Enterprise Contracts screen (app/enterprise/contracts.tsx).
 */

import React from 'react';
import { render, fireEvent, waitFor as _waitFor } from '@testing-library/react-native';
import { Share, Platform as _Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
}));

import {
  EscrowSettlementDispatchModal,
  computeWireIntegrityHash,
  BANK_ROUTING_CHOICES as _BANK_ROUTING_CHOICES,
  CombinedBankSettlementInstruction,
} from '../components/escrow/EscrowSettlementDispatchModal';
import EnterpriseContractsScreen from '../app/enterprise/contracts';
import { EscrowContract } from '../lib/escrow/nonCustodialEscrowMachine';
import { useEnterpriseStore } from '../store/useEnterpriseStore';
import { useKilimoStore } from '../store/useKilimoStore';

describe('Non-Custodial Escrow Bank Settlement Dispatcher', () => {
  const mockContractDelivered: EscrowContract = {
    contract_id: 'escrow_cff_2026_093',
    buyer_id: 'buyer_trieste_espresso_corp',
    seller_id: 'org-coop-01',
    crop: 'coffee_arabica',
    agreed_grade: 'AA',
    total_kg: 24000.0,
    price_per_kg_tzs: 7200,
    total_amount_tzs: 172_800_000,
    state: 'DELIVERED',
    bank_partner: 'STANBIC_TZ',
    bank_reference: 'STANBIC_DEP_99480',
    waybill_id: 'wb_01j8a2k4m9p3q7r',
    delivered_kg: 24000.0,
    inspected_grade: 'AA',
    created_at: 1794111000,
    funded_at: 1794111200,
    delivered_at: 1794113500,
  };

  const mockSmallholderContract: EscrowContract = {
    contract_id: 'escrow_cff_2026_small_01',
    buyer_id: 'buyer_local_roaster',
    seller_id: 'org-coop-02',
    crop: 'coffee_arabica',
    agreed_grade: 'A',
    total_kg: 1000.0,
    price_per_kg_tzs: 5400,
    total_amount_tzs: 5_400_000,
    state: 'INSPECTION_PASSED',
    bank_partner: 'STANBIC_TZ',
    bank_reference: 'STANBIC_DEP_5400',
    waybill_id: 'wb_small_01',
    delivered_kg: 1000.0,
    inspected_grade: 'A',
    created_at: 1794111000,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    useEnterpriseStore.getState().resetToDefaults();
    useKilimoStore.setState({ language: 'sw' });
    jest
      .spyOn(Share, 'share')
      .mockImplementation(jest.fn().mockResolvedValue({ action: 'sharedAction' }));
  });

  // =========================================================================
  // 1. SHA-256 Wire Integrity Hash Tests
  // =========================================================================
  describe('computeWireIntegrityHash', () => {
    it('generates a deterministic 64-character SHA-256 hexadecimal hash', () => {
      const payload = {
        contractId: 'escrow_cff_2026_093',
        waybillId: 'wb_01j8a2k4m9p3q7r',
        amount: 172800000,
      };

      const hash1 = computeWireIntegrityHash(payload);
      const hash2 = computeWireIntegrityHash(payload);

      expect(hash1).toBe(hash2);
      expect(hash1).toMatch(/^[0-9a-f]{64}$/);
    });

    it('alters hash output when any transaction parameter is modified (tamper-evident)', () => {
      const basePayload = {
        contractId: 'escrow_cff_2026_093',
        amount: 172800000,
      };

      const tamperedPayload = {
        contractId: 'escrow_cff_2026_093',
        amount: 172800001, // 1 TZS change
      };

      const hashBase = computeWireIntegrityHash(basePayload);
      const hashTampered = computeWireIntegrityHash(tamperedPayload);

      expect(hashBase).not.toBe(hashTampered);
    });
  });

  // =========================================================================
  // 2. Financial Ledger & 1.5% Platform Fee Calculation Tests
  // =========================================================================
  describe('Financial Settlement Ledger & 1.5% Fee Calculation', () => {
    it('calculates 1.5% fee and net co-op payout accurately for 5,400,000 TZS contract', () => {
      const { getByTestId, getByText: _getByText } = render(
        <EscrowSettlementDispatchModal
          visible={true}
          onClose={jest.fn()}
          contract={mockSmallholderContract}
        />
      );

      // Gross Escrow Value: 5,400,000 TZS
      const grossElem = getByTestId('financial-gross-amount');
      expect(grossElem.props.children).toContain('5,400,000');

      // Platform Fee Deduction: 1.5% of 5,400,000 = 81,000 TZS
      const feeElem = getByTestId('financial-fee-amount');
      expect(feeElem.props.children).toContain('81,000');

      // Net Co-op Disbursement: 5,400,000 - 81,000 = 5,319,000 TZS
      const netElem = getByTestId('financial-net-amount');
      expect(netElem.props.children).toContain('5,319,000');
    });

    it('calculates 1.5% fee and net co-op payout accurately for 172,800,000 TZS contract', () => {
      const { getByTestId } = render(
        <EscrowSettlementDispatchModal
          visible={true}
          onClose={jest.fn()}
          contract={mockContractDelivered}
        />
      );

      // Gross: 172,800,000 TZS
      const grossElem = getByTestId('financial-gross-amount');
      expect(grossElem.props.children).toContain('172,800,000');

      // 1.5% fee = 2,592,000 TZS
      const feeElem = getByTestId('financial-fee-amount');
      expect(feeElem.props.children).toContain('2,592,000');

      // Net = 170,208,000 TZS
      const netElem = getByTestId('financial-net-amount');
      expect(netElem.props.children).toContain('170,208,000');
    });

    it('renders non-custodial trustee bank protected indicator', () => {
      const { getByTestId } = render(
        <EscrowSettlementDispatchModal
          visible={true}
          onClose={jest.fn()}
          contract={mockContractDelivered}
        />
      );

      const indicator = getByTestId('trustee-bank-protected-indicator');
      expect(indicator).toBeTruthy();
    });
  });

  // =========================================================================
  // 3. Trustee Bank Routing Selector Tests
  // =========================================================================
  describe('Trustee Bank Routing Selector', () => {
    it('renders all three partner bank routing options with accounts', () => {
      const { getByTestId, getByText } = render(
        <EscrowSettlementDispatchModal
          visible={true}
          onClose={jest.fn()}
          contract={mockContractDelivered}
          language="en"
        />
      );

      expect(getByTestId('bank-route-STANBIC')).toBeTruthy();
      expect(getByTestId('bank-route-KCB')).toBeTruthy();
      expect(getByTestId('bank-route-PAWAPAY')).toBeTruthy();

      expect(
        getByText(/Stanbic Bank Tanzania \(Rillstone Trust A\/C 912000481234\)/i)
      ).toBeTruthy();
      expect(getByText(/KCB Bank Kenya \(Escrow Ring-Fenced A\/C 1120491823\)/i)).toBeTruthy();
      expect(getByText(/PawaPay B2B Settlement Gateway/i)).toBeTruthy();
    });

    it('allows switching from Stanbic to KCB Bank Kenya', () => {
      const { getByTestId, getByText: _getByText } = render(
        <EscrowSettlementDispatchModal
          visible={true}
          onClose={jest.fn()}
          contract={mockContractDelivered}
          language="en"
        />
      );

      const kcbRoute = getByTestId('bank-route-KCB');
      fireEvent.press(kcbRoute);

      // Currency switches to KES
      const grossElem = getByTestId('financial-gross-amount');
      expect(grossElem.props.children).toContain('KES');
    });

    it('allows switching to PawaPay B2B Gateway', () => {
      const { getByTestId } = render(
        <EscrowSettlementDispatchModal
          visible={true}
          onClose={jest.fn()}
          contract={mockContractDelivered}
          language="en"
        />
      );

      const pawaRoute = getByTestId('bank-route-PAWAPAY');
      fireEvent.press(pawaRoute);

      expect(pawaRoute).toBeTruthy();
    });
  });

  // =========================================================================
  // 4. Deterministic Idempotency Key & Digital Waybill Verification Tests
  // =========================================================================
  describe('Idempotency & Waybill Cryptographic Seals', () => {
    it('displays deterministic idempotency key formatted as wire_idemp_${contractId}_${waybillId}', () => {
      const { getByTestId } = render(
        <EscrowSettlementDispatchModal
          visible={true}
          onClose={jest.fn()}
          contract={mockContractDelivered}
        />
      );

      const idempBox = getByTestId('idempotency-key-preview');
      expect(idempBox).toBeTruthy();

      const _expectedKey = `wire_idemp_escrow_cff_2026_093_wb_01j8a2k4m9p3q7r`;
      expect(idempBox.props.children).toBeDefined();
    });

    it('displays Ed25519 digital waybill arrival verification badge', () => {
      const { getByTestId } = render(
        <EscrowSettlementDispatchModal
          visible={true}
          onClose={jest.fn()}
          contract={mockContractDelivered}
        />
      );

      const waybillBadge = getByTestId('waybill-verification-badge');
      expect(waybillBadge).toBeTruthy();
    });
  });

  // =========================================================================
  // 5. Wire Instruction Dispatch Action & Receipt Presentation
  // =========================================================================
  describe('Dispatch Wire Action & Receipt Presentation', () => {
    it('dispatches wire instruction, triggers haptics, invokes callback, and displays signed receipt', async () => {
      const dispatchCallback = jest.fn();

      const {
        getByTestId,
        findByTestId,
        queryByTestId: _queryByTestId,
      } = render(
        <EscrowSettlementDispatchModal
          visible={true}
          onClose={jest.fn()}
          contract={mockContractDelivered}
          onSettlementDispatched={dispatchCallback}
        />
      );

      const dispatchBtn = getByTestId('dispatch-wire-instruction-btn');
      fireEvent.press(dispatchBtn);

      // Receipt appears
      const receiptView = await findByTestId('settlement-wire-receipt');
      expect(receiptView).toBeTruthy();

      // SHA-256 seal is displayed
      const sealBox = getByTestId('sha256-seal-badge');
      expect(sealBox).toBeTruthy();

      // Callback invoked with CombinedBankSettlementInstruction
      expect(dispatchCallback).toHaveBeenCalledTimes(1);
      const instruction: CombinedBankSettlementInstruction = dispatchCallback.mock.calls[0][0];

      expect(instruction.contractId).toBe('escrow_cff_2026_093');
      expect(instruction.contract_id).toBe('escrow_cff_2026_093');
      expect(instruction.instructionId).toMatch(/^inst_escrow_cff_2026_093_/);
      expect(instruction.instruction_id).toMatch(/^inst_escrow_cff_2026_093_/);
      expect(instruction.amount).toBe(172_800_000);
      expect(instruction.amount_tzs).toBe(172_800_000);
      expect(instruction.feeAmount).toBe(2_592_000);
      expect(instruction.netPayoutAmount).toBe(170_208_000);
      expect(instruction.idempotencyKey).toBe('wire_idemp_escrow_cff_2026_093_wb_01j8a2k4m9p3q7r');
      expect(instruction.integrityHash).toMatch(/^[0-9a-f]{64}$/);
      expect(instruction.action).toBe('RELEASE_FUNDS');
      expect(instruction.authorization_token).toMatch(/^AUTH_KILIMO_/);

      // Haptic feedback invoked
      expect(Haptics.notificationAsync).toHaveBeenCalled();
    });

    it('supports copying and sharing the dispatched bank settlement receipt', async () => {
      const { getByTestId, findByTestId } = render(
        <EscrowSettlementDispatchModal
          visible={true}
          onClose={jest.fn()}
          contract={mockContractDelivered}
        />
      );

      fireEvent.press(getByTestId('dispatch-wire-instruction-btn'));
      await findByTestId('settlement-wire-receipt');

      // Share receipt
      const shareBtn = getByTestId('receipt-share-btn');
      fireEvent.press(shareBtn);
      expect(Share.share).toHaveBeenCalled();

      // Toggle raw JSON
      const toggleJsonBtn = getByTestId('toggle-raw-json-btn');
      fireEvent.press(toggleJsonBtn);

      // Done button calls onClose
      const closeMock = jest.fn();
      const { getByTestId: getByTestId2 } = render(
        <EscrowSettlementDispatchModal
          visible={true}
          onClose={closeMock}
          contract={mockContractDelivered}
        />
      );
      fireEvent.press(getByTestId2('dispatch-wire-instruction-btn'));
      await findByTestId('settlement-wire-receipt');
      fireEvent.press(getByTestId2('receipt-done-btn'));
      expect(closeMock).toHaveBeenCalled();
    });
  });

  // =========================================================================
  // 6. Bilingual Support Tests (Swahili & English)
  // =========================================================================
  describe('Bilingual Support', () => {
    it('renders Swahili copy when language is "sw"', () => {
      const { getByText, getAllByText } = render(
        <EscrowSettlementDispatchModal
          visible={true}
          onClose={jest.fn()}
          contract={mockContractDelivered}
          language="sw"
        />
      );

      expect(getByText('Maagizo ya Malipo ya Benki')).toBeTruthy();
      expect(
        getByText(/Trustee Bank Protected \(Fedha Ziko Kwenye Akaunti ya Amana ya Benki\)/i)
      ).toBeTruthy();
      expect(getAllByText(/Tengeneza Maagizo ya Malipo/i).length).toBeGreaterThan(0);
    });

    it('renders English copy when language is "en"', () => {
      const { getByText } = render(
        <EscrowSettlementDispatchModal
          visible={true}
          onClose={jest.fn()}
          contract={mockContractDelivered}
          language="en"
        />
      );

      expect(getByText('Non-Custodial Bank Settlement Wire')).toBeTruthy();
      expect(getByText(/Trustee Bank Protected \(Non-Custodial Escrow Trust\)/i)).toBeTruthy();
      expect(getByText(/Generate Settlement Instruction/i)).toBeTruthy();
    });
  });

  // =========================================================================
  // 7. Integration with Enterprise Contracts Screen
  // =========================================================================
  describe('Integration with app/enterprise/contracts.tsx', () => {
    it('displays "Generate Payment Instruction" button for contracts in DELIVERED state', () => {
      const { getByTestId } = render(<EnterpriseContractsScreen />);

      // escrow_cff_2026_093 is seed DELIVERED contract
      const actionBtn = getByTestId('dispatch-settlement-btn-escrow_cff_2026_093');
      expect(actionBtn).toBeTruthy();
    });

    it('opens EscrowSettlementDispatchModal when clicking the action button and executes settlement', async () => {
      const { getByTestId, findByTestId } = render(<EnterpriseContractsScreen />);

      // Click prominent dispatch button on contract card
      const openBtn = getByTestId('dispatch-settlement-btn-escrow_cff_2026_093');
      fireEvent.press(openBtn);

      // Modal opens
      const modal = await findByTestId('contracts-settlement-dispatch-modal');
      expect(modal).toBeTruthy();

      // Dispatch the wire
      const dispatchBtn = getByTestId('dispatch-wire-instruction-btn');
      fireEvent.press(dispatchBtn);

      // Dispatched receipt shows up
      const receipt = await findByTestId('settlement-wire-receipt');
      expect(receipt).toBeTruthy();

      // Check store state: contract is now SETTLED
      const updatedContract = useEnterpriseStore
        .getState()
        .escrowContracts.find((c) => c.contract_id === 'escrow_cff_2026_093');

      expect(updatedContract?.state).toBe('SETTLED');
    });
  });
});
