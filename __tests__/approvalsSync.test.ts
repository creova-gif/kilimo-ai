/**
 * Kilimo AI — Unit Tests for unified approvals sync
 *
 * Verifies:
 * 1. Pending approvals insert into public.approvals keyed on org uuid.
 * 2. Failed pushes enqueue a deduped 'approval' outbox item.
 * 3. decideApproval guards on pending status and mirrors success locally.
 * 4. hydrateApprovals merges server rows and propagates server decisions.
 */

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

const USER_ID = 'clerk-uuid-1';
const ORG_UUID = 'org-uuid-0001';

const SERVER_ID = 'srv-uuid-appr-1';
const mockSingle = jest.fn().mockResolvedValue({ data: { id: SERVER_ID }, error: null });
const mockSelectId = jest.fn(() => ({ single: mockSingle }));
const mockInsert = jest.fn(() => ({ select: mockSelectId }));
const mockMaybeSingle = jest.fn().mockResolvedValue({ data: null, error: null });
// 23505 fallback: select('id').eq(org).eq(client_ref).maybeSingle()
const mockEqClientRef = jest.fn(() => ({ maybeSingle: mockMaybeSingle }));
const mockEqOrgForRef = jest.fn(() => ({ eq: mockEqClientRef }));
const mockUpdateEq = jest.fn();
const _mockUpdate = jest.fn(() => ({ eq: mockUpdateEq }));
const mockUpdateEq2 = jest.fn();
const _mockUpdateEq1 = jest.fn(() => ({ eq: mockUpdateEq2 }));
// Chain: update().eq(org).eq(id).eq(status) — support variable depth.
const updateResult = { error: null };
const eqStatus = jest.fn().mockResolvedValue(updateResult);
const eqId = jest.fn(() => ({ eq: eqStatus }));
const eqOrg = jest.fn(() => ({ eq: eqId }));
const mockUpdateChain = jest.fn(() => ({ eq: eqOrg }));

const mockLimit = jest.fn();
const mockOrder = jest.fn(() => ({ limit: mockLimit }));
const mockEqOrgHydrate = jest.fn(() => ({ order: mockOrder }));
// select() serves two shapes: hydration list (.eq().order().limit()) and
// the client_ref lookup (.eq().eq().maybeSingle()).
const mockSelectApprovals = jest.fn((cols?: string) => {
  if (cols === 'id') return { eq: mockEqOrgForRef };
  return { eq: mockEqOrgHydrate };
});
const mockSelectOrgs = jest.fn(() => ({
  eq: jest.fn(() => ({
    maybeSingle: jest.fn().mockResolvedValue({ data: { id: ORG_UUID }, error: null }),
  })),
}));

jest.mock('../lib/supabase', () => ({
  supabase: {
    from: jest.fn((table: string) => {
      if (table === 'organizations') return { select: mockSelectOrgs };
      if (table === 'approvals') {
        return { insert: mockInsert, update: mockUpdateChain, select: mockSelectApprovals };
      }
      return {};
    }),
    auth: {
      getUser: jest.fn().mockResolvedValue({ data: { user: { id: USER_ID } } }),
    },
  },
}));

import {
  useApprovalsStore,
  pushApproval,
  decideApproval,
  hydrateApprovals,
} from '../lib/enterprise/approvals';
import { useEnterpriseStore } from '../store/useEnterpriseStore';
import { useKilimoStore } from '../store/useKilimoStore';
import { clearOrgUuidCache } from '../lib/enterprise/deliverySync';

const LOCAL_APPROVAL = {
  id: 'appr-local-1',
  clientRef: 'appr-local-1',
  organizationId: 'org-coop-01',
  kind: 'input_advance' as const,
  title: 'Input advance · TZS 1.2M',
  requiredRole: 'admin' as const,
  status: 'pending' as const,
  createdAt: '2026-01-01T00:00:00Z',
};

// Same approval after a successful push: canonical id is the server uuid.
const PUSHED_APPROVAL = {
  ...LOCAL_APPROVAL,
  id: SERVER_ID,
  pushed: true,
};

