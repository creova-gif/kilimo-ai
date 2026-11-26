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

jest.mock('../lib/supabase', () => ({
  supabase: {
    from: jest.fn((table: string) => {
      if (table === 'market_listings') {
        return { insert: mockInsert };
      }
      return { insert: jest.fn().mockResolvedValue({ error: null }) };
    }),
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
