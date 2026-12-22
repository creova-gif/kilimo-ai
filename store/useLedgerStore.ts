/**
 * RillField — Cooperative Ledger & Double-Entry Accounting State
 *
 * Implements Track 2 of Step C:
 *   - Chart of Accounts tailored for East African Agricultural Cooperatives
 *     (Coffee & Tea Wet Mills, Factory Societies, and SACCOs)
 *   - Strict double-entry accounting invariants (sum of debits === sum of credits)
 *   - Idempotent journal entry postings (via unique entryId or referenceId)
 *   - Multi-leg intake delivery postings (Cherry Inventory, Mobile Float, Statutory Cess, Commission, Farmer Payable)
 *   - Reconciliation adjustments, running smallholder member statements, and ledger integrity verification
 */

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

// -----------------------------------------------------------------------------
// Chart of Accounts (COA) Definitions
// -----------------------------------------------------------------------------

export type AccountCode =
  // Assets (Normal balance: DEBIT)
  | 'INVENTORY_CHERRY'
  | 'MOBILE_MONEY_FLOAT'
  | 'BANK_SETTLEMENT_RECEIVABLE'
  // Liabilities (Normal balance: CREDIT)
  | 'FARMER_PAYABLE'
  | 'CESS_PAYABLE'
  | 'SOCIETY_COMMISSION_PAYABLE'
  // Expenses (Normal balance: DEBIT)
  | 'ADVANCE_PAYOUT_EXPENSE'
  | 'MNO_TRANSACTION_FEES'
  // Equity (Normal balance: CREDIT)
  | 'MEMBER_EQUITY';

export type AccountCategory = 'ASSET' | 'LIABILITY' | 'EQUITY' | 'EXPENSE' | 'REVENUE';
export type NormalBalance = 'DEBIT' | 'CREDIT';

export interface AccountDefinition {
  code: AccountCode;
  name: string;
  category: AccountCategory;
  normalBalance: NormalBalance;
  description: string;
}

export const CHART_OF_ACCOUNTS: Record<AccountCode, AccountDefinition> = {
  INVENTORY_CHERRY: {
    code: 'INVENTORY_CHERRY',
    name: 'Raw Coffee Cherry Inventory',
    category: 'ASSET',
    normalBalance: 'DEBIT',
    description:
      'Valuation of raw coffee cherry received at wet mill factory prior to pulping and drying.',
  },
  MOBILE_MONEY_FLOAT: {
    code: 'MOBILE_MONEY_FLOAT',
    name: 'Mobile Money Float (M-Pesa B2C / PawaPay)',
    category: 'ASSET',
    normalBalance: 'DEBIT',
    description: 'Disbursement wallet float held for instant member harvest advance payouts.',
  },
  BANK_SETTLEMENT_RECEIVABLE: {
    code: 'BANK_SETTLEMENT_RECEIVABLE',
    name: 'Co-op Bank Settlement Receivable',
    category: 'ASSET',
    normalBalance: 'DEBIT',
    description:
      'Settlement funds due from commercial bank accounts or international buyers escrow.',
  },
  FARMER_PAYABLE: {
    code: 'FARMER_PAYABLE',
    name: 'Smallholder Farmer Payable (Retained Balance)',
    category: 'LIABILITY',
    normalBalance: 'CREDIT',
    description:
      'Retained earnings due to cooperative smallholder members after statutory deductions.',
  },
  CESS_PAYABLE: {
    code: 'CESS_PAYABLE',
    name: 'County Government Statutory Produce Cess',
    category: 'LIABILITY',
    normalBalance: 'CREDIT',
    description:
      'Statutory 1% agricultural cess levied by County Government on agricultural produce.',
  },
  SOCIETY_COMMISSION_PAYABLE: {
    code: 'SOCIETY_COMMISSION_PAYABLE',
    name: 'Cooperative Society Operational Commission',
    category: 'LIABILITY',
    normalBalance: 'CREDIT',
    description:
      'Operational deduction retained by the cooperative society for wet mill operations and staff.',
  },
  ADVANCE_PAYOUT_EXPENSE: {
    code: 'ADVANCE_PAYOUT_EXPENSE',
    name: 'Farmer Advance Payout Expense',
    category: 'EXPENSE',
    normalBalance: 'DEBIT',
    description:
      'Operational expense recognizing harvest financing facilities extended to members.',
  },
  MNO_TRANSACTION_FEES: {
    code: 'MNO_TRANSACTION_FEES',
    name: 'Mobile Network Operator (MNO) Tariffs & Fees',
    category: 'EXPENSE',
    normalBalance: 'DEBIT',
    description:
      'Transaction and disbursement fees charged by Safaricom M-Pesa, Airtel Money, or aggregators.',
  },
  MEMBER_EQUITY: {
    code: 'MEMBER_EQUITY',
    name: 'Cooperative Members Equity & Retained Reserves',
    category: 'EQUITY',
    normalBalance: 'CREDIT',
    description:
      'Permanent capital shares, statutory reserves, and retained surplus owned by members.',
  },
};

