/**
 * Kilimo AI — M-Pesa/bank statement ↔ b2c_payments reconciliation.
 *
 * Parses statement text (CSV-ish rows) into candidate transactions and
 * matches them against authoritative b2c_payments rows by normalized
 * MSISDN + amount. This is real reconciliation: it never invents matches,
 * and rows it cannot parse are reported as unparsed rather than dropped.
 */

import { defaultMobileMoneyGateway } from '../payments/mobileMoneyGateway';

export interface StatementTxn {
  phone?: string;
  amount: number;
  reference?: string;
}

export interface StatementParseResult {
  txns: StatementTxn[];
  unparsedRows: number;
}

const PHONE_RE = /(?:\+?254|0)?([17]\d{8})/;
const AMOUNT_RE = /\d[\d,]*\.?\d*/g;

function toMsisdn(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const normalized = defaultMobileMoneyGateway.normalizePhoneNumber(raw);
  return normalized && normalized.length >= 10 ? normalized : undefined;
}

/** Extract phone + amount candidates from one statement line. */
function parseLine(line: string): StatementTxn | null {
  const phoneMatch = line.match(PHONE_RE);
  const amounts = (line.match(AMOUNT_RE) ?? [])
    .map((m) => parseFloat(m.replace(/,/g, '')))
    .filter((n) => !Number.isNaN(n) && n > 0 && n < 10_000_000);
  // The settlement amount is typically the largest plausible figure that
  // is not a date component; prefer values >= 10 to skip date fragments.
  const amount = amounts.filter((n) => n >= 10).sort((a, b) => b - a)[0];
  if (!phoneMatch && amount === undefined) return null;
  return {
    phone: toMsisdn(phoneMatch?.[0]),
    amount: amount ?? 0,
    reference: undefined,
  };
}

export function parseStatementText(text: string): StatementParseResult {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const txns: StatementTxn[] = [];
  let unparsedRows = 0;
  for (const line of lines) {
    // Skip pure header rows (no digits at all).
    if (!/\d/.test(line)) continue;
    const txn = parseLine(line);
    if (txn && (txn.phone || txn.amount > 0)) txns.push(txn);
    else unparsedRows += 1;
  }
  return { txns, unparsedRows };
}

export interface PaymentRow {
  recipient_msisdn?: string;
  recipientMsisdn?: string;
  amount?: number;
  status?: string;
}

export interface ReconciliationOutcome {
  matchedCount: number;
  unmatchedStatementCount: number;
  missingPaymentCount: number;
  matchedAmount: number;
  /** b2c_payments statuses considered settled/expected for matching. */
  paymentStatusesConsidered: string[];
}

const MATCHABLE_PAYMENT_STATUSES = new Set(['DISPATCHED', 'PROCESSING', 'COMPLETED']);

/**
 * Match parsed statement transactions against payout payment rows.
 * A statement row matches a payment when normalized phone AND amount
 * agree (exact to the shilling — statements and records should both be
 * whole-KES figures; a tolerance would hide real discrepancies).
 */
export function reconcileStatement(
  txns: StatementTxn[],
  payments: PaymentRow[]
): ReconciliationOutcome {
  const eligible = payments.filter((p) =>
    MATCHABLE_PAYMENT_STATUSES.has(String(p.status ?? ''))
  );
  const consumed = new Set<number>();
  let matchedCount = 0;
  let matchedAmount = 0;

  for (const txn of txns) {
    if (!txn.phone || txn.amount <= 0) continue;
    const idx = eligible.findIndex(
      (p, i) =>
        !consumed.has(i) &&
        toMsisdn(String(p.recipient_msisdn ?? p.recipientMsisdn ?? '')) === txn.phone &&
        Math.abs(Number(p.amount) - txn.amount) < 0.5
    );
    if (idx >= 0) {
      consumed.add(idx);
      matchedCount += 1;
      matchedAmount += txn.amount;
    }
  }

  return {
    matchedCount,
    unmatchedStatementCount: txns.length - matchedCount,
    missingPaymentCount: eligible.length - matchedCount,
    matchedAmount,
    paymentStatusesConsidered: [...MATCHABLE_PAYMENT_STATUSES],
  };
}