describe('approvals sync', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearOrgUuidCache();
    mockLimit.mockResolvedValue({ data: [], error: null });
    mockSingle.mockResolvedValue({ data: { id: SERVER_ID }, error: null });
    mockMaybeSingle.mockResolvedValue({ data: null, error: null });
    eqStatus.mockResolvedValue({ error: null });
    useKilimoStore.setState({ syncQueue: [] });
    useApprovalsStore.setState({ approvals: [{ ...LOCAL_APPROVAL }], hydrated: false });
    useEnterpriseStore.setState({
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

  it('pushes a pending approval inserted with org uuid + required role', async () => {
    const ok = await pushApproval('appr-local-1');
    expect(ok).toBe(true);
    expect(mockInsert).toHaveBeenCalledTimes(1);
    const row = (mockInsert.mock.calls[0] as any[])[0];
    expect(row.organization_id).toBe(ORG_UUID);
    expect(row.kind).toBe('input_advance');
    expect(row.required_role).toBe('admin');
    expect(row.status).toBe('pending');
  });

  it('enqueues a deduped approval retry on insert failure', async () => {
    mockSingle.mockResolvedValue({ data: null, error: { code: '42501', message: 'rls denied' } });
    const ok = await pushApproval('appr-local-1');
    expect(ok).toBe(false);
    const items = useKilimoStore.getState().syncQueue.filter((i) => i.type === 'approval');
    expect(items).toHaveLength(1);
  });

  it('decideApproval on a pushed approval updates with pending guard', async () => {
    useApprovalsStore.setState({ approvals: [{ ...PUSHED_APPROVAL }] });
    const ok = await decideApproval(SERVER_ID, 'approved', 'looks good');
    expect(ok).toBe(true);
    expect(mockUpdateChain).toHaveBeenCalled();
    const a = useApprovalsStore.getState().approvals.find((x) => x.id === SERVER_ID);
    expect(a?.status).toBe('approved');
    expect(a?.decisionNote).toBe('looks good');
  });

  it('decideApproval on an unpushed approval inserts it already decided', async () => {
    const ok = await decideApproval('appr-local-1', 'declined', 'insufficient evidence');
    expect(ok).toBe(true);
    expect(mockInsert).toHaveBeenCalledTimes(1);
    const row = (mockInsert.mock.calls[0] as any[])[0];
    expect(row.status).toBe('declined');
    expect(row.decision_note).toBe('insufficient evidence');
    const a = useApprovalsStore.getState().approvals.find((x) => x.id === SERVER_ID);
    expect(a?.status).toBe('declined');
  });

  it('hydrateApprovals merges server rows and propagates decisions', async () => {
    mockLimit.mockResolvedValue({
      data: [
        {
          id: 'appr-local-1', // same id — server decided it
          kind: 'input_advance',
          title: 'Input advance · TZS 1.2M',
          required_role: 'admin',
          status: 'approved',
          decided_at: '2026-01-05T00:00:00Z',
          decision_note: 'approved by chair',
          created_at: '2026-01-01T00:00:00Z',
        },
        {
          id: 'srv-uuid-9',
          kind: 'eudr_lot_review',
          title: 'EUDR lot review · Lot #4471',
          required_role: 'clerk',
          status: 'pending',
          created_at: '2026-01-04T00:00:00Z',
        },
      ],
      error: null,
    });

    const count = await hydrateApprovals();
    expect(count).toBe(1); // only the unseen server row is "fresh"
    const list = useApprovalsStore.getState().approvals;
    const local = list.find((a) => a.id === 'appr-local-1');
    expect(local?.status).toBe('approved'); // server decision propagated
    expect(local?.decisionNote).toBe('approved by chair');
    const server = list.find((a) => a.id === 'srv-uuid-9');
    expect(server?.kind).toBe('eudr_lot_review');
    expect(server?.organizationId).toBe('org-coop-01');
  });
});