// -----------------------------------------------------------------------------
// Double-Entry Domain Models
// -----------------------------------------------------------------------------

export interface JournalEntryLine {
  id?: string;
  accountCode: AccountCode;
  debit: number;
  credit: number;
  description?: string;
  memberNumber?: string;
  farmerName?: string;
  ticketNumber?: string;
}

export interface JournalEntry {
  id: string;
  referenceId: string;
  date: string;
  description: string;
  lines: JournalEntryLine[];
  metadata?: Record<string, any>;
  postedAt: string;
}

export interface IntakeDeliveryPosting {
  ticketNumber: string;
  memberNumber: string;
  farmerName: string;
  grossValueKes: number;
  advancePaidKes: number;
  cessAmountKes: number;
  commissionKes: number;
  referenceId?: string;
  date?: string;
}

export interface ReconciliationAdjustmentPosting {
  ticketNumber: string;
  adjustmentType: string;
  amountKes: number;
  reason: string;
  memberNumber?: string;
  farmerName?: string;
  debitAccount?: AccountCode;
  creditAccount?: AccountCode;
  referenceId?: string;
  date?: string;
}

export interface FarmerPayoutPosting {
  memberNumber: string;
  farmerName: string;
  amountKes: number;
  referenceId: string;
  feeKes?: number;
  sourceAccount?: AccountCode;
  description?: string;
  date?: string;
}

export interface FarmerStatementLine {
  id: string;
  entryId: string;
  referenceId: string;
  ticketNumber?: string;
  date: string;
  description: string;
  accountCode: AccountCode;
  debitKes: number;
  creditKes: number;
  runningBalanceKes: number;
}

export interface FarmerStatement {
  memberNumber: string;
  farmerName: string;
  currentPayableBalanceKes: number;
  totalGrossDeliveredKes: number;
  totalAdvancesReceivedKes: number;
  totalCessDeductedKes: number;
  totalCommissionDeductedKes: number;
  totalPaidOutKes: number;
  lines: FarmerStatementLine[];
}

export interface LedgerIntegrityReport {
  isValid: boolean;
  totalDebits: number;
  totalCredits: number;
  imbalanceDelta: number;
  entryCount: number;
  unbalancedEntries: string[];
}

// -----------------------------------------------------------------------------
// Exceptions
// -----------------------------------------------------------------------------

export class UnbalancedJournalEntryError extends Error {
  public totalDebits: number;
  public totalCredits: number;
  public difference: number;
  public referenceId?: string;

  constructor(totalDebits: number, totalCredits: number, referenceId?: string) {
    const diff = Number(Math.abs(totalDebits - totalCredits).toFixed(2));
    super(
      `Unbalanced journal entry [${referenceId || 'unreferenced'}]: total debits (KES ${totalDebits.toFixed(2)}) must equal total credits (KES ${totalCredits.toFixed(2)}). Imbalance delta: KES ${diff.toFixed(2)}`
    );
    this.name = 'UnbalancedJournalEntryError';
    this.totalDebits = totalDebits;
    this.totalCredits = totalCredits;
    this.difference = diff;
    this.referenceId = referenceId;
  }
}

// -----------------------------------------------------------------------------
// Statutory Calculation Helpers
// -----------------------------------------------------------------------------

/**
 * Calculates county government statutory agricultural produce cess (e.g. 1% standard in Kenya).
 */
