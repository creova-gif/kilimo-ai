import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { buildPilotEvent, type PilotEvent } from './domain';

export const PILOT_MIGRATION_SQL = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS pilot_events (
  id TEXT PRIMARY KEY NOT NULL,
  aggregate_id TEXT NOT NULL,
  sequence INTEGER NOT NULL CHECK (sequence > 0),
  idempotency_key TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL,
  prior_state TEXT NOT NULL,
  next_state TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  fixture_hash TEXT NOT NULL,
  actor_class TEXT NOT NULL,
  device_build_id TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  language TEXT NOT NULL CHECK (language IN ('en', 'sw')),
  row_checksum TEXT NOT NULL,
  UNIQUE (aggregate_id, sequence)
);

CREATE TRIGGER IF NOT EXISTS pilot_events_reject_update
BEFORE UPDATE ON pilot_events
BEGIN
  SELECT RAISE(ABORT, 'pilot_events is append-only');
END;

CREATE TRIGGER IF NOT EXISTS pilot_events_reject_delete
BEFORE DELETE ON pilot_events
BEGIN
  SELECT RAISE(ABORT, 'pilot_events is append-only');
END;
`;

type PilotEventRow = {
  id: string;
  aggregate_id: string;
  sequence: number;
  idempotency_key: string;
  event_type: PilotEvent['type'];
  prior_state: PilotEvent['priorState'];
  next_state: PilotEvent['nextState'];
  payload_json: string;
  fixture_hash: string;
  actor_class: string;
  device_build_id: string;
  occurred_at: string;
  language: PilotEvent['language'];
  row_checksum: string;
};

export type PilotDatabase = Pick<
  SQLiteDatabase,
  'execAsync' | 'withExclusiveTransactionAsync' | 'runAsync' | 'getFirstAsync' | 'getAllAsync'
>;

export type PilotStorageErrorCode =
  | 'migration_failed'
  | 'storage_failed'
  | 'readback_failed'
  | 'integrity_failed';

export class PilotStorageError extends Error {
  constructor(
    public readonly code: PilotStorageErrorCode,
    message: string,
    public readonly cause?: unknown
  ) {
    super(message);
    this.name = 'PilotStorageError';
  }
}

let defaultDatabasePromise: Promise<SQLiteDatabase> | null = null;

async function getDefaultDatabase(): Promise<SQLiteDatabase> {
  defaultDatabasePromise ??= openDatabaseAsync('kilimo-irrigation-pilot.db');
  return defaultDatabasePromise;
}

function rowToEvent(row: PilotEventRow): PilotEvent {
  return {
    id: row.id,
    aggregateId: row.aggregate_id,
    sequence: row.sequence,
    idempotencyKey: row.idempotency_key,
    type: row.event_type,
    priorState: row.prior_state,
    nextState: row.next_state,
    payload: JSON.parse(row.payload_json),
    fixtureHash: row.fixture_hash,
    actorClass: row.actor_class,
    deviceBuildId: row.device_build_id,
    occurredAt: row.occurred_at,
    language: row.language,
    rowChecksum: row.row_checksum,
  };
}

export async function migratePilotDatabase(database?: PilotDatabase): Promise<void> {
  const db = database ?? (await getDefaultDatabase());
  try {
    await db.execAsync(PILOT_MIGRATION_SQL);
  } catch (error) {
    throw new PilotStorageError(
      'migration_failed',
      'The local pilot ledger could not be initialized.',
      error
    );
  }
}

export async function appendPilotEvent(
  event: PilotEvent,
  database?: PilotDatabase
): Promise<PilotEvent> {
  const db = database ?? (await getDefaultDatabase());
  let durableEvent: PilotEvent | null = null;
  try {
    await db.withExclusiveTransactionAsync(async (transaction) => {
      await transaction.runAsync(
        `INSERT INTO pilot_events (
          id, aggregate_id, sequence, idempotency_key, event_type, prior_state, next_state,
          payload_json, fixture_hash, actor_class, device_build_id, occurred_at, language, row_checksum
        ) VALUES (
          $id, $aggregateId, $sequence, $idempotencyKey, $eventType, $priorState, $nextState,
          $payloadJson, $fixtureHash, $actorClass, $deviceBuildId, $occurredAt, $language, $rowChecksum
        )`,
        {
          $id: event.id,
          $aggregateId: event.aggregateId,
          $sequence: event.sequence,
          $idempotencyKey: event.idempotencyKey,
          $eventType: event.type,
          $priorState: event.priorState,
          $nextState: event.nextState,
          $payloadJson: JSON.stringify(event.payload),
          $fixtureHash: event.fixtureHash,
          $actorClass: event.actorClass,
          $deviceBuildId: event.deviceBuildId,
          $occurredAt: event.occurredAt,
          $language: event.language,
          $rowChecksum: event.rowChecksum,
        }
      );

      const durableRow = await transaction.getFirstAsync<PilotEventRow>(
        'SELECT * FROM pilot_events WHERE id = $id LIMIT 1',
        { $id: event.id }
      );
      if (!durableRow) {
        throw new PilotStorageError(
          'readback_failed',
          'The saved event was not found before commit.'
        );
      }

      const candidate = rowToEvent(durableRow);
      const { rowChecksum, ...unsigned } = candidate;
      const recomputedChecksum = buildPilotEvent(unsigned).rowChecksum;
      if (rowChecksum !== event.rowChecksum || recomputedChecksum !== rowChecksum) {
        throw new PilotStorageError(
          'integrity_failed',
          'The durable event checksum does not match.'
        );
      }
      durableEvent = candidate;
    });
  } catch (error) {
    if (error instanceof PilotStorageError) throw error;
    throw new PilotStorageError(
      'storage_failed',
      'The event was not saved to the local ledger.',
      error
    );
  }
  if (!durableEvent) {
    throw new PilotStorageError(
      'readback_failed',
      'The event transaction completed without a durable row.'
    );
  }
  return durableEvent;
}

export async function listPilotEvents(
  aggregateId: string,
  database?: PilotDatabase
): Promise<PilotEvent[]> {
  const db = database ?? (await getDefaultDatabase());
  try {
    const rows = await db.getAllAsync<PilotEventRow>(
      'SELECT * FROM pilot_events WHERE aggregate_id = $aggregateId ORDER BY sequence ASC',
      { $aggregateId: aggregateId }
    );
    return rows.map(rowToEvent);
  } catch (error) {
    throw new PilotStorageError(
      'readback_failed',
      'The local event trail could not be loaded.',
      error
    );
  }
}

export async function listLatestPilotEvents(database?: PilotDatabase): Promise<PilotEvent[]> {
  const db = database ?? (await getDefaultDatabase());
  try {
    const rows = await db.getAllAsync<PilotEventRow>(`
      SELECT * FROM pilot_events
      WHERE aggregate_id = (
        SELECT aggregate_id
        FROM pilot_events
        ORDER BY rowid DESC
        LIMIT 1
      )
      ORDER BY sequence ASC
    `);
    return rows.map(rowToEvent);
  } catch (error) {
    throw new PilotStorageError(
      'readback_failed',
      'The last durable pilot stage could not be restored.',
      error
    );
  }
}

export function createPilotStoragePort() {
  return {
    async initialize(): Promise<PilotEvent[]> {
      const database = await getDefaultDatabase();
      await migratePilotDatabase(database);
      return listLatestPilotEvents(database);
    },
    append(event: PilotEvent): Promise<PilotEvent> {
      return appendPilotEvent(event);
    },
    list(aggregateId: string): Promise<PilotEvent[]> {
      return listPilotEvents(aggregateId);
    },
  };
}
