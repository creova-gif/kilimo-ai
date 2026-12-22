/**
 * RillField — Cooperative Ledger & Reconciliation Engine
 *
 * Beachhead: Kenya Coffee Cooperatives & Wet Mills (Othaya, Gatugi, Nyeri, Embu)
 * Supports automated multi-channel statement parsing (Safaricom M-Pesa B2C,
 * Airtel Money, PawaPay) and 2-way / 3-way reconciliation against local
 * weighbridge intake deliveries and treasurer payment advances.
 */

import { formatMoney, MARKETS } from '../markets';

export type StatementProvider = 'MPESA_B2C' | 'AIRTEL_MONEY' | 'PAWAPAY';

export type DiscrepancyClassification =
  | 'MATCHED'
  | 'UNMATCHED_STATEMENT_ROW'
  | 'UNSETTLED_INTAKE'
  | 'AMOUNT_MISMATCH'
  | 'DUPLICATE_DISBURSEMENT'
  | 'FLOAT_LOW';

export interface StatementRecord {
  receiptNo: string;
  completionTime: string;
  details: string;
  status: string;
  paidIn: number;
  withdrawn: number;
  balance: number;
  otherPartyInfo?: string;
  recipientPhone?: string;
  recipientName?: string;
  provider: StatementProvider;
  rawRow?: Record<string, string>;
}

export interface LocalIntakeRecord {
  ticketId: string;
  farmerMemberNumber?: string;
  farmerName: string;
  farmerPhone: string;
  commodity?: string;
  grossWeightKg?: number;
  tareWeightKg?: number;
  netWeightKg?: number;
  advanceAmountKes: number;
  disbursedLocally: boolean;
  disbursementStatus?: 'QUEUED' | 'DISPATCHED' | 'SETTLED' | 'COMPLETED' | 'PENDING';
  transactionId?: string;
  timestamp: string;
}

export interface ReconciliationOptions {
  floatThresholdKes?: number; // default: 50,000 KES
  toleranceWindowMinutes?: number; // default: 1440 (24 hours)
  nameSimilarityThreshold?: number; // default: 0.75
  provider?: StatementProvider;
}

export interface ReconciliationItem {
  id: string;
  classification: DiscrepancyClassification;
  statementRecord?: StatementRecord;
  intakeRecord?: LocalIntakeRecord;
  matchedScore?: number; // 0.0 to 1.0 confidence
  varianceKes: number; // statement withdrawn - intake advance
  reason: string;
}

export interface ReconciliationSummary {
  totalStatementDisbursed: number;
  totalIntakeAdvance: number;
  matchedCount: number;
  discrepancyCount: number;
  netVarianceKes: number;
  floatWarning: {
    triggered: boolean;
    thresholdKes: number;
    lowestBalanceKes: number;
    warningMessage?: string;
  };
}

export interface ReconciliationReport {
  reconciliationId: string;
  generatedAt: string;
  provider: StatementProvider;
  totalStatementDisbursed: number;
  totalIntakeAdvance: number;
  matchedCount: number;
  discrepancyCount: number;
  netVarianceKes: number;
  floatWarning: {
    triggered: boolean;
    thresholdKes: number;
    lowestBalanceKes: number;
    warningMessage?: string;
  };
  summary: ReconciliationSummary;
  matchedItems: ReconciliationItem[];
  discrepancies: ReconciliationItem[];
  allClassifiedItems: ReconciliationItem[];
}

export interface ReconciliationParams {
  statementRecords: StatementRecord[] | string;
  intakeRecords: (LocalIntakeRecord | any)[];
  options?: ReconciliationOptions;
}

/**
 * Normalizes East African phone numbers into standard MSISDN (e.g. 254712345678).
 */
export function normalizePhone(phone: string | undefined | null): string {
  if (!phone) return '';
  // Handle (0) trunk prefix notation like +254 (0) 712...
  let cleaned = phone.replace(/\(0\)/g, '').replace(/[\s\-()+]/g, '');

  // If starts with 2540, strip the 0
  if (cleaned.startsWith('2540') && cleaned.length === 13) {
    cleaned = `254${cleaned.substring(4)}`;
  }

  // Kenya (+254)
  if (cleaned.startsWith('254') && cleaned.length === 12) return cleaned;
  if (cleaned.startsWith('0') && cleaned.length === 10) {
    return `254${cleaned.substring(1)}`;
  }
  if ((cleaned.startsWith('7') || cleaned.startsWith('1')) && cleaned.length === 9) {
    return `254${cleaned}`;
  }

  // Tanzania (+255)
  if (cleaned.startsWith('2550') && cleaned.length === 13) {
    cleaned = `255${cleaned.substring(4)}`;
  }
  if (cleaned.startsWith('255') && cleaned.length === 12) return cleaned;
  if (
    cleaned.startsWith('0') &&
    cleaned.length === 10 &&
    (cleaned.startsWith('07') || cleaned.startsWith('06'))
  ) {
    return `255${cleaned.substring(1)}`;
  }

  // Uganda (+256)
  if (cleaned.startsWith('2560') && cleaned.length === 13) {
    cleaned = `256${cleaned.substring(4)}`;
  }
  if (cleaned.startsWith('256') && cleaned.length === 12) return cleaned;
  if (cleaned.startsWith('0') && cleaned.length === 10 && cleaned.startsWith('07')) {
    return `256${cleaned.substring(1)}`;
  }

  return cleaned;
}

