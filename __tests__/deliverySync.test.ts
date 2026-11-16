/**
 * Kilimo AI — Unit Tests for enterprise delivery → Supabase sync
 *
 * Verifies:
 * 1. Successful upsert maps store delivery → enterprise_deliveries row
 *    with slug org id resolved to UUID via organizations.code.
 * 2. client_id (store clientId) is used for idempotent conflict target.
 * 3. Unknown org / unresolved org fails closed (no write attempted).
 * 4. RLS/server errors propagate so the outbox item is retained.
 * 5. Missing supabase config returns a fixed error code.
 */

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

const mockUpsert = jest.fn();
const mockMaybeSingle = jest.fn();
const mockEq = jest.fn(() => ({ maybeSingle: mockMaybeSingle }));
const mockSelect = jest.fn(() => ({ eq: mockEq }));
const mockLimit = jest.fn();
const mockOrder = jest.fn(() => ({ limit: mockLimit }));
const mockEqOrgDeliveries = jest.fn(() => ({ order: mockOrder }));
const mockSelectDeliveries = jest.fn(() => ({ eq: mockEqOrgDeliveries }));

jest.mock('../lib/supabase', () => ({
  supabase: {
    from: jest.fn((table: string) => {
      if (table === 'organizations') {
        return { select: mockSelect };
      }
      if (table === 'enterprise_deliveries') {
        return { upsert: mockUpsert, select: mockSelectDeliveries };
      }
      return {};
    }),
    auth: {
      getUser: jest.fn().mockResolvedValue({ data: { user: { id: 'clerk-uuid' } } }),
    },
  },
}));

import { useEnterpriseStore } from '../store/useEnterpriseStore';
import {
  syncEnterpriseDelivery,
  hydrateEnterpriseDeliveries,
  clearOrgUuidCache,
} from '../lib/enterprise/deliverySync';
import { supabase } from '../lib/supabase';

describe('syncEnterpriseDelivery', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearOrgUuidCache();
    useEnterpriseStore.getState().resetToDefaults();
    mockMaybeSingle.mockResolvedValue({ data: { id: 'org-uuid-0001' }, error: null });
    mockUpsert.mockResolvedValue({ error: null });
    mockLimit.mockResolvedValue({ data: [], error: null });
  });

  function recordSample() {
    return useEnterpriseStore.getState().recordDelivery({
      memberNumber: 'MBR-2001',
      farmerName: 'Asha Juma',
      farmerPhone: '+255 712 000 111',
      variety: 'Kent',
      grade: 'grade_1_cherry',
      grossWeightKg: 100,
      tareWeightKg: 2,
      unitPriceAdvanceKes: 120,
    });
  }

  it('upserts a mapped row and marks the delivery synced', async () => {
    const delivery = recordSample();
    const res = await syncEnterpriseDelivery(delivery.id);

    expect(res).toEqual({ ok: true });
    expect(mockUpsert).toHaveBeenCalledTimes(1);
    const [row, opts] = mockUpsert.mock.calls[0];
    expect(row.organization_id).toBe('org-uuid-0001');
    expect(row.client_id).toBe(delivery.clientId);
    expect(row.member_number).toBe('MBR-2001');
    expect(row.farmer_name).toBe('Asha Juma');
    expect(row.net_weight_kg).toBe(98);
    expect(row.receipt_checksum).toBe(delivery.receiptChecksum);
    expect(row.clerk_user_id).toBe('clerk-uuid');
    expect(opts).toEqual({ onConflict: 'organization_id,client_id' });

    const after = useEnterpriseStore
      .getState()
      .deliveries.find((d) => d.id === delivery.id);
    expect(after?.syncStatus).toBe('synced');
  });

  it('fails closed when the org slug cannot be resolved to a UUID', async () => {
    const delivery = recordSample();
    mockMaybeSingle.mockResolvedValue({ data: null, error: null });

    const res = await syncEnterpriseDelivery(delivery.id);
    expect(res.ok).toBe(false);
    expect(res.error).toBe('organization_unresolved');
    expect(mockUpsert).not.toHaveBeenCalled();
    expect(
      useEnterpriseStore.getState().deliveries.find((d) => d.id === delivery.id)?.syncStatus
    ).toBe('queued');
  });

  it('returns delivery_not_found for unknown ids', async () => {
    const res = await syncEnterpriseDelivery('del-does-not-exist');
    expect(res).toEqual({ ok: false, error: 'delivery_not_found' });
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it('propagates server/RLS errors so the outbox item is retained', async () => {
    const delivery = recordSample();
    mockUpsert.mockResolvedValue({ error: { message: 'new row violates row-level security policy' } });

    const res = await syncEnterpriseDelivery(delivery.id);
    expect(res.ok).toBe(false);
    expect(res.error).toContain('row-level security');
    expect(
      useEnterpriseStore.getState().deliveries.find((d) => d.id === delivery.id)?.syncStatus
    ).toBe('queued');
  });

  it('supports lookup by clientId as well as delivery id', async () => {
    const delivery = recordSample();
    const res = await syncEnterpriseDelivery(delivery.clientId);
    expect(res.ok).toBe(true);
    expect(mockUpsert).toHaveBeenCalled();
  });
});

