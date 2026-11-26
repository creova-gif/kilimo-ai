jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

import { useSokoStore } from '../store/useSokoStore';
import { useContractsStore } from '../store/useContractsStore';

describe('useSokoStore — Soko & Commerce Engine', () => {
  beforeEach(() => {
    useSokoStore.getState().resetToDefaults();
    useContractsStore.setState({ contracts: [] });
  });

  it('initializes with seed listings in buy mode', () => {
    const state = useSokoStore.getState();
    expect(state.listings.length).toBeGreaterThanOrEqual(4);
    expect(state.marketMode).toBe('buy');
    expect(state.selectedCategory).toBe('all');
  });

  it('allows adding a new harvest listing', () => {
    const store = useSokoStore.getState();
    const newListing = store.addListing({
      sellerId: 'farmer-test-1',
      sellerName: 'Baraka Mwenda',
      sellerPhone: '+255 712 345 678',
      sellerLocation: 'Morogoro Vijijini',
      sellerRating: 5.0,
      isAgroIdVerified: true,
      category: 'crops',
      titleSw: 'Nyanya za Msimu (Grade A)',
      titleEn: 'Fresh Season Tomatoes (Grade A)',
      descriptionSw: 'Nyanya ngumu na safi za sokoni',
      descriptionEn: 'Fresh firm tomatoes for wholesale market',
      cropType: 'Tomato',
      quantity: 50,
      unitSw: 'Tenga',
      unitEn: 'Crates',
      pricePerUnit: 35000,
      minOrderQty: 2,
      location: 'Morogoro',
      images: [],
    });

    expect(newListing.id).toBeDefined();
    expect(newListing.status).toBe('active');
    expect(useSokoStore.getState().listings[0].titleSw).toBe('Nyanya za Msimu (Grade A)');
  });

  it('manages offer lifecycle from submission to counter-offer and acceptance', () => {
    const store = useSokoStore.getState();
    const listing = store.listings[0];

    // 1. Buyer makes offer
    const offer = store.makeOffer({
      listingId: listing.id,
      listingTitle: listing.titleSw,
      buyerId: 'buyer-01',
      buyerName: 'David Kweka',
      buyerPhone: '+255 768 000 111',
      sellerId: listing.sellerId,
      sellerName: listing.sellerName,
      offeredPricePerUnit: 78000,
      requestedQty: 20,
      totalAmount: 78000 * 20,
      deliveryMethod: 'seller_delivery',
      deliveryLocation: 'Mbagala, Dar es Salaam',
      notes: 'Nahitaji zifikishwe siku ya Alhamisi asubuhi.',
    });

    expect(offer.id).toBeDefined();
    expect(offer.status).toBe('pending');

    // 2. Seller counters offer
    store.respondToOffer(offer.id, 'counter', {
      price: 80000,
      notes: 'Bei ya mwisho ni 80,000 kwa gunia kutokana na usafiri.',
    });

    let updatedOffer = useSokoStore.getState().offers.find((o) => o.id === offer.id);
    expect(updatedOffer?.status).toBe('countered');
    expect(updatedOffer?.totalAmount).toBe(80000 * 20);
    expect(updatedOffer?.counterOffer?.counterPricePerUnit).toBe(80000);

    // 3. Buyer/Seller accepts offer -> triggers order fulfillment with checksum
    store.respondToOffer(offer.id, 'accept');

    updatedOffer = useSokoStore.getState().offers.find((o) => o.id === offer.id);
    expect(updatedOffer?.status).toBe('accepted');
    expect(updatedOffer?.fulfillmentId).toBeDefined();

    const fulfillment = useSokoStore.getState().fulfillments[0];
    expect(fulfillment).toBeDefined();
    expect(fulfillment.currentStep).toBe('confirmed');
    expect(fulfillment.receiptChecksum).toBeDefined();
    expect(fulfillment.stepTimestamps.confirmedAt).toBeDefined();
  });

  it('escalates high-value offer into formal contract in useContractsStore', () => {
    const store = useSokoStore.getState();
    const listing = store.listings[0];

    const offer = store.makeOffer({
      listingId: listing.id,
      listingTitle: listing.titleSw,
      buyerId: 'corp-buyer-01',
      buyerName: 'Azam Grains Millers Ltd',
      buyerPhone: '+255 754 999 888',
      sellerId: listing.sellerId,
      sellerName: listing.sellerName,
      offeredPricePerUnit: 82000,
      requestedQty: 100,
      totalAmount: 8200000,
      deliveryMethod: 'coop_depot',
      deliveryLocation: 'Kibaigwa Central Silo',
    });

    const contractId = store.escalateOfferToContract(offer.id);
    expect(contractId).toBeDefined();

    const contract = useContractsStore.getState().contracts.find((c) => c.id === contractId);
    expect(contract).toBeDefined();
    expect(contract?.buyer).toBe('Azam Grains Millers Ltd');
    expect(contract?.milestones.length).toBe(2);

    const linkedOffer = useSokoStore.getState().offers.find((o) => o.id === offer.id);
    expect(linkedOffer?.contractId).toBe(contractId);
  });

  it('tracks fulfillment steps from packaging to dispatch and delivery', () => {
    const store = useSokoStore.getState();
    const listing = store.listings[0];

    const offer = store.makeOffer({
      listingId: listing.id,
      listingTitle: listing.titleSw,
      buyerId: 'buyer-02',
      buyerName: 'Fatma Zahra',
      buyerPhone: '+255 714 222 333',
      sellerId: listing.sellerId,
      sellerName: listing.sellerName,
      offeredPricePerUnit: 82000,
      requestedQty: 10,
      totalAmount: 820000,
      deliveryMethod: 'pickup',
      deliveryLocation: 'Kibaigwa Farmgate',
    });

    store.respondToOffer(offer.id, 'accept');
    const fulfillmentId = useSokoStore.getState().fulfillments[0].id;

    // Advance to packaging
    store.updateFulfillmentStep(fulfillmentId, 'packaging', 'Mifuko 10 imefungwa na kupimwa.');
    let f = useSokoStore.getState().fulfillments.find((x) => x.id === fulfillmentId);
    expect(f?.currentStep).toBe('packaging');
    expect(f?.stepTimestamps.packagingAt).toBeDefined();

    // Advance to dispatched
    store.updateFulfillmentStep(
      fulfillmentId,
      'dispatched',
      'Mzigo umepakiwa kwenye Fuso T123 ABC.'
    );
    f = useSokoStore.getState().fulfillments.find((x) => x.id === fulfillmentId);
    expect(f?.currentStep).toBe('dispatched');
    expect(f?.stepTimestamps.dispatchedAt).toBeDefined();

    // Advance to delivered
    store.updateFulfillmentStep(fulfillmentId, 'delivered', 'Mteja amepokea na kuthibitisha.');
    f = useSokoStore.getState().fulfillments.find((x) => x.id === fulfillmentId);
    expect(f?.currentStep).toBe('delivered');
    expect(f?.stepTimestamps.deliveredAt).toBeDefined();
  });
});
