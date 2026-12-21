/**
 * RillField — Cooperative Reconciliation UI & Review Screen Unit Test Suite
 *
 * Verifies:
 *   1. Rendering of KPI metric ribbon (match rate, total telco disbursed, float health status, alerts).
 *   2. Rendering of discrepancy items, amounts, variance badges, and status pills.
 *   3. Triggering quick resolution actions (Approve Adjustment, Flag for Audit, Retry Payout).
 *   4. Float health switching between "Adequate" (green) and "Critical Float < 50k KES" (red pulse).
 *   5. Empty state rendering when zero discrepancies are present.
 *   6. Statement ingestion upload trigger interaction.
 *   7. Integration with Enterprise Reconciliation Screen (app/enterprise/reconciliation.tsx).
 */

import React from 'react';
import { render, fireEvent, waitFor as _waitFor, act } from '@testing-library/react-native';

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
  ReconciliationReviewCard,
  ReconciliationReportMetrics,
  DiscrepancyItem,
} from '../components/finance/ReconciliationReviewCard';
import EnterpriseReconciliationScreen from '../app/enterprise/reconciliation';
import { useEnterpriseStore as _useEnterpriseStore } from '../store/useEnterpriseStore';
import { useKilimoStore } from '../store/useKilimoStore';

describe('Cooperative Reconciliation Review Card', () => {
  const mockReportAdequate: ReconciliationReportMetrics = {
    totalDisbursed: 1450200,
    totalIntake: 1451500,
    matchedCount: 197,
    discrepancyCount: 3,
    netVariance: -1300,
    floatStatus: 'ADEQUATE',
    floatBalance: 120000,
    currency: 'KES',
  };

  const mockReportCritical: ReconciliationReportMetrics = {
    totalDisbursed: 1450200,
    totalIntake: 1451500,
    matchedCount: 197,
    discrepancyCount: 3,
    netVariance: -1300,
    floatStatus: 'CRITICAL',
    floatBalance: 32000,
    currency: 'KES',
  };

  const mockDiscrepancies: DiscrepancyItem[] = [
    {
      id: 'disc_001',
      discrepancyId: 'disc_001',
      ticketNumber: 'TKT-8841',
      farmerName: 'Wanjiku Mwangi',
      expectedAmount: 5500,
      actualAmount: 4200,
      variance: -1300,
      discrepancyType: 'AMOUNT_MISMATCH',
      status: 'OPEN',
      telcoRef: 'MPESA-Q7J8104',
    },
    {
      id: 'disc_002',
      discrepancyId: 'disc_002',
      ticketNumber: 'TKT-8890',
      farmerName: 'Kamau Njoroge',
      expectedAmount: 11000,
      actualAmount: 22000,
      variance: 11000,
      discrepancyType: 'DUPLICATE_PAYOUT',
      status: 'OPEN',
      telcoRef: 'MPESA-Q7J8199',
    },
    {
      id: 'disc_003',
      discrepancyId: 'disc_003',
      ticketNumber: 'TKT-8912',
      farmerName: 'Kiprono Arap Koech',
      expectedAmount: 3300,
      actualAmount: 0,
      variance: -3300,
      discrepancyType: 'MISSING_STATEMENT',
      status: 'OPEN',
      telcoRef: 'PENDING_AUDIT',
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    useKilimoStore.setState({ language: 'en' });
  });

  it('renders reconciliation card container and KPI metric ribbon correctly', () => {
    const onResolve = jest.fn();
    const { getByTestId, getByText } = render(
      <ReconciliationReviewCard
        reconciliationReport={mockReportAdequate}
        discrepancies={mockDiscrepancies}
        onResolveDiscrepancy={onResolve}
      />
    );

    // Root card testID
    expect(getByTestId('reconciliation-card')).toBeTruthy();

    // Match Rate KPI
    const matchRateKpi = getByTestId('match-rate-kpi');
    expect(matchRateKpi).toBeTruthy();
    // 197 / (197 + 3) = 98.5%
    expect(getByText('98.5% Matched')).toBeTruthy();

    // Total Telco Disbursed KPI
    const totalDisbursedKpi = getByTestId('total-disbursed-kpi');
    expect(totalDisbursedKpi).toBeTruthy();
    expect(getByText('KES 1,450,200')).toBeTruthy();

    // Float Health Badge ("Adequate")
    const floatBadge = getByTestId('float-status-badge');
    expect(floatBadge).toBeTruthy();
    expect(getByText('Adequate')).toBeTruthy();

    // Discrepancies count badge
    expect(getByText('3 Alerts')).toBeTruthy();
  });

  it('renders critical float status when balance < 50k KES or status is CRITICAL', () => {
    const onResolve = jest.fn();
    const { getByTestId, getByText } = render(
      <ReconciliationReviewCard
        reconciliationReport={mockReportCritical}
        discrepancies={mockDiscrepancies}
        onResolveDiscrepancy={onResolve}
      />
    );

    const floatBadge = getByTestId('float-status-badge');
    expect(floatBadge).toBeTruthy();
    expect(getByText('Critical Float < 50k KES')).toBeTruthy();
  });

  it('renders discrepancy items with tickets, farmer names, amounts and badges', () => {
    const onResolve = jest.fn();
    const { getByTestId, getByText } = render(
      <ReconciliationReviewCard
        reconciliationReport={mockReportAdequate}
        discrepancies={mockDiscrepancies}
        onResolveDiscrepancy={onResolve}
      />
    );

    // Verify all discrepancy item testIDs are rendered
    expect(getByTestId('discrepancy-item-disc_001')).toBeTruthy();
    expect(getByTestId('discrepancy-item-disc_002')).toBeTruthy();
    expect(getByTestId('discrepancy-item-disc_003')).toBeTruthy();

    // Verify ticket numbers & farmer names
    expect(getByText('TKT-8841')).toBeTruthy();
    expect(getByText('Wanjiku Mwangi')).toBeTruthy();
    expect(getByText('TKT-8890')).toBeTruthy();
    expect(getByText('Kamau Njoroge')).toBeTruthy();

    // Verify discrepancy types formatted
    expect(getByText('AMOUNT MISMATCH')).toBeTruthy();
    expect(getByText('DUPLICATE PAYOUT')).toBeTruthy();
    expect(getByText('MISSING STATEMENT')).toBeTruthy();

    // Verify expected and actual amounts
    expect(getByText('KES 5,500')).toBeTruthy();
    expect(getByText('KES 4,200')).toBeTruthy();
    expect(getByText('-KES 1,300')).toBeTruthy();
  });

  it('triggers onResolveDiscrepancy with APPROVE_ADJUSTMENT when quick button is pressed', () => {
    const onResolve = jest.fn();
    const { getByTestId } = render(
      <ReconciliationReviewCard
        reconciliationReport={mockReportAdequate}
        discrepancies={mockDiscrepancies}
        onResolveDiscrepancy={onResolve}
      />
    );

    const approveBtn = getByTestId('resolve-btn-disc_001');
    expect(approveBtn).toBeTruthy();

    fireEvent.press(approveBtn);
    expect(onResolve).toHaveBeenCalledWith('disc_001', 'APPROVE_ADJUSTMENT');
  });

  it('triggers onResolveDiscrepancy with FLAG_FOR_AUDIT and RETRY_PAYOUT buttons', () => {
    const onResolve = jest.fn();
    const { getByTestId } = render(
      <ReconciliationReviewCard
        reconciliationReport={mockReportAdequate}
        discrepancies={mockDiscrepancies}
        onResolveDiscrepancy={onResolve}
      />
    );

    // Flag for Audit
    const flagBtn = getByTestId('resolve-btn-disc_002-audit');
    expect(flagBtn).toBeTruthy();
    fireEvent.press(flagBtn);
    expect(onResolve).toHaveBeenCalledWith('disc_002', 'FLAG_FOR_AUDIT');

    // Retry Payout
    const retryBtn = getByTestId('resolve-btn-disc_003-retry');
    expect(retryBtn).toBeTruthy();
    fireEvent.press(retryBtn);
    expect(onResolve).toHaveBeenCalledWith('disc_003', 'RETRY_PAYOUT');
  });

  it('disables action buttons when item is already resolved', () => {
    const onResolve = jest.fn();
    const resolvedDiscrepancies: DiscrepancyItem[] = [
      {
        ...mockDiscrepancies[0],
        status: 'RESOLVED',
        resolvedAction: 'APPROVE_ADJUSTMENT',
      },
    ];

    const { getByTestId } = render(
      <ReconciliationReviewCard
        reconciliationReport={mockReportAdequate}
        discrepancies={resolvedDiscrepancies}
        onResolveDiscrepancy={onResolve}
      />
    );

    const approveBtn = getByTestId('resolve-btn-disc_001');
    fireEvent.press(approveBtn);
    // Button is disabled, callback should NOT be called
    expect(onResolve).not.toHaveBeenCalled();
  });

  it('triggers mock statement upload interaction when upload button is pressed', () => {
    const onResolve = jest.fn();
    const onUpload = jest.fn();

    const { getByTestId } = render(
      <ReconciliationReviewCard
        reconciliationReport={mockReportAdequate}
        discrepancies={mockDiscrepancies}
        onResolveDiscrepancy={onResolve}
        onUploadStatement={onUpload}
      />
    );

    const uploadBtn = getByTestId('upload-statement-btn');
    expect(uploadBtn).toBeTruthy();

    fireEvent.press(uploadBtn);
    expect(onUpload).toHaveBeenCalledTimes(1);
  });

  it('renders clean empty state when discrepancies array is empty', () => {
    const onResolve = jest.fn();
    const { getByText, queryByTestId } = render(
      <ReconciliationReviewCard
        reconciliationReport={{
          ...mockReportAdequate,
          discrepancyCount: 0,
          matchedCount: 200,
        }}
        discrepancies={[]}
        onResolveDiscrepancy={onResolve}
      />
    );

    expect(getByText('All Records Reconciled')).toBeTruthy();
    expect(
      getByText('Zero variances detected between scale tare logs and telco disbursements.')
    ).toBeTruthy();
    expect(queryByTestId('discrepancy-item-disc_001')).toBeNull();
  });

  it('integrates with EnterpriseReconciliationScreen: ledger status, reconciliation card, and statement ingestion modal', async () => {
    const {
      getByTestId,
      getByText,
      queryByTestId: _queryByTestId,
    } = render(<EnterpriseReconciliationScreen />);

    // 1. Cooperative Ledger Status Card is rendered
    expect(getByTestId('cooperative-ledger-status')).toBeTruthy();
    expect(getByText('COOPERATIVE ESCROW & TELCO FLOAT LEDGER')).toBeTruthy();

    // 2. Reconciliation Card is embedded in the screen
    expect(getByTestId('reconciliation-card')).toBeTruthy();
    expect(getByTestId('match-rate-kpi')).toBeTruthy();
    expect(getByTestId('total-disbursed-kpi')).toBeTruthy();

    // Initial float is 48,200 KES (<50k), so float status is critical
    expect(getByText('Critical Float < 50k KES')).toBeTruthy();

    // 3. Open Statement Ingestion Modal via Upload Statement button
    const uploadBtn = getByTestId('upload-statement-btn');
    fireEvent.press(uploadBtn);

    expect(getByTestId('upload-statement-modal')).toBeTruthy();
    expect(getByText('Ingest Telco / Bank Statement')).toBeTruthy();
    // Honest contract: no canned statement files — the user must pick a
    // real file, and ingest stays disabled until one is selected.
    expect(getByText('Bofya kuchagua faili (CSV / Excel)')).toBeTruthy();

    // 4. Ingest without a selected file is a no-op: float stays critical,
    //    no discrepancies auto-resolve, no fake "reconciled" state.
    const ingestBtn = getByTestId('statement-ingest-btn');
    expect(ingestBtn).toBeTruthy();

    jest.useFakeTimers();
    fireEvent.press(ingestBtn);
    act(() => {
      jest.advanceTimersByTime(2000);
    });

    expect(getByText('Critical Float < 50k KES')).toBeTruthy();

    jest.useRealTimers();
  });

  it('updates discrepancy status and ledger state when discrepancy is resolved in EnterpriseReconciliationScreen', () => {
    const { getByTestId, queryByText: _queryByText } = render(<EnterpriseReconciliationScreen />);

    // Initial alert count should show 3 alerts
    expect(getByTestId('unresolved-discrepancies-kpi')).toBeTruthy();

    // Resolve first discrepancy with Approve Adjustment
    const approveBtn = getByTestId('resolve-btn-disc_2026_001');
    fireEvent.press(approveBtn);

    // Status changes to RESOLVED and button is disabled
    expect(approveBtn.props.accessibilityState.disabled).toBe(true);
  });

  it('switches between RECONCILIATION & LEDGER and INTAKE TICKETS sub-tabs', () => {
    const {
      getByText,
      getByTestId,
      queryByTestId: _queryByTestId,
    } = render(<EnterpriseReconciliationScreen />);

    // Initially on Reconciliation tab
    expect(getByTestId('reconciliation-card')).toBeTruthy();

    // Switch to Intake Tickets tab
    const ticketsTab = getByText(/INTAKE TICKETS/i);
    fireEvent.press(ticketsTab);

    // Now Intake tickets section is visible
    expect(getByText(/Intake Tickets Log|Kumbukumbu za Upimaji/i)).toBeTruthy();

    // Switch back to Reconciliation & Ledger
    const reconTab = getByText('RECONCILIATION & LEDGER');
    fireEvent.press(reconTab);

    expect(getByTestId('reconciliation-card')).toBeTruthy();
  });

  it('handles custom matchRate and singular alert count in ReconciliationReviewCard', () => {
    const onResolve = jest.fn();
    const singleReport: ReconciliationReportMetrics = {
      totalDisbursed: 100000,
      totalIntake: 100000,
      matchedCount: 99,
      discrepancyCount: 1,
      netVariance: 0,
      floatStatus: 'ADEQUATE',
      matchRate: 99.4,
    };

    const singleDiscrepancy: DiscrepancyItem = {
      id: 'single_disc',
      ticketNumber: 'TKT-100',
      farmerName: 'John Doe',
      expectedAmount: 1000,
      actualAmount: 1200,
      discrepancyType: 'SURCHARGE',
      status: 'OPEN',
    };

    const { getByText } = render(
      <ReconciliationReviewCard
        reconciliationReport={singleReport}
        discrepancies={[singleDiscrepancy]}
        onResolveDiscrepancy={onResolve}
      />
    );

    expect(getByText('99.4% Matched')).toBeTruthy();
    expect(getByText('1 Alert')).toBeTruthy();
    expect(getByText('+KES 200')).toBeTruthy();
  });
});
