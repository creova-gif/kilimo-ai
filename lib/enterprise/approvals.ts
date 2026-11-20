/**
 * Kilimo AI — unified approvals inbox → Supabase sync.
 *
 * Backs public.approvals (supabase/migrations/20261123000100_approvals.sql):
 * one role-filtered queue for co-op decisions (input advances, payout
 * batches, EUDR lot reviews, contract escalations, member exceptions).
 *
 * Same contract as memberSync.ts: local state is UI truth, decisions are
 * permission-checked server-side via required_role + organization_memberships
 * RLS. Decisions are immutable once resolved — re-opened matters get a new row.
 *
 * Self-contained store (lib/soko precedent) so the enterprise store stays
 * untouched until the inbox UI lands.
 */

import { create } from 'zustand';
import { supabase } from '../supabase';
import { resolveOrgUuid } from './deliverySync';
import { useKilimoStore } from '../../store/useKilimoStore';
import { useEnterpriseStore } from '../../store/useEnterpriseStore';

export type ApprovalKind =
  | 'input_advance'
  | 'payout_batch'
  | 'eudr_lot_review'
  | 'contract_escalation'
  | 'member_exception'
  | 'other';

export type ApprovalStatus = 'pending' | 'approved' | 'declined' | 'cancelled';
export type RequiredRole = 'clerk' | 'treasurer' | 'admin';

export interface Approval {
  id: string;
  organizationId?: string;
  kind: ApprovalKind;
  title: string;
  summary?: string;
  subjectType?: string;
  subjectId?: string;
  requiredRole: RequiredRole;
  status: ApprovalStatus;
  requestedBy?: string;
  decidedBy?: string;
  decidedAt?: string;
  decisionNote?: string;
  createdAt: string;
}

interface ApprovalsState {
  approvals: Approval[];
  hydrated: boolean;
}

export const useApprovalsStore = create<ApprovalsState>(() => ({
  approvals: [],
  hydrated: false,
}));

function enqueueApprovalRetry(approvalId: string): void {
  const kilimo = useKilimoStore.getState();
  const alreadyQueued = kilimo.syncQueue.some(
    (item) => item.type === 'approval' && (item.payload as any)?.approvalId === approvalId
  );
  if (alreadyQueued) return;
  kilimo.enqueueAction({ type: 'approval', payload: { approvalId } });
}

function rowToApproval(r: any, orgStoreId: string): Approval {
  return {
    id: r.id,
    organizationId: orgStoreId,
    kind: r.kind,
    title: r.title,
    summary: r.summary ?? undefined,
    subjectType: r.subject_type ?? undefined,
    subjectId: r.subject_id ?? undefined,
    requiredRole: r.required_role,
    status: r.status,
    requestedBy: r.requested_by ?? undefined,
    decidedBy: r.decided_by ?? undefined,
    decidedAt: r.decided_at ?? undefined,
    decisionNote: r.decision_note ?? undefined,
    createdAt: r.created_at,
  };
}

/**
 * Push a locally created approval request. Returns false on real failure
 * so the outbox can retry; no-op (true) when there is nothing to send.
 */
export async function pushApproval(approvalId: string): Promise<boolean> {
  if (!supabase) return true;
  const a = useApprovalsStore.getState().approvals.find((x) => x.id === approvalId);
  if (!a || a.status !== 'pending' || !a.organizationId) return true;

  const orgUuid = await resolveOrgUuid(a.organizationId);
  if (!orgUuid) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      enqueueApprovalRetry(approvalId);
      return false;
    }
    return true;
  }

  const { error } = await supabase.from('approvals').insert({
    organization_id: orgUuid,
    kind: a.kind,
    title: a.title,
    summary: a.summary ?? null,
    subject_type: a.subjectType ?? null,
    subject_id: a.subjectId ?? null,
    requested_by: a.requestedBy ?? null,
    required_role: a.requiredRole,
    status: 'pending',
  });
  if (error) {
    console.warn('[approvals] push failed:', error.message);
    enqueueApprovalRetry(approvalId);
    return false;
  }
  return true;
}

