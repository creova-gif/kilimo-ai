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

    const updated = useEnterpriseStore
      .getState()
      .deliveries.find((d) => d.id === newDelivery.id);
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

    const found = useEnterpriseStore
      .getState()
      .members.find((m) => m.memberNumber === 'MBR-9999');
    expect(found).toBeDefined();
    expect(found?.name).toBe('Grace Muthoni');
    expect(found?.primaryVariety).toBe('Batian');
  });
});
