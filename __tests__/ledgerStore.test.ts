/**
 * Kilimo AI — Cooperative Ledger & Double-Entry Accounting Test Suite
 *
 * Validates Track 2 of Step C:
 *   - Double-entry balancing invariant: rejects unbalanced journal entries
 *   - Multi-leg intake delivery postings (Inventory, Float, Cess, Commission, Farmer Payable)
 *   - Smallholder member statement running balances & sub-ledger isolation
 *   - Ledger integrity zero-imbalance verification
 *   - County government statutory produce cess (1%) calculation & accrual
 *   - Idempotent journal posting via ticketNumber & referenceId
 *   - Reconciliation adjustments & payout disbursements
 */

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

import {
  useLedgerStore,
  CHART_OF_ACCOUNTS,
  UnbalancedJournalEntryError,
  calculateStatutoryCess,
  AccountCode,
} from '../store/useLedgerStore';

describe('Kilimo Cooperative Ledger — Double-Entry Accounting Engine', () => {
  beforeEach(() => {
    useLedgerStore.getState().resetLedger();
  });

  // ---------------------------------------------------------------------------
  // 1. Chart of Accounts & Structural Invariants
  // ---------------------------------------------------------------------------
  describe('Chart of Accounts (East African Cooperatives)', () => {
    test('defines required East African agricultural cooperative accounts with normal balances', () => {
      const requiredAccounts: AccountCode[] = [
        'INVENTORY_CHERRY',
        'MOBILE_MONEY_FLOAT',
        'BANK_SETTLEMENT_RECEIVABLE',
        'FARMER_PAYABLE',
        'CESS_PAYABLE',
        'SOCIETY_COMMISSION_PAYABLE',
        'ADVANCE_PAYOUT_EXPENSE',
        'MNO_TRANSACTION_FEES',
        'MEMBER_EQUITY',
      ];

      for (const code of requiredAccounts) {
        expect(CHART_OF_ACCOUNTS[code]).toBeDefined();
        expect(CHART_OF_ACCOUNTS[code].code).toBe(code);
      }

      // Assets normal balance = DEBIT
      expect(CHART_OF_ACCOUNTS.INVENTORY_CHERRY.normalBalance).toBe('DEBIT');
      expect(CHART_OF_ACCOUNTS.INVENTORY_CHERRY.category).toBe('ASSET');
      expect(CHART_OF_ACCOUNTS.MOBILE_MONEY_FLOAT.normalBalance).toBe('DEBIT');
      expect(CHART_OF_ACCOUNTS.BANK_SETTLEMENT_RECEIVABLE.normalBalance).toBe('DEBIT');

      // Liabilities normal balance = CREDIT
      expect(CHART_OF_ACCOUNTS.FARMER_PAYABLE.normalBalance).toBe('CREDIT');
      expect(CHART_OF_ACCOUNTS.FARMER_PAYABLE.category).toBe('LIABILITY');
      expect(CHART_OF_ACCOUNTS.CESS_PAYABLE.normalBalance).toBe('CREDIT');
      expect(CHART_OF_ACCOUNTS.SOCIETY_COMMISSION_PAYABLE.normalBalance).toBe('CREDIT');

      // Expenses normal balance = DEBIT
      expect(CHART_OF_ACCOUNTS.ADVANCE_PAYOUT_EXPENSE.normalBalance).toBe('DEBIT');
      expect(CHART_OF_ACCOUNTS.MNO_TRANSACTION_FEES.normalBalance).toBe('DEBIT');

      // Equity normal balance = CREDIT
      expect(CHART_OF_ACCOUNTS.MEMBER_EQUITY.normalBalance).toBe('CREDIT');
    });
  });

  // ---------------------------------------------------------------------------
  // 2. Double-Entry Balancing Invariant
  // ---------------------------------------------------------------------------
  describe('Double-Entry Balancing Invariant', () => {
    test('rejects unbalanced journal entries and throws UnbalancedJournalEntryError', () => {
      const store = useLedgerStore.getState();

      expect(() => {
        store.postJournalEntry({
          referenceId: 'TEST-UNBALANCED-01',
          description: 'Faulty unbalanced entry (Debits > Credits)',
          lines: [
            { accountCode: 'INVENTORY_CHERRY', debit: 15000, credit: 0 },
            { accountCode: 'MOBILE_MONEY_FLOAT', debit: 0, credit: 12000 },
          ],
        });
      }).toThrow(UnbalancedJournalEntryError);

      try {
        store.postJournalEntry({
          referenceId: 'TEST-UNBALANCED-02',
          description: 'Faulty unbalanced entry (Credits > Debits)',
          lines: [
            { accountCode: 'INVENTORY_CHERRY', debit: 8000, credit: 0 },
            { accountCode: 'FARMER_PAYABLE', debit: 0, credit: 9500 },
          ],
        });
      } catch (err: any) {
        expect(err).toBeInstanceOf(UnbalancedJournalEntryError);
        expect(err.totalDebits).toBe(8000);
        expect(err.totalCredits).toBe(9500);
        expect(err.difference).toBe(1500);
        expect(err.referenceId).toBe('TEST-UNBALANCED-02');
      }

      // Verify no invalid entries were stored
      expect(useLedgerStore.getState().entries.length).toBe(0);
    });

    test('rejects negative line amounts and single-leg entries', () => {
      const store = useLedgerStore.getState();

      expect(() => {
        store.postJournalEntry({
          description: 'Negative debit entry',
          lines: [
            { accountCode: 'INVENTORY_CHERRY', debit: -5000, credit: 0 },
            { accountCode: 'MOBILE_MONEY_FLOAT', debit: 0, credit: -5000 },
          ],
        });
      }).toThrow(/Invalid line amount/);

      expect(() => {
        store.postJournalEntry({
          description: 'Single-leg entry',
          lines: [{ accountCode: 'INVENTORY_CHERRY', debit: 5000, credit: 0 }],
        });
      }).toThrow(/at least 2 legs/);
    });

    test('accepts perfectly balanced multi-leg journal entries', () => {
      const store = useLedgerStore.getState();

      const entry = store.postJournalEntry({
        referenceId: 'MANUAL-BALANCED-01',
        description: 'Cooperative society capital injection from bank',
        lines: [
          { accountCode: 'MOBILE_MONEY_FLOAT', debit: 500000, credit: 0 },
          { accountCode: 'MEMBER_EQUITY', debit: 0, credit: 500000 },
        ],
      });

      expect(entry.id).toBeDefined();
      expect(entry.lines.length).toBe(2);
      expect(useLedgerStore.getState().entries.length).toBe(1);

      const integrity = store.verifyLedgerIntegrity();
      expect(integrity.isValid).toBe(true);
      expect(integrity.imbalanceDelta).toBe(0);
    });
  });

  // ---------------------------------------------------------------------------
  // 3. Multi-Leg Intake Delivery Posting
  // ---------------------------------------------------------------------------
  describe('Multi-Leg Intake Delivery Posting (postIntakeDelivery)', () => {
    test('creates balanced 5-leg entry (Inventory, Float, Cess, Commission, Farmer Payable)', () => {
      const store = useLedgerStore.getState();

      // Nyeri Wet Mill intake delivery:
      // 500 kg Cherry @ 100 KES/kg = 50,000 KES Gross Value
      // 20% Instant Mobile Money advance = 10,000 KES
      // 1% County Government Produce Cess = 500 KES
      // 5% Society Operational Commission = 2,500 KES
      // Retained Farmer Payable = 50,000 - (10,000 + 500 + 2,500) = 37,000 KES
      const entry = store.postIntakeDelivery({
        ticketNumber: 'NYERI-GATUGI-TKT-1042',
        memberNumber: 'MBR-1042',
        farmerName: 'Wanjiku Mwangi',
        grossValueKes: 50000,
        advancePaidKes: 10000,
        cessAmountKes: 500,
        commissionKes: 2500,
      });

      expect(entry.referenceId).toBe('INTAKE-NYERI-GATUGI-TKT-1042');
      expect(entry.lines.length).toBe(5);

      // Verify each leg
      const inventoryLeg = entry.lines.find((l) => l.accountCode === 'INVENTORY_CHERRY');
      expect(inventoryLeg?.debit).toBe(50000);
      expect(inventoryLeg?.credit).toBe(0);

      const floatLeg = entry.lines.find((l) => l.accountCode === 'MOBILE_MONEY_FLOAT');
      expect(floatLeg?.debit).toBe(0);
      expect(floatLeg?.credit).toBe(10000);

      const cessLeg = entry.lines.find((l) => l.accountCode === 'CESS_PAYABLE');
      expect(cessLeg?.debit).toBe(0);
      expect(cessLeg?.credit).toBe(500);

      const commissionLeg = entry.lines.find((l) => l.accountCode === 'SOCIETY_COMMISSION_PAYABLE');
      expect(commissionLeg?.debit).toBe(0);
      expect(commissionLeg?.credit).toBe(2500);

      const farmerLeg = entry.lines.find((l) => l.accountCode === 'FARMER_PAYABLE');
      expect(farmerLeg?.debit).toBe(0);
      expect(farmerLeg?.credit).toBe(37000);
      expect(farmerLeg?.memberNumber).toBe('MBR-1042');
      expect(farmerLeg?.farmerName).toBe('Wanjiku Mwangi');

      // Double-entry check: Debits === Credits
      const sumDebits = entry.lines.reduce((s, l) => s + l.debit, 0);
      const sumCredits = entry.lines.reduce((s, l) => s + l.credit, 0);
      expect(sumDebits).toBe(50000);
      expect(sumCredits).toBe(50000);

      // Verify overall ledger integrity
      const report = store.verifyLedgerIntegrity();
      expect(report.isValid).toBe(true);
      expect(report.imbalanceDelta).toBe(0);
    });

    test('is strictly idempotent when called multiple times with the same ticket number', () => {
      const store = useLedgerStore.getState();

      const deliveryData = {
        ticketNumber: 'IDEM-TKT-999',
        memberNumber: 'MBR-3001',
        farmerName: 'Kipchoge Keino',
        grossValueKes: 80000,
        advancePaidKes: 15000,
        cessAmountKes: 800,
        commissionKes: 4000,
      };

      const entry1 = store.postIntakeDelivery(deliveryData);
      const entryCountAfterFirst = useLedgerStore.getState().entries.length;

      // Duplicate submission (e.g. clerk device retrying offline queue)
      const entry2 = store.postIntakeDelivery(deliveryData);
      const entryCountAfterSecond = useLedgerStore.getState().entries.length;

      expect(entryCountAfterSecond).toBe(entryCountAfterFirst);
      expect(entryCountAfterSecond).toBe(1);
      expect(entry1.id).toBe(entry2.id);

      // Balances must not double
      const balances = store.getAccountBalances();
      expect(balances.INVENTORY_CHERRY).toBe(80000);
      expect(balances.FARMER_PAYABLE).toBe(60200);
    });
  });

  // ---------------------------------------------------------------------------
  // 4. Statutory County Government Produce Cess Calculation & Accrual
  // ---------------------------------------------------------------------------
  describe('Statutory County Government Cess Accrual', () => {
    test('calculateStatutoryCess computes standard 1% cess accurately', () => {
      expect(calculateStatutoryCess(100000)).toBe(1000);
      expect(calculateStatutoryCess(54321)).toBe(543.21);
      expect(calculateStatutoryCess(0)).toBe(0);
      expect(calculateStatutoryCess(-100)).toBe(0);
      // Custom rate (e.g. 1.5% special county cess)
      expect(calculateStatutoryCess(100000, 0.015)).toBe(1500);
    });

    test('accumulates CESS_PAYABLE liability across multiple intake deliveries', () => {
      const store = useLedgerStore.getState();

      // Factory intake day with 3 farmers in Kirinyaga County
      const gross1 = 120000;
      const cess1 = calculateStatutoryCess(gross1); // 1200
      store.postIntakeDelivery({
        ticketNumber: 'KIRI-01',
        memberNumber: 'MBR-K1',
        farmerName: 'Alice Karimi',
        grossValueKes: gross1,
        advancePaidKes: 20000,
        cessAmountKes: cess1,
        commissionKes: 6000,
      });

      const gross2 = 85000;
      const cess2 = calculateStatutoryCess(gross2); // 850
      store.postIntakeDelivery({
        ticketNumber: 'KIRI-02',
        memberNumber: 'MBR-K2',
        farmerName: 'Bernard Mutua',
        grossValueKes: gross2,
        advancePaidKes: 10000,
        cessAmountKes: cess2,
        commissionKes: 4250,
      });

      const balances = store.getAccountBalances();
      expect(balances.CESS_PAYABLE).toBe(2050); // 1200 + 850

      const detailed = store.getDetailedAccountBalances();
      expect(detailed.CESS_PAYABLE.normalBalance).toBe('CREDIT');
      expect(detailed.CESS_PAYABLE.credit).toBe(2050);
      expect(detailed.CESS_PAYABLE.debit).toBe(0);
      expect(detailed.CESS_PAYABLE.netBalance).toBe(2050);
    });
  });

  // ---------------------------------------------------------------------------
  // 5. Smallholder Member Statement & Running Balances
  // ---------------------------------------------------------------------------
  describe('Smallholder Member Statement (getFarmerStatement)', () => {
    test('returns accurate running balances across consecutive deliveries and disbursements', () => {
      const store = useLedgerStore.getState();
      const memberNumber = 'MBR-1042';
      const farmerName = 'Wanjiku Mwangi';

      // Delivery 1:
      // Gross: 60,000 | Advance: 10,000 | Cess: 600 | Comm: 3,000 => Net Retained = 46,400
      store.postIntakeDelivery({
        ticketNumber: 'TKT-001',
        memberNumber,
        farmerName,
        grossValueKes: 60000,
        advancePaidKes: 10000,
        cessAmountKes: 600,
        commissionKes: 3000,
      });

      let statement = store.getFarmerStatement(memberNumber);
      expect(statement.lines.length).toBe(1);
      expect(statement.lines[0].creditKes).toBe(46400);
      expect(statement.lines[0].debitKes).toBe(0);
      expect(statement.lines[0].runningBalanceKes).toBe(46400);
      expect(statement.currentPayableBalanceKes).toBe(46400);

      // Delivery 2:
      // Gross: 40,000 | Advance: 5,000 | Cess: 400 | Comm: 2,000 => Net Retained = 32,600
      store.postIntakeDelivery({
        ticketNumber: 'TKT-002',
        memberNumber,
        farmerName,
        grossValueKes: 40000,
        advancePaidKes: 5000,
        cessAmountKes: 400,
        commissionKes: 2000,
      });

      statement = store.getFarmerStatement(memberNumber);
      expect(statement.lines.length).toBe(2);
      expect(statement.lines[1].creditKes).toBe(32600);
      expect(statement.lines[1].debitKes).toBe(0);
      // Running balance after second delivery = 46,400 + 32,600 = 79,000
      expect(statement.lines[1].runningBalanceKes).toBe(79000);
      expect(statement.currentPayableBalanceKes).toBe(79000);

      // Mid-season SACCO Payout: 35,000 KES disbursed to farmer
      store.postFarmerPayout({
        memberNumber,
        farmerName,
        amountKes: 35000,
        referenceId: 'PAY-1042-01',
        feeKes: 45, // MNO fee
        description: 'Mid-season M-Pesa harvest bonus payout',
      });

      statement = store.getFarmerStatement(memberNumber);
      expect(statement.lines.length).toBe(3);
      expect(statement.lines[2].debitKes).toBe(35000);
      expect(statement.lines[2].creditKes).toBe(0);
      // Running balance after payout = 79,000 - 35,000 = 44,000
      expect(statement.lines[2].runningBalanceKes).toBe(44000);
      expect(statement.currentPayableBalanceKes).toBe(44000);

      // Verify aggregate summary counters
      expect(statement.totalGrossDeliveredKes).toBe(100000); // 60k + 40k
      expect(statement.totalAdvancesReceivedKes).toBe(15000); // 10k + 5k
      expect(statement.totalCessDeductedKes).toBe(1000); // 600 + 400
      expect(statement.totalCommissionDeductedKes).toBe(5000); // 3k + 2k
      expect(statement.totalPaidOutKes).toBe(35000);
    });

    test('strictly isolates member sub-ledgers between different farmers', () => {
      const store = useLedgerStore.getState();

      // Farmer A: Wanjiku (MBR-1042)
      store.postIntakeDelivery({
        ticketNumber: 'TKT-A1',
        memberNumber: 'MBR-1042',
        farmerName: 'Wanjiku Mwangi',
        grossValueKes: 50000,
        advancePaidKes: 10000,
        cessAmountKes: 500,
        commissionKes: 2500,
      });

      // Farmer B: Kamau (MBR-2088)
      store.postIntakeDelivery({
        ticketNumber: 'TKT-B1',
        memberNumber: 'MBR-2088',
        farmerName: 'Peter Kamau',
        grossValueKes: 90000,
        advancePaidKes: 20000,
        cessAmountKes: 900,
        commissionKes: 4500,
      });

      const statementA = store.getFarmerStatement('MBR-1042');
      const statementB = store.getFarmerStatement('MBR-2088');

      expect(statementA.memberNumber).toBe('MBR-1042');
      expect(statementA.farmerName).toBe('Wanjiku Mwangi');
      expect(statementA.currentPayableBalanceKes).toBe(37000);
      expect(statementA.lines.length).toBe(1);

      expect(statementB.memberNumber).toBe('MBR-2088');
      expect(statementB.farmerName).toBe('Peter Kamau');
      expect(statementB.currentPayableBalanceKes).toBe(64600);
      expect(statementB.lines.length).toBe(1);

      // Verify global total on FARMER_PAYABLE equals sum of individual farmers
      const balances = store.getAccountBalances();
      expect(balances.FARMER_PAYABLE).toBe(37000 + 64600);
    });
  });

  // ---------------------------------------------------------------------------
  // 6. Reconciliation Adjustments
  // ---------------------------------------------------------------------------
  describe('Reconciliation Adjustments (postReconciliationAdjustment)', () => {
    test('posts positive tare weight adjustment correctly balancing Inventory and Farmer Payable', () => {
      const store = useLedgerStore.getState();

      // 1. Initial intake delivery
      store.postIntakeDelivery({
        ticketNumber: 'TKT-RECON-01',
        memberNumber: 'MBR-5001',
        farmerName: 'Grace Muthoni',
        grossValueKes: 30000,
        advancePaidKes: 5000,
        cessAmountKes: 300,
        commissionKes: 1500,
      });

      const initialStatement = store.getFarmerStatement('MBR-5001');
      expect(initialStatement.currentPayableBalanceKes).toBe(23200);

      // 2. Tare weight adjustment (+1,500 KES credit due to scale tare over-deduction)
      const adjEntry = store.postReconciliationAdjustment({
        ticketNumber: 'TKT-RECON-01',
        adjustmentType: 'TARE_CORRECTION',
        amountKes: 1500,
        reason: 'Tare over-deduction corrected after weighbridge calibration',
      });

      expect(adjEntry.lines.length).toBe(2);
      const invLeg = adjEntry.lines.find((l) => l.accountCode === 'INVENTORY_CHERRY');
      const payLeg = adjEntry.lines.find((l) => l.accountCode === 'FARMER_PAYABLE');

      expect(invLeg?.debit).toBe(1500);
      expect(invLeg?.credit).toBe(0);
      expect(payLeg?.debit).toBe(0);
      expect(payLeg?.credit).toBe(1500);

      // 3. Statement reflects updated running balance
      const updatedStatement = store.getFarmerStatement('MBR-5001');
      expect(updatedStatement.lines.length).toBe(2);
      expect(updatedStatement.currentPayableBalanceKes).toBe(23200 + 1500);

      // 4. Ledger integrity is preserved
      expect(store.verifyLedgerIntegrity().isValid).toBe(true);
    });

    test('posts negative moisture discount adjustment reducing farmer payable and inventory', () => {
      const store = useLedgerStore.getState();

      store.postIntakeDelivery({
        ticketNumber: 'TKT-RECON-02',
        memberNumber: 'MBR-5002',
        farmerName: 'Daniel Kiprono',
        grossValueKes: 40000,
        advancePaidKes: 5000,
        cessAmountKes: 400,
        commissionKes: 2000,
      });

      // Quality downgrade / moisture discount (-2,000 KES)
      store.postReconciliationAdjustment({
        ticketNumber: 'TKT-RECON-02',
        adjustmentType: 'MOISTURE_DISCOUNT',
        amountKes: -2000,
        reason: 'Excess moisture content (15% vs 12% standard)',
      });

      const statement = store.getFarmerStatement('MBR-5002');
      // Initial retained: 40,000 - (5,000 + 400 + 2,000) = 32,600
      // After deduction: 32,600 - 2,000 = 30,600
      expect(statement.currentPayableBalanceKes).toBe(30600);
      expect(store.verifyLedgerIntegrity().isValid).toBe(true);
    });
  });

  // ---------------------------------------------------------------------------
  // 7. Ledger Integrity Verification
  // ---------------------------------------------------------------------------
  describe('Ledger Integrity Verification (verifyLedgerIntegrity)', () => {
    test('reports zero imbalance across complex multi-transaction workflows', () => {
      const store = useLedgerStore.getState();

      // Step A: Float top-up from bank settlement
      store.topUpFloat({
        amountKes: 1000000,
        referenceId: 'TOPUP-2026-001',
        sourceAccount: 'BANK_SETTLEMENT_RECEIVABLE',
      });

      // Step B: Five intake deliveries
      for (let i = 1; i <= 5; i++) {
        const gross = 50000 * i;
        store.postIntakeDelivery({
          ticketNumber: `BATCH-TKT-${i}`,
          memberNumber: `MBR-TEST-${i}`,
          farmerName: `Farmer ${i}`,
          grossValueKes: gross,
          advancePaidKes: gross * 0.2,
          cessAmountKes: calculateStatutoryCess(gross),
          commissionKes: gross * 0.05,
        });
      }

      // Step C: Farmer payouts
      store.postFarmerPayout({
        memberNumber: 'MBR-TEST-1',
        farmerName: 'Farmer 1',
        amountKes: 20000,
        referenceId: 'PAY-T1',
        feeKes: 30,
      });

      // Step D: Reconciliations
      store.postReconciliationAdjustment({
        ticketNumber: 'BATCH-TKT-2',
        adjustmentType: 'WEIGHT_VARIANCE',
        amountKes: 2500,
        reason: 'Recalibrated scale bonus',
      });

      const report = store.verifyLedgerIntegrity();
      expect(report.isValid).toBe(true);
      expect(report.imbalanceDelta).toBe(0);
      expect(report.unbalancedEntries.length).toBe(0);
      expect(report.entryCount).toBe(8); // 1 topup + 5 deliveries + 1 payout + 1 recon

      // Verify that Assets = Liabilities + Equity + Expenses
      const balances = store.getAccountBalances();
      const assets =
        balances.INVENTORY_CHERRY +
        balances.MOBILE_MONEY_FLOAT +
        balances.BANK_SETTLEMENT_RECEIVABLE;
      const liabilities =
        balances.FARMER_PAYABLE +
        balances.CESS_PAYABLE +
        balances.SOCIETY_COMMISSION_PAYABLE;
      const equity = balances.MEMBER_EQUITY;
      const expenses = balances.MNO_TRANSACTION_FEES + balances.ADVANCE_PAYOUT_EXPENSE;

      // In double-entry accounting equation:
      // Assets + Expenses = Liabilities + Equity + Revenue
      // Since float decreased by MNO fee (30 KES) and fee was debited to expense (30 KES):
      expect(assets + expenses).toBeCloseTo(liabilities + equity, 2);
    });

    test('detects and flags corrupted entry if debits do not match credits', () => {
      const store = useLedgerStore.getState();

      // Post a valid entry
      store.postJournalEntry({
        referenceId: 'VALID-01',
        description: 'Valid entry',
        lines: [
          { accountCode: 'INVENTORY_CHERRY', debit: 10000, credit: 0 },
          { accountCode: 'FARMER_PAYABLE', debit: 0, credit: 10000 },
        ],
      });

      expect(store.verifyLedgerIntegrity().isValid).toBe(true);

      // Simulate a state corruption (e.g. data tampering or desync)
      useLedgerStore.setState((state) => ({
        entries: [
          ...state.entries,
          {
            id: 'CORRUPTED-ENTRY',
            referenceId: 'CORRUPTED-REF',
            date: new Date().toISOString(),
            description: 'Tampered entry',
            postedAt: new Date().toISOString(),
            lines: [
              { accountCode: 'INVENTORY_CHERRY', debit: 5000, credit: 0 },
              { accountCode: 'MOBILE_MONEY_FLOAT', debit: 0, credit: 3000 }, // 2000 deficit!
            ],
          },
        ],
      }));

      const integrity = store.verifyLedgerIntegrity();
      expect(integrity.isValid).toBe(false);
      expect(integrity.imbalanceDelta).toBe(2000);
      expect(integrity.unbalancedEntries).toContain('CORRUPTED-ENTRY');
    });
  });
});
