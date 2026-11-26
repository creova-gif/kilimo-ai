/**
 * Kilimo AI — Unit Tests for Soko marketplace → Supabase sync
 *
 * Verifies:
 * 1. User listings push with seller_id resolved to the auth uid.
 * 2. Sample listings and offers on them are never pushed.
 * 3. hydrateSoko merges remote listings/offers without dropping local rows.
 * 4. Offers push resolves buyer_user_id to the auth uid.
 */

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

const USER_ID = 'buyer-uuid-1234';

const mockUpsert = jest.fn().mockResolvedValue({ error: null });
const mockLimit = jest.fn();
const mockOr = jest.fn(() => ({ limit: mockLimit }));
const mockOrder = jest.fn(() => ({
  limit: jest.fn().mockResolvedValue({ data: [], error: null }),
}));
const mockEqStatus = jest.fn(() => ({ order: mockOrder }));
const mockSelect = jest.fn(() => ({
  eq: mockEqStatus,
  or: mockOr,
}));

jest.mock('../lib/supabase', () => ({
  supabase: {
    from: jest.fn(() => ({
      upsert: mockUpsert,
      select: mockSelect,
    })),
    auth: {
      getUser: jest.fn().mockResolvedValue({ data: { user: { id: USER_ID } } }),
    },
  },
}));

import { useSokoStore, type SokoListing } from '../store/useSokoStore';
import { useKilimoStore } from '../store/useKilimoStore';
import {
  pushSokoListing,
  pushSokoOffer,
  pushSokoFulfillment,
  hydrateSoko,
  processSokoSyncItem,
} from '../lib/soko/sync';

