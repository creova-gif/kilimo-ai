/**
 * Kilimo AI — co-op member registry → Supabase sync.
 *
 * Persists grower records into public.co_op_members
 * (supabase/migrations/20261122000200_coop_members.sql) and hydrates the
 * active org's registry into the enterprise store on entry.
 *
 * Same contract as deliverySync.ts: local state is UI truth, pushes are
 * best-effort upserts on (organization_id, member_number), sample members
 * never leave the device. Org/factory store ids are slugs resolved to
 * UUIDs via organizations.code.
 */

import { supabase } from '../supabase';
import { resolveOrgUuid } from './deliverySync';
import { useKilimoStore } from '../../store/useKilimoStore';
import { useEnterpriseStore, type CoOpMember } from '../../store/useEnterpriseStore';

/**
 * Queue a retry for a failed member push, deduped on member_number so
 * repeated failures don't pile up duplicate outbox items.
 */
function enqueueMemberRetry(memberNumber: string): void {
  const kilimo = useKilimoStore.getState();
  const alreadyQueued = kilimo.syncQueue.some(
    (item) =>
      item.type === 'coop_member' && (item.payload as any)?.memberNumber === memberNumber
  );
  if (alreadyQueued) return;
  kilimo.enqueueAction({
    type: 'coop_member',
    payload: { memberNumber },
  });
}

function memberToRow(m: CoOpMember, orgUuid: string, factoryUuid: string | null) {
  return {
    organization_id: orgUuid,
    member_number: m.memberNumber,
    full_name: m.name,
    phone: m.phone,
    national_id: m.nationalId ?? null,
    tree_count: m.treeCount,
    primary_variety: m.primaryVariety,
    registered_factory_id: factoryUuid,
    eudr_consent_at: m.eudrConsentAt ?? null,
    status: 'active',
    updated_at: new Date().toISOString(),
  };
}

function rowToMember(r: any, orgStoreId: string): CoOpMember {
  return {
    memberNumber: r.member_number,
    name: r.full_name,
    phone: r.phone ?? '',
    nationalId: r.national_id ?? undefined,
    treeCount: r.tree_count ?? 0,
    primaryVariety: r.primary_variety ?? '',
    registeredFactoryId: r.registered_factory_id ?? '',
    eudrConsentAt: r.eudr_consent_at ?? undefined,
    organizationId: orgStoreId,
  };
}

/**
 * Push a locally added member to co_op_members. Returns false on a real
 * failure (network, RLS) so the caller/outbox can retry; sample members,
 * unauthenticated sessions, and unresolvable demo orgs return true —
 * there is nothing a retry could fix.
 */
export async function pushCoopMember(memberNumber: string): Promise<boolean> {
  if (!supabase) return true;
  const member = useEnterpriseStore.getState().members.find((m) => m.memberNumber === memberNumber);
  if (!member || member.isSample || !member.organizationId) return true;

  const orgUuid = await resolveOrgUuid(member.organizationId);
  if (!orgUuid) {
    // Unresolved can mean "demo org with no server row" (permanent) or a
    // failed lookup while offline (transient). Only queue a retry when a
    // signed-in user exists — anonymous demo flows have nothing to push.
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      enqueueMemberRetry(memberNumber);
      return false;
    }
    return true;
  }
  const factoryUuid = member.registeredFactoryId
    ? await resolveOrgUuid(member.registeredFactoryId)
    : null;

  const { error } = await supabase
    .from('co_op_members')
    .upsert(memberToRow(member, orgUuid, factoryUuid), {
      onConflict: 'organization_id,member_number',
    });
  if (error) {
    console.warn('[members] push failed:', error.message);
    enqueueMemberRetry(memberNumber);
    return false;
  }
  return true;
}

/**
 * Pull the active org's member registry into the store. Server members are
 * tagged with the org's store id so the intake picker can scope by tenant.
 * Returns the number of members hydrated; never throws.
 */
export async function hydrateCoopMembers(): Promise<number> {
  if (!supabase) return 0;
  const state = useEnterpriseStore.getState();
  const activeOrg = state.organizations.find((o) => o.id === state.activeOrgId);
  if (!activeOrg) return 0;

  const orgUuid = await resolveOrgUuid(activeOrg.id);
  if (!orgUuid) return 0;

  const { data, error } = await supabase
    .from('co_op_members')
    .select('*')
    .eq('organization_id', orgUuid)
    .eq('status', 'active')
    .order('member_number', { ascending: true })
    .limit(2000);
  if (error || !data?.length) return 0;

  const serverMembers = data.map((r: any) => rowToMember(r, activeOrg.id));
  useEnterpriseStore.setState((s) => {
    // Additive merge: keep every local member (including ones added offline
    // that haven't pushed yet) and prepend server rows not already present.
    // Server-side deletions don't propagate in v1 — acceptable for beta.
    // Consent timestamps do propagate onto existing local members.
    const serverByNumber = new Map<string, CoOpMember>(
      serverMembers.map((m) => [m.memberNumber, m])
    );
    const localNumbers = new Set(s.members.map((m) => m.memberNumber));
    const fresh = serverMembers.filter((m) => !localNumbers.has(m.memberNumber));
    const merged = s.members.map((m) => {
      const srv = serverByNumber.get(m.memberNumber);
      if (!srv?.eudrConsentAt || m.eudrConsentAt) return m;
      return { ...m, eudrConsentAt: srv.eudrConsentAt };
    });
    return { members: [...fresh, ...merged] };
  });
  return serverMembers.length;
}
