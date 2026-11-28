import {
  PILOT_MIGRATION_SQL,
  PilotStorageError,
  appendPilotEvent,
  listLatestPilotEvents,
  listPilotEvents,
  migratePilotDatabase,
} from '../lib/irrigation-pilot/storage';
import { buildPilotEvent } from '../lib/irrigation-pilot/domain';

class FakeDatabase {
  statements: string[] = [];
  rows: any[] = [];
  failTransaction = false;
  failReadback = false;
  tamperReadback = false;

  async execAsync(sql: string) {
    this.statements.push(sql);
  }

  async withExclusiveTransactionAsync(task: (txn: FakeDatabase) => Promise<void>) {
    if (this.failTransaction) throw new Error('database is locked');
    await task(this);
  }

  async runAsync(_sql: string, params: Record<string, unknown>) {
    this.rows.push({
      id: params.$id,
      aggregate_id: params.$aggregateId,
      sequence: params.$sequence,
      idempotency_key: params.$idempotencyKey,
      event_type: params.$eventType,
      prior_state: params.$priorState,
      next_state: params.$nextState,
      payload_json: params.$payloadJson,
      fixture_hash: params.$fixtureHash,
      actor_class: params.$actorClass,
      device_build_id: params.$deviceBuildId,
      occurred_at: params.$occurredAt,
      language: params.$language,
      row_checksum: params.$rowChecksum,
    });
    return { lastInsertRowId: this.rows.length, changes: 1 };
  }

  async getFirstAsync(_sql: string, params: Record<string, unknown>) {
    if (this.failReadback) return null;
    const row = this.rows.find((candidate) => candidate.id === params.$id) ?? null;
    if (row && this.tamperReadback) return { ...row, payload_json: '{"soilCondition":"wet"}' };
    return row;
  }

  async getAllAsync(_sql: string, params: Record<string, unknown> = {}) {
    const aggregateId = params.$aggregateId;
    const target =
      aggregateId ??
      [...this.rows].sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))[0]?.aggregate_id;
    return this.rows
      .filter((row) => row.aggregate_id === target)
      .sort((a, b) => a.sequence - b.sequence);
  }
}

const event = buildPilotEvent({
  id: 'event-1',
  aggregateId: 'aggregate-1',
  sequence: 1,
  idempotencyKey: 'idempotency-1',
  type: 'observation_recorded',
  priorState: 'observe',
  nextState: 'decide',
  payload: { soilCondition: 'dry' },
  fixtureHash: 'fixture-hash',
  occurredAt: '2026-10-11T10:00:00.000Z',
  language: 'en',
});

describe('pilot SQLite migration', () => {
  it('creates immutable events with both uniqueness constraints', async () => {
    const db = new FakeDatabase();
    await migratePilotDatabase(db as any);

    expect(db.statements.join('\n')).toContain('UNIQUE (aggregate_id, sequence)');
    expect(db.statements.join('\n')).toContain('idempotency_key TEXT NOT NULL UNIQUE');
    expect(db.statements.join('\n')).toContain('pilot_events_reject_update');
    expect(db.statements.join('\n')).toContain('pilot_events_reject_delete');
    expect(PILOT_MIGRATION_SQL).toContain('PRAGMA journal_mode = WAL');
  });
});

describe('appendPilotEvent', () => {
  it('commits through an exclusive transaction then verifies the durable row', async () => {
    const db = new FakeDatabase();

    await expect(appendPilotEvent(event, db as any)).resolves.toEqual(event);
    expect(db.rows).toHaveLength(1);
  });

  it('fails visibly when the transaction or read-back fails', async () => {
    const locked = new FakeDatabase();
    locked.failTransaction = true;
    await expect(appendPilotEvent(event, locked as any)).rejects.toEqual(
      expect.objectContaining({ code: 'storage_failed' })
    );

    const unreadable = new FakeDatabase();
    unreadable.failReadback = true;
    await expect(appendPilotEvent(event, unreadable as any)).rejects.toEqual(
      expect.objectContaining({ code: 'readback_failed' })
    );
  });

  it('recomputes the checksum from the durable row and rejects corruption', async () => {
    const corrupted = new FakeDatabase();
    corrupted.tamperReadback = true;

    await expect(appendPilotEvent(event, corrupted as any)).rejects.toEqual(
      expect.objectContaining({ code: 'integrity_failed' })
    );
  });

  it('returns ordered typed events for receipt reconstruction', async () => {
    const db = new FakeDatabase();
    await appendPilotEvent(event, db as any);

    await expect(listPilotEvents('aggregate-1', db as any)).resolves.toEqual([event]);
  });

  it('restores the most recently active aggregate', async () => {
    const db = new FakeDatabase();
    await appendPilotEvent(event, db as any);
    const later = buildPilotEvent({
      id: 'event-later',
      aggregateId: 'aggregate-later',
      sequence: 1,
      idempotencyKey: 'idempotency-later',
      type: 'observation_recorded',
      priorState: 'observe',
      nextState: 'decide',
      payload: { soilCondition: 'dry' },
      fixtureHash: 'fixture-hash',
      occurredAt: '2026-10-11T11:00:00.000Z',
      language: 'en',
    });
    await appendPilotEvent(later, db as any);

    await expect(listLatestPilotEvents(db as any)).resolves.toEqual([later]);
  });

  it('exposes typed storage failures', () => {
    expect(new PilotStorageError('storage_failed', 'No space').code).toBe('storage_failed');
  });
});
