/**
 * Kilimo AI — Multi-Terminal Concurrency & Disjoint Ticket Sequencing Engine
 *
 * Implements Section 8 of docs/transformation/06_CEO_PLAN_EXPANSION.md:
 *   - Offline scale clusters (2–4 weighing scales simultaneously without LAN or internet).
 *   - Cryptographically random, time-ordered RFC 9562 UUIDv7 identifiers.
 *   - Disjoint Ticket Sequences per scale station (STA, STB, STC, STD).
 *   - Deterministic Idempotency Key formulation for server-side deduplication.
 *   - Append-only immutable intake journal with HMAC-SHA256 supervisor-signed tare adjustments.
 *   - Multi-terminal reconciliation audit with gap and duplicate detection.
 */

import { hmac } from '@noble/hashes/hmac.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes, randomBytes } from '@noble/hashes/utils.js';

// ============================================================================
// 1. RFC 9562 UUIDv7 GENERATOR
// ============================================================================

/** Monotonic counter state for sub-millisecond sequencing */
let lastUuidTimestamp = -1;
let subMsSequenceCounter = 0;

/**
 * Resets the internal UUIDv7 monotonicity state (useful for test isolation).
 */
export function resetUuidV7State(): void {
  lastUuidTimestamp = -1;
  subMsSequenceCounter = 0;
}

/**
 * Safely generate cryptographically secure random bytes with fallback.
 */
function getSecureRandomBytes(length: number): Uint8Array {
  try {
    return randomBytes(length);
  } catch {
    const bytes = new Uint8Array(length);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < length; i++) {
        bytes[i] = Math.floor(Math.random() * 256);
      }
    }
    return bytes;
  }
}

/**
 * Generates an RFC 9562 compliant UUIDv7.
 *
 * Layout:
 * - 48-bit big-endian unsigned Unix Epoch timestamp in milliseconds.
 * - 4-bit version (0b0111 = 7).
 * - 12-bit monotonic sequence counter (rand_a) for sub-ms ordering.
 * - 2-bit variant (0b10 = RFC 4122/9562).
 * - 62-bit cryptographically secure pseudorandom number (rand_b).
 *
 * @param timestamp Optional millisecond timestamp (defaults to Date.now()).
 * @returns Standard 36-character UUIDv7 string (xxxxxxxx-xxxx-7xxx-yxxx-xxxxxxxxxxxx).
 */
export function generateUuidV7(timestamp?: number): string {
  let now = timestamp !== undefined ? Math.floor(timestamp) : Date.now();

  if (now > lastUuidTimestamp) {
    lastUuidTimestamp = now;
    // Initialize sequence counter with 10-bit random entropy (leaving room for increment)
    subMsSequenceCounter = Math.floor(Math.random() * 0x3ff);
  } else if (now === lastUuidTimestamp) {
    subMsSequenceCounter = (subMsSequenceCounter + 1) & 0xfff;
    if (subMsSequenceCounter === 0) {
      // Counter rolled over in the same millisecond; increment timestamp to preserve monotonicity
      now = now + 1;
      lastUuidTimestamp = now;
    }
  } else {
    // Clock moved backwards; enforce monotonic non-decreasing timestamp
    now = lastUuidTimestamp;
    subMsSequenceCounter = (subMsSequenceCounter + 1) & 0xfff;
  }

  const bytes = new Uint8Array(16);

  // 48-bit timestamp (bytes 0..5)
  bytes[0] = Math.floor(now / 0x10000000000) & 0xff;
  bytes[1] = Math.floor(now / 0x100000000) & 0xff;
  bytes[2] = Math.floor(now / 0x1000000) & 0xff;
  bytes[3] = Math.floor(now / 0x10000) & 0xff;
  bytes[4] = Math.floor(now / 0x100) & 0xff;
  bytes[5] = now & 0xff;

  // 4-bit version (0x7) + 12-bit rand_a / counter (bytes 6..7)
  bytes[6] = 0x70 | ((subMsSequenceCounter >> 8) & 0x0f);
  bytes[7] = subMsSequenceCounter & 0xff;

  // 2-bit variant (0b10) + 62-bit rand_b (bytes 8..15)
  const randB = getSecureRandomBytes(8);
  bytes[8] = 0x80 | (randB[0] & 0x3f);
  for (let i = 1; i < 8; i++) {
    bytes[8 + i] = randB[i];
  }

  const hex = bytesToHex(bytes);
  return (
    hex.slice(0, 8) +
    '-' +
    hex.slice(8, 12) +
    '-' +
    hex.slice(12, 16) +
    '-' +
    hex.slice(16, 20) +
    '-' +
    hex.slice(20, 32)
  );
}

