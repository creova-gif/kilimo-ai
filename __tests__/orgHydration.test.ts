/**
 * Kilimo AI — Unit Tests for enterprise org/membership hydration
 *
 * Verifies:
 * 1. Unauthenticated / unconfigured / no-membership states fail closed and
 *    leave store orgs untouched.
 * 2. Memberships + orgs hydrate into the store with real UUIDs, parent orgs
 *    are pulled for factory→cooperative resolution, and the active org/role
 *    switch to the user's cooperative membership.
 * 3. Server errors propagate as 'error' without mutating state.
 */

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('../lib/supabase', () => {
  const membershipsEq = jest.fn();
  const orgsIn = jest.fn();
  const authGetUser = jest.fn();
  return {
    __mocks: { membershipsEq, orgsIn, authGetUser },
    supabase: {
      from: jest.fn((table: string) => {
        if (table === 'organization_memberships') {
          return {
            select: jest.fn(() => ({
              eq: jest.fn(() => ({ eq: membershipsEq })),
            })),
          };
        }
        if (table === 'organizations') {
          return {
            select: jest.fn(() => ({ in: orgsIn })),
          };
        }
        return {};
      }),
      auth: { getUser: authGetUser },
    },
  };
});

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { __mocks } = jest.requireMock('../lib/supabase') as {
  __mocks: { membershipsEq: jest.Mock; orgsIn: jest.Mock; authGetUser: jest.Mock };
};
const { membershipsEq, orgsIn, authGetUser } = __mocks;

import { useEnterpriseStore } from '../store/useEnterpriseStore';
import { hydrateEnterpriseOrgs } from '../lib/enterprise/orgHydration';

const ORG_COOP = {
  id: 'uuid-coop-1',
  name: 'Test Cooperative',
  code: 'COOP-TEST',
  type: 'cooperative' as const,
  country: 'TZ' as const,
  region: 'Arusha',
  parent_org_id: null,
};
const ORG_FACTORY = {
  id: 'uuid-factory-1',
  name: 'Test Wet Mill',
  code: 'MILL-TEST',
  type: 'factory' as const,
  country: 'TZ' as const,
  region: 'Arusha',
  parent_org_id: 'uuid-coop-1',
};

describe('hydrateEnterpriseOrgs', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useEnterpriseStore.getState().resetToDefaults();
  });

  it('returns unauthenticated without touching the store', async () => {
    authGetUser.mockResolvedValue({ data: { user: null }, error: null });
    const res = await hydrateEnterpriseOrgs();
    expect(res.status).toBe('unauthenticated');
    expect(useEnterpriseStore.getState().organizations).toHaveLength(4); // seeds only
    expect(membershipsEq).not.toHaveBeenCalled();
  });

  it('returns no_memberships when the user has no active memberships', async () => {
    authGetUser.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    membershipsEq.mockResolvedValue({ data: [], error: null });
    const res = await hydrateEnterpriseOrgs();
    expect(res.status).toBe('no_memberships');
    expect(useEnterpriseStore.getState().organizations).toHaveLength(4);
  });

  it('hydrates memberships, resolves parents, and activates the cooperative', async () => {
    authGetUser.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    membershipsEq.mockResolvedValue({
      data: [{ organization_id: 'uuid-factory-1', role: 'clerk' }],
      error: null,
    });
    // First .in() call: membership orgs → factory only. Second: parent lookup.
    orgsIn
      .mockResolvedValueOnce({ data: [ORG_FACTORY], error: null })
      .mockResolvedValueOnce({ data: [ORG_COOP], error: null });

    const res = await hydrateEnterpriseOrgs();
    expect(res.status).toBe('hydrated');
    expect(orgsIn).toHaveBeenCalledTimes(2);

    const state = useEnterpriseStore.getState();
    const hydrated = state.organizations.filter((o) => o.source === 'server');
    expect(hydrated.map((o) => o.id).sort()).toEqual(['uuid-coop-1', 'uuid-factory-1']);
    // Active org prefers the parent cooperative over the factory membership.
    expect(state.activeOrgId).toBe('uuid-coop-1');
    expect(state.activeRole).toBe('clerk');
    // Factory resolves via parent_org_id for intake factory selection.
    expect(state.activeFactoryId).toBe('uuid-factory-1');
  });

  it('activates the membership org directly when it is a cooperative', async () => {
    authGetUser.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    membershipsEq.mockResolvedValue({
      data: [{ organization_id: 'uuid-coop-1', role: 'treasurer' }],
      error: null,
    });
    orgsIn.mockResolvedValue({ data: [ORG_COOP], error: null });

    const res = await hydrateEnterpriseOrgs();
    expect(res.status).toBe('hydrated');
    const state = useEnterpriseStore.getState();
    expect(state.activeOrgId).toBe('uuid-coop-1');
    expect(state.activeRole).toBe('treasurer');
  });

  it('returns error and preserves state on membership query failure', async () => {
    authGetUser.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    membershipsEq.mockResolvedValue({ data: null, error: { message: 'rls denied' } });

    const res = await hydrateEnterpriseOrgs();
    expect(res.status).toBe('error');
    expect(res.error).toBe('rls denied');
    expect(useEnterpriseStore.getState().organizations).toHaveLength(4);
    expect(useEnterpriseStore.getState().activeOrgId).toBe('org-coop-01');
  });
});
