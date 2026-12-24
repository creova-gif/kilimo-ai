/**
 * RillField — Enterprise org/membership hydration.
 *
 * Pulls the signed-in user's organization_memberships + organizations rows
 * from Supabase and merges them into useEnterpriseStore so intake/lots/
 * payouts operate on real org UUIDs instead of seed slugs. Seed orgs are
 * kept for unauthenticated demo flows; real orgs are appended and the
 * active org/role switch to the user's membership org.
 *
 * Fails closed: any auth/RLS/network problem returns a status and leaves
 * local state untouched — never partially applies server data.
 */

import { supabase } from '../supabase';
import {
  useEnterpriseStore,
  type EnterpriseOrg,
  type OrgType,
  type StaffRole,
} from '../../store/useEnterpriseStore';

export type HydrationStatus =
  | 'unconfigured'
  | 'unauthenticated'
  | 'no_memberships'
  | 'hydrated'
  | 'error';

export interface HydrationResult {
  status: HydrationStatus;
  orgs: EnterpriseOrg[];
  activeOrgId?: string;
  role?: StaffRole;
  error?: string;
}

interface MembershipRow {
  organization_id: string;
  role: StaffRole;
}

interface OrganizationRow {
  id: string;
  name: string;
  code: string;
  type: OrgType;
  country: 'KE' | 'TZ' | 'UG' | 'RW';
  region: string;
  parent_org_id: string | null;
}

const ORG_COLUMNS = 'id, name, code, type, country, region, parent_org_id';

function toEnterpriseOrg(row: OrganizationRow): EnterpriseOrg {
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    type: row.type,
    country: row.country,
    region: row.region,
    parentOrgId: row.parent_org_id ?? undefined,
    source: 'server' as const,
  };
}

export async function hydrateEnterpriseOrgs(): Promise<HydrationResult> {
  if (!supabase) return { status: 'unconfigured', orgs: [] };

  try {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError) return { status: 'error', orgs: [], error: authError.message };
    if (!user) return { status: 'unauthenticated', orgs: [] };

    const { data: memberships, error: memError } = await supabase
      .from('organization_memberships')
      .select('organization_id, role')
      .eq('user_id', user.id)
      .eq('is_active', true);
    if (memError) return { status: 'error', orgs: [], error: memError.message };
    if (!memberships || memberships.length === 0) {
      return { status: 'no_memberships', orgs: [] };
    }

    const memberRows = memberships as MembershipRow[];
    const orgIds = [...new Set(memberRows.map((m) => m.organization_id))];

    const { data: orgs, error: orgError } = await supabase
      .from('organizations')
      .select(ORG_COLUMNS)
      .in('id', orgIds);
    if (orgError) return { status: 'error', orgs: [], error: orgError.message };
    if (!orgs || orgs.length === 0) {
      return { status: 'no_memberships', orgs: [] };
    }

    // Pull parent orgs too so factory→cooperative resolution works when the
    // user is a member of the factory but not the parent co-op.
    const orgRows = orgs as OrganizationRow[];
    const parentIds = [
      ...new Set(
        orgRows
          .map((o) => o.parent_org_id)
          .filter((id): id is string => !!id && !orgIds.includes(id))
      ),
    ];
    let allRows = orgRows;
    if (parentIds.length > 0) {
      const { data: parents, error: parentError } = await supabase
        .from('organizations')
        .select(ORG_COLUMNS)
        .in('id', parentIds);
      if (parentError) return { status: 'error', orgs: [], error: parentError.message };
      allRows = [...orgRows, ...((parents as OrganizationRow[] | null) ?? [])];
    }

    const enterpriseOrgs = allRows.map(toEnterpriseOrg);

    // Active org selection:
    //  1. A cooperative the user is a member of (co-op scoped ERP views).
    //  2. The parent cooperative of a factory membership — deliveries are
    //     co-op scoped (organization_id) with factory_id set separately, and
    //     RLS accepts the factory membership via the factory_id branch.
    //  3. Otherwise the first membership org (e.g. exporter staff).
    const roleByOrgId = new Map(memberRows.map((m) => [m.organization_id, m.role]));
    const membershipOrgs = orgRows.filter((o) => roleByOrgId.has(o.id));
    const coopMembership = membershipOrgs.find((o) => o.type === 'cooperative');
    const factoryMembership = membershipOrgs.find((o) => o.type === 'factory');
    const preferred =
      coopMembership ??
      (factoryMembership?.parent_org_id
        ? allRows.find((o) => o.id === factoryMembership.parent_org_id)
        : undefined) ??
      membershipOrgs[0];
    if (!preferred) return { status: 'no_memberships', orgs: [] };

    // Role comes from the user's actual membership — for a factory clerk
    // viewing through the parent co-op, that's the factory membership role.
    const membershipForRole = membershipOrgs.find((o) => o.id === preferred.id);
    const role =
      (membershipForRole ? roleByOrgId.get(membershipForRole.id) : undefined) ??
      (factoryMembership ? roleByOrgId.get(factoryMembership.id) : undefined) ??
      'clerk';
    useEnterpriseStore.getState().applyServerOrgs(enterpriseOrgs, preferred.id, role);

    return {
      status: 'hydrated',
      orgs: enterpriseOrgs,
      activeOrgId: preferred.id,
      role,
    };
  } catch (err) {
    return {
      status: 'error',
      orgs: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
