/**
 * RillField — Multi-Terminal Concurrency & Disjoint Ticket Sequencing Unit Tests
 *
 * Verifies RFC 9562 UUIDv7 ordering, Disjoint Scale Station Sequences,
 * Server Sync Idempotency Keys, HMAC-SHA256 Signed Tare Adjustments,
 * and Multi-Terminal Reconciliation Audits.
 */

import {
  generateUuidV7,
  isValidUuidV7,
  extractTimestampFromUuidV7,
  resetUuidV7State,
  TerminalSequencer,
  terminalSequencer,
  getNextTicketNumber,
  parseTicketNumber,
  formatTicketNumber,
  formatDateStr as _formatDateStr,
  resolveServerSyncKey,
  createSignedTareAdjustment,
  verifyTareAdjustmentSignature,
  calculateEffectiveNetWeight,
  TareAdjustmentJournal,
  auditTerminalSequences,
  TareAdjustmentEvent,
} from '../lib/enterprise/multiTerminalSequencer';

describe('Multi-Terminal Concurrency & Disjoint Ticket Sequencing Engine', () => {
  beforeEach(() => {
    resetUuidV7State();
    terminalSequencer.resetSequences();
  });

  // ==========================================================================
  // 1. RFC 9562 UUIDv7 GENERATOR
  // ==========================================================================
  describe('RFC 9562 UUIDv7 Generator', () => {
    it('generates a valid 36-character RFC 9562 compliant UUIDv7 string', () => {
      const id = generateUuidV7();
      expect(typeof id).toBe('string');
      expect(id).toHaveLength(36);
      expect(isValidUuidV7(id)).toBe(true);
      expect(
        /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)
      ).toBe(true);
    });

    it('embeds version 7 (0b0111) and RFC variant 10xx in the proper bit positions', () => {
      const id = generateUuidV7();
      const parts = id.split('-');
      expect(parts).toHaveLength(5);
      expect(parts[2][0]).toBe('7'); // 4-bit version 7
      expect(['8', '9', 'a', 'b']).toContain(parts[3][0].toLowerCase()); // 2-bit variant 10xx
    });

    it('encodes explicit millisecond timestamps into the high 48 bits', () => {
      const targetTs = 1794341400000; // Fixed timestamp in epoch ms
      const id = generateUuidV7(targetTs);
      const extracted = extractTimestampFromUuidV7(id);
      expect(extracted).toBe(targetTs);
    });

    it('maintains strict lexicographical time-ordering across 100 fast iterations within same ms', () => {
      const fixedTs = Date.now();
      const generated: string[] = [];

      for (let i = 0; i < 100; i++) {
        generated.push(generateUuidV7(fixedTs));
      }

      // Verify all 100 IDs are strictly unique
      const uniqueSet = new Set(generated);
      expect(uniqueSet.size).toBe(100);

      // Verify strictly monotonically increasing: generated[i-1] < generated[i]
      for (let i = 1; i < generated.length; i++) {
        expect(generated[i] > generated[i - 1]).toBe(true);
      }
    });

    it('mitigates clock drift / backward step by preserving monotonic non-decreasing timestamp', () => {
      const baseTs = 1794341500000;
      const id1 = generateUuidV7(baseTs);
      const id2 = generateUuidV7(baseTs - 5000); // 5 seconds backward drift

      expect(id2 > id1).toBe(true);
      expect(extractTimestampFromUuidV7(id2)).toBeGreaterThanOrEqual(
        extractTimestampFromUuidV7(id1)
      );
    });

    it('validates UUIDv7 format correctly and rejects malformed strings', () => {
      expect(isValidUuidV7('01a1c716-a709-72c1-9dbd-a4ce37dfcf4f')).toBe(true);
      expect(isValidUuidV7('01a1c716-a709-42c1-9dbd-a4ce37dfcf4f')).toBe(false); // UUIDv4 (ver 4)
      expect(isValidUuidV7('invalid-uuid-string')).toBe(false);
      expect(isValidUuidV7('')).toBe(false);
      expect(isValidUuidV7(null as unknown as string)).toBe(false);
    });

    it('throws error when extractTimestampFromUuidV7 receives an invalid UUID string', () => {
      expect(() => extractTimestampFromUuidV7('not-a-valid-uuid')).toThrow(/Invalid UUIDv7/);
    });
  });

  // ==========================================================================
  // 2. DISJOINT TICKET SEQUENCER
  // ==========================================================================
  describe('Disjoint Ticket Sequencer (TerminalSequencer)', () => {
    it('formats ticket numbers with station prefix, YYYYMMDD date, and 4-digit sequence', () => {
      const testDate = new Date(2026, 10, 10); // Nov 10, 2026
      const ticket = formatTicketNumber('STA', 1, testDate);
      expect(ticket).toBe('STA-20261110-0001');
    });

    it('increments sequence numbers monotonically per scale station', () => {
      const testDate = new Date(2026, 10, 10);
      const seq = new TerminalSequencer();

      expect(seq.getNextTicketNumber('STA', testDate)).toBe('STA-20261110-0001');
      expect(seq.getNextTicketNumber('STA', testDate)).toBe('STA-20261110-0002');
      expect(seq.getNextTicketNumber('STA', testDate)).toBe('STA-20261110-0003');
      expect(seq.getCurrentSequence('STA', testDate)).toBe(3);
    });

    it('ensures disjoint ticket sequences across parallel stations (STA, STB, STC never collide)', () => {
      const testDate = new Date(2026, 10, 10);
      const staTickets: string[] = [];
      const stbTickets: string[] = [];
      const stcTickets: string[] = [];

      for (let i = 0; i < 5; i++) {
        staTickets.push(getNextTicketNumber('STA', testDate));
        stbTickets.push(getNextTicketNumber('STB', testDate));
        stcTickets.push(getNextTicketNumber('STC', testDate));
      }

      expect(staTickets[0]).toBe('STA-20261110-0001');
      expect(stbTickets[0]).toBe('STB-20261110-0001');
      expect(stcTickets[0]).toBe('STC-20261110-0001');

      // Verify all tickets across stations are disjoint with zero intersection
      const allTickets = [...staTickets, ...stbTickets, ...stcTickets];
      const uniqueTickets = new Set(allTickets);
      expect(uniqueTickets.size).toBe(15);
    });

    it('peeks the next ticket number without mutating sequence state', () => {
      const testDate = new Date(2026, 10, 10);
      const peek1 = terminalSequencer.peekNextTicketNumber('STA', testDate);
      const peek2 = terminalSequencer.peekNextTicketNumber('STA', testDate);
      expect(peek1).toBe('STA-20261110-0001');
      expect(peek2).toBe('STA-20261110-0001');

      const next = terminalSequencer.getNextTicketNumber('STA', testDate);
      expect(next).toBe('STA-20261110-0001');

      const peek3 = terminalSequencer.peekNextTicketNumber('STA', testDate);
      expect(peek3).toBe('STA-20261110-0002');
    });

    it('isolates sequence counters across different dates for the same terminal', () => {
      const day1 = new Date(2026, 10, 10);
      const day2 = new Date(2026, 10, 11);

      const t1 = terminalSequencer.getNextTicketNumber('STA', day1);
      const t2 = terminalSequencer.getNextTicketNumber('STA', day2);

      expect(t1).toBe('STA-20261110-0001');
      expect(t2).toBe('STA-20261111-0001');
    });

    it('parses ticket numbers accurately into prefix, dateStr, and integer sequence', () => {
      const parsed = parseTicketNumber('STA-20261110-0042');
      expect(parsed).toEqual({
        prefix: 'STA',
        dateStr: '20261110',
        seq: 42,
      });
    });

    it('handles sequence rollover beyond 9999 gracefully', () => {
      const parsed = parseTicketNumber('STA-20261110-10005');
      expect(parsed).toEqual({
        prefix: 'STA',
        dateStr: '20261110',
        seq: 10005,
      });
    });

    it('returns null when parsing invalid or malformed ticket strings', () => {
      expect(parseTicketNumber('')).toBeNull();
      expect(parseTicketNumber('INVALID')).toBeNull();
      expect(parseTicketNumber('STA-2026-0001')).toBeNull(); // Date too short
      expect(parseTicketNumber('STA-20261110-0')).toBeNull(); // Zero seq
      expect(parseTicketNumber('S_20261110_0001')).toBeNull(); // Wrong delimiters
      expect(parseTicketNumber(null as unknown as string)).toBeNull();
    });

    it('allows setting explicit sequence for rehydration and state recovery', () => {
      const testDate = new Date(2026, 10, 10);
      terminalSequencer.setSequence('STB', 150, testDate);
      expect(terminalSequencer.getCurrentSequence('STB', testDate)).toBe(150);

      const next = terminalSequencer.getNextTicketNumber('STB', testDate);
      expect(next).toBe('STB-20261110-0151');
    });
  });

  // ==========================================================================
  // 3. IDEMPOTENCY KEY RESOLVER
  // ==========================================================================
  describe('Idempotency Key Resolver (resolveServerSyncKey)', () => {
    it('formats deterministic sync key from terminal ID, ticket sequence, and date string', () => {
      const key = resolveServerSyncKey('STA', 1, '20261110');
      expect(key).toBe('sync_STA_0001_20261110');
    });

    it('pads numeric sequences with leading zeros up to 4 digits', () => {
      expect(resolveServerSyncKey('STB', 7, '20261110')).toBe('sync_STB_0007_20261110');
      expect(resolveServerSyncKey('STB', 88, '20261110')).toBe('sync_STB_0088_20261110');
      expect(resolveServerSyncKey('STB', 999, '20261110')).toBe('sync_STB_0999_20261110');
      expect(resolveServerSyncKey('STB', 1234, '20261110')).toBe('sync_STB_1234_20261110');
    });

    it('resolves idempotency key directly from a full ticket number string', () => {
      const key = resolveServerSyncKey('STC-20261110-0012');
      expect(key).toBe('sync_STC_0012_20261110');
    });

    it('guarantees identical idempotency keys for duplicate sync attempts (idempotence)', () => {
      const key1 = resolveServerSyncKey('STA', 42, '20261110');
      const key2 = resolveServerSyncKey('STA', '0042', '20261110');
      const key3 = resolveServerSyncKey('STA-20261110-0042');

      expect(key1).toBe('sync_STA_0042_20261110');
      expect(key2).toBe(key1);
      expect(key3).toBe(key1);
    });
  });

  // ==========================================================================
  // 4. APPEND-ONLY IMMUTABLE JOURNAL & TARE ADJUSTMENT
  // ==========================================================================
  describe('Append-Only Tare Adjustment Journal', () => {
    const SECRET_KEY = 'super-secret-wetmill-supervisor-hmac-key';

    it('creates a signed tare adjustment event with valid UUIDv7 and net weight calculations', () => {
      const ticket = {
        ticketId: 'del-1001',
        grossWeightKg: 50.0,
        originalTareKg: 1.5, // Gunny bag
        originalNetKg: 48.5,
      };

      // Correcting tare to 2.0 kg (Plastic Crate)
      const adj = createSignedTareAdjustment(
        ticket,
        2.0,
        'sup-wanjiku-01',
        SECRET_KEY,
        'Mistaken container preset: crate used instead of gunny bag'
      );

      expect(isValidUuidV7(adj.adjustmentId)).toBe(true);
      expect(adj.ticketId).toBe('del-1001');
      expect(adj.originalNetKg).toBe(48.5);
      expect(adj.adjustedNetKg).toBe(48.0); // 50.0 - 2.0
      expect(adj.deltaKg).toBe(-0.5); // 48.0 - 48.5
      expect(adj.supervisorId).toBe('sup-wanjiku-01');
      expect(adj.supervisorSignature).toHaveLength(64); // 32-byte hex HMAC-SHA256
    });

    it('computes positive delta when container tare is decreased', () => {
      const ticket = {
        ticketId: 'del-1002',
        grossWeightKg: 30.0,
        originalTareKg: 2.0, // Mistakenly selected 2.0kg crate
        originalNetKg: 28.0,
      };

      // Corrected to 0.5kg bucket
      const adj = createSignedTareAdjustment(
        ticket,
        0.5,
        'sup-maina-02',
        SECRET_KEY,
        'Container was 20L bucket, not crate'
      );

      expect(adj.adjustedNetKg).toBe(29.5); // 30.0 - 0.5
      expect(adj.deltaKg).toBe(1.5); // 29.5 - 28.0
    });

    it('verifies genuine supervisor signatures and rejects invalid/tampered signatures', () => {
      const ticket = {
        ticketId: 'del-1003',
        grossWeightKg: 40.0,
        originalTareKg: 1.5,
        originalNetKg: 38.5,
      };

      const adj = createSignedTareAdjustment(
        ticket,
        2.0,
        'sup-wanjiku-01',
        SECRET_KEY,
        'Tare correction'
      );

      expect(verifyTareAdjustmentSignature(adj, SECRET_KEY)).toBe(true);
      expect(verifyTareAdjustmentSignature(adj, 'wrong-secret-key')).toBe(false);

      // Tamper with delta weight
      const tamperedDelta: TareAdjustmentEvent = { ...adj, deltaKg: 5.0 };
      expect(verifyTareAdjustmentSignature(tamperedDelta, SECRET_KEY)).toBe(false);

      // Tamper with reason
      const tamperedReason: TareAdjustmentEvent = { ...adj, reason: 'Hacked justification' };
      expect(verifyTareAdjustmentSignature(tamperedReason, SECRET_KEY)).toBe(false);
    });

    it('calculates effective net weight correctly with single and multiple sequential adjustments', () => {
      const originalNet = 50.0;

      // No adjustments
      expect(calculateEffectiveNetWeight(originalNet, [])).toBe(50.0);

      // Single adjustment: -0.5 kg
      const adj1: TareAdjustmentEvent = {
        adjustmentId: generateUuidV7(),
        ticketId: 'del-1004',
        originalNetKg: 50.0,
        adjustedNetKg: 49.5,
        deltaKg: -0.5,
        reason: 'Tare adjustment',
        supervisorId: 'sup-01',
        supervisorSignature: 'sig',
        timestamp: Date.now(),
      };
      expect(calculateEffectiveNetWeight(originalNet, [adj1])).toBe(49.5);

      // Second adjustment: +0.2 kg
      const adj2: TareAdjustmentEvent = {
        adjustmentId: generateUuidV7(),
        ticketId: 'del-1004',
        originalNetKg: 49.5,
        adjustedNetKg: 49.7,
        deltaKg: 0.2,
        reason: 'Recalibrated tare',
        supervisorId: 'sup-01',
        supervisorSignature: 'sig',
        timestamp: Date.now() + 1000,
      };
      expect(calculateEffectiveNetWeight(originalNet, [adj1, adj2])).toBe(49.7);
    });

    it('prevents negative effective net weight by flooring at 0.0 kg', () => {
      const originalNet = 1.0;
      const massiveNegativeAdj: TareAdjustmentEvent = {
        adjustmentId: generateUuidV7(),
        ticketId: 'del-1005',
        originalNetKg: 1.0,
        adjustedNetKg: 0.0,
        deltaKg: -5.0,
        reason: 'Empty container',
        supervisorId: 'sup-01',
        supervisorSignature: 'sig',
        timestamp: Date.now(),
      };

      expect(calculateEffectiveNetWeight(originalNet, [massiveNegativeAdj])).toBe(0);
    });

    it('TareAdjustmentJournal records events, rejects unverified events, and filters by ticket', () => {
      const journal = new TareAdjustmentJournal();
      const ticket = {
        ticketId: 'del-2001',
        grossWeightKg: 60.0,
        originalTareKg: 1.5,
        originalNetKg: 58.5,
      };

      const event = createSignedTareAdjustment(ticket, 2.0, 'sup-01', SECRET_KEY, 'Crate tare');
      journal.record(event, SECRET_KEY);

      expect(journal.getAllEvents()).toHaveLength(1);
      expect(journal.getAdjustmentsForTicket('del-2001')).toHaveLength(1);
      expect(journal.getAdjustmentsForTicket('del-9999')).toHaveLength(0);

      const effectiveNet = journal.getEffectiveNetWeight('del-2001', 58.5);
      expect(effectiveNet).toBe(58.0);

      // Attempt to record forged event
      const forgedEvent: TareAdjustmentEvent = {
        ...event,
        adjustmentId: generateUuidV7(),
        deltaKg: 10.0,
      };
      expect(() => journal.record(forgedEvent, SECRET_KEY)).toThrow(
        /Signature verification failed/
      );
    });
  });

  // ==========================================================================
  // 5. RECONCILIATION & SEQUENCE AUDIT
  // ==========================================================================
  describe('Reconciliation & Sequence Audit (auditTerminalSequences)', () => {
    it('approves a complete, gapless multi-terminal batch as valid', () => {
      const batch = [
        'STA-20261110-0001',
        'STA-20261110-0002',
        'STA-20261110-0003',
        'STB-20261110-0001',
        'STB-20261110-0002',
        'STC-20261110-0001',
      ];

      const result = auditTerminalSequences(batch);
      expect(result.isValid).toBe(true);
      expect(result.duplicates).toHaveLength(0);

      expect(result.stationSummaries['STA']).toEqual({
        count: 3,
        minSeq: 1,
        maxSeq: 3,
        gaps: [],
      });
      expect(result.stationSummaries['STB']).toEqual({
        count: 2,
        minSeq: 1,
        maxSeq: 2,
        gaps: [],
      });
      expect(result.stationSummaries['STC']).toEqual({
        count: 1,
        minSeq: 1,
        maxSeq: 1,
        gaps: [],
      });
    });

    it('identifies missing gaps in sequence (e.g. ticket 0003 missing between 0002 and 0004)', () => {
      const batchWithGap = [
        'STA-20261110-0001',
        'STA-20261110-0002',
        // 0003 missing!
        'STA-20261110-0004',
        'STA-20261110-0005',
      ];

      const result = auditTerminalSequences(batchWithGap);
      expect(result.isValid).toBe(false);
      expect(result.stationSummaries['STA'].gaps).toEqual([3]);
      expect(result.stationSummaries['STA'].count).toBe(4);
      expect(result.stationSummaries['STA'].minSeq).toBe(1);
      expect(result.stationSummaries['STA'].maxSeq).toBe(5);
    });

    it('identifies multiple discontinuous gaps across multiple parallel terminals', () => {
      const multiGapBatch = [
        'STA-20261110-0001',
        'STA-20261110-0004', // Missing 2, 3
        'STB-20261110-0010',
        'STB-20261110-0013', // Missing 11, 12
      ];

      const result = auditTerminalSequences(multiGapBatch);
      expect(result.isValid).toBe(false);
      expect(result.stationSummaries['STA'].gaps).toEqual([2, 3]);
      expect(result.stationSummaries['STB'].gaps).toEqual([11, 12]);
    });

    it('detects duplicate ticket numbers within the same station and flags batch as invalid', () => {
      const duplicateBatch = [
        'STA-20261110-0001',
        'STA-20261110-0002',
        'STA-20261110-0002', // Duplicate!
        'STA-20261110-0003',
      ];

      const result = auditTerminalSequences(duplicateBatch);
      expect(result.isValid).toBe(false);
      expect(result.duplicates).toContain('STA-20261110-0002');
      expect(result.stationSummaries['STA'].count).toBe(4);
    });

    it('handles empty batch gracefully without crashing', () => {
      const emptyResult = auditTerminalSequences([]);
      expect(emptyResult.isValid).toBe(true);
      expect(emptyResult.duplicates).toEqual([]);
      expect(emptyResult.stationSummaries).toEqual({});
    });

    it('audits batches with mixed object representations (tickets with ticketNumber property)', () => {
      const mixedBatch = [
        { ticketNumber: 'STA-20261110-0001' },
        { ticketNumber: 'STA-20261110-0002' },
        'STB-20261110-0001',
      ];

      const result = auditTerminalSequences(mixedBatch);
      expect(result.isValid).toBe(true);
      expect(result.stationSummaries['STA'].count).toBe(2);
      expect(result.stationSummaries['STB'].count).toBe(1);
    });
  });
});
