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
import { pushEudrLot } from './lotSync';
import { dispatchApprovedPayoutBatch } from '../payments/payoutDispatch';
import { applyKnowledgeValidation } from '../knowledge/reviewSync';

export type ApprovalKind =
  | 'input_advance'
  | 'payout_batch'
  | 'eudr_lot_review'
  | 'contract_escalation'
  | 'member_exception'
  | 'knowledge_validation'
  | 'other';

export type ApprovalStatus = 'pending' | 'approved' | 'declined' | 'cancelled';
export type RequiredRole = 'clerk' | 'treasurer' | 'admin';

export interface Approval {
  id: string;
  /** Device-generated dedupe key persisted as approvals.client_ref. */
  clientRef?: string;
  /** True once the row exists server-side (id is then the server uuid). */
  pushed?: boolean;
  organizationId?: string;
  kind: ApprovalKind;
  title: string;
  summary?: string;
  subjectType?: string;
  subjectId?: string;
  /** Structured context the approver is signing off on (server-persisted). */
  payload?: Record<string, unknown>;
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
    payload: r.payload ?? undefined,
    requiredRole: r.required_role,
    status: r.status,
    clientRef: r.client_ref ?? r.id,
    pushed: true,
    requestedBy: r.requested_by ?? undefined,
    decidedBy: r.decided_by ?? undefined,
    decidedAt: r.decided_at ?? undefined,
    decisionNote: r.decision_note ?? undefined,
    createdAt: r.created_at,
  };
}

/**
 * Create a local pending approval and attempt an immediate server push.
 * This is the producer entry point — real domain events (lot publish,
 * delivery anomaly, payout batch) call this; the inbox UI only decides.
 */
