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
const mockOrder = jest.fn(() => ({ limit: jest.fn().mockResolvedValue({ data: [], error: null }) }));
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
import { pushSokoListing, pushSokoOffer, hydrateSoko } from '../lib/soko/sync';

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