/**
 * Parses numeric currency strings safely handling commas and currency codes.
 */
export function parseCurrencyAmount(val: string | number | undefined | null): number {
  if (val === undefined || val === null) return 0;
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  const str = String(val).trim();
  if (str === '' || str === '-' || str === '--') return 0;
  const cleaned = str.replace(/[^0-9.-]/g, '');
  const parsed = parseFloat(cleaned);
  return isNaN(parsed) ? 0 : parsed;
}

/**
 * RFC 4180 compliant CSV parser with support for multi-line quotes and escaped quotes.
 */
export function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let insideQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const char = csvText[i];
    const nextChar = csvText[i + 1];

    if (insideQuotes) {
      if (char === '"') {
        if (nextChar === '"') {
          currentField += '"';
          i++; // skip escaped quote
        } else {
          insideQuotes = false;
        }
      } else {
        currentField += char;
      }
    } else {
      if (char === '"') {
        insideQuotes = true;
      } else if (char === ',') {
        currentRow.push(currentField.trim());
        currentField = '';
      } else if (char === '\r') {
        if (nextChar === '\n') i++;
        currentRow.push(currentField.trim());
        if (currentRow.some((cell) => cell.length > 0)) {
          rows.push(currentRow);
        }
        currentRow = [];
        currentField = '';
      } else if (char === '\n') {
        currentRow.push(currentField.trim());
        if (currentRow.some((cell) => cell.length > 0)) {
          rows.push(currentRow);
        }
        currentRow = [];
        currentField = '';
      } else {
        currentField += char;
      }
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((cell) => cell.length > 0)) {
      rows.push(currentRow);
    }
  }

  return rows;
}

/**
 * Extracts phone and name components from Safaricom "Other Party Info" or "Details"
 * e.g. "254712345678 - ZAWADI OTIENO", "0712345678 - MAMA ZAWADI OTIENO", or "Business Payment to 254712345678 - John Kamau"
 */
export function extractPartyDetails(text: string | undefined): { phone: string; name: string } {
  if (!text) return { phone: '', name: '' };

  const phoneMatch = text.match(/(\+?254\d{9}|0[17]\d{8}|254[17]\d{8}|\+?255\d{9}|\+?256\d{9})/);
  const rawPhone = phoneMatch ? phoneMatch[0] : '';
  const phone = normalizePhone(rawPhone);

  let name: string;
  if (text.includes('-')) {
    const parts = text.split('-');
    // Usually the name is after the first dash
    name = parts.slice(1).join('-').trim();
  } else if (phoneMatch) {
    // If no dash, strip the phone part and prefixes like "Business Payment to"
    name = text
      .replace(phoneMatch[0], '')
      .replace(
        /^(Business\s*Payment|Salary\s*Payment|Payment\s*to|Bulk\s*Disbursement\s*to)\s*(to|for)?/i,
        ''
      )
      .trim();
  } else {
    name = text.trim();
  }

  return { phone, name };
}

/**
 * Standard Safaricom M-Pesa B2C Statement Parser
 * Expected headers: Receipt No., Completion Time, Details, Transaction Status, Paid In, Withdrawn, Balance, Other Party Info
 */