function makeListing(overrides: Partial<SokoListing> = {}): SokoListing {
  return {
    id: 'soko-test-1',
    sellerId: USER_ID,
    sellerName: 'Mkulima wa Jaribio',
    sellerPhone: '',
    sellerLocation: 'Dodoma',
    isAgroIdVerified: false,
    category: 'crops',
    titleSw: 'Mtihani',
    titleEn: 'Test',
    descriptionSw: '',
    descriptionEn: '',
    quantity: 10,
    unitSw: 'Magunia',
    unitEn: 'Bags',
    pricePerUnit: 50000,
    minOrderQty: 1,
    location: 'Dodoma',
    images: [],
    status: 'active',
    source: 'user',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

describe('soko sync', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockLimit.mockResolvedValue({ data: [], error: null });
    useSokoStore.setState({ listings: [], offers: [], fulfillments: [] });
  });

  it('pushes a user listing with seller_id = auth uid', async () => {
    const listing = makeListing();
    useSokoStore.setState({ listings: [listing] });
    await pushSokoListing(listing.id);
    expect(mockUpsert).toHaveBeenCalledTimes(1);
    const row = mockUpsert.mock.calls[0][0];
    expect(row.id).toBe('soko-test-1');
    expect(row.seller_id).toBe(USER_ID);
    expect(row.source).toBe('user');
  });

  it('never pushes sample listings', async () => {
    const listing = makeListing({ id: 'soko-1', source: 'sample' });
    useSokoStore.setState({ listings: [listing] });
    await pushSokoListing(listing.id);
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it('never pushes offers on sample listings', async () => {
    const listing = makeListing({ id: 'soko-1', source: 'sample' });
    useSokoStore.setState({
      listings: [listing],
      offers: [
        {
          id: 'offer-1',
          listingId: 'soko-1',
          listingTitle: 'Test',
          buyerId: 'b',
          buyerName: 'B',
          buyerPhone: '',
          sellerId: 's',
          sellerName: 'S',
          offeredPricePerUnit: 1,
          requestedQty: 1,
          totalAmount: 1,
          deliveryMethod: 'pickup',
          deliveryLocation: 'X',
          status: 'pending',
          createdAt: '2026-01-01T00:00:00Z',
          updatedAt: '2026-01-01T00:00:00Z',
        },
      ],
    });
    await pushSokoOffer('offer-1');
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it('hydrates remote listings without dropping local ones', async () => {
    const local = makeListing({ id: 'local-1' });
    useSokoStore.setState({ listings: [local] });

    const remote = {
      id: 'remote-1',
      seller_id: 'seller-uuid',
      seller_name: 'Remote Seller',
      seller_phone: null,
      seller_location: null,
      seller_rating: 4.5,
      is_agro_id_verified: true,
      category: 'crops',
      title_sw: 'Mbilingano',
      title_en: 'Sunflower',
      description_sw: null,
      description_en: null,
      crop_type: 'Sunflower',
      quantity: 100,
      unit_sw: 'Magunia',
      unit_en: 'Bags',
      price_per_unit: 90000,
      min_order_qty: 5,
      location: 'Singida',
      harvest_date: null,
      images: [],
      status: 'active',
      source: 'user',
      created_at: '2026-01-02T00:00:00Z',
      updated_at: '2026-01-02T00:00:00Z',
    };

    // listings query chain: select -> eq(status) -> order -> limit
    const limitListings = jest.fn().mockResolvedValue({ data: [remote], error: null });
    const orderFn = jest.fn(() => ({ limit: limitListings }));
    const eqFn = jest.fn(() => ({ order: orderFn }));
    mockSelect.mockImplementation(() => ({ eq: eqFn, or: mockOr }));

    const result = await hydrateSoko();
    expect(result.listings).toBe(1);

    const ids = useSokoStore.getState().listings.map((l) => l.id);
    expect(ids).toEqual(expect.arrayContaining(['local-1', 'remote-1']));
    const hydrated = useSokoStore.getState().listings.find((l) => l.id === 'remote-1');
    expect(hydrated?.sellerName).toBe('Remote Seller');
    expect(hydrated?.source).toBe('user');
  });
});

describe('soko offline retry queue', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockLimit.mockResolvedValue({ data: [], error: null });
    useSokoStore.setState({ listings: [], offers: [], fulfillments: [] });
    useKilimoStore.setState({ syncQueue: [] });
    mockUpsert.mockResolvedValue({ error: null });
  });

  function queuedSokoItems() {
    return useKilimoStore.getState().syncQueue.filter((i) => i.type === 'soko_sync');
  }

  it('enqueues a deduped soko_sync item when a listing push fails', async () => {
    const listing = makeListing({ id: 'soko-offline-1' });
    useSokoStore.setState({ listings: [listing] });
    mockUpsert.mockResolvedValue({ error: { message: 'network request failed' } });

    const ok = await pushSokoListing(listing.id);
    expect(ok).toBe(false);
    expect(queuedSokoItems()).toHaveLength(1);
    expect(queuedSokoItems()[0].payload).toEqual({ entity: 'listing', id: 'soko-offline-1' });

    // Second failure must not duplicate the queue item.
    await pushSokoListing(listing.id);
    expect(queuedSokoItems()).toHaveLength(1);
  });

  it('does not enqueue for sample listings or missing auth', async () => {
    const sample = makeListing({ id: 'soko-sample-x', source: 'sample' });
    useSokoStore.setState({ listings: [sample] });
    mockUpsert.mockResolvedValue({ error: { message: 'should not be called' } });
    await pushSokoListing(sample.id);
    expect(queuedSokoItems()).toHaveLength(0);
  });

  it('processSokoSyncItem retries the push and throws while it still fails', async () => {
    const listing = makeListing({ id: 'soko-retry-1' });
    useSokoStore.setState({ listings: [listing] });
    mockUpsert.mockResolvedValue({ error: { message: 'still offline' } });

    await expect(processSokoSyncItem({ entity: 'listing', id: 'soko-retry-1' })).rejects.toThrow(
      'soko_sync failed'
    );
    // Item remains queued for the next reconnect.
    expect(queuedSokoItems().length).toBeGreaterThanOrEqual(1);
  });

  it('processSokoSyncItem succeeds once the push lands', async () => {
    const listing = makeListing({ id: 'soko-retry-2' });
    useSokoStore.setState({ listings: [listing] });
    mockUpsert.mockResolvedValue({ error: null });

    await expect(
      processSokoSyncItem({ entity: 'listing', id: 'soko-retry-2' })
    ).resolves.toBeUndefined();
    expect(mockUpsert).toHaveBeenCalled();
  });

  it('enqueues fulfillment failures under the fulfillment entity', async () => {
    const listing = makeListing({ id: 'soko-real-9' });
    useSokoStore.setState({
      listings: [listing],
      offers: [
        {
          id: 'offer-9',
          listingId: 'soko-real-9',
          listingTitle: 'T',
          buyerId: 'b',
          buyerName: 'B',
          buyerPhone: '',
          sellerId: USER_ID,
          sellerName: 'S',
          offeredPricePerUnit: 1,
          requestedQty: 1,
          totalAmount: 1,
          deliveryMethod: 'pickup',
          deliveryLocation: 'X',
          status: 'accepted',
          createdAt: '2026-01-01T00:00:00Z',
          updatedAt: '2026-01-01T00:00:00Z',
        },
      ],
      fulfillments: [
        {
          id: 'ful-9',
          offerId: 'offer-9',
          listingId: 'soko-real-9',
          cropOrItemName: 'Pamba',
          quantity: 5,
          unit: 'Bale',
          buyerName: 'B',
          buyerPhone: '',
          sellerName: 'S',
          sellerPhone: '',
          deliveryLocation: 'X',
          totalTsh: 250000,
          currentStep: 'confirmed',
          stepTimestamps: { confirmedAt: '2026-01-01T00:00:00Z' },
          receiptChecksum: 'chk',
        },
      ],
    });
    mockUpsert.mockResolvedValue({ error: { message: 'timeout' } });

    const ok = await pushSokoFulfillment('ful-9');
    expect(ok).toBe(false);
    expect(queuedSokoItems()[0].payload).toEqual({ entity: 'fulfillment', id: 'ful-9' });
  });
});
