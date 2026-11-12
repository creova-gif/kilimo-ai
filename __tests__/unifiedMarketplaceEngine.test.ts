import {
  UnifiedMarketplaceEngine,
} from '../lib/marketplace/unifiedMarketplaceEngine';

describe('Unified Agricultural Marketplace Engine', () => {
  let engine: UnifiedMarketplaceEngine;

  beforeEach(() => {
    engine = new UnifiedMarketplaceEngine();
  });

  test('publishes produce lot with EUDR farm polygon traceability and SHA-256 proof', () => {
    const listing = engine.publishProduceLot({
      cooperativeId: 'COOP-NYERI-01',
      cooperativeName: 'Nyeri Hill Coffee Farmers Cooperative',
      commodity: 'COFFEE_ARABICA',
      grade: 'GRADE_1',
      totalNetWeightKg: 12500,
      pricePerKg: 850,
      currency: 'KES',
      warehouseDepotLocation: 'Nyeri Wet Mill Factory Central Silo',
      wetMillFactoryName: 'Nyeri Central Factory',
      harvestSeason: 'Main Crop 2026',
      farmerPlots: [
        {
          farmerAgroId: 'AGRO-KE-NYE-001',
          coordinates: [
            { lat: -0.42, lon: 36.95 },
            { lat: -0.42, lon: 36.96 },
            { lat: -0.43, lon: 36.96 },
            { lat: -0.43, lon: 36.95 },
            { lat: -0.42, lon: 36.95 },
          ],
          hectares: 1.4,
          isEudrCompliant: true,
        },
      ],
      intakeTicketIds: ['TKT-NYE-2026-001', 'TKT-NYE-2026-002'],
    });

    expect(listing.listingId).toMatch(/^LIST-[A-Z0-9]+$/);
    expect(listing.commodity).toBe('COFFEE_ARABICA');
    expect(listing.availableWeightKg).toBe(12500);
    expect(listing.traceability.tamperProofHash).toMatch(/^sha256_/);
    expect(listing.traceability.participatingFarmerAgroIds.length).toBe(1);
  });

  test('creates commercial purchase order with escrow reference and stock deduction', () => {
    const listing = engine.publishProduceLot({
      cooperativeId: 'COOP-NYERI-01',
      cooperativeName: 'Nyeri Hill Coffee Farmers Cooperative',
      commodity: 'COFFEE_ARABICA',
      grade: 'GRADE_1',
      totalNetWeightKg: 10000,
      pricePerKg: 800,
      currency: 'KES',
      warehouseDepotLocation: 'Nyeri Silo',
      wetMillFactoryName: 'Factory A',
      harvestSeason: '2026',
      farmerPlots: [],
      intakeTicketIds: ['TKT-01'],
    });

    const order = engine.createProduceOrder({
      buyerId: 'BUYER-EXP-01',
      buyerName: 'Great Rift Coffee Exporters Ltd',
      listingId: listing.listingId,
      orderWeightKg: 4000,
    });

    expect(order.orderNumber).toMatch(/^ORD-TRADE-2026-\d{4}$/);
    expect(order.quantity).toBe(4000);
    expect(order.totalAmount).toBe(4000 * 800);
    expect(order.status).toBe('CONTRACT_EXECUTED');
    expect(order.escrowReference).toBeDefined();

    // Check remaining inventory
    const updatedListing = engine.getListing(listing.listingId);
    expect(updatedListing?.availableWeightKg).toBe(6000);
    expect(updatedListing?.status).toBe('UNDER_CONTRACT');
  });

  test('advances escrow order lifecycle to DELIVERED_AND_RELEASED', () => {
    const listing = engine.publishProduceLot({
      cooperativeId: 'COOP-01',
      cooperativeName: 'Test Coop',
      commodity: 'MAIZE_WHITE',
      grade: 'STANDARD_MILLING',
      totalNetWeightKg: 5000,
      pricePerKg: 45,
      currency: 'KES',
      warehouseDepotLocation: 'Depot A',
      wetMillFactoryName: 'Mill A',
      harvestSeason: '2026',
      farmerPlots: [],
      intakeTicketIds: [],
    });

    const order = engine.createProduceOrder({
      buyerId: 'BUYER-01',
      buyerName: 'Grain Millers Ltd',
      listingId: listing.listingId,
      orderWeightKg: 5000,
    });

    engine.advanceOrderStatus(order.orderId, 'ESCROW_FUNDED');
    expect(order.status).toBe('ESCROW_FUNDED');

    engine.advanceOrderStatus(order.orderId, 'INSPECTION_PASSED');
    expect(order.status).toBe('INSPECTION_PASSED');

    engine.advanceOrderStatus(order.orderId, 'DELIVERED_AND_RELEASED');
    expect(order.status).toBe('DELIVERED_AND_RELEASED');
  });
});