export function parseSafaricomCsv(csvContent: string): StatementRecord[] {
  const rows = parseCsvRows(csvContent);
  if (rows.length === 0) return [];

  // Locate the header row
  let headerIndex = -1;
  for (let i = 0; i < rows.length; i++) {
    const rowStr = rows[i].map((c) => c.toLowerCase()).join(' ');
    if (
      rowStr.includes('receipt no') ||
      (rowStr.includes('receipt') && rowStr.includes('details'))
    ) {
      headerIndex = i;
      break;
    }
  }

  if (headerIndex === -1) {
    // Fall back to first row
    headerIndex = 0;
  }

  const headers = rows[headerIndex].map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const getCol = (names: string[]): number => {
    return headers.findIndex((h) => names.some((n) => h.includes(n)));
  };

  const receiptCol = getCol(['receiptno', 'receipt', 'txnid', 'transactionid']);
  const timeCol = getCol(['completiontime', 'transactiontime', 'date', 'time']);
  const detailsCol = getCol(['details', 'description', 'remarks']);
  const statusCol = getCol(['transactionstatus', 'status']);
  const paidInCol = getCol(['paidin', 'credit']);
  const withdrawnCol = getCol(['withdrawn', 'debit', 'paidout', 'amount']);
  const balanceCol = getCol(['balance', 'runningbalance']);
  const otherPartyCol = getCol([
    'otherpartyinfo',
    'otherparty',
    'party',
    'recipient',
    'beneficiary',
  ]);

  const records: StatementRecord[] = [];

  for (let i = headerIndex + 1; i < rows.length; i++) {
    const row = rows[i];
    if (row.length === 0 || !row[receiptCol]) continue;

    const receiptNo = row[receiptCol]?.trim() || '';
    if (!receiptNo || receiptNo.toLowerCase() === 'receipt no.') continue;

    const completionTime = timeCol >= 0 ? row[timeCol]?.trim() || '' : '';
    const details = detailsCol >= 0 ? row[detailsCol]?.trim() || '' : '';
    const status = statusCol >= 0 ? row[statusCol]?.trim() || 'Completed' : 'Completed';
    const paidIn = paidInCol >= 0 ? parseCurrencyAmount(row[paidInCol]) : 0;
    const withdrawn = withdrawnCol >= 0 ? parseCurrencyAmount(row[withdrawnCol]) : 0;
    const balance = balanceCol >= 0 ? parseCurrencyAmount(row[balanceCol]) : 0;
    const otherPartyInfo = otherPartyCol >= 0 ? row[otherPartyCol]?.trim() : '';

    const { phone: partyPhone, name: partyName } = extractPartyDetails(otherPartyInfo || details);

    records.push({
      receiptNo,
      completionTime,
      details,
      status,
      paidIn,
      withdrawn,
      balance,
      otherPartyInfo,
      recipientPhone: partyPhone,
      recipientName: partyName,
      provider: 'MPESA_B2C',
      rawRow: Object.fromEntries(headers.map((h, idx) => [h, row[idx] || ''])),
    });
  }

  return records;
}

/**
 * Airtel Money B2C Statement Parser
 */
export function parseAirtelCsv(csvContent: string): StatementRecord[] {
  const rows = parseCsvRows(csvContent);
  if (rows.length === 0) return [];

  let headerIndex = 0;
  for (let i = 0; i < rows.length; i++) {
    const rowStr = rows[i].map((c) => c.toLowerCase()).join(' ');
    if (
      rowStr.includes('transaction id') ||
      rowStr.includes('trans id') ||
      rowStr.includes('airtel')
    ) {
      headerIndex = i;
      break;
    }
  }

  const headers = rows[headerIndex].map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const getCol = (names: string[]): number => {
    return headers.findIndex((h) => names.some((n) => h.includes(n)));
  };

  const receiptCol = getCol(['transactionid', 'transid', 'reference', 'receiptno', 'receipt']);
  const timeCol = getCol(['datetime', 'timestamp', 'date', 'completiontime']);
  const detailsCol = getCol(['description', 'details', 'remarks']);
  const statusCol = getCol(['status', 'state']);
  const debitCol = getCol(['debit', 'amount', 'withdrawn', 'paidout']);
  const balanceCol = getCol(['balance', 'runningbalance']);
  const phoneCol = getCol(['beneficiaryphone', 'recipientphone', 'phone', 'msisdn']);
  const nameCol = getCol(['beneficiaryname', 'recipientname', 'name', 'farmer']);

  const records: StatementRecord[] = [];

  for (let i = headerIndex + 1; i < rows.length; i++) {
    const row = rows[i];
    if (row.length === 0) continue;
    const receiptNo = (receiptCol >= 0 ? row[receiptCol] : row[0])?.trim() || '';
    if (!receiptNo) continue;

    const completionTime = timeCol >= 0 ? row[timeCol]?.trim() || '' : '';
    const details = detailsCol >= 0 ? row[detailsCol]?.trim() || '' : '';
    const status = statusCol >= 0 ? row[statusCol]?.trim() || 'Completed' : 'Completed';
    const withdrawn = debitCol >= 0 ? parseCurrencyAmount(row[debitCol]) : 0;
    const balance = balanceCol >= 0 ? parseCurrencyAmount(row[balanceCol]) : 0;
    const rawPhone = phoneCol >= 0 ? row[phoneCol]?.trim() || '' : '';
    const recipientPhone = normalizePhone(rawPhone);
    const recipientName = nameCol >= 0 ? row[nameCol]?.trim() || '' : '';

    records.push({
      receiptNo,
      completionTime,
      details,
      status,
      paidIn: 0,
      withdrawn,
      balance,
      otherPartyInfo: recipientName ? `${recipientPhone} - ${recipientName}` : recipientPhone,
      recipientPhone,
      recipientName,
      provider: 'AIRTEL_MONEY',
      rawRow: Object.fromEntries(headers.map((h, idx) => [h, row[idx] || ''])),
    });
  }

  return records;
}

/**
 * PawaPay Statement / Ledger Parser
 */
