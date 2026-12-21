/**
 * RillField — Unit Tests for EUDR lot sync
 *
 * Verifies:
 * 1. Real lots push to eudr_lots keyed on (organization_id, lot_number).
 * 2. Push failure enqueues a deduped 'eudr_lot' outbox item.
 * 3. hydrateEudrLots merges server rows without duplicating local lots.
 */

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

const USER_ID = 'clerk-uuid-1';
const ORG_UUID = 'org-uuid-0001';

const mockUpsert = jest.fn().mockResolvedValue({ error: null });
const mockLimit = jest.fn();
const mockOrder = jest.fn(() => ({ limit: mockLimit }));
const mockEqOrgLots = jest.fn(() => ({ order: mockOrder }));
const mockSelectLots = jest.fn(() => ({ eq: mockEqOrgLots }));
const mockSelectOrgs = jest.fn(() => ({
  eq: jest.fn(() => ({
    maybeSingle: jest.fn().mockResolvedValue({ data: { id: ORG_UUID }, error: null }),
  })),
}));

jest.mock('../lib/supabase', () => ({
  supabase: {
    from: jest.fn((table: string) => {
      if (table === 'organizations') return { select: mockSelectOrgs };
      if (table === 'eudr_lots') return { upsert: mockUpsert, select: mockSelectLots };
      return {};
    }),
    auth: {
      getUser: jest.fn().mockResolvedValue({ data: { user: { id: USER_ID } } }),
    },
  },
}));

import { useEnterpriseStore } from '../store/useEnterpriseStore';
import { useKilimoStore } from '../store/useKilimoStore';
import { pushEudrLot, hydrateEudrLots } from '../lib/enterprise/lotSync';
import { clearOrgUuidCache } from '../lib/enterprise/deliverySync';

const REAL_LOT = {
  id: 'lot-1',
  lotNumber: 'LOT-2026-NYERI-AA-01',
  exporterOrgId: 'org-coop-01',
  coopOrgId: 'org-coop-01',
  wetMillId: '',
  coopName: 'Othaya',
  wetMillName: '',
  commodity: 'coffee' as const,
  grade: 'AA' as const,
  variety: 'SL28 & SL34',
  bagCount: 100,
  netParchmentWeightKg: 6000,
  cherryEquivalentKg: 33000,
  moisturePct: 11.2,
  status: 'ready_for_export' as const,
  eudrLocation: {
    polygonId: 'poly-1',
    centroidLatitude: -0.42,
    centroidLongitude: 36.95,
    verifiedDeforestationFree: true,
    assessmentDate: '2026-01-01',
    assessmentAuthority: 'KEFRI',
  },
  certificateOfOriginChecksum: 'abc123',
  createdAt: '2026-01-01T00:00:00Z',
};

describe('lotSync', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearOrgUuidCache();
    mockLimit.mockResolvedValue({ data: [], error: null });
    mockUpsert.mockResolvedValue({ error: null });
    useKilimoStore.setState({ syncQueue: [] });
    useEnterpriseStore.setState({
      lots: [{ ...REAL_LOT }],
      organizations: [
        {
          id: 'org-coop-01',
          name: 'Othaya',
          code: 'COOP-OTHAYA',
          type: 'cooperative',
          country: 'KE',
          region: 'Nyeri',
        } as any,
      ],
      activeOrgId: 'org-coop-01',
    });
  });

  it('pushes a real lot upserted on (organization_id, lot_number)', async () => {
    const ok = await pushEudrLot('LOT-2026-NYERI-AA-01');
    expect(ok).toBe(true);
    expect(mockUpsert).toHaveBeenCalledTimes(1);
    const [row, opts] = mockUpsert.mock.calls[0];
    expect(row.organization_id).toBe(ORG_UUID);
    expect(row.lot_number).toBe('LOT-2026-NYERI-AA-01');
    expect(row.status).toBe('ready');
    expect(row.deforestation_clear).toBe(true);
    expect(opts.onConflict).toBe('organization_id,lot_number');
  });

  it('enqueues a deduped eudr_lot retry when the upsert fails', async () => {
    mockUpsert.mockResolvedValue({ error: { message: 'rls denied' } });
    const ok = await pushEudrLot('LOT-2026-NYERI-AA-01');
    expect(ok).toBe(false);
    const items = useKilimoStore.getState().syncQueue.filter((i) => i.type === 'eudr_lot');
    expect(items).toHaveLength(1);
    // Second failure does not pile up a duplicate.
    await pushEudrLot('LOT-2026-NYERI-AA-01');
    expect(useKilimoStore.getState().syncQueue.filter((i) => i.type === 'eudr_lot')).toHaveLength(
      1
    );
  });

  it('hydrates server lots without duplicating local lot numbers', async () => {
    mockLimit.mockResolvedValue({
      data: [
        {
          id: 'srv-uuid-1',
          lot_number: 'LOT-2026-NYERI-AA-01', // same as local — must dedupe
          crop_variety: 'SL28',
          status: 'ready',
          deforestation_clear: true,
          created_at: '2026-01-02T00:00:00Z',
          updated_at: '2026-01-02T00:00:00Z',
        },
        {
          id: 'srv-uuid-2',
          lot_number: 'LOT-2026-NEW-02',
          crop_variety: 'Ruiru 11',
          status: 'intake',
          deforestation_clear: null,
          created_at: '2026-01-03T00:00:00Z',
          updated_at: '2026-01-03T00:00:00Z',
        },
      ],
      error: null,
    });

    const count = await hydrateEudrLots();
    expect(count).toBe(1);
    const lots = useEnterpriseStore.getState().lots;
    expect(lots.filter((l) => l.lotNumber === 'LOT-2026-NYERI-AA-01')).toHaveLength(1);
    const server = lots.find((l) => l.lotNumber === 'LOT-2026-NEW-02');
    expect(server?.id).toBe('srv-srv-uuid-2');
    expect(server?.status).toBe('registered');
  });
});