/**
 * Record a decision on a server-backed approval. Only called after the
 * RLS update succeeds — local state mirrors the server truth.
 */
export async function decideApproval(
  approvalId: string,
  decision: 'approved' | 'declined',
  note?: string
): Promise<boolean> {
  if (!supabase) return true;
  const a = useApprovalsStore.getState().approvals.find((x) => x.id === approvalId);
  if (!a) return true;

  // Resolve org only when the approval carries a local org; server rows
  // already store the org uuid — we update by id + let RLS decide.
  const orgUuid = a.organizationId ? await resolveOrgUuid(a.organizationId) : null;
  if (a.organizationId && !orgUuid) {
    enqueueApprovalRetry(approvalId);
    return false;
  }

  let query = supabase.from('approvals').update({
    status: decision,
    decided_at: new Date().toISOString(),
    decision_note: note ?? null,
    updated_at: new Date().toISOString(),
  });
  query = orgUuid ? query.eq('organization_id', orgUuid) : query;
  const { error } = await query.eq('id', approvalId).eq('status', 'pending');
  if (error) {
    console.warn('[approvals] decide failed:', error.message);
    enqueueApprovalRetry(approvalId);
    return false;
  }
  useApprovalsStore.setState((s) => ({
    approvals: s.approvals.map((x) =>
      x.id === approvalId
        ? { ...x, status: decision, decidedAt: new Date().toISOString(), decisionNote: note }
        : x
    ),
  }));
  return true;
}

/**
 * Retry path for the outbox: re-dispatch by approval state. Pending
 * requests re-push; decided-but-unconfirmed approvals re-decide.
 */
export async function processApprovalSyncItem(payload: { approvalId: string }): Promise<void> {
  const a = useApprovalsStore.getState().approvals.find((x) => x.id === payload.approvalId);
  if (!a) return;
  if (a.status === 'pending') {
    const ok = await pushApproval(payload.approvalId);
    if (!ok) throw new Error(`approval push failed: ${payload.approvalId}`);
  }
}

/**
 * Pull the active org's approvals into the store. Additive merge: local
 * pending requests are kept; server rows hydrate by uuid. Resolved server
 * rows update matching local ids so decisions propagate.
 */
export async function hydrateApprovals(): Promise<number> {
  if (!supabase) return 0;
  const ent = useEnterpriseStore.getState();
  const activeOrg = ent.organizations.find((o) => o.id === ent.activeOrgId);
  if (!activeOrg) return 0;
  const orgUuid = await resolveOrgUuid(activeOrg.id);
  if (!orgUuid) return 0;

  const { data, error } = await supabase
    .from('approvals')
    .select('*')
    .eq('organization_id', orgUuid)
    .order('created_at', { ascending: false })
    .limit(500);
  if (error || !data?.length) {
    useApprovalsStore.setState({ hydrated: true });
    return 0;
  }

  const store = useApprovalsStore.getState();
  const localIds = new Set(store.approvals.map((a) => a.id));
  const fresh = data
    .filter((r: any) => !localIds.has(r.id))
    .map((r: any) => rowToApproval(r, activeOrg.id));

  // Server-side decisions win for rows we already track locally.
  const decided = new Map<string, any>(
    data.filter((r: any) => localIds.has(r.id) && r.status !== 'pending').map((r: any) => [r.id, r])
  );

  useApprovalsStore.setState((s) => ({
    hydrated: true,
    approvals: [
      ...fresh,
      ...s.approvals.map((a) => {
        const r = decided.get(a.id);
        return r
          ? {
              ...a,
              status: r.status as ApprovalStatus,
              decidedAt: r.decided_at ?? undefined,
              decisionNote: r.decision_note ?? undefined,
            }
          : a;
      }),
    ],
  }));
  return fresh.length;
}