export function parsePawaPayCsv(csvContent: string): StatementRecord[] {
  const rows = parseCsvRows(csvContent);
  if (rows.length === 0) return [];

  let headerIndex = 0;
  for (let i = 0; i < rows.length; i++) {
    const rowStr = rows[i].map((c) => c.toLowerCase()).join(' ');
    if (rowStr.includes('depositid') || rowStr.includes('payoutid') || rowStr.includes('pawapay')) {
      headerIndex = i;
      break;
    }
  }

  const headers = rows[headerIndex].map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const getCol = (names: string[]): number => {
    return headers.findIndex((h) => names.some((n) => h.includes(n)));
  };

  const receiptCol = getCol(['payoutid', 'depositid', 'transactionid', 'id']);
  const timeCol = getCol(['timestamp', 'createdat', 'date']);
  const statusCol = getCol(['status', 'state']);
  const amountCol = getCol(['amount', 'debit', 'withdrawn']);
  const balanceCol = getCol(['balance', 'runningbalance']);
  const phoneCol = getCol(['msisdn', 'recipient', 'payerphone', 'phone']);
  const nameCol = getCol(['recipientname', 'name', 'beneficiary']);

  const records: StatementRecord[] = [];

  for (let i = headerIndex + 1; i < rows.length; i++) {
    const row = rows[i];
    if (row.length === 0) continue;
    const receiptNo = (receiptCol >= 0 ? row[receiptCol] : row[0])?.trim() || '';
    if (!receiptNo) continue;

    const completionTime = timeCol >= 0 ? row[timeCol]?.trim() || '' : '';
    const status = statusCol >= 0 ? row[statusCol]?.trim() || 'COMPLETED' : 'COMPLETED';
    const withdrawn = amountCol >= 0 ? parseCurrencyAmount(row[amountCol]) : 0;
    const balance = balanceCol >= 0 ? parseCurrencyAmount(row[balanceCol]) : 0;
    const rawPhone = phoneCol >= 0 ? row[phoneCol]?.trim() || '' : '';
    const recipientPhone = normalizePhone(rawPhone);
    const recipientName = nameCol >= 0 ? row[nameCol]?.trim() || '' : '';

    records.push({
      receiptNo,
      completionTime,
      details: `PawaPay B2C Payout ${receiptNo}`,
      status,
      paidIn: 0,
      withdrawn,
      balance,
      otherPartyInfo: recipientName ? `${recipientPhone} - ${recipientName}` : recipientPhone,
      recipientPhone,
      recipientName,
      provider: 'PAWAPAY',
      rawRow: Object.fromEntries(headers.map((h, idx) => [h, row[idx] || ''])),
    });
  }

  return records;
}

/**
 * Polymorphic statement CSV parser with auto-detection of format.
 */
export function parseStatementCsv(
  csvContent: string,
  provider?: StatementProvider
): StatementRecord[] {
  if (provider === 'MPESA_B2C') return parseSafaricomCsv(csvContent);
  if (provider === 'AIRTEL_MONEY') return parseAirtelCsv(csvContent);
  if (provider === 'PAWAPAY') return parsePawaPayCsv(csvContent);

  // Auto-detect based on text signatures
  const lower = csvContent.slice(0, 1000).toLowerCase();
  if (lower.includes('pawapay') || lower.includes('payoutid') || lower.includes('depositid')) {
    return parsePawaPayCsv(csvContent);
  }
  if (lower.includes('airtel') || lower.includes('beneficiary')) {
    return parseAirtelCsv(csvContent);
  }
  return parseSafaricomCsv(csvContent);
}

/**
 * Normalizes farmer names: strips honorifics and non-alphanumeric characters.
 */
export function normalizeFarmerNameTokens(name: string | undefined): string[] {
  if (!name) return [];
  const HONORIFICS = new Set([
    'MAMA',
    'BABA',
    'MZEE',
    'MR',
    'MRS',
    'MS',
    'MISS',
    'DR',
    'PROF',
    'REV',
    'PASTOR',
    'PST',
    'HON',
    'ELDER',
    'ENG',
    'CHIEF',
  ]);

  const cleaned = name
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .trim();

  const rawTokens = cleaned.split(/\s+/).filter(Boolean);
  const filtered = rawTokens.filter((t) => !HONORIFICS.has(t));
  return filtered.length > 0 ? filtered : rawTokens;
}

/**
 * Levenshtein distance calculation for fuzzy string matching.
 */
export function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1, // deletion
        dp[i][j - 1] + 1, // insertion
        dp[i - 1][j - 1] + cost // substitution
      );
    }
  }

  return dp[m][n];
}

/**
 * Calculates similarity between two farmer names (0.0 to 1.0).
 * Handles titles (e.g. 'MAMA ZAWADI OTIENO' vs 'ZAWADI OTIENO'),
 * token permutations ('OTIENO ZAWADI' vs 'ZAWADI OTIENO'), and typo variations.
 */
