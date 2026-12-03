/**
 * Knowledge validation sync — submit agronomy drafts for expert review
 * and apply approved sign-offs.
 *
 * knowledge_base is default-deny for client roles, so both directions go
 * through edge functions running as service role:
 *  - knowledge-submit: inserts an UNVERIFIED row + a knowledge_validation
 *    approval in the caller's org (org membership verified server-side).
 *  - knowledge-apply: after an org admin approves, writes the validation
 *    columns clients are revoked from touching.
 */

import { supabase } from '../supabase';

export type KnowledgeDraftInput = {
  title: string;
  content: string;
  category?: string;
  region?: string;
  country?: string;
  crop?: string;
  source?: string;
  /** Organization code; defaults to the caller's first active membership. */
  organization?: string;
};

export type SyncResult = { ok: boolean; error?: string };

export async function submitKnowledgeDraft(
  input: KnowledgeDraftInput
): Promise<SyncResult & { knowledgeId?: string; approvalId?: string }> {
  if (!supabase) return { ok: false, error: 'supabase_not_configured' };
  const { data, error } = await supabase.functions.invoke('knowledge-submit', {
    body: input,
  });
  if (error) return { ok: false, error: error.message ?? 'invoke_failed' };
  const payload = data as { error?: string; knowledge_id?: string; approval_id?: string } | null;
  if (payload?.error) return { ok: false, error: payload.error };
  if (!payload?.knowledge_id || !payload?.approval_id) {
    return { ok: false, error: 'unexpected_response' };
  }
  return { ok: true, knowledgeId: payload.knowledge_id, approvalId: payload.approval_id };
}

/**
 * Apply an approved knowledge_validation decision. The edge function
 * re-verifies the approval state and caller's org-admin role before
 * writing validation columns — safe to call after decideApproval.
 */
export async function applyKnowledgeValidation(
  approvalId: string,
  note?: string
): Promise<SyncResult> {
  if (!supabase) return { ok: false, error: 'supabase_not_configured' };
  const { data, error } = await supabase.functions.invoke('knowledge-apply', {
    body: { approval_id: approvalId, note },
  });
  if (error) return { ok: false, error: error.message ?? 'invoke_failed' };
  const payload = data as { error?: string; ok?: boolean } | null;
  if (payload?.error) return { ok: false, error: payload.error };
  return { ok: true };
}
