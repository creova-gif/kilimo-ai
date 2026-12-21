// KILIMO AI — submit an agronomy knowledge draft for expert review.
//
// knowledge_base is default-deny for all client roles (see
// 20260812000000_knowledge_base_rls.sql), so drafts can only enter through
// this service-role path. Each submission inserts an UNVERIFIED row and an
// org-scoped approvals row (kind='knowledge_validation'); an org admin's
// approval is what later lets knowledge-apply mark it expert_reviewed.
// Clients can never set validation_status themselves.
//
// POST JSON: {
//   title: string (required),
//   content: string (required),
//   category?: string, region?: string, country?: string,
//   crop?: string, source?: string,
//   organization?: string  // org code or slug; defaults to caller's first
//                          // active membership
// }
//
// Returns { knowledge_id, approval_id } or { error }.
// @ts-nocheck — Deno runtime.
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { corsHeadersFor } from '../_shared/cors.ts';
import { userFromRequest, adminClient } from '../_shared/user.ts';

const MAX_CONTENT = 20_000;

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

  const title = typeof body?.title === 'string' ? body.title.trim() : '';
  const content = typeof body?.content === 'string' ? body.content.trim() : '';
  if (!title || title.length > 300) return json({ error: 'invalid_title' }, 400, req);
  if (!content || content.length > MAX_CONTENT) return json({ error: 'invalid_content' }, 400, req);

  const opt = (k: string, max = 200) => {
    const v = body?.[k];
    return typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null;
  };

  // Resolve the org this knowledge is being validated under. The caller
  // must hold an active membership — knowledge sign-off is an org act.
  let orgQuery = db
    .from('organization_memberships')
    .select('organization_id, role')
    .eq('user_id', user.id)
    .eq('is_active', true);
  const orgHint = opt('organization', 100);
  if (orgHint) {
    const { data: orgRow } = await db
      .from('organizations')
      .select('id')
      .eq('code', orgHint)
      .maybeSingle();
    if (!orgRow?.id) return json({ error: 'organization_not_found' }, 404, req);
    orgQuery = orgQuery.eq('organization_id', orgRow.id);
  }
  const { data: memberships } = await orgQuery.limit(1);
  const membership = memberships?.[0];
  if (!membership) return json({ error: 'no_org_membership' }, 403, req);

  const kbRow = {
    title,
    content,
    category: opt('category') ?? 'general',
    region: opt('region'),
    country: opt('country') ?? 'KE',
    crop: opt('crop'),
    source: opt('source'),
    validation_status: 'unverified',
    version: 1,
  };
  const { data: kb, error: kbError } = await db
    .from('knowledge_base')
    .insert(kbRow)
    .select('id')
    .single();
  if (kbError || !kb?.id) {
    return json({ error: 'knowledge_insert_failed', detail: kbError?.message }, 500, req);
  }

  const { data: approval, error: apError } = await db
    .from('approvals')
    .insert({
      organization_id: membership.organization_id,
      kind: 'knowledge_validation',
      title: `Validate knowledge: ${title.slice(0, 120)}`,
      summary: `${opt('region') ?? 'Any region'}${opt('crop') ? ` · ${opt('crop')}` : ''} — submitted by org member for expert sign-off.`,
      subject_type: 'knowledge_base',
      subject_id: kb.id,
      payload: {
        knowledge_id: kb.id,
        region: kbRow.region,
        crop: kbRow.crop,
        source: kbRow.source,
      },
      required_role: 'admin',
      requested_by: user.id,
      status: 'pending',
    })
    .select('id')
    .single();
  if (apError || !approval?.id) {
    // Roll back the orphan draft so it can't be retrieved unreviewed —
    // it has no embedding yet so match_knowledge won't return it anyway,
    // but keep the table clean.
    await db.from('knowledge_base').delete().eq('id', kb.id);
    return json({ error: 'approval_insert_failed', detail: apError?.message }, 500, req);
  }

  return json({ knowledge_id: kb.id, approval_id: approval.id }, 200, req);
});
