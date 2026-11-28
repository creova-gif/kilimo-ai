import {
  InputSupplierOrchestrator,
  SupplierCatalogueItem,
} from '../lib/supply/inputSupplierOrchestrator';

describe('Input Supplier Orchestrator & WhatsApp PO Dispatcher', () => {
  let orchestrator: InputSupplierOrchestrator;

  beforeEach(() => {
    orchestrator = new InputSupplierOrchestrator();

    // Register test catalogue items
    const seedItem: SupplierCatalogueItem = {
      id: 'CAT-SEED-01',
      supplierId: 'SUP-KE-NAK-001',
      sku: 'KS-H614D-2KG',
      brand: 'Kenya Seed H614D',
      genericName: 'Highland Hybrid Maize Seed',
      category: 'SEEDS',
      packSize: '2kg packet',
      unitWeightKg: 2,
      priceAmount: 620,
      currency: 'KES',
      inStockQuantity: 150,
      minOrderQuantity: 1,
      regulatoryRegistration: 'KEPHIS-SD-2024-81',
      isGenuineVerified: true,
    };

    const fertItem: SupplierCatalogueItem = {
      id: 'CAT-FERT-01',
      supplierId: 'SUP-KE-NAK-001',
      sku: 'YM-POWER-50KG',
      brand: 'YARA Mila Power',
      genericName: 'NPK Compound Planting Fertilizer',
      category: 'FERTILIZER',
      packSize: '50kg bag',
      unitWeightKg: 50,
      priceAmount: 4800,
      currency: 'KES',
      inStockQuantity: 40,
      minOrderQuantity: 1,
      regulatoryRegistration: 'KEPHIS-FT-2023-11',
      isGenuineVerified: true,
    };

    orchestrator.registerCatalogueItem(seedItem);
    orchestrator.registerCatalogueItem(fertItem);
  });

  test('lists verified agro-dealers filtered by country', () => {
    const keSuppliers = orchestrator.getSuppliers('KE');
    const tzSuppliers = orchestrator.getSuppliers('TZ');

    expect(keSuppliers.length).toBeGreaterThanOrEqual(2);
    expect(tzSuppliers.length).toBeGreaterThanOrEqual(1);
    expect(keSuppliers.every((s) => s.country === 'KE')).toBe(true);
  });

  test('creates structured purchase order and deducts inventory', () => {
    const po = orchestrator.createPurchaseOrder({
      buyerFarmerId: 'FAR-KE-0091',
      buyerFarmerName: 'Wanjiku Kamau',
      buyerFarmerPhone: '+254711223344',
      supplierId: 'SUP-KE-NAK-001',
      lines: [
        { catalogueItemId: 'CAT-SEED-01', quantity: 5 },
        { catalogueItemId: 'CAT-FERT-01', quantity: 2 },
      ],
      collectionPoint: 'Nakuru Town Depot Station A',
    });

    expect(po.poNumber).toMatch(/^PO-KE-2026-\d{4}$/);
    expect(po.lines.length).toBe(2);
    expect(po.totalAmount).toBe(5 * 620 + 2 * 4800);
    expect(po.status).toBe('DRAFT');
    expect(po.pickupVerificationCode).toMatch(/^\d{6}$/);

    // Verify stock deduction
    const catalogue = orchestrator.getCatalogue('SUP-KE-NAK-001');
    const updatedSeed = catalogue.find((c) => c.id === 'CAT-SEED-01');
    expect(updatedSeed?.inStockQuantity).toBe(145);
  });

  test('throws error when inventory is insufficient', () => {
    expect(() => {
      orchestrator.createPurchaseOrder({
        buyerFarmerId: 'FAR-KE-0091',
        buyerFarmerName: 'Wanjiku Kamau',
        buyerFarmerPhone: '+254711223344',
        supplierId: 'SUP-KE-NAK-001',
        lines: [{ catalogueItemId: 'CAT-FERT-01', quantity: 500 }],
        collectionPoint: 'Nakuru Town Depot Station A',
      });
    }).toThrow(/Insufficient stock/);
  });

  test('compiles WhatsApp Business Cloud API interactive template payload', async () => {
    const po = orchestrator.createPurchaseOrder({
      buyerFarmerId: 'FAR-KE-0091',
      buyerFarmerName: 'Wanjiku Kamau',
      buyerFarmerPhone: '+254711223344',
      supplierId: 'SUP-KE-NAK-001',
      lines: [{ catalogueItemId: 'CAT-SEED-01', quantity: 2 }],
      collectionPoint: 'Nakuru Depot',
    });

    const dispatch = await orchestrator.dispatchPurchaseOrder(po.id);
    expect(dispatch.success).toBe(true);
    expect(dispatch.po.status).toBe('DISPATCHED_WHATSAPP');
    expect(dispatch.whatsappPayload.templateName).toBe('kilimo_po_dispatch_v1');
    expect(dispatch.whatsappPayload.interactiveActions.buttons.length).toBe(2);
    expect(dispatch.whatsappPayload.bodyParameters.farmerName).toBe('Wanjiku Kamau');
  });

  test('handles inbound WhatsApp confirmation webhook and updates status', () => {
    const po = orchestrator.createPurchaseOrder({
      buyerFarmerId: 'FAR-KE-0091',
      buyerFarmerName: 'Wanjiku Kamau',
      buyerFarmerPhone: '+254711223344',
      supplierId: 'SUP-KE-NAK-001',
      lines: [{ catalogueItemId: 'CAT-SEED-01', quantity: 3 }],
      collectionPoint: 'Nakuru Depot',
    });

    const confirmed = orchestrator.processInboundSupplierWebhook({
      poNumber: po.poNumber,
      action: 'CONFIRM',
    });

    expect(confirmed.status).toBe('CONFIRMED');
    expect(confirmed.confirmedAt).toBeDefined();
  });

  test('handles inbound rejection and rolls back reserved inventory', () => {
    const po = orchestrator.createPurchaseOrder({
      buyerFarmerId: 'FAR-KE-0091',
      buyerFarmerName: 'Wanjiku Kamau',
      buyerFarmerPhone: '+254711223344',
      supplierId: 'SUP-KE-NAK-001',
      lines: [{ catalogueItemId: 'CAT-FERT-01', quantity: 5 }],
      collectionPoint: 'Nakuru Depot',
    });

    const rejected = orchestrator.processInboundSupplierWebhook({
      poNumber: po.poNumber,
      action: 'REJECT',
      reason: 'Out of stock at depot',
    });

    expect(rejected.status).toBe('REJECTED');
    expect(rejected.notes).toContain('Out of stock at depot');

    const catalogue = orchestrator.getCatalogue('SUP-KE-NAK-001');
    const rolledBackFert = catalogue.find((c) => c.id === 'CAT-FERT-01');
    expect(rolledBackFert?.inStockQuantity).toBe(40);
  });

  test('verifies farmer pickup with 6-digit OTP code', () => {
    const po = orchestrator.createPurchaseOrder({
      buyerFarmerId: 'FAR-KE-0091',
      buyerFarmerName: 'Wanjiku Kamau',
      buyerFarmerPhone: '+254711223344',
      supplierId: 'SUP-KE-NAK-001',
      lines: [{ catalogueItemId: 'CAT-SEED-01', quantity: 1 }],
      collectionPoint: 'Nakuru Depot',
    });

    orchestrator.processInboundSupplierWebhook({
      poNumber: po.poNumber,
      action: 'CONFIRM',
    });

    // Wrong code
    const badAttempt = orchestrator.verifyPickupAndFulfill(po.id, '000000');
    expect(badAttempt.success).toBe(false);
    expect(badAttempt.error).toBe('INVALID_VERIFICATION_CODE');

    // Correct code
    const goodAttempt = orchestrator.verifyPickupAndFulfill(po.id, po.pickupVerificationCode);
    expect(goodAttempt.success).toBe(true);
    expect(goodAttempt.po.status).toBe('FULFILLED');
  });
});