export function calculateNameSimilarity(
  nameA: string | undefined,
  nameB: string | undefined
): number {
  if (!nameA || !nameB) return 0;
  const trimmedA = nameA.trim().toUpperCase();
  const trimmedB = nameB.trim().toUpperCase();
  if (trimmedA === trimmedB) return 1.0;

  const tokensA = normalizeFarmerNameTokens(nameA);
  const tokensB = normalizeFarmerNameTokens(nameB);
  if (tokensA.length === 0 || tokensB.length === 0) return 0;

  const strA = tokensA.join(' ');
  const strB = tokensB.join(' ');
  if (strA === strB) return 1.0;

  // Token set matching
  const setB = new Set(tokensB);

  let exactMatches = 0;
  let partialMatches = 0;

  for (const tA of tokensA) {
    if (setB.has(tA)) {
      exactMatches++;
    } else {
      // Check prefix / initial or minor typo on word
      for (const tB of tokensB) {
        if ((tA.length === 1 && tB.startsWith(tA)) || (tB.length === 1 && tA.startsWith(tB))) {
          partialMatches += 0.8;
          break;
        } else if (tA.length > 3 && tB.length > 3 && levenshteinDistance(tA, tB) === 1) {
          partialMatches += 0.85;
          break;
        }
      }
    }
  }

  const minTokens = Math.min(tokensA.length, tokensB.length);
  const maxTokens = Math.max(tokensA.length, tokensB.length);

  // If one name is a subset of the other (e.g. 'ZAWADI OTIENO' in 'MAMA ZAWADI OTIENO')
  const subsetScore = (exactMatches + partialMatches) / minTokens;
  const overlapScore = (exactMatches + partialMatches) / maxTokens;

  // Levenshtein on the joined strings
  const levDist = levenshteinDistance(strA, strB);
  const levSim = Math.max(0, 1 - levDist / Math.max(strA.length, strB.length));

  return Math.max(overlapScore, subsetScore * 0.95, levSim);
}

/**
 * Checks whether two timestamps fall within a given tolerance window (minutes).
 */
export function isWithinDateTolerance(
  timeA: string | Date | number | undefined,
  timeB: string | Date | number | undefined,
  toleranceMinutes: number = 1440
): boolean {
  if (!timeA || !timeB) return true; // if either is missing, allow fallback
  try {
    const parseTime = (val: string | Date | number): number => {
      if (typeof val === 'number') return val;
      if (val instanceof Date) return val.getTime();
      // Handle Safaricom format "YYYY-MM-DD HH:MM:SS"
      const iso = val.includes(' ') && !val.includes('T') ? val.replace(' ', 'T') : val;
      const ms = Date.parse(iso);
      return isNaN(ms) ? Date.parse(val) : ms;
    };

    const dateA = parseTime(timeA);
    const dateB = parseTime(timeB);

    if (isNaN(dateA) || isNaN(dateB)) return true; // relaxed if invalid date format
    const diffMs = Math.abs(dateA - dateB);
    return diffMs <= toleranceMinutes * 60 * 1000;
  } catch {
    return true;
  }
}

/**
 * Converts various local ticket types (EnterpriseDelivery or LocalIntakeRecord) into a standardized format.
 */
export function normalizeIntakeRecord(rec: LocalIntakeRecord | any): LocalIntakeRecord {
  const advance =
    typeof rec.advanceAmountKes === 'number'
      ? rec.advanceAmountKes
      : typeof rec.totalAdvanceKes === 'number'
        ? rec.totalAdvanceKes
        : typeof rec.advancePayoutKes === 'number'
          ? rec.advancePayoutKes
          : 0;

  return {
    ticketId: rec.ticketId || rec.id || 'TICKET-UNKNOWN',
    farmerMemberNumber: rec.farmerMemberNumber || rec.memberNumber || '',
    farmerName: rec.farmerName || '',
    farmerPhone: normalizePhone(rec.farmerPhone || rec.phone || ''),
    commodity: rec.commodity || 'coffee',
    grossWeightKg: rec.grossWeightKg,
    tareWeightKg: rec.tareWeightKg,
    netWeightKg: rec.netWeightKg,
    advanceAmountKes: advance,
    disbursedLocally:
      rec.disbursedLocally !== undefined
        ? Boolean(rec.disbursedLocally)
        : rec.syncStatus === 'synced' || rec.status === 'disbursed' || true,
    disbursementStatus:
      rec.disbursementStatus || (rec.syncStatus === 'synced' ? 'SETTLED' : 'DISPATCHED'),
    transactionId: rec.transactionId || rec.externalTransactionId,
    timestamp: rec.timestamp || rec.createdAt || new Date().toISOString(),
  };
}

/**
 * Core Reconciliation Engine
 */
export class ReconciliationEngine {
  private _defaultFloatThresholdKes: number;
  private _defaultToleranceWindowMinutes: number;
  private _defaultNameSimilarityThreshold: number;

  constructor(options?: ReconciliationOptions) {
    this._defaultFloatThresholdKes = options?.floatThresholdKes ?? 50000;
    this._defaultToleranceWindowMinutes = options?.toleranceWindowMinutes ?? 1440;
    this._defaultNameSimilarityThreshold = options?.nameSimilarityThreshold ?? 0.75;
  }