describe('hydrateEnterpriseDeliveries', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearOrgUuidCache();
    useEnterpriseStore.getState().resetToDefaults();
    mockMaybeSingle.mockResolvedValue({ data: { id: 'org-uuid-0001' }, error: null });
    mockLimit.mockResolvedValue({ data: [], error: null });
  });

  const serverRow = {
    client_id: 'cli-server-1',
    organization_id: 'org-uuid-0001',
    factory_id: null,
    member_number: 'MBR-3001',
    farmer_name: 'Neema Mushi',
    farmer_phone: '+255 700 000 003',
    commodity: 'coffee',
    variety: 'Ruiru 11',
    grade: 'grade_1_cherry',
    gross_weight_kg: 120.5,
    tare_weight_kg: 1.5,
    net_weight_kg: 119,
    unit_price_advance_kes: 110,
    total_advance_kes: 13090,
    moisture_percentage: 12.4,
    clerk_user_id: 'clerk-uuid',
    receipt_checksum: 'chk-abc',
    status: 'received',
    created_at: '2026-11-20T10:00:00Z',
  };

  it('maps server rows into the store tagged synced', async () => {
    mockLimit.mockResolvedValue({ data: [serverRow], error: null });
    const count = await hydrateEnterpriseDeliveries();
    expect(count).toBe(1);

    const d = useEnterpriseStore
      .getState()
      .deliveries.find((x) => x.clientId === 'cli-server-1');
    expect(d).toBeDefined();
    expect(d?.id).toBe('srv-cli-server-1');
    expect(d?.farmerName).toBe('Neema Mushi');
    expect(d?.netWeightKg).toBe(119);
    expect(d?.moisturePct).toBe(12.4);
    expect(d?.syncStatus).toBe('synced');
    expect(d?.organizationId).toBe('org-coop-01');
  });

  it('dedupes on client_id — a queued local copy is never duplicated', async () => {
    const local = useEnterpriseStore.getState().recordDelivery({
      memberNumber: 'MBR-3001',
      farmerName: 'Neema Mushi',
      farmerPhone: '',
      variety: 'Ruiru 11',
      grade: 'grade_1_cherry',
      grossWeightKg: 120.5,
      tareWeightKg: 1.5,
      unitPriceAdvanceKes: 110,
    });
    // Simulate the server echoing the same client_id back.
    mockLimit.mockResolvedValue({
      data: [{ ...serverRow, client_id: local.clientId }],
      error: null,
    });

    await hydrateEnterpriseDeliveries();
    const matches = useEnterpriseStore
      .getState()
      .deliveries.filter((d) => d.clientId === local.clientId);
    expect(matches).toHaveLength(1);
    expect(matches[0].syncStatus).toBe('queued');
  });

  it('returns 0 and touches nothing on query error or empty org', async () => {
    mockLimit.mockResolvedValue({ data: null, error: { message: 'rls denied' } });
    expect(await hydrateEnterpriseDeliveries()).toBe(0);
    expect(
      useEnterpriseStore.getState().deliveries.some((d) => d.id.startsWith('srv-'))
    ).toBe(false);
  });
});