export function calculateStatutoryCess(grossValueKes: number, ratePct: number = 0.01): number {
  if (grossValueKes <= 0) return 0;
  return Number((grossValueKes * ratePct).toFixed(2));
}

// -----------------------------------------------------------------------------
// Zustand Store State Interface
// -----------------------------------------------------------------------------

export interface LedgerState {
  entries: JournalEntry[];

  // Core Posting Operations
  postJournalEntry: (entry: {
    id?: string;
    referenceId?: string;
    date?: string;
    description: string;
    lines: JournalEntryLine[];
    metadata?: Record<string, any>;
  }) => JournalEntry;

  postIntakeDelivery: (delivery: IntakeDeliveryPosting) => JournalEntry;
  postReconciliationAdjustment: (adjustment: ReconciliationAdjustmentPosting) => JournalEntry;
  postFarmerPayout: (payout: FarmerPayoutPosting) => JournalEntry;
  topUpFloat: (topup: {
    amountKes: number;
    referenceId: string;
    sourceAccount?: AccountCode;
    description?: string;
  }) => JournalEntry;

  // Reporting & Verification
  getAccountBalances: () => Record<AccountCode, number>;
  getDetailedAccountBalances: () => Record<
    AccountCode,
    { debit: number; credit: number; netBalance: number; normalBalance: NormalBalance }
  >;
  getFarmerStatement: (memberNumber: string) => FarmerStatement;
  verifyLedgerIntegrity: () => LedgerIntegrityReport;

  // Maintenance
  resetLedger: () => void;
}

// -----------------------------------------------------------------------------
// Store Implementation
// -----------------------------------------------------------------------------