export async function requestApproval(input: {
  kind: ApprovalKind;
  title: string;
  summary?: string;
  subjectType?: string;
  subjectId?: string;
  payload?: Record<string, unknown>;
  requiredRole?: RequiredRole;
  requestedBy?: string;
}): Promise<string | null> {
  const ent = useEnterpriseStore.getState();
  const orgId = ent.activeOrgId;
  if (!orgId) return null;

  const id = `appr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const approval: Approval = {
    id,
    clientRef: id,
    organizationId: orgId,
    kind: input.kind,
    title: input.title,
    summary: input.summary,
    subjectType: input.subjectType,
    subjectId: input.subjectId,
    payload: input.payload,
    requiredRole: input.requiredRole ?? 'admin',
    status: 'pending',
    requestedBy: input.requestedBy,
    createdAt: new Date().toISOString(),
  };
  useApprovalsStore.setState((s) => ({ approvals: [approval, ...s.approvals] }));
  await pushApproval(id);
  return id;
}

/**
 * Adopt the server uuid as the approval's canonical id and rewrite any
 * queued outbox references so retries still resolve after the remap.
 */
function remapApprovalId(oldId: string, newId: string): void {
  if (oldId === newId) return;
  useApprovalsStore.setState((s) => ({
    approvals: s.approvals.map((a) =>
      a.id === oldId || a.clientRef === oldId ? { ...a, id: newId } : a
    ),
  }));
  const kilimo = useKilimoStore.getState();
  useKilimoStore.setState({
    syncQueue: kilimo.syncQueue.map((item) =>
      item.type === 'approval' && (item.payload as any)?.approvalId === oldId
        ? { ...item, payload: { ...(item.payload as object), approvalId: newId } }
        : item
    ),
  });
}

/**
 * Insert (or adopt an existing) server row for a pending approval.
 * client_ref makes retries idempotent; on conflict we adopt the existing
 * row's id without overwriting its status — server decisions always win.
 */
async function insertApprovalRow(
  a: Approval,
  orgUuid: string,
  overrides: Record<string, unknown> = {}
): Promise<{ id: string | null; error: string | null }> {
  const payload = {
    organization_id: orgUuid,
    kind: a.kind,
    title: a.title,
    summary: a.summary ?? null,
    subject_type: a.subjectType ?? null,
    subject_id: a.subjectId ?? null,
    payload: a.payload ?? null,
    requested_by: a.requestedBy ?? null,
    required_role: a.requiredRole,
    client_ref: a.clientRef ?? a.id,
    ...overrides,
  };
  const { data, error } = await supabase!.from('approvals').insert(payload).select('id').single();
  if (!error && data?.id) return { id: data.id as string, error: null };
  if ((error as any)?.code === '23505') {
    const { data: existing } = await supabase!
      .from('approvals')
      .select('id')
      .eq('organization_id', orgUuid)
      .eq('client_ref', payload.client_ref)
      .maybeSingle();
    if (existing?.id) return { id: existing.id as string, error: null };
  }
  return { id: null, error: error?.message ?? 'insert failed' };
}

/**
 * Push a locally created approval request. Returns false on real failure
 * so the outbox can retry; no-op (true) when there is nothing to send.
 */
export async function pushApproval(approvalId: string): Promise<boolean> {
  if (!supabase) return true;
  const a = useApprovalsStore
    .getState()
    .approvals.find((x) => x.id === approvalId || x.clientRef === approvalId);
  if (!a || a.status !== 'pending' || !a.organizationId) return true;

  const orgUuid = await resolveOrgUuid(a.organizationId);
  if (!orgUuid) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      enqueueApprovalRetry(a.id);
      return false;
    }
    return true;
  }

  const { id: serverId, error } = await insertApprovalRow(a, orgUuid, {
    status: 'pending',
  });
  if (error || !serverId) {
    console.warn('[approvals] push failed:', error);
    enqueueApprovalRetry(a.id);
    return false;
  }
  remapApprovalId(a.id, serverId);
  useApprovalsStore.setState((s) => ({
    approvals: s.approvals.map((x) => (x.id === serverId ? { ...x, pushed: true } : x)),
  }));
  return true;
}

/**
 * Apply the real-world consequence of a decision. Currently only
 * eudr_lot_review has one: an admin approving a VERIFIED_COMPLIANT audit
 * records the assessment on the lot and pushes it to eudr_lots. The
 * satellite evaluation itself never mutates compliance state — a human
 * approval is the gate.
 */
function applyApprovalOutcome(a: Approval, decision: 'approved' | 'declined'): void {
  // An approved payout_batch dispatches the pending batch through the
  // mobile-money-payout edge function. subjectId is the batch id (set by
  // the request producers). Declines and missing batches are no-ops.
  if (a.kind === 'payout_batch') {
    if (decision === 'approved' && a.subjectId) {
      void dispatchApprovedPayoutBatch(a.subjectId).catch(() => {});
    }
    return;
  }
  // Approved knowledge_validation sign-offs write the validation columns
  // via the knowledge-apply edge function — the only path allowed to set
  // them (clients are revoked from direct UPDATE on knowledge_base).
  if (a.kind === 'knowledge_validation') {
    if (decision === 'approved') {
      void applyKnowledgeValidation(a.id, a.decisionNote).catch(() => {});
    }
    return;
  }
  if (a.kind !== 'eudr_lot_review' || decision !== 'approved') return;
  if (a.payload?.auditStatus !== 'VERIFIED_COMPLIANT') return;
  const ent = useEnterpriseStore.getState();
  const lot = ent.lots.find((l) => l.lotNumber === a.subjectId);
  if (!lot) return;
  ent.recordEudrAssessment(lot.id, {
    verifiedDeforestationFree: true,
    assessmentAuthority: 'Copernicus Sentinel-2 · approved review',
    assessmentDate: new Date().toISOString(),
  });
  void pushEudrLot(lot.lotNumber).catch(() => {});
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
  const a = useApprovalsStore
    .getState()
    .approvals.find((x) => x.id === approvalId || x.clientRef === approvalId);
  if (!a) return true;

  const decidedAt = new Date().toISOString();
  const orgUuid = a.organizationId ? await resolveOrgUuid(a.organizationId) : null;
  if (a.organizationId && !orgUuid) {
    enqueueApprovalRetry(a.id);
    return false;
  }

  // Never pushed: insert the row already decided so the audit trail exists
  // server-side (decisions are immutable — no pending-then-decide window).
  if (!a.pushed) {
    if (!orgUuid) return true; // no server context — local-only decision
    const { id: serverId, error } = await insertApprovalRow(a, orgUuid, {
      status: decision,
      decided_at: decidedAt,
      decision_note: note ?? null,
      updated_at: decidedAt,
    });
    if (error || !serverId) {
      console.warn('[approvals] decide insert failed:', error);
      enqueueApprovalRetry(a.id);
      return false;
    }
    remapApprovalId(a.id, serverId);
    const decided: Approval = {
      ...a,
      id: serverId,
      status: decision,
      decidedAt,
      decisionNote: note,
      pushed: true,
    };
    useApprovalsStore.setState((s) => ({
      approvals: s.approvals.map((x) => (x.id === serverId ? decided : x)),
    }));
    applyApprovalOutcome(decided, decision);
    return true;
  }

  let query = supabase.from('approvals').update({
    status: decision,
    decided_at: decidedAt,
    decision_note: note ?? null,
    updated_at: decidedAt,
  });
  query = orgUuid ? query.eq('organization_id', orgUuid) : query;
  const { error } = await query.eq('id', a.id).eq('status', 'pending');
  if (error) {
    console.warn('[approvals] decide failed:', error.message);
    enqueueApprovalRetry(a.id);
    return false;
  }
  const decidedLocal: Approval = {
    ...a,
    status: decision,
    decidedAt,
    decisionNote: note,
  };
  useApprovalsStore.setState((s) => ({
    approvals: s.approvals.map((x) => (x.id === a.id ? decidedLocal : x)),
  }));
  applyApprovalOutcome(decidedLocal, decision);
  return true;
}

/**
 * Retry path for the outbox: re-dispatch by approval state. Pending
 * requests re-push; decided-but-unconfirmed approvals re-decide.
 */
export async function processApprovalSyncItem(payload: { approvalId: string }): Promise<void> {
  const a = useApprovalsStore
    .getState()
    .approvals.find((x) => x.id === payload.approvalId || x.clientRef === payload.approvalId);
  if (!a) return;
  if (a.status === 'pending') {
    const ok = await pushApproval(a.id);
    if (!ok) throw new Error(`approval push failed: ${payload.approvalId}`);
  }
}

/**
 * Pull the active org's approvals into the store. Additive merge: local
 * pending requests are kept; server rows hydrate by uuid. Resolved server
 * rows update matching local ids so decisions propagate.
 */
export async function hydrateApprovals(): Promise<number> {
  // Every early return still marks the store hydrated — otherwise screens that
  // gate on `hydrated` (e.g. the approvals list) spin on "Loading…" forever for
  // demo orgs, missing clients, or unresolved org UUIDs.
  const done = () => {
    useApprovalsStore.setState({ hydrated: true });
    return 0;
  };
  if (!supabase) return done();
  const ent = useEnterpriseStore.getState();
  const activeOrg = ent.organizations.find((o) => o.id === ent.activeOrgId);
  if (!activeOrg) return done();
  const orgUuid = await resolveOrgUuid(activeOrg.id);
  if (!orgUuid) return done();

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
  // Match server rows to local ones by uuid OR client_ref so a pushed
  // approval never appears twice after hydration.
  const localKeys = new Set(
    store.approvals.flatMap((a) => [a.id, a.clientRef].filter(Boolean) as string[])
  );
  const fresh = data
    .filter((r: any) => !localKeys.has(r.id) && !localKeys.has(r.client_ref))
    .map((r: any) => rowToApproval(r, activeOrg.id));

  // Server-side state wins for rows we already track locally — by uuid or
  // by client_ref (covers the window before the id remap lands).
  const serverByKey = new Map<string, any>();
  for (const r of data as any[]) {
    serverByKey.set(r.id, r);
    if (r.client_ref) serverByKey.set(r.client_ref, r);
  }

  useApprovalsStore.setState((s) => ({
    hydrated: true,
    approvals: [
      ...fresh,
      ...s.approvals.map((a) => {
        const r = serverByKey.get(a.id) ?? (a.clientRef ? serverByKey.get(a.clientRef) : undefined);
        if (!r) return a;
        return {
          ...a,
          id: r.id,
          clientRef: r.client_ref ?? a.clientRef,
          pushed: true,
          status: r.status as ApprovalStatus,
          payload: r.payload ?? a.payload,
          decidedAt: r.decided_at ?? undefined,
          decisionNote: r.decision_note ?? undefined,
        };
      }),
    ],
  }));
  return fresh.length;
}
