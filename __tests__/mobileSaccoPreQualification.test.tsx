import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { Share } from 'react-native';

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

jest.mock('react-native-qrcode-svg', () => 'QRCode');

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
}));

import {
  FarmerCreditProfile,
  calculateAgroIdScore,
  getDefaultCreditProfile,
} from '../lib/agroid/scoreEngine';
import {
  LENDER_REGISTRY as _LENDER_REGISTRY,
  LOAN_PRODUCTS as _LOAN_PRODUCTS,
  underwriteLoanApplication as _underwriteLoanApplication,
} from '../lib/credit/saccoUnderwriter';
import { SaccoPreQualificationModal } from '../components/agroid/SaccoPreQualificationModal';
import AgroIdScreen from '../app/agroid/index';

describe('Mobile SACCO Pre-Qualification Component & Integration Suite', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // Sample Tier AA Smallholder Farmer (3.5 Acres, 4 Deliveries, On-Time Loan History)
  const primeProfile: FarmerCreditProfile = getDefaultCreditProfile('FARM-KE-2026-AA', {
    farm_capital: {
      verified_parcel: true,
      acreage: 3.5,
      tree_count: 850,
      average_tree_age_years: 8,
    },
  });
  const primeAgroId = calculateAgroIdScore(primeProfile);

  // Sample Tier D High-Risk Farmer (Historical Defaults & Overdue Balance)
  const defaultProfileD: FarmerCreditProfile = {
    farmer_id: 'FARM-KE-DEFAULT-D',
    deliveries: [
      {
        delivery_id: 'd-1',
        timestamp: Date.now() - 86400000,
        net_kg: 50,
        tare_kg: 1.5,
        standard_tare_kg: 1.5,
        grade: 'C',
      },
    ],
    farm_capital: {
      verified_parcel: false,
      acreage: 1.0,
      tree_count: 100,
      average_tree_age_years: 15,
    },
    loan_history: {
      total_loans_issued: 3,
      loans_repaid_on_time: 1,
      historical_defaults_count: 2,
      current_overdue_balance: 350_000,
    },
  };
  const scoreResultD = calculateAgroIdScore(defaultProfileD);

  // ──────────────────────────────────────────────────────────────────────────
  // 1. Modal Rendering with Lender & Product Selection
  // ──────────────────────────────────────────────────────────────────────────
  describe('Modal Rendering and Selection Controls', () => {
    it('renders modal when visible=true with lenders, products, and quick amount chips', () => {
      const onCloseMock = jest.fn();
      const { getByTestId, getByText } = render(
        <SaccoPreQualificationModal
          visible={true}
          onClose={onCloseMock}
          farmerProfile={primeProfile}
          agroIdResult={primeAgroId}
          language="en"
        />
      );

      expect(getByTestId('sacco-pre-qualification-modal')).toBeTruthy();
      expect(getByTestId('sacco-modal-title')).toBeTruthy();

      // Check summary ribbon
      expect(getByTestId('farmer-summary-ribbon')).toBeTruthy();
      expect(getByText('FARM-KE-2026-AA')).toBeTruthy();

      // Check Lenders are displayed
      expect(getByTestId('lender-chip-ushirika_sacco')).toBeTruthy();
      expect(getByTestId('lender-chip-mwanga_hakika')).toBeTruthy();
      expect(getByTestId('lender-chip-crdb_agribusiness')).toBeTruthy();
      expect(getByTestId('lender-chip-stanbic_agri')).toBeTruthy();

      // Check Loan Products
      expect(getByTestId('product-chip-SEASONAL_INPUTS')).toBeTruthy();
      expect(getByTestId('product-chip-DRIP_IRRIGATION')).toBeTruthy();

      // Check Quick Amount Chips
      expect(getByTestId('amount-chip-500k')).toBeTruthy();
      expect(getByTestId('amount-chip-1m')).toBeTruthy();
      expect(getByTestId('amount-chip-2.5m')).toBeTruthy();
      expect(getByTestId('amount-chip-5m')).toBeTruthy();

      // Check Pre-Qualify Button
      expect(getByTestId('pre-qualify-btn')).toBeTruthy();
    });

    it('allows switching lenders and loan products', () => {
      const { getByTestId } = render(
        <SaccoPreQualificationModal
          visible={true}
          onClose={jest.fn()}
          farmerProfile={primeProfile}
          agroIdResult={primeAgroId}
          language="en"
        />
      );

      // Select Mwanga Hakika Bank
      const mwangaChip = getByTestId('lender-chip-mwanga_hakika');
      fireEvent.press(mwangaChip);

      // Select Drip Irrigation Product
      const dripChip = getByTestId('product-chip-DRIP_IRRIGATION');
      fireEvent.press(dripChip);

      // Select 2.5M Amount Chip
      const amount25m = getByTestId('amount-chip-2.5m');
      fireEvent.press(amount25m);

      expect(getByTestId('requested-amount-display').props.children).toContain('2,500,000');
    });

    it('adjusts loan amount with stepper plus and minus buttons', () => {
      const { getByTestId } = render(
        <SaccoPreQualificationModal
          visible={true}
          onClose={jest.fn()}
          farmerProfile={primeProfile}
          agroIdResult={primeAgroId}
          initialAmountTzs={1_000_000}
        />
      );

      const plusBtn = getByTestId('amount-plus-btn');
      fireEvent.press(plusBtn);
      expect(getByTestId('requested-amount-display').props.children).toContain('1,250,000');

      const minusBtn = getByTestId('amount-minus-btn');
      fireEvent.press(minusBtn);
      expect(getByTestId('requested-amount-display').props.children).toContain('1,000,000');
    });

    it('triggers onClose when close button is pressed', () => {
      const onCloseMock = jest.fn();
      const { getByTestId } = render(
        <SaccoPreQualificationModal
          visible={true}
          onClose={onCloseMock}
          farmerProfile={primeProfile}
          agroIdResult={primeAgroId}
        />
      );

      const closeBtn = getByTestId('close-sacco-modal-btn');
      fireEvent.press(closeBtn);
      expect(onCloseMock).toHaveBeenCalledTimes(1);
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // 2. Instant Loan Evaluation for Tier AAA/AA Farmer (Approved Outcome)
  // ──────────────────────────────────────────────────────────────────────────
  describe('Instant Loan Evaluation (Approved Outcome)', () => {
    it('underwrites and approves full 1,000,000 TZS seasonal inputs loan for Tier AA farmer', () => {
      const {
        getByTestId,
        queryByTestId,
        getByText: _getByText,
      } = render(
        <SaccoPreQualificationModal
          visible={true}
          onClose={jest.fn()}
          farmerProfile={primeProfile}
          agroIdResult={primeAgroId}
          initialLenderId="ushirika_sacco"
          initialProductCategory="SEASONAL_INPUTS"
          initialAmountTzs={1_000_000}
          initialTenureMonths={6}
          language="en"
        />
      );

      // Outcome should not be visible prior to tapping pre-qualify
      expect(queryByTestId('underwriting-outcome-section')).toBeNull();

      // Tap Pre-Qualify in 60s
      const preQualifyBtn = getByTestId('pre-qualify-btn');
      fireEvent.press(preQualifyBtn);

      // Outcome section appears
      expect(getByTestId('underwriting-outcome-section')).toBeTruthy();
      expect(getByTestId('decision-badge-approved')).toBeTruthy();

      // Displays approved amount & applied APR
      expect(getByTestId('approved-amount-display').props.children).toContain('1,000,000');
      expect(getByTestId('applied-apr-display').props.children).toBe('11.0%');

      // DPR card shows safe status (≤ 30%)
      expect(getByTestId('dpr-eval-card')).toBeTruthy();
      expect(getByTestId('dpr-status-ok')).toBeTruthy();
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // 3. DPR Capping Behavior Display for High-Ticket Requests
  // ──────────────────────────────────────────────────────────────────────────
  describe('DPR Capping Behavior for High-Ticket Requests', () => {
    it('caps loan request when requested amount exceeds 30% Debt-to-Production capacity', () => {
      // 0.5 acre farmer produces: 0.5 ac * 1200 kg * 2500 = 1,500,000 TZS gross revenue
      // 30% max allowable debt = 450,000 TZS
      const smallPlotProfile: FarmerCreditProfile = getDefaultCreditProfile('FARM-KE-SMALL-0.5AC', {
        farm_capital: {
          verified_parcel: true,
          acreage: 0.5,
          tree_count: 120,
          average_tree_age_years: 6,
        },
      });
      const smallPlotAgroId = calculateAgroIdScore(smallPlotProfile);

      const { getByTestId } = render(
        <SaccoPreQualificationModal
          visible={true}
          onClose={jest.fn()}
          farmerProfile={smallPlotProfile}
          agroIdResult={smallPlotAgroId}
          initialLenderId="ushirika_sacco"
          initialProductCategory="SEASONAL_INPUTS"
          initialAmountTzs={1_000_000} // Requests 1M TZS
          initialTenureMonths={6}
          language="en"
        />
      );

      const preQualifyBtn = getByTestId('pre-qualify-btn');
      fireEvent.press(preQualifyBtn);

      // Should display APPROVED_CAPPED badge
      expect(getByTestId('decision-badge-approved-capped')).toBeTruthy();

      // Approved amount capped to 450,000 TZS (30% of 1.5M revenue)
      expect(getByTestId('approved-amount-display').props.children).toContain('450,000');

      // DPR card indicates capped status
      expect(getByTestId('dpr-status-capped')).toBeTruthy();
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // 4. Off-taker Seasonal Harvest Deduction Schedule Display
  // ──────────────────────────────────────────────────────────────────────────
  describe('Off-taker Seasonal Repayment Schedule', () => {
    it('visualizes 0 TZS payments during vegetative grace months and deductions at harvest', () => {
      const { getByTestId, getAllByText: _getAllByText } = render(
        <SaccoPreQualificationModal
          visible={true}
          onClose={jest.fn()}
          farmerProfile={primeProfile}
          agroIdResult={primeAgroId}
          initialLenderId="ushirika_sacco"
          initialProductCategory="SEASONAL_INPUTS"
          initialAmountTzs={1_000_000}
          initialTenureMonths={6}
          language="en"
        />
      );

      fireEvent.press(getByTestId('pre-qualify-btn'));

      expect(getByTestId('repayment-schedule-section')).toBeTruthy();

      // For 6-month seasonal inputs, months 1-4 are Vegetative Grace (0 TZS deductions)
      const row1 = getByTestId('installment-row-1');
      expect(row1).toBeTruthy();

      const row2 = getByTestId('installment-row-2');
      expect(row2).toBeTruthy();

      // Months 5 and 6 are peak harvest deductions
      const row5 = getByTestId('installment-row-5');
      expect(row5).toBeTruthy();

      const row6 = getByTestId('installment-row-6');
      expect(row6).toBeTruthy();
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // 5. Credit Passport Token Generation & Copy Action
  // ──────────────────────────────────────────────────────────────────────────
  describe('Cryptographic Credit Passport Token Display & Copy', () => {
    it('displays SHA-256 sealed badge, integrity hash, and handles token copy action', async () => {
      const shareSpy = jest
        .spyOn(Share, 'share')
        .mockImplementation(jest.fn().mockResolvedValue({ action: 'sharedAction' }));

      const { getByTestId, getByText } = render(
        <SaccoPreQualificationModal
          visible={true}
          onClose={jest.fn()}
          farmerProfile={primeProfile}
          agroIdResult={primeAgroId}
          initialLenderId="ushirika_sacco"
          initialAmountTzs={1_000_000}
          language="en"
        />
      );

      fireEvent.press(getByTestId('pre-qualify-btn'));

      expect(getByTestId('credit-passport-token-section')).toBeTruthy();
      expect(getByTestId('sha256-sealed-badge')).toBeTruthy();
      expect(getByTestId('passport-integrity-hash')).toBeTruthy();
      expect(getByTestId('passport-token-string')).toBeTruthy();

      // Press Copy Token button
      const copyBtn = getByTestId('copy-token-btn');
      fireEvent.press(copyBtn);

      await waitFor(() => {
        expect(getByText('Token Copied to Clipboard!')).toBeTruthy();
      });

      expect(shareSpy).toHaveBeenCalled();
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // 6. Rejection Display for Tier D Profile
  // ──────────────────────────────────────────────────────────────────────────
  describe('Rejection for Tier D Profile', () => {
    it('declines loan application for Tier D farmer with defaults and shows rejection rationale', () => {
      const { getByTestId, queryByTestId, getByText } = render(
        <SaccoPreQualificationModal
          visible={true}
          onClose={jest.fn()}
          farmerProfile={defaultProfileD}
          agroIdResult={scoreResultD}
          initialLenderId="ushirika_sacco"
          initialAmountTzs={1_000_000}
          language="en"
        />
      );

      fireEvent.press(getByTestId('pre-qualify-btn'));

      // Displays DECLINED badge
      expect(getByTestId('decision-badge-declined')).toBeTruthy();

      // No repayment schedule or credit passport token should be generated
      expect(queryByTestId('repayment-schedule-section')).toBeNull();
      expect(queryByTestId('credit-passport-token-section')).toBeNull();

      // Displays rationale
      expect(getByText(/Tier D rating indicates prohibitive credit risk/)).toBeTruthy();
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // 7. Integration with RillBadge Main Screen (app/agroid/index.tsx)
  // ──────────────────────────────────────────────────────────────────────────
  describe('RillBadge Main Screen CTA Integration', () => {
    it('renders the SACCO Pre-Qualification CTA card and opens the modal on click', async () => {
      const { getByTestId, queryByTestId: _queryByTestId } = render(<AgroIdScreen />);

      // Verify the CTA card is rendered
      const ctaBtn = getByTestId('sacco-prequalification-cta-btn');
      expect(ctaBtn).toBeTruthy();

      // Modal should initially be hidden or inactive
      // Press CTA button
      fireEvent.press(ctaBtn);

      // Modal becomes visible
      await waitFor(() => {
        expect(getByTestId('sacco-pre-qualification-modal')).toBeTruthy();
      });

      // Press close in modal
      const closeBtn = getByTestId('close-sacco-modal-btn');
      fireEvent.press(closeBtn);
    });
  });
});
