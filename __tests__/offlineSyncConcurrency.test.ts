/**
 * Regression test: concurrent processSyncQueue() calls must coalesce.
 *
 * processSyncQueue is invoked by the NetInfo reconnect listener AND by
 * manual "sync now" buttons (profile, offline-queue). Without an
 * in-flight guard, overlapping runs process the same queue item twice —
 * and market_order inserts have no idempotency key, so a double run
 * produces duplicate market_listings rows.
 */

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

const mockInsert = jest.fn();
const mockFrom = jest.fn((table: string) => {
  if (table === 'market_listings') {
    return { insert: mockInsert };
  }
  return { insert: jest.fn().mockResolvedValue({ error: null }) };
});

jest.mock('../lib/supabase', () => ({
  supabase: {
    from: (table: string) => mockFrom(table),
    auth: {
      getUser: jest.fn().mockResolvedValue({ data: { user: { id: 'test-user-uuid' } } }),
    },
  },
}));

import { useKilimoStore } from '../store/useKilimoStore';
import { processSyncQueue } from '../lib/offline';

const listingPayload = {
  cropName: 'Mahindi',
  cropNameSw: 'Mahindi',
  quantityKg: 100,
  pricePerKg: 1200,
  currency: 'TZS',
  location: 'Arusha',
  qualityGrade: 'A',
  status: 'active',
  smartContract: false,
  escrowFunded: false,
};

describe('processSyncQueue concurrency guard', () => {
  beforeEach(() => {
    mockInsert.mockReset();
    useKilimoStore.setState({ syncQueue: [], isOnline: true });
  });

  it('processes each queued item exactly once under concurrent calls', async () => {
    // Hold the insert open so the first run is still in-flight when the
    // second call arrives.
    let releaseInsert!: () => void;
    mockInsert.mockReturnValue(
      new Promise<{ error: null }>((resolve) => {
        releaseInsert = () => resolve({ error: null });
      })
    );

    useKilimoStore.getState().addToSyncQueue({
      type: 'market_order',
      payload: listingPayload,
    });

    const first = processSyncQueue();
    const second = processSyncQueue();
    // Give the first run a tick to reach the insert.
    await new Promise((r) => setTimeout(r, 0));
    releaseInsert();
    await Promise.all([first, second]);

    expect(mockInsert).toHaveBeenCalledTimes(1);
    expect(useKilimoStore.getState().syncQueue).toHaveLength(0);
  });

  it('lets a later call run again after the in-flight run finishes', async () => {
    mockInsert.mockResolvedValue({ error: null });

    useKilimoStore.getState().addToSyncQueue({
      type: 'market_order',
      payload: listingPayload,
    });
    await processSyncQueue();
    expect(mockInsert).toHaveBeenCalledTimes(1);

    // A subsequent enqueue + sync is a fresh run — guard must not stick.
    useKilimoStore.getState().addToSyncQueue({
      type: 'market_order',
      payload: { ...listingPayload, quantityKg: 50 },
    });
    await processSyncQueue();
    expect(mockInsert).toHaveBeenCalledTimes(2);
    expect(useKilimoStore.getState().syncQueue).toHaveLength(0);
  });
});

describe('useSyncEngine drain path', () => {
  beforeEach(() => {
    mockInsert.mockReset();
    mockFrom.mockClear();
    useKilimoStore.setState({ syncQueue: [], notifications: [], isOnline: true });
  });

  it('never writes queue items to offline_sync_logs (legacy log-and-drop)', () => {
    // Source-level guard: the old drainQueue inserted every queued item
    // into offline_sync_logs and dequeued it without doing the real work —
    // farmer listings/deliveries vanished on pull-to-refresh or reconnect.
    const fs = require('fs');
    const path = require('path');
    const src = fs.readFileSync(path.join(__dirname, '..', 'hooks', 'useSyncEngine.ts'), 'utf8');
    expect(src).not.toContain('offline_sync_logs');
    expect(src).toContain('processSyncQueue');
  });
});

describe('processSyncQueue retry backoff', () => {
  beforeEach(() => {
    mockInsert.mockReset();
    useKilimoStore.setState({ syncQueue: [], notifications: [], isOnline: true });
  });

  it('records the failed attempt and backs off instead of hot-looping', async () => {
    mockInsert.mockResolvedValue({ error: new Error('rls denied') });

    useKilimoStore.getState().addToSyncQueue({
      type: 'market_order',
      payload: listingPayload,
    });

    await processSyncQueue();
    expect(mockInsert).toHaveBeenCalledTimes(1);

    // Item stays queued (no data loss) with a stamped attempt.
    const queued = useKilimoStore.getState().syncQueue;
    expect(queued).toHaveLength(1);
    expect(queued[0].retries).toBe(1);
    expect(queued[0].lastAttemptAt).toBeTruthy();

    // A second sync inside the backoff window must not hit the network.
    await processSyncQueue();
    expect(mockInsert).toHaveBeenCalledTimes(1);
  });

  it('retries again once the backoff window has elapsed', async () => {
    mockInsert.mockResolvedValue({ error: new Error('rls denied') });

    useKilimoStore.getState().addToSyncQueue({
      type: 'market_order',
      payload: listingPayload,
    });
    await processSyncQueue();
    expect(mockInsert).toHaveBeenCalledTimes(1);

    // Simulate the window having elapsed by aging the attempt stamp.
    const aged = useKilimoStore.getState().syncQueue[0];
    useKilimoStore.setState((state) => ({
      syncQueue: state.syncQueue.map((q) =>
        q.id === aged.id
          ? { ...q, lastAttemptAt: new Date(Date.now() - 60 * 60_000).toISOString() }
          : q
      ),
    }));

    await processSyncQueue();
    expect(mockInsert).toHaveBeenCalledTimes(2);
  });

  it('notifies once when an item crosses the failure threshold', async () => {
    mockInsert.mockResolvedValue({ error: new Error('rls denied') });

    useKilimoStore.getState().addToSyncQueue({
      type: 'market_order',
      payload: listingPayload,
    });
    // Seed the item at the notification threshold boundary with an aged
    // attempt stamp so it is immediately due.
    const queuedId = useKilimoStore.getState().syncQueue[0].id;
    useKilimoStore.setState((state) => ({
      syncQueue: state.syncQueue.map((q) =>
        q.id === queuedId
          ? { ...q, retries: 4, lastAttemptAt: new Date(Date.now() - 60 * 60_000).toISOString() }
          : q
      ),
    }));

    await processSyncQueue();
    const state = useKilimoStore.getState();
    expect(state.syncQueue[0].retries).toBe(5);
    expect(state.syncQueue[0].failureNotified).toBe(true);
    expect(state.notifications.filter((n) => n.type === 'warning')).toHaveLength(1);

    // Age it again and fail once more — no duplicate notification.
    useKilimoStore.setState((s) => ({
      syncQueue: s.syncQueue.map((q) =>
        q.id === queuedId
          ? { ...q, lastAttemptAt: new Date(Date.now() - 60 * 60_000).toISOString() }
          : q
      ),
    }));
    await processSyncQueue();
    expect(
      useKilimoStore.getState().notifications.filter((n) => n.type === 'warning')
    ).toHaveLength(1);
  });
});
