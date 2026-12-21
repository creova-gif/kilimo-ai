/**
 * Kilimo AI — Unit Tests for co-op member registry sync
 *
 * Verifies:
 * 1. Real members push to co_op_members keyed on (organization_id, member_number).
 * 2. Sample members never push.
 * 3. hydrateCoopMembers merges server rows tagged with the active org id.
 */

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

const USER_ID = 'clerk-uuid-1';
const ORG_UUID = 'org-uuid-0001';

const mockUpsert = jest.fn().mockResolvedValue({ error: null });
const mockLimit = jest.fn();
const mockOrder = jest.fn(() => ({ limit: mockLimit }));
const mockEqStatus = jest.fn(() => ({ order: mockOrder }));
const mockEqOrg = jest.fn(() => ({ eq: mockEqStatus }));
const mockSelectMembers = jest.fn(() => ({ eq: mockEqOrg }));
const mockSelectOrgs = jest.fn(() => ({
  eq: jest.fn(() => ({
    maybeSingle: jest.fn().mockResolvedValue({ data: { id: ORG_UUID }, error: null }),
  })),
}));

jest.mock('../lib/supabase', () => ({
  supabase: {
    from: jest.fn((table: string) => {
      if (table === 'organizations') return { select: mockSelectOrgs };
      if (table === 'co_op_members') return { upsert: mockUpsert, select: mockSelectMembers };
      return {};
    }),
    auth: {
      getUser: jest.fn().mockResolvedValue({ data: { user: { id: USER_ID } } }),
    },
  },
}));

import { useEnterpriseStore } from '../store/useEnterpriseStore';
import { useKilimoStore } from '../store/useKilimoStore';
import { pushCoopMember, hydrateCoopMembers } from '../lib/enterprise/memberSync';
import { clearOrgUuidCache } from '../lib/enterprise/deliverySync';

const REAL_MEMBER = {
  memberNumber: 'MBR-9001',
  name: 'Test Grower',
  phone: '+255 700 000 001',
  treeCount: 100,
  primaryVariety: 'SL28',
  registeredFactoryId: 'org-mill-01',
  organizationId: 'org-coop-01',
};

describe('memberSync', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearOrgUuidCache();
    mockLimit.mockResolvedValue({ data: [], error: null });
    useEnterpriseStore.setState({
      members: [{ ...REAL_MEMBER }],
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
    useKilimoStore.setState({ syncQueue: [] });
  });

  it('pushes a real member upserted on (organization_id, member_number)', async () => {
    await pushCoopMember('MBR-9001');
    expect(mockUpsert).toHaveBeenCalledTimes(1);
    const [row, opts] = mockUpsert.mock.calls[0];
    expect(row.organization_id).toBe(ORG_UUID);
    expect(row.member_number).toBe('MBR-9001');
    expect(row.full_name).toBe('Test Grower');
    expect(opts.onConflict).toBe('organization_id,member_number');
  });

  it('never pushes sample members', async () => {
    useEnterpriseStore.setState({
      members: [
        { ...REAL_MEMBER, memberNumber: 'MBR-1042', isSample: true, organizationId: 'org-coop-01' },
      ],
    });
    await pushCoopMember('MBR-1042');
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it('hydrates server members tagged with the active org store id', async () => {
    mockLimit.mockResolvedValue({
      data: [
        {
          member_number: 'MBR-2001',
          full_name: 'Server Grower',
          phone: '+255 700 000 002',
          national_id: null,
          tree_count: 200,
          primary_variety: 'Ruiru 11',
          registered_factory_id: null,
          status: 'active',
        },
      ],
      error: null,
    });

    const count = await hydrateCoopMembers();
    expect(count).toBe(1);

    const members = useEnterpriseStore.getState().members;
    const server = members.find((m) => m.memberNumber === 'MBR-2001');
    expect(server?.name).toBe('Server Grower');
    expect(server?.organizationId).toBe('org-coop-01');
    expect(server?.isSample).toBeUndefined();
    // Local real member preserved alongside server rows.
    expect(members.some((m) => m.memberNumber === 'MBR-9001')).toBe(true);
  });
});

describe('memberSync retry queue', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearOrgUuidCache();
    mockLimit.mockResolvedValue({ data: [], error: null });
    mockUpsert.mockResolvedValue({ error: null });
    useKilimoStore.setState({ syncQueue: [] });
    useEnterpriseStore.setState({
      members: [{ ...REAL_MEMBER }],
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

  it('enqueues a deduped coop_member item when the upsert fails', async () => {
    mockUpsert.mockResolvedValue({ error: { message: 'network request failed' } });

    const ok = await pushCoopMember('MBR-9001');
    expect(ok).toBe(false);

    const items = useKilimoStore.getState().syncQueue.filter((i) => i.type === 'coop_member');
    expect(items).toHaveLength(1);
    expect(items[0].payload).toEqual({ memberNumber: 'MBR-9001' });

    await pushCoopMember('MBR-9001');
    expect(
      useKilimoStore.getState().syncQueue.filter((i) => i.type === 'coop_member')
    ).toHaveLength(1);
  });

  it('enqueues when org resolution fails but a user is signed in', async () => {
    mockSelectOrgs.mockImplementationOnce(() => ({
      eq: jest.fn(() => ({
        maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
      })),
    }));

    const ok = await pushCoopMember('MBR-9001');
    expect(ok).toBe(false);
    expect(
      useKilimoStore
        .getState()
        .syncQueue.some(
          (i) => i.type === 'coop_member' && (i.payload as any).memberNumber === 'MBR-9001'
        )
    ).toBe(true);
  });
});
