import { buildPilotEvent, type PilotEvent } from './domain';

const STORAGE_KEY = 'kilimo-irrigation-pilot-events-v1';

function requireStorage(): Storage {
  if (typeof globalThis.localStorage === 'undefined') {
    throw new Error('Durable browser storage is unavailable.');
  }
  return globalThis.localStorage;
}

function verifyEvent(event: PilotEvent): PilotEvent {
  const { rowChecksum, ...unsigned } = event;
  const verified = buildPilotEvent(unsigned);
  if (verified.rowChecksum !== rowChecksum) {
    throw new Error('The browser event checksum does not match.');
  }
  return event;
}

function readAll(): PilotEvent[] {
  const raw = requireStorage().getItem(STORAGE_KEY);
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) throw new Error('The browser event ledger is invalid.');
  return (parsed as PilotEvent[]).map(verifyEvent);
}

function latestAggregate(events: PilotEvent[]): PilotEvent[] {
  const latest = events.at(-1);
  if (!latest) return [];
  return events
    .filter((event) => event.aggregateId === latest.aggregateId)
    .sort((left, right) => left.sequence - right.sequence);
}

export function createPilotStoragePort() {
  return {
    async initialize(): Promise<PilotEvent[]> {
      return latestAggregate(readAll());
    },
    async append(event: PilotEvent): Promise<PilotEvent> {
      verifyEvent(event);
      const events = readAll();
      if (
        events.some(
          (candidate) =>
            candidate.id === event.id ||
            candidate.idempotencyKey === event.idempotencyKey ||
            (candidate.aggregateId === event.aggregateId && candidate.sequence === event.sequence)
        )
      ) {
        throw new Error('Duplicate browser ledger event.');
      }
      requireStorage().setItem(STORAGE_KEY, JSON.stringify([...events, event]));
      const durable = readAll().find((candidate) => candidate.id === event.id);
      if (!durable || durable.rowChecksum !== event.rowChecksum) {
        throw new Error('The browser event was not durable after write-back.');
      }
      return durable;
    },
    async list(aggregateId: string): Promise<PilotEvent[]> {
      return readAll()
        .filter((event) => event.aggregateId === aggregateId)
        .sort((left, right) => left.sequence - right.sequence);
    },
  };
}