/**
 * Validates whether a string is a well-formed UUIDv7.
 */
export function isValidUuidV7(uuid: string): boolean {
  if (!uuid || typeof uuid !== 'string') return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(uuid);
}

/**
 * Extracts the 48-bit millisecond timestamp embedded in a UUIDv7.
 */
export function extractTimestampFromUuidV7(uuid: string): number {
  if (!isValidUuidV7(uuid)) {
    throw new Error(`Invalid UUIDv7 string: ${uuid}`);
  }
  const cleanHex = uuid.replace(/-/g, '');
  const timestampHex = cleanHex.slice(0, 12);
  return parseInt(timestampHex, 16);
}

// ============================================================================
// 2. DISJOINT TICKET SEQUENCER
// ============================================================================

export interface ParsedTicketNumber {
  prefix: string;
  dateStr: string;
  seq: number;
}

export const DEFAULT_TERMINAL_STATIONS = [
  { id: 'STA', label: 'Scale A (STA)', code: 'STA' },
  { id: 'STB', label: 'Scale B (STB)', code: 'STB' },
  { id: 'STC', label: 'Scale C (STC)', code: 'STC' },
  { id: 'STD', label: 'Scale D (STD)', code: 'STD' },
] as const;

/**
 * Formats a Date into YYYYMMDD string.
 */
