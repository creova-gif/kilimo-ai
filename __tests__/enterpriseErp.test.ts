/**
 * Unit tests for Kilimo Enterprise Agricultural ERP Store:
 *   - Organization Tenancy & Membership
 *   - Offline-first Weighing & Tare calculation
 *   - Coffee Cherry to Parchment Outturn Yield (5.5:1 ratio)
 *   - Payout Advance Liability
 *   - Tamper-evident receipt checksums
 */

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

import { useEnterpriseStore } from '../store/useEnterpriseStore';

describe('Kilimo Enterprise ERP — Kenya Coffee Beachhead', () => {
  beforeEach(() => {
    useEnterpriseStore.getState().resetToDefaults();
  });

  test('initializes with verified Kenyan coffee cooperatives and exporters', () => {
    const orgs = useEnterpriseStore.getState().organizations;
    expect(orgs.length).toBeGreaterThanOrEqual(4);

    const dormans = orgs.find((o) => o.code === 'EXP-DORMANS');
    expect(dormans).toBeDefined();
    expect(dormans?.type).toBe('exporter');
    expect(dormans?.country).toBe('KE');

    const othaya = orgs.find((o) => o.code === 'COOP-OTHAYA');
    expect(othaya).toBeDefined();
    expect(othaya?.type).toBe('cooperative');

    const wetMill = orgs.find((o) => o.code === 'MILL-GATUGI');
    expect(wetMill).toBeDefined();
    expect(wetMill?.parentOrgId).toBe('org-coop-01');
  });

  test('records delivery with accurate tare deduction and advance payout calculation', () => {
    const store = useEnterpriseStore.getState();

    const delivery = store.recordDelivery({
      memberNumber: 'MBR-1042',
      farmerName: 'Wanjiku Mwangi',
      variety: 'SL28',
      grade: 'grade_1_cherry',
      grossWeightKg: 101.5,
      tareWeightKg: 1.5,
      unitPriceAdvanceKes: 110.0,
    });

    expect(delivery.grossWeightKg).toBe(101.5);
    expect(delivery.tareWeightKg).toBe(1.5);
    expect(delivery.netWeightKg).toBe(100.0);
    expect(delivery.unitPriceAdvanceKes).toBe(110.0);
    expect(delivery.totalAdvanceKes).toBe(11000.0);
    expect(delivery.syncStatus).toBe('queued');
    expect(delivery.receiptChecksum.length).toBeGreaterThan(6);
  });

  test('calculates Buni advance rate correctly', () => {
    const store = useEnterpriseStore.getState();

    const buniDelivery = store.recordDelivery({
      memberNumber: 'MBR-1045',
      farmerName: 'Maina Ndung’u',
      variety: 'SL28',
      grade: 'buni',
      grossWeightKg: 52.0,
      tareWeightKg: 2.0,
    });

    expect(buniDelivery.netWeightKg).toBe(50.0);
    expect(buniDelivery.unitPriceAdvanceKes).toBe(55.0);
    expect(buniDelivery.totalAdvanceKes).toBe(2750.0);
  });

  test('aggregates cooperative summary and computes parchment conversion (5.5:1 ratio)', () => {
    const store = useEnterpriseStore.getState();
    const summary = store.getCoopSummary('org-coop-01');

    // 84kg + 140kg + 35kg from initial seed = 259kg
    expect(summary.totalCherryKg).toBe(259.0);
    expect(summary.grade1Kg).toBe(224.0);
    expect(summary.buniKg).toBe(35.0);
    expect(summary.grade1Percentage).toBeCloseTo((224.0 / 259.0) * 100, 1);

    // 259 / 5.5 = ~47.1kg parchment
    expect(summary.estimatedParchmentKg).toBeCloseTo(47.1, 1);
    expect(summary.totalAdvanceLiabilityKes).toBe(9240.0 + 15400.0 + 1925.0);
  });

  test('transitions delivery from queued to synced status upon network acknowledgment', () => {
    const store = useEnterpriseStore.getState();
    const newDelivery = store.recordDelivery({
      memberNumber: 'MBR-1043',
      farmerName: 'Kamau Kariuki',
      variety: 'Ruiru 11',
      grade: 'grade_1_cherry',
      grossWeightKg: 50.0,
      tareWeightKg: 0.0,
    });

    expect(newDelivery.syncStatus).toBe('queued');

    store.markDeliverySynced(newDelivery.id);

    const updated = useEnterpriseStore.getState().deliveries.find((d) => d.id === newDelivery.id);
    expect(updated?.syncStatus).toBe('synced');
  });

  test('adds new co-op member at factory gate lookup', () => {
    const store = useEnterpriseStore.getState();

    store.addMember({
      memberNumber: 'MBR-9999',
      name: 'Grace Muthoni',
      phone: '+254 799 123 456',
      treeCount: 400,
      primaryVariety: 'Batian',
      registeredFactoryId: 'org-mill-01',
    });

    const found = useEnterpriseStore.getState().members.find((m) => m.memberNumber === 'MBR-9999');
    expect(found).toBeDefined();
    expect(found?.name).toBe('Grace Muthoni');
    expect(found?.primaryVariety).toBe('Batian');
  });

  test('initializes exporter sourced lots with verified EUDR deforestation-free polygons', () => {
    const lots = useEnterpriseStore.getState().lots;
    expect(lots.length).toBeGreaterThanOrEqual(3);

    const lot1 = lots.find((l) => l.lotNumber === 'LOT-2026-NYERI-AA-01');
    expect(lot1).toBeDefined();
    expect(lot1?.grade).toBe('AA');
    expect(lot1?.bagCount).toBe(30);
    expect(lot1?.netParchmentWeightKg).toBe(1800);
    expect(lot1?.cherryEquivalentKg).toBe(9900);
    expect(lot1?.cuppingScore).toBe(89.25);
    expect(lot1?.eudrLocation.verifiedDeforestationFree).toBe(true);
    expect(lot1?.eudrLocation.polygonId).toBe('KE-NYE-GAT-092');
  });

  test('creates new export lot with accurate cherry equivalent and certificate hash', () => {
    const store = useEnterpriseStore.getState();

    const createdLot = store.createLot({
      lotNumber: 'LOT-2026-EMBU-SL-04',
      exporterOrgId: 'org-exp-01',
      coopOrgId: 'org-coop-01',
      wetMillId: 'org-mill-01',
      coopName: 'Othaya Farmers Cooperative Society',
      wetMillName: 'Gatugi Wet Mill Station',
      commodity: 'coffee',
      grade: 'AA',
      variety: 'SL28',
      bagCount: 20,
      netParchmentWeightKg: 1200,
      moisturePct: 10.9,
      status: 'cupped',
      cuppingScore: 89.5,
      eudrLocation: {
        polygonId: 'KE-EMB-KAV-012',
        centroidLatitude: -0.45,
        centroidLongitude: 37.45,
        verifiedDeforestationFree: true,
        assessmentDate: '2026-04-10',
        assessmentAuthority: 'Kenya Forestry Service / EUDR Registry',
      },
    });

    expect(createdLot.id).toMatch(/^lot-/);
    expect(createdLot.cherryEquivalentKg).toBe(6600); // 1200 * 5.5
    expect(createdLot.certificateOfOriginChecksum.length).toBeGreaterThanOrEqual(6);
    expect(createdLot.status).toBe('cupped');

    // Verify it exists in store
    const inStore = useEnterpriseStore.getState().lots.find((l) => l.id === createdLot.id);
    expect(inStore).toBeDefined();
  });

  test('updates lot status and aggregates exporter summary metrics', () => {
    const store = useEnterpriseStore.getState();
    const lots = store.lots;
    const processingLot = lots.find((l) => l.status === 'processing');
    expect(processingLot).toBeDefined();

    store.updateLotStatus(processingLot!.id, 'ready_for_export');

    const updated = useEnterpriseStore.getState().lots.find((l) => l.id === processingLot!.id);
    expect(updated?.status).toBe('ready_for_export');

    const summary = store.getExportLotsSummary('org-exp-01');
    expect(summary.totalLots).toBeGreaterThanOrEqual(3);
    expect(summary.totalBags).toBeGreaterThanOrEqual(90);
    expect(summary.averageCuppingScore).toBeGreaterThan(85.0);
    expect(summary.eudrCompliantPercentage).toBe(100);
  });

  test('validates fast-intake tare presets and net weight deductions', () => {
    const presets = [
      { id: 'gunny', weightKg: 1.5 },
      { id: 'crate', weightKg: 2.0 },
      { id: 'bucket', weightKg: 0.5 },
    ];

    const grossWeight = 60.0;
    presets.forEach((p) => {
      const net = Math.max(0, parseFloat((grossWeight - p.weightKg).toFixed(2)));
      expect(net).toBe(grossWeight - p.weightKg);
      expect(net).toBeGreaterThan(0);
    });
  });

  test('sanitizes East African phone numbers for M-Pesa & SMS to E.164', () => {
    const { sanitizeEastAfricaPhone } = require('../lib/sms/dispatchReceipt');

    expect(sanitizeEastAfricaPhone('0755123456', '+255')).toBe('+255755123456');
    expect(sanitizeEastAfricaPhone('0712345678', '+254')).toBe('+254712345678');
    expect(sanitizeEastAfricaPhone('+255788990011')).toBe('+255788990011');
    expect(sanitizeEastAfricaPhone('256701234567')).toBe('+256701234567');
  });

  test('formats concise Swahili and English delivery receipts under 160 characters', () => {
    const { formatReceiptSms } = require('../lib/sms/dispatchReceipt');

    const dummyDelivery = {
      id: 'del-999',
      farmerId: 'far-1',
      farmerName: 'Juma Mndeme',
      grossWeightKg: 52.8,
      tareWeightKg: 1.5,
      netWeightKg: 51.3,
      advancePayoutKes: 5643,
      grade: 'grade_1_cherry',
      receiptHash: 'c7a8b9f10e',
    };

    const swSms = formatReceiptSms(dummyDelivery as any, 'Othaya Co-op', 'sw');
    expect(swSms).toContain('Kilimo Risiti');
    expect(swSms).toContain('kg 51.3');
    expect(swSms).toContain('G1 Cherry');
    expect(swSms.length).toBeLessThan(160);

    const enSms = formatReceiptSms(dummyDelivery as any, 'Othaya Co-op', 'en');
    expect(enSms).toContain('Kilimo Receipt');
    expect(enSms).toContain('51.3kg');
    expect(enSms.length).toBeLessThan(160);
  });
});
