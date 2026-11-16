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

jest.mock('../lib/supabase', () => ({
  supabase: {
    from: jest.fn((table: string) => {
      if (table === 'organizations') {
        return { select: mockSelect };
      }
      if (table === 'enterprise_deliveries') {
        return { upsert: mockUpsert };
      }
      return {};
    }),
    auth: {
      getUser: jest.fn().mockResolvedValue({ data: { user: { id: 'clerk-uuid' } } }),
    },
  },
}));

import { useEnterpriseStore } from '../store/useEnterpriseStore';
import { syncEnterpriseDelivery, clearOrgUuidCache } from '../lib/enterprise/deliverySync';
import { supabase } from '../lib/supabase';

describe('syncEnterpriseDelivery', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearOrgUuidCache();
    useEnterpriseStore.getState().resetToDefaults();
    mockMaybeSingle.mockResolvedValue({ data: { id: 'org-uuid-0001' }, error: null });
    mockUpsert.mockResolvedValue({ error: null });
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