  /**
   * Reconciles statement records against local weighbridge deliveries and payment records.
   */
  public reconcile(params: ReconciliationParams): ReconciliationReport {
    const floatThreshold = params.options?.floatThresholdKes ?? this._defaultFloatThresholdKes;
    const toleranceMinutes =
      params.options?.toleranceWindowMinutes ?? this._defaultToleranceWindowMinutes;
    const similarityThreshold =
      params.options?.nameSimilarityThreshold ?? this._defaultNameSimilarityThreshold;

    let statementRecords: StatementRecord[];
    if (typeof params.statementRecords === 'string') {
      statementRecords = parseStatementCsv(params.statementRecords, params.options?.provider);
    } else {
      statementRecords = params.statementRecords;
    }

    const intakeRecords = params.intakeRecords.map(normalizeIntakeRecord);
    const resolvedProvider: StatementProvider =
      params.options?.provider || statementRecords[0]?.provider || 'MPESA_B2C';

    const matchedItems: ReconciliationItem[] = [];
    const discrepancyItems: ReconciliationItem[] = [];

    // Track matched sets
    const matchedStatementReceipts = new Set<string>();
    const matchedTicketIds = new Set<string>();

    // Step 1: Detect FLOAT_LOW across all statement rows
    let lowestBalance = statementRecords.length > 0 ? statementRecords[0].balance : 0;
    for (const record of statementRecords) {
      if (record.balance < lowestBalance) {
        lowestBalance = record.balance;
      }
      if (record.balance < floatThreshold) {
        discrepancyItems.push({
          id: `disc-float-${record.receiptNo}`,
          classification: 'FLOAT_LOW',
          statementRecord: record,
          varianceKes: 0,
          reason: `Statement running balance ${formatMoney(record.balance, MARKETS.KE, { form: 'code' })} is below minimum safety threshold of ${formatMoney(floatThreshold, MARKETS.KE, { form: 'code' })}`,
        });
      }
    }

    // Step 2: Exact Match by M-Pesa Transaction ID (Receipt No)
    for (const ticket of intakeRecords) {
      if (!ticket.transactionId) continue;

      const statementMatch = statementRecords.find(
        (s) => s.receiptNo.toUpperCase() === ticket.transactionId!.toUpperCase()
      );

      if (statementMatch) {
        matchedStatementReceipts.add(statementMatch.receiptNo);
        matchedTicketIds.add(ticket.ticketId);

        const variance = statementMatch.withdrawn - ticket.advanceAmountKes;
        if (Math.abs(variance) < 0.01) {
          matchedItems.push({
            id: `match-txid-${ticket.ticketId}-${statementMatch.receiptNo}`,
            classification: 'MATCHED',
            statementRecord: statementMatch,
            intakeRecord: ticket,
            matchedScore: 1.0,
            varianceKes: 0,
            reason: `Exact 1:1 match on transaction ID ${statementMatch.receiptNo}`,
          });
        } else {
          discrepancyItems.push({
            id: `disc-amount-${ticket.ticketId}-${statementMatch.receiptNo}`,
            classification: 'AMOUNT_MISMATCH',
            statementRecord: statementMatch,
            intakeRecord: ticket,
            varianceKes: variance,
            reason: `Telco amount ${formatMoney(statementMatch.withdrawn, MARKETS.KE, { form: 'code' })} differs from ticket advance ${formatMoney(ticket.advanceAmountKes, MARKETS.KE, { form: 'code' })} (variance: ${variance > 0 ? '+' : ''}${variance} KES)`,
          });
        }
      }
    }

    // Step 3: Exact Match by Phone + Amount + Timestamp Skew within tolerance window
    for (const ticket of intakeRecords) {
      if (matchedTicketIds.has(ticket.ticketId)) continue;
      const normalizedTicketPhone = normalizePhone(ticket.farmerPhone);

      const candidate = statementRecords.find((s) => {
        if (matchedStatementReceipts.has(s.receiptNo)) return false;
        if (s.withdrawn <= 0) return false;

        const normalizedStmtPhone = normalizePhone(s.recipientPhone);
        const phoneMatch =
          normalizedTicketPhone &&
          normalizedStmtPhone &&
          normalizedTicketPhone === normalizedStmtPhone;
        const amountMatch = Math.abs(s.withdrawn - ticket.advanceAmountKes) < 0.01;
        const timeMatch = isWithinDateTolerance(
          s.completionTime,
          ticket.timestamp,
          toleranceMinutes
        );

        return Boolean(phoneMatch && amountMatch && timeMatch);
      });

      if (candidate) {
        matchedStatementReceipts.add(candidate.receiptNo);
        matchedTicketIds.add(ticket.ticketId);

        matchedItems.push({
          id: `match-phone-${ticket.ticketId}-${candidate.receiptNo}`,
          classification: 'MATCHED',
          statementRecord: candidate,
          intakeRecord: ticket,
          matchedScore: 1.0,
          varianceKes: 0,
          reason: `Exact match on phone ${ticket.farmerPhone} and amount ${formatMoney(ticket.advanceAmountKes, MARKETS.KE, { form: 'code' })} within time tolerance`,
        });
      }
    }

    // Step 4: Fuzzy Match on Farmer Name Variations + Amount + Timestamp Skew
    for (const ticket of intakeRecords) {
      if (matchedTicketIds.has(ticket.ticketId)) continue;

      let bestMatch: StatementRecord | null = null;
      let highestSimilarity = 0;

      for (const s of statementRecords) {
        if (matchedStatementReceipts.has(s.receiptNo)) continue;
        if (s.withdrawn <= 0) return;

        const sim = calculateNameSimilarity(ticket.farmerName, s.recipientName);
        const timeMatch = isWithinDateTolerance(
          s.completionTime,
          ticket.timestamp,
          toleranceMinutes
        );

        if (sim >= similarityThreshold && timeMatch && sim > highestSimilarity) {
          bestMatch = s;
          highestSimilarity = sim;
        }
      }

      if (bestMatch) {
        matchedStatementReceipts.add(bestMatch.receiptNo);
        matchedTicketIds.add(ticket.ticketId);

        const variance = bestMatch.withdrawn - ticket.advanceAmountKes;
        if (Math.abs(variance) < 0.01) {
          matchedItems.push({
            id: `match-fuzzy-${ticket.ticketId}-${bestMatch.receiptNo}`,
            classification: 'MATCHED',
            statementRecord: bestMatch,
            intakeRecord: ticket,
            matchedScore: parseFloat(highestSimilarity.toFixed(2)),
            varianceKes: 0,
            reason: `Fuzzy name match ('${ticket.farmerName}' ≈ '${bestMatch.recipientName}', score: ${(highestSimilarity * 100).toFixed(0)}%) with identical amount ${formatMoney(ticket.advanceAmountKes, MARKETS.KE, { form: 'code' })}`,
          });
        } else {
          discrepancyItems.push({
            id: `disc-amount-fuzzy-${ticket.ticketId}-${bestMatch.receiptNo}`,
            classification: 'AMOUNT_MISMATCH',
            statementRecord: bestMatch,
            intakeRecord: ticket,
            matchedScore: parseFloat(highestSimilarity.toFixed(2)),
            varianceKes: variance,
            reason: `Farmer matched by name ('${ticket.farmerName}' ≈ '${bestMatch.recipientName}') but amount differs: telco ${formatMoney(bestMatch.withdrawn, MARKETS.KE, { form: 'code' })} vs ticket ${formatMoney(ticket.advanceAmountKes, MARKETS.KE, { form: 'code' })}`,
          });
        }
      }
    }

    // Step 5: Check for Amount Mismatch on Remaining Phone Matches (Same Phone & Time, Different Amount)
    for (const ticket of intakeRecords) {
      if (matchedTicketIds.has(ticket.ticketId)) continue;
      const normalizedTicketPhone = normalizePhone(ticket.farmerPhone);

      const candidate = statementRecords.find((s) => {
        if (matchedStatementReceipts.has(s.receiptNo)) return false;
        if (s.withdrawn <= 0) return false;

        const normalizedStmtPhone = normalizePhone(s.recipientPhone);
        const phoneMatch =
          normalizedTicketPhone &&
          normalizedStmtPhone &&
          normalizedTicketPhone === normalizedStmtPhone;
        const timeMatch = isWithinDateTolerance(
          s.completionTime,
          ticket.timestamp,
          toleranceMinutes
        );

        return Boolean(phoneMatch && timeMatch);
      });

      if (candidate) {
        matchedStatementReceipts.add(candidate.receiptNo);
        matchedTicketIds.add(ticket.ticketId);

        const variance = candidate.withdrawn - ticket.advanceAmountKes;
        discrepancyItems.push({
          id: `disc-amount-phone-${ticket.ticketId}-${candidate.receiptNo}`,
          classification: 'AMOUNT_MISMATCH',
          statementRecord: candidate,
          intakeRecord: ticket,
          varianceKes: variance,
          reason: `Telco amount ${formatMoney(candidate.withdrawn, MARKETS.KE, { form: 'code' })} differs from ticket advance ${formatMoney(ticket.advanceAmountKes, MARKETS.KE, { form: 'code' })} (variance: ${variance > 0 ? '+' : ''}${variance} KES)`,
        });
      }
    }

    // Step 6: Detect DUPLICATE_DISBURSEMENT
    // A duplicate disbursement occurs when an unmatched statement row has identical recipient/amount/phone
    // as an ALREADY MATCHED ticket within the tolerance window.
    for (const s of statementRecords) {
      if (matchedStatementReceipts.has(s.receiptNo)) continue;
      if (s.withdrawn <= 0) continue;

      const normalizedStmtPhone = normalizePhone(s.recipientPhone);

      // Check if any already-matched ticket shares this phone/name and amount
      const duplicateTicket = intakeRecords.find((t) => {
        if (!matchedTicketIds.has(t.ticketId)) return false;

        const normalizedTicketPhone = normalizePhone(t.farmerPhone);
        const phoneMatch =
          normalizedStmtPhone &&
          normalizedTicketPhone &&
          normalizedStmtPhone === normalizedTicketPhone;
        const nameSim = calculateNameSimilarity(t.farmerName, s.recipientName);
        const isSameFarmer = phoneMatch || nameSim >= similarityThreshold;
        const amountMatch = Math.abs(s.withdrawn - t.advanceAmountKes) < 0.01;
        const timeMatch = isWithinDateTolerance(s.completionTime, t.timestamp, toleranceMinutes);

        return isSameFarmer && amountMatch && timeMatch;
      });

      if (duplicateTicket) {
        matchedStatementReceipts.add(s.receiptNo);
        discrepancyItems.push({
          id: `disc-dup-${s.receiptNo}-${duplicateTicket.ticketId}`,
          classification: 'DUPLICATE_DISBURSEMENT',
          statementRecord: s,
          intakeRecord: duplicateTicket,
          varianceKes: s.withdrawn,
          reason: `Duplicate disbursement detected: Multiple telco withdrawals (Receipt ${s.receiptNo}) recorded for delivery ticket ${duplicateTicket.ticketId}`,
        });
      }
    }

    // Step 7: UNMATCHED_STATEMENT_ROW
    // Money disbursed according to telco, but no weighbridge delivery ticket exists (fraud or off-book alert)
    for (const s of statementRecords) {
      if (matchedStatementReceipts.has(s.receiptNo)) continue;
      if (s.withdrawn <= 0) continue;

      discrepancyItems.push({
        id: `disc-unmatched-row-${s.receiptNo}`,
        classification: 'UNMATCHED_STATEMENT_ROW',
        statementRecord: s,
        varianceKes: s.withdrawn,
        reason: `Telco statement debit of ${formatMoney(s.withdrawn, MARKETS.KE, { form: 'code' })} (${s.details || s.receiptNo}) has no corresponding weighbridge delivery ticket (potential off-book or fraud alert)`,
      });
    }

    // Step 8: UNSETTLED_INTAKE
    // Delivery ticket marked disbursed locally, but missing from telco statement (pending callback or telco failure)
    for (const ticket of intakeRecords) {
      if (matchedTicketIds.has(ticket.ticketId)) continue;
      if (ticket.disbursedLocally) {
        discrepancyItems.push({
          id: `disc-unsettled-intake-${ticket.ticketId}`,
          classification: 'UNSETTLED_INTAKE',
          intakeRecord: ticket,
          varianceKes: -ticket.advanceAmountKes,
          reason: `Delivery ticket ${ticket.ticketId} for ${ticket.farmerName} (${formatMoney(ticket.advanceAmountKes, MARKETS.KE, { form: 'code' })}) marked disbursed locally, but missing from telco statement (pending callback or telco failure)`,
        });
      }
    }

    // Step 9: Compute Summary Metrics
    const totalStatementDisbursed = statementRecords.reduce(
      (sum, s) => sum + (s.withdrawn || 0),
      0
    );
    const totalIntakeAdvance = intakeRecords.reduce((sum, t) => sum + (t.advanceAmountKes || 0), 0);
    const matchedCount = matchedItems.length;
    const discrepancyCount = discrepancyItems.length;
    const netVarianceKes = totalStatementDisbursed - totalIntakeAdvance;

    const floatTriggered = lowestBalance < floatThreshold;
    const floatWarning = {
      triggered: floatTriggered,
      thresholdKes: floatThreshold,
      lowestBalanceKes: lowestBalance,
      warningMessage: floatTriggered
        ? `CRITICAL ALERT: Statement running balance dropped to ${formatMoney(lowestBalance, MARKETS.KE, { form: 'code' })}, below minimum operating threshold of ${formatMoney(floatThreshold, MARKETS.KE, { form: 'code' })}. Top-up cooperative float immediately.`
        : undefined,
    };

    const summary: ReconciliationSummary = {
      totalStatementDisbursed,
      totalIntakeAdvance,
      matchedCount,
      discrepancyCount,
      netVarianceKes,
      floatWarning,
    };

    return {
      reconciliationId: `REC-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 1000)}`,
      generatedAt: new Date().toISOString(),
      provider: resolvedProvider,
      totalStatementDisbursed,
      totalIntakeAdvance,
      matchedCount,
      discrepancyCount,
      netVarianceKes,
      floatWarning,
      summary,
      matchedItems,
      discrepancies: discrepancyItems,
      allClassifiedItems: [...matchedItems, ...discrepancyItems],
    };
  }
}

export const defaultReconciliationEngine = new ReconciliationEngine();

/**
 * Functional convenience wrapper for reconciliation.
 */
export function reconcileStatements(params: ReconciliationParams): ReconciliationReport {
  const engine = new ReconciliationEngine(params.options);
  return engine.reconcile(params);
}