export const useLedgerStore = create<LedgerState>()(
  persist(
    (set, get) => ({
      entries: [],

      postJournalEntry: (entryInput) => {
        const { entries } = get();

        // 1. Idempotency check:
        const referenceId = entryInput.referenceId;
        const entryId = entryInput.id;
        const existing = entries.find(
          (e) => (referenceId && e.referenceId === referenceId) || (entryId && e.id === entryId)
        );
        if (existing) {
          return existing;
        }

        // 2. Minimum multi-leg structure verification
        if (!entryInput.lines || entryInput.lines.length < 2) {
          throw new Error('Journal entry must contain at least 2 legs.');
        }

        // 3. Line validation (no negative figures, must be valid currency values)
        for (const line of entryInput.lines) {
          if (line.debit < 0 || line.credit < 0) {
            throw new Error(
              `Invalid line amount: debit and credit cannot be negative. Account: ${line.accountCode}`
            );
          }
          if (typeof line.debit !== 'number' || typeof line.credit !== 'number') {
            throw new Error(
              `Line debit and credit amounts must be numeric. Account: ${line.accountCode}`
            );
          }
        }

        // 4. Double-entry balancing invariant: sum(debits) === sum(credits)
        const totalDebits = Number(
          entryInput.lines.reduce((sum, l) => sum + (l.debit || 0), 0).toFixed(2)
        );
        const totalCredits = Number(
          entryInput.lines.reduce((sum, l) => sum + (l.credit || 0), 0).toFixed(2)
        );

        const delta = Number(Math.abs(totalDebits - totalCredits).toFixed(2));
        if (delta > 0.001) {
          throw new UnbalancedJournalEntryError(totalDebits, totalCredits, referenceId || entryId);
        }

        const now = new Date().toISOString();
        const finalId = entryId || `JE-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
        const finalReferenceId = referenceId || `REF-${Date.now()}`;

        const finalLines: JournalEntryLine[] = entryInput.lines.map((l, idx) => ({
          ...l,
          id: l.id || `${finalId}-L${idx + 1}`,
          debit: Number(l.debit.toFixed(2)),
          credit: Number(l.credit.toFixed(2)),
        }));

        const finalEntry: JournalEntry = {
          id: finalId,
          referenceId: finalReferenceId,
          date: entryInput.date || now,
          description: entryInput.description,
          lines: finalLines,
          metadata: entryInput.metadata,
          postedAt: now,
        };

        set((state) => ({
          entries: [...state.entries, finalEntry],
        }));

        return finalEntry;
      },

      postIntakeDelivery: (delivery) => {
        const referenceId = delivery.referenceId || `INTAKE-${delivery.ticketNumber}`;

        // Idempotency check
        const existing = get().entries.find((e) => e.referenceId === referenceId);
        if (existing) {
          return existing;
        }

        const gross = Number(delivery.grossValueKes.toFixed(2));
        const advance = Number(delivery.advancePaidKes.toFixed(2));
        const cess = Number(delivery.cessAmountKes.toFixed(2));
        const commission = Number(delivery.commissionKes.toFixed(2));

        // Retained Balance Credited to Farmer Payable:
        // Gross Value - (Advance Paid + County Cess + Society Commission)
        const retainedBalance = Number((gross - (advance + cess + commission)).toFixed(2));

        // Construct multi-leg balanced journal entry
        const lines: JournalEntryLine[] = [
          {
            id: `${referenceId}-inv`,
            accountCode: 'INVENTORY_CHERRY',
            debit: gross,
            credit: 0,
            ticketNumber: delivery.ticketNumber,
            description: `Cherry intake ticket #${delivery.ticketNumber} from ${delivery.farmerName}`,
          },
          {
            id: `${referenceId}-flt`,
            accountCode: 'MOBILE_MONEY_FLOAT',
            debit: 0,
            credit: advance,
            ticketNumber: delivery.ticketNumber,
            description: `Instant advance disbursement for #${delivery.ticketNumber}`,
          },
          {
            id: `${referenceId}-cess`,
            accountCode: 'CESS_PAYABLE',
            debit: 0,
            credit: cess,
            ticketNumber: delivery.ticketNumber,
            description: `County produce cess on #${delivery.ticketNumber}`,
          },
          {
            id: `${referenceId}-comm`,
            accountCode: 'SOCIETY_COMMISSION_PAYABLE',
            debit: 0,
            credit: commission,
            ticketNumber: delivery.ticketNumber,
            description: `Society milling & marketing commission on #${delivery.ticketNumber}`,
          },
          {
            id: `${referenceId}-pay`,
            accountCode: 'FARMER_PAYABLE',
            debit: retainedBalance < 0 ? Math.abs(retainedBalance) : 0,
            credit: retainedBalance >= 0 ? retainedBalance : 0,
            memberNumber: delivery.memberNumber,
            farmerName: delivery.farmerName,
            ticketNumber: delivery.ticketNumber,
            description: `Farmer retained balance for ticket #${delivery.ticketNumber}`,
          },
        ];

        return get().postJournalEntry({
          referenceId,
          date: delivery.date,
          description: `Intake delivery #${delivery.ticketNumber} - ${delivery.farmerName} (${delivery.memberNumber})`,
          lines,
          metadata: {
            type: 'INTAKE_DELIVERY',
            ticketNumber: delivery.ticketNumber,
            memberNumber: delivery.memberNumber,
            farmerName: delivery.farmerName,
            grossValueKes: gross,
            advancePaidKes: advance,
            cessAmountKes: cess,
            commissionKes: commission,
            retainedBalanceKes: retainedBalance,
          },
        });
      },

      postReconciliationAdjustment: (adjustment) => {
        const referenceId =
          adjustment.referenceId || `ADJ-${adjustment.ticketNumber}-${adjustment.adjustmentType}`;

        // Idempotency check
        const existing = get().entries.find((e) => e.referenceId === referenceId);
        if (existing) {
          return existing;
        }

        const absAmount = Number(Math.abs(adjustment.amountKes).toFixed(2));
        if (absAmount <= 0) {
          throw new Error('Reconciliation adjustment amount must be greater than zero.');
        }

        // Look up ticket details if not provided
        let memberNumber = adjustment.memberNumber;
        let farmerName = adjustment.farmerName;
        if (!memberNumber || !farmerName) {
          const originalEntry = get().entries.find(
            (e) =>
              e.metadata?.ticketNumber === adjustment.ticketNumber ||
              e.lines.some((l) => l.ticketNumber === adjustment.ticketNumber)
          );
          if (originalEntry) {
            memberNumber = memberNumber || originalEntry.metadata?.memberNumber;
            farmerName = farmerName || originalEntry.metadata?.farmerName;
          }
        }

        let debitAccount: AccountCode;
        let creditAccount: AccountCode;

        if (adjustment.debitAccount && adjustment.creditAccount) {
          debitAccount = adjustment.debitAccount;
          creditAccount = adjustment.creditAccount;
        } else if (adjustment.amountKes >= 0) {
          // Positive adjustment: increases inventory valuation & increases farmer payable
          debitAccount = 'INVENTORY_CHERRY';
          creditAccount = 'FARMER_PAYABLE';
        } else {
          // Negative adjustment: decreases farmer payable & decreases inventory valuation
          debitAccount = 'FARMER_PAYABLE';
          creditAccount = 'INVENTORY_CHERRY';
        }

        const lines: JournalEntryLine[] = [
          {
            id: `${referenceId}-deb`,
            accountCode: debitAccount,
            debit: absAmount,
            credit: 0,
            ticketNumber: adjustment.ticketNumber,
            memberNumber: debitAccount === 'FARMER_PAYABLE' ? memberNumber : undefined,
            farmerName: debitAccount === 'FARMER_PAYABLE' ? farmerName : undefined,
            description: `Reconciliation ${adjustment.adjustmentType} on #${adjustment.ticketNumber}: ${adjustment.reason}`,
          },
          {
            id: `${referenceId}-crd`,
            accountCode: creditAccount,
            debit: 0,
            credit: absAmount,
            ticketNumber: adjustment.ticketNumber,
            memberNumber: creditAccount === 'FARMER_PAYABLE' ? memberNumber : undefined,
            farmerName: creditAccount === 'FARMER_PAYABLE' ? farmerName : undefined,
            description: `Reconciliation ${adjustment.adjustmentType} on #${adjustment.ticketNumber}: ${adjustment.reason}`,
          },
        ];

        return get().postJournalEntry({
          referenceId,
          date: adjustment.date,
          description: `Reconciliation adjustment (${adjustment.adjustmentType}) for ticket #${adjustment.ticketNumber}: ${adjustment.reason}`,
          lines,
          metadata: {
            type: 'RECONCILIATION_ADJUSTMENT',
            ticketNumber: adjustment.ticketNumber,
            adjustmentType: adjustment.adjustmentType,
            amountKes: adjustment.amountKes,
            reason: adjustment.reason,
            memberNumber,
            farmerName,
          },
        });
      },

      postFarmerPayout: (payout) => {
        const referenceId = payout.referenceId;
        const existing = get().entries.find((e) => e.referenceId === referenceId);
        if (existing) {
          return existing;
        }

        const amount = Number(payout.amountKes.toFixed(2));
        const fee = Number((payout.feeKes || 0).toFixed(2));
        const sourceAccount = payout.sourceAccount || 'MOBILE_MONEY_FLOAT';

        const lines: JournalEntryLine[] = [
          {
            id: `${referenceId}-pay`,
            accountCode: 'FARMER_PAYABLE',
            debit: amount,
            credit: 0,
            memberNumber: payout.memberNumber,
            farmerName: payout.farmerName,
            description: payout.description || `Disbursement payout to ${payout.farmerName}`,
          },
          {
            id: `${referenceId}-src`,
            accountCode: sourceAccount,
            debit: 0,
            credit: amount,
            description: `Payout funding from ${sourceAccount}`,
          },
        ];

        if (fee > 0) {
          lines.push(
            {
              id: `${referenceId}-fee`,
              accountCode: 'MNO_TRANSACTION_FEES',
              debit: fee,
              credit: 0,
              description: `MNO transaction fee for payout to ${payout.farmerName}`,
            },
            {
              id: `${referenceId}-feecrd`,
              accountCode: sourceAccount,
              debit: 0,
              credit: fee,
              description: `MNO tariff deducted from ${sourceAccount}`,
            }
          );
        }

        return get().postJournalEntry({
          referenceId,
          date: payout.date,
          description:
            payout.description || `Farmer payout to ${payout.farmerName} (${payout.memberNumber})`,
          lines,
          metadata: {
            type: 'FARMER_PAYOUT',
            memberNumber: payout.memberNumber,
            farmerName: payout.farmerName,
            amountKes: amount,
            feeKes: fee,
          },
        });
      },

      topUpFloat: (topup) => {
        const referenceId = topup.referenceId;
        const existing = get().entries.find((e) => e.referenceId === referenceId);
        if (existing) {
          return existing;
        }

        const amount = Number(topup.amountKes.toFixed(2));
        const sourceAccount = topup.sourceAccount || 'BANK_SETTLEMENT_RECEIVABLE';

        const lines: JournalEntryLine[] = [
          {
            id: `${referenceId}-flt`,
            accountCode: 'MOBILE_MONEY_FLOAT',
            debit: amount,
            credit: 0,
            description: topup.description || `Float top-up from ${sourceAccount}`,
          },
          {
            id: `${referenceId}-src`,
            accountCode: sourceAccount,
            debit: 0,
            credit: amount,
            description: topup.description || `Transfer to mobile float`,
          },
        ];

        return get().postJournalEntry({
          referenceId,
          description:
            topup.description ||
            `Float top-up KES ${amount.toLocaleString()} from ${sourceAccount}`,
          lines,
          metadata: {
            type: 'FLOAT_TOPUP',
            amountKes: amount,
            sourceAccount,
          },
        });
      },

      getAccountBalances: () => {
        const { entries } = get();
        const balances: Record<AccountCode, number> = {
          INVENTORY_CHERRY: 0,
          MOBILE_MONEY_FLOAT: 0,
          BANK_SETTLEMENT_RECEIVABLE: 0,
          FARMER_PAYABLE: 0,
          CESS_PAYABLE: 0,
          SOCIETY_COMMISSION_PAYABLE: 0,
          ADVANCE_PAYOUT_EXPENSE: 0,
          MNO_TRANSACTION_FEES: 0,
          MEMBER_EQUITY: 0,
        };

        for (const entry of entries) {
          for (const line of entry.lines) {
            const def = CHART_OF_ACCOUNTS[line.accountCode];
            if (!def) continue;

            if (def.normalBalance === 'DEBIT') {
              balances[line.accountCode] += (line.debit || 0) - (line.credit || 0);
            } else {
              balances[line.accountCode] += (line.credit || 0) - (line.debit || 0);
            }
          }
        }

        for (const code of Object.keys(balances) as AccountCode[]) {
          balances[code] = Number(balances[code].toFixed(2));
        }

        return balances;
      },

      getDetailedAccountBalances: () => {
        const { entries } = get();
        const details: Record<
          AccountCode,
          { debit: number; credit: number; netBalance: number; normalBalance: NormalBalance }
        > = {
          INVENTORY_CHERRY: { debit: 0, credit: 0, netBalance: 0, normalBalance: 'DEBIT' },
          MOBILE_MONEY_FLOAT: { debit: 0, credit: 0, netBalance: 0, normalBalance: 'DEBIT' },
          BANK_SETTLEMENT_RECEIVABLE: {
            debit: 0,
            credit: 0,
            netBalance: 0,
            normalBalance: 'DEBIT',
          },
          FARMER_PAYABLE: { debit: 0, credit: 0, netBalance: 0, normalBalance: 'CREDIT' },
          CESS_PAYABLE: { debit: 0, credit: 0, netBalance: 0, normalBalance: 'CREDIT' },
          SOCIETY_COMMISSION_PAYABLE: {
            debit: 0,
            credit: 0,
            netBalance: 0,
            normalBalance: 'CREDIT',
          },
          ADVANCE_PAYOUT_EXPENSE: { debit: 0, credit: 0, netBalance: 0, normalBalance: 'DEBIT' },
          MNO_TRANSACTION_FEES: { debit: 0, credit: 0, netBalance: 0, normalBalance: 'DEBIT' },
          MEMBER_EQUITY: { debit: 0, credit: 0, netBalance: 0, normalBalance: 'CREDIT' },
        };

        for (const entry of entries) {
          for (const line of entry.lines) {
            if (!details[line.accountCode]) continue;
            details[line.accountCode].debit += line.debit || 0;
            details[line.accountCode].credit += line.credit || 0;
          }
        }

        for (const code of Object.keys(details) as AccountCode[]) {
          const item = details[code];
          item.debit = Number(item.debit.toFixed(2));
          item.credit = Number(item.credit.toFixed(2));
          if (item.normalBalance === 'DEBIT') {
            item.netBalance = Number((item.debit - item.credit).toFixed(2));
          } else {
            item.netBalance = Number((item.credit - item.debit).toFixed(2));
          }
        }

        return details;
      },

      getFarmerStatement: (memberNumber: string) => {
        const { entries } = get();

        let runningBalance = 0;
        let farmerName = '';
        let totalGrossDeliveredKes = 0;
        let totalAdvancesReceivedKes = 0;
        let totalCessDeductedKes = 0;
        let totalCommissionDeductedKes = 0;
        let totalPaidOutKes = 0;

        const statementLines: FarmerStatementLine[] = [];

        for (const entry of entries) {
          // Accumulate intake aggregates if this entry belongs to the member
          if (entry.metadata?.memberNumber === memberNumber) {
            farmerName = farmerName || entry.metadata?.farmerName || '';
            if (entry.metadata.type === 'INTAKE_DELIVERY') {
              totalGrossDeliveredKes += entry.metadata.grossValueKes || 0;
              totalAdvancesReceivedKes += entry.metadata.advancePaidKes || 0;
              totalCessDeductedKes += entry.metadata.cessAmountKes || 0;
              totalCommissionDeductedKes += entry.metadata.commissionKes || 0;
            }
          }

          // Filter lines on FARMER_PAYABLE for this specific member
          for (const line of entry.lines) {
            const isMemberPayableLine =
              line.accountCode === 'FARMER_PAYABLE' &&
              (line.memberNumber === memberNumber || entry.metadata?.memberNumber === memberNumber);

            if (isMemberPayableLine) {
              farmerName = farmerName || line.farmerName || entry.metadata?.farmerName || '';

              const debit = line.debit || 0;
              const credit = line.credit || 0;

              // For a liability account (FARMER_PAYABLE):
              // Credit increases payable (co-op owes farmer).
              // Debit decreases payable (disbursement to farmer or checkoff deduction).
              runningBalance = Number((runningBalance + credit - debit).toFixed(2));

              if (entry.metadata?.type === 'FARMER_PAYOUT') {
                totalPaidOutKes += debit;
              }

              statementLines.push({
                id: line.id || `${entry.id}-${statementLines.length}`,
                entryId: entry.id,
                referenceId: entry.referenceId,
                ticketNumber: line.ticketNumber || entry.metadata?.ticketNumber,
                date: entry.date,
                description: line.description || entry.description,
                accountCode: line.accountCode,
                debitKes: debit,
                creditKes: credit,
                runningBalanceKes: runningBalance,
              });
            }
          }
        }

        return {
          memberNumber,
          farmerName: farmerName || 'Cooperative Member',
          currentPayableBalanceKes: Number(runningBalance.toFixed(2)),
          totalGrossDeliveredKes: Number(totalGrossDeliveredKes.toFixed(2)),
          totalAdvancesReceivedKes: Number(totalAdvancesReceivedKes.toFixed(2)),
          totalCessDeductedKes: Number(totalCessDeductedKes.toFixed(2)),
          totalCommissionDeductedKes: Number(totalCommissionDeductedKes.toFixed(2)),
          totalPaidOutKes: Number(totalPaidOutKes.toFixed(2)),
          lines: statementLines,
        };
      },

      verifyLedgerIntegrity: () => {
        const { entries } = get();
        let totalDebits = 0;
        let totalCredits = 0;
        const unbalancedEntries: string[] = [];

        for (const entry of entries) {
          const entryDebits = Number(
            entry.lines.reduce((acc, l) => acc + (l.debit || 0), 0).toFixed(2)
          );
          const entryCredits = Number(
            entry.lines.reduce((acc, l) => acc + (l.credit || 0), 0).toFixed(2)
          );

          if (Math.abs(entryDebits - entryCredits) > 0.001) {
            unbalancedEntries.push(entry.id);
          }

          totalDebits += entryDebits;
          totalCredits += entryCredits;
        }

        totalDebits = Number(totalDebits.toFixed(2));
        totalCredits = Number(totalCredits.toFixed(2));
        const imbalanceDelta = Number(Math.abs(totalDebits - totalCredits).toFixed(2));

        return {
          isValid: imbalanceDelta === 0 && unbalancedEntries.length === 0,
          totalDebits,
          totalCredits,
          imbalanceDelta,
          entryCount: entries.length,
          unbalancedEntries,
        };
      },

      resetLedger: () => {
        set({ entries: [] });
      },
    }),
    {
      name: 'kilimo-ledger-storage',
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
