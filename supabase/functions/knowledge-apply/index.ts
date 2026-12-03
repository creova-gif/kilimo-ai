// KILIMO AI — apply an approved knowledge_validation decision.
//
// Called by the client AFTER decideApproval succeeds (same pattern as
// mobile-money-payout for payout_batch). Verifies server-side that the
// approval really is approved, is a knowledge_validation, and that the
// caller is an admin of that org — then writes the validation columns
// clients are revoked from updating directly.
//
// POST JSON: { approval_id: string, note?: string }
// Returns { ok: true } or { error }.
// @ts-nocheck — Deno runtime.
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { corsHeadersFor } from '../_shared/cors.ts';
import { userFromRequest, adminClient } from '../_shared/user.ts';

function json(body: unknown, status = 200, req?: Request) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeadersFor(req), 'Content-Type': 'application/json' },
  });
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeadersFor(req) });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, req);

  const user = await userFromRequest(req);
  if (!user) return json({ error: 'not_authenticated' }, 401, req);

  const db = adminClient();
  if (!db) return json({ error: 'service_unavailable' }, 503, req);

  let body: any;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'invalid_json' }, 400, req);
  }
  const approvalId = typeof body?.approval_id === 'string' ? body.approval_id : '';
  if (!approvalId) return json({ error: 'invalid_approval_id' }, 400, req);

  const { data: approval, error: apError } = await db
    .from('approvals')
    .select('id, organization_id, kind, status, subject_id, decided_by, decision_note')
    .eq('id', approvalId)
    .maybeSingle();
  if (apError || !approval) return json({ error: 'approval_not_found' }, 404, req);
  if (approval.kind !== 'knowledge_validation') return json({ error: 'wrong_kind' }, 400, req);
  if (approval.status !== 'approved') return json({ error: 'not_approved' }, 409, req);
  if (!approval.subject_id) return json({ error: 'missing_subject' }, 400, req);

  // Only an admin of the approving org may trigger the write — mirrors
  // the approvals RLS decision rights.
  const { data: adminMembership } = await db
    .from('organization_memberships')
    .select('id')
    .eq('organization_id', approval.organization_id)
    .eq('user_id', user.id)
    .eq('role', 'admin')
    .eq('is_active', true)
    .maybeSingle();
  if (!adminMembership) return json({ error: 'not_org_admin' }, 403, req);

  const note =
    (typeof body?.note === 'string' && body.note.trim()) ||
    approval.decision_note ||
    null;

  const { error: updError } = await db
    .from('knowledge_base')
    .update({
      validation_status: 'expert_reviewed',
      validated_by: approval.decided_by ?? user.id,
      validated_at: new Date().toISOString(),
      validator_note: note,
      version: 2,
    })
    .eq('id', approval.subject_id);
  if (updError) return json({ error: 'update_failed', detail: updError.message }, 500, req);

  return json({ ok: true }, 200, req);
});