export function formatDateStr(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

/**
 * Formats a ticket number string given prefix, sequence, and date.
 */
export function formatTicketNumber(prefix: string, seq: number, date: Date = new Date()): string {
  const cleanPrefix = prefix.trim().toUpperCase();
  const dateStr = formatDateStr(date);
  const seqStr = String(seq).padStart(4, '0');
  return `${cleanPrefix}-${dateStr}-${seqStr}`;
}

/**
 * Parses a ticket number formatted as <PREFIX>-<YYYYMMDD>-<0001..9999>.
 * Returns null if the format is invalid.
 */
export function parseTicketNumber(ticket: string): ParsedTicketNumber | null {
  if (!ticket || typeof ticket !== 'string') return null;
  const match = ticket.trim().match(/^([A-Za-z0-9]{2,8})-(\d{8})-(\d+)$/);
  if (!match) return null;

  const prefix = match[1].toUpperCase();
  const dateStr = match[2];
  const seq = parseInt(match[3], 10);

  if (isNaN(seq) || seq <= 0) return null;

  return { prefix, dateStr, seq };
}

/**
 * Manages monotonic disjoint ticket sequences per station and date.
 */
export class TerminalSequencer {
  /** Map key: `${prefix}_${dateStr}` -> current sequence counter */
  private sequences: Map<string, number> = new Map();

  private getStorageKey(prefix: string, date: Date): string {
    const cleanPrefix = prefix.trim().toUpperCase();
    const dateStr = formatDateStr(date);
    return `${cleanPrefix}_${dateStr}`;
  }

  /**
   * Generates the next sequential ticket number for a given station prefix.
   */
  getNextTicketNumber(prefix: string, date: Date = new Date()): string {
    const key = this.getStorageKey(prefix, date);
    const current = this.sequences.get(key) || 0;
    const nextSeq = current + 1;
    this.sequences.set(key, nextSeq);
    return formatTicketNumber(prefix, nextSeq, date);
  }

  /**
   * Peeks the next sequential ticket number without incrementing state.
   */
  peekNextTicketNumber(prefix: string, date: Date = new Date()): string {
    const key = this.getStorageKey(prefix, date);
    const current = this.sequences.get(key) || 0;
    return formatTicketNumber(prefix, current + 1, date);
  }

  /**
   * Gets the current sequence counter for a given prefix and date.
   */
  getCurrentSequence(prefix: string, date: Date = new Date()): number {
    const key = this.getStorageKey(prefix, date);
    return this.sequences.get(key) || 0;
  }

  /**
   * Explicitly sets sequence counter (useful for state restoration / rehydration).
   */
  setSequence(prefix: string, seq: number, date: Date = new Date()): void {
    const key = this.getStorageKey(prefix, date);
    this.sequences.set(key, Math.max(0, Math.floor(seq)));
  }

  /**
   * Resets all sequence counters (useful for unit testing).
   */
  resetSequences(): void {
    this.sequences.clear();
  }
}

/** Global singleton instance */
export const terminalSequencer = new TerminalSequencer();

/** Standalone convenience helper using global sequencer */
export function getNextTicketNumber(prefix: string, date: Date = new Date()): string {
  return terminalSequencer.getNextTicketNumber(prefix, date);
}

// ============================================================================
// 3. IDEMPOTENCY KEY RESOLVER
// ============================================================================

/**
 * Resolves a deterministic server synchronization idempotency key.
 *
 * Pattern: `sync_${stationTerminalId}_${localTicketSeq}_${dateStr}`
 * Guarantees zero duplicate writes even when terminals resend sync payloads.
 */
export function resolveServerSyncKey(
  stationTerminalIdOrTicket: string,
  localTicketSeq?: number | string,
  dateStr?: string
): string {
  // Overload: ticket string passed directly (e.g. 'STA-20261110-0001')
  if (localTicketSeq === undefined && dateStr === undefined) {
    const parsed = parseTicketNumber(stationTerminalIdOrTicket);
    if (parsed) {
      const paddedSeq = String(parsed.seq).padStart(4, '0');
      return `sync_${parsed.prefix}_${paddedSeq}_${parsed.dateStr}`;
    }
    return `sync_${stationTerminalIdOrTicket.trim()}`;
  }

  const cleanTerminal = stationTerminalIdOrTicket.trim().toUpperCase();
  const cleanSeq =
    typeof localTicketSeq === 'number'
      ? String(localTicketSeq).padStart(4, '0')
      : String(localTicketSeq || '0001').trim();
  const cleanDate = (dateStr || formatDateStr()).trim();

  return `sync_${cleanTerminal}_${cleanSeq}_${cleanDate}`;
}

// ============================================================================
// 4. APPEND-ONLY IMMUTABLE JOURNAL & TARE ADJUSTMENT
// ============================================================================

export interface TareAdjustmentEvent {
  adjustmentId: string; // uuidv7
  ticketId: string;
  originalNetKg: number;
  adjustedNetKg: number;
  deltaKg: number;
  reason: string;
  supervisorId: string;
  supervisorSignature: string; // HMAC-SHA256 signature
  timestamp: number;
}

export interface IntakeTicketRef {
  ticketId?: string;
  id?: string;
  grossWeightKg?: number;
  originalTareKg?: number;
  tareWeightKg?: number;
  originalNetKg?: number;
  netWeightKg?: number;
}

/**
 * Builds the canonical message string to sign for a tare adjustment event.
 */
export function serializeTareAdjustmentPayload(
  event: Omit<TareAdjustmentEvent, 'supervisorSignature'>
): string {
  return [
    event.adjustmentId,
    event.ticketId,
    event.originalNetKg.toFixed(2),
    event.adjustedNetKg.toFixed(2),
    event.deltaKg.toFixed(2),
    event.reason.trim(),
    event.supervisorId.trim(),
    event.timestamp.toString(),
  ].join(':');
}

/**
 * Computes an HMAC-SHA256 signature for a given payload string.
 */
export function signTareAdjustmentPayload(payload: string, secretKey: string): string {
  const keyBytes = utf8ToBytes(secretKey);
  const dataBytes = utf8ToBytes(payload);
  const sigBytes = hmac(sha256, keyBytes, dataBytes);
  return bytesToHex(sigBytes);
}

/**
 * Verifies that a TareAdjustmentEvent contains a valid HMAC-SHA256 supervisor signature.
 */
export function verifyTareAdjustmentSignature(
  event: TareAdjustmentEvent,
  secretKey: string
): boolean {
  if (!event.supervisorSignature || !secretKey) return false;
  const canonical = serializeTareAdjustmentPayload(event);
  const expectedSig = signTareAdjustmentPayload(canonical, secretKey);
  return event.supervisorSignature.toLowerCase() === expectedSig.toLowerCase();
}

/**
 * Creates a signed tare adjustment event.
 *
 * Implements append-only immutability:
 *   - The original ticket is never modified in-place.
 *   - An authorized supervisor signs the tare delta with HMAC-SHA256.
 *
 * @param ticket Original intake ticket reference.
 * @param newTareKg Correct container tare in kg.
 * @param supervisorId Supervisor credential identifier.
 * @param secretKey Cryptographic signing secret.
 * @param reason Audit justification (e.g. "Gunny bag tare mistakenly selected instead of crate").
 * @param timestamp Optional timestamp override.
 */
export function createSignedTareAdjustment(
  ticket: IntakeTicketRef,
  newTareKg: number,
  supervisorId: string,
  secretKey: string,
  reason: string,
  timestamp?: number
): TareAdjustmentEvent {
  const ticketId = ticket.ticketId || ticket.id;
  if (!ticketId) {
    throw new Error('Ticket must have a valid ticketId or id');
  }

  const rawOriginalNet = ticket.originalNetKg ?? ticket.netWeightKg;
  const rawOriginalTare = ticket.originalTareKg ?? ticket.tareWeightKg;
  const rawGross = ticket.grossWeightKg;

  let originalNetKg: number;
  let grossWeightKg: number;

  if (rawOriginalNet !== undefined && rawOriginalTare !== undefined) {
    originalNetKg = rawOriginalNet;
    grossWeightKg = rawGross !== undefined ? rawGross : originalNetKg + rawOriginalTare;
  } else if (rawOriginalNet !== undefined && rawGross !== undefined) {
    originalNetKg = rawOriginalNet;
    grossWeightKg = rawGross;
  } else if (rawGross !== undefined && rawOriginalTare !== undefined) {
    grossWeightKg = rawGross;
    originalNetKg = Math.max(0, grossWeightKg - rawOriginalTare);
  } else if (rawOriginalNet !== undefined) {
    originalNetKg = rawOriginalNet;
    grossWeightKg = originalNetKg;
  } else {
    throw new Error('Ticket must specify netWeightKg/originalNetKg or grossWeightKg');
  }

  const now = timestamp || Date.now();
  const adjustedNetKg = Math.max(0, Number((grossWeightKg - newTareKg).toFixed(2)));
  const deltaKg = Number((adjustedNetKg - originalNetKg).toFixed(2));
  const adjustmentId = generateUuidV7(now);

  const unsignedEvent: Omit<TareAdjustmentEvent, 'supervisorSignature'> = {
    adjustmentId,
    ticketId,
    originalNetKg: Number(originalNetKg.toFixed(2)),
    adjustedNetKg,
    deltaKg,
    reason: reason.trim(),
    supervisorId: supervisorId.trim(),
    timestamp: now,
  };

  const canonical = serializeTareAdjustmentPayload(unsignedEvent);
  const supervisorSignature = signTareAdjustmentPayload(canonical, secretKey);

  return {
    ...unsignedEvent,
    supervisorSignature,
  };
}

/**
 * Calculates effective net weight by applying all signed tare adjustment deltas.
 */
export function calculateEffectiveNetWeight(
  originalNetKg: number,
  adjustments: TareAdjustmentEvent[]
): number {
  if (!adjustments || adjustments.length === 0) {
    return Number(originalNetKg.toFixed(2));
  }
  const totalDelta = adjustments.reduce((acc, adj) => acc + adj.deltaKg, 0);
  return Math.max(0, Number((originalNetKg + totalDelta).toFixed(2)));
}

/**
 * In-memory Append-Only Immutable Journal for Tare Adjustments.
 */
export class TareAdjustmentJournal {
  private events: TareAdjustmentEvent[] = [];

  /**
   * Appends an adjustment to the journal.
   * If secretKey is provided, verifies supervisor signature before admitting.
   */
  record(event: TareAdjustmentEvent, secretKey?: string): boolean {
    if (secretKey && !verifyTareAdjustmentSignature(event, secretKey)) {
      throw new Error(`Signature verification failed for adjustment ${event.adjustmentId}`);
    }
    this.events.push(event);
    return true;
  }

  /**
   * Returns all adjustments for a specific ticket.
   */
  getAdjustmentsForTicket(ticketId: string): TareAdjustmentEvent[] {
    return this.events.filter((e) => e.ticketId === ticketId);
  }

  /**
   * Calculates the current effective net weight for a ticket.
   */
  getEffectiveNetWeight(ticketId: string, originalNetKg: number): number {
    const ticketAdjustments = this.getAdjustmentsForTicket(ticketId);
    return calculateEffectiveNetWeight(originalNetKg, ticketAdjustments);
  }

  /**
   * Returns all journal events.
   */
  getAllEvents(): TareAdjustmentEvent[] {
    return [...this.events];
  }

  /**
   * Clears the journal (useful for tests).
   */
  clear(): void {
    this.events = [];
  }
}

export const tareAdjustmentJournal = new TareAdjustmentJournal();

// ============================================================================
// 5. RECONCILIATION & SEQUENCE AUDIT
// ============================================================================

export interface StationSequenceSummary {
  count: number;
  minSeq: number;
  maxSeq: number;
  gaps: number[];
}

export interface TerminalSequenceAuditResult {
  isValid: boolean;
  stationSummaries: Record<string, StationSequenceSummary>;
  duplicates: string[];
}

/**
 * Audits a batch of multi-terminal tickets for missing sequence gaps and duplicates.
 *
 * Guarantees that parallel station deliveries:
 *   - Never duplicate within or across stations.
 *   - Contain no missing physical tickets (e.g. ticket 0003 missing between 0002 and 0004).
 */
export function auditTerminalSequences(
  tickets: Array<string | { ticketNumber?: string; id?: string }>
): TerminalSequenceAuditResult {
  const duplicates: string[] = [];
  const seenTickets = new Set<string>();
  const stationSequences = new Map<string, number[]>();

  for (const item of tickets) {
    const ticketStr =
      typeof item === 'string' ? item : item.ticketNumber || item.id || '';

    if (!ticketStr) continue;

    const normalizedTicket = ticketStr.trim().toUpperCase();

    if (seenTickets.has(normalizedTicket)) {
      if (!duplicates.includes(normalizedTicket)) {
        duplicates.push(normalizedTicket);
      }
    } else {
      seenTickets.add(normalizedTicket);
    }

    const parsed = parseTicketNumber(normalizedTicket);
    if (!parsed) continue;

    const list = stationSequences.get(parsed.prefix) || [];
    list.push(parsed.seq);
    stationSequences.set(parsed.prefix, list);
  }

  const stationSummaries: Record<string, StationSequenceSummary> = {};

  for (const [prefix, seqs] of stationSequences.entries()) {
    const uniqueSeqs = Array.from(new Set(seqs)).sort((a, b) => a - b);
    const minSeq = uniqueSeqs.length > 0 ? uniqueSeqs[0] : 0;
    const maxSeq = uniqueSeqs.length > 0 ? uniqueSeqs[uniqueSeqs.length - 1] : 0;
    const gaps: number[] = [];

    if (uniqueSeqs.length > 0) {
      const seqSet = new Set(uniqueSeqs);
      for (let s = minSeq; s <= maxSeq; s++) {
        if (!seqSet.has(s)) {
          gaps.push(s);
        }
      }
    }

    stationSummaries[prefix] = {
      count: seqs.length,
      minSeq,
      maxSeq,
      gaps,
    };
  }

  const hasGaps = Object.values(stationSummaries).some((s) => s.gaps.length > 0);
  const isValid = duplicates.length === 0 && !hasGaps;

  return {
    isValid,
    stationSummaries,
    duplicates,
  };
}
