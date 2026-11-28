// KILIMO AI — Beta org provisioning & invite minting (operator-only).
//
// Actions (POST JSON):
//   provision_org — { name, code, type, country, region, parentCode? }
//                   Creates an organizations row. The caller becomes its
//                   'admin' member so they can hydrate it immediately.
//   create_invite — { orgCode, role, maxUses?, expiresInDays? }
//                   Mints a KIL-XXXXXXXX code for beta_invites and returns
//                   it once — store/share it with the invitee.
//   list_orgs     — {} → organizations visible to the service role (ops
//                   sanity check; returns id/name/code/type only).
//
// Authorization: caller JWT email must appear in the BETA_ADMIN_EMAILS
// env secret (comma-separated, case-insensitive). If the secret is unset
// the function denies everyone — fail closed, never open by default.
//
// JWT verification is on (config.toml).

// @ts-nocheck — Deno runtime.
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { corsHeadersFor } from '../_shared/cors.ts';
import { adminClient, userFromRequest } from '../_shared/user.ts';

const ORG_TYPES = new Set(['exporter', 'cooperative', 'factory']);
const ROLES = new Set(['clerk', 'treasurer', 'exporter_staff', 'board_member', 'admin']);
const COUNTRIES = new Set(['KE', 'TZ', 'UG', 'RW']);

function adminEmails(): Set<string> {
  return new Set(
    (Deno.env.get('BETA_ADMIN_EMAILS') ?? '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
  );
}

function genCode(): string {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O/1/I/L ambiguity
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return 'KIL-' + Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

serve(async (req) => {
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeadersFor(req), 'Content-Type': 'application/json' },
    });

  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeadersFor(req) });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const user = await userFromRequest(req);
  if (!user) return json({ error: 'unauthenticated' }, 401);

  const email = (user.email ?? '').toLowerCase();
  if (!email || !adminEmails().has(email)) return json({ error: 'forbidden' }, 403);

  const admin = adminClient();
  if (!admin) return json({ error: 'server_misconfigured' }, 500);

  let body: any;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'invalid_body' }, 400);
  }
  const action = String(body?.action ?? '');

  if (action === 'provision_org') {
    const name = String(body?.name ?? '').trim();
    const code = String(body?.code ?? '').trim().toUpperCase();
    const type = String(body?.type ?? '').trim();
    const country = String(body?.country ?? 'TZ').trim().toUpperCase();
    const region = String(body?.region ?? '').trim();
    if (!name || !code || !region) return json({ error: 'name_code_region_required' }, 400);
    if (!ORG_TYPES.has(type)) return json({ error: 'invalid_type' }, 400);
    if (!COUNTRIES.has(country)) return json({ error: 'invalid_country' }, 400);

    let parentOrgId: string | null = null;
    const parentCode = String(body?.parentCode ?? '').trim().toUpperCase();
    if (parentCode) {
      const { data: parent } = await admin
        .from('organizations')
        .select('id')
        .eq('code', parentCode)
        .maybeSingle();
      if (!parent) return json({ error: 'parent_not_found' }, 404);
      parentOrgId = parent.id;
    }

    const { data: org, error: orgError } = await admin
      .from('organizations')
      .insert({
        name,
        code,
        type,
        country,
        region,
        parent_org_id: parentOrgId,
      })
      .select('id, name, code, type, country')
      .single();
    if (orgError) {
      return json({ error: orgError.code === '23505' ? 'code_taken' : 'insert_failed' }, orgError.code === '23505' ? 409 : 500);
    }

    const { error: memberError } = await admin.from('organization_memberships').upsert(
      { organization_id: org.id, user_id: user.id, role: 'admin', is_active: true },
      { onConflict: 'organization_id,user_id' }
    );
    if (memberError) return json({ error: 'admin_membership_failed', organization: org }, 500);

    return json({ ok: true, organization: org });
  }

  if (action === 'create_invite') {
    const orgCode = String(body?.orgCode ?? '').trim().toUpperCase();
    const role = String(body?.role ?? 'clerk').trim();
    const maxUses = Math.max(1, Math.min(500, Number(body?.maxUses ?? 1) || 1));
    const days = Math.max(1, Math.min(365, Number(body?.expiresInDays ?? 30) || 30));
    if (!orgCode) return json({ error: 'org_code_required' }, 400);
    if (!ROLES.has(role)) return json({ error: 'invalid_role' }, 400);

    const { data: org } = await admin
      .from('organizations')
      .select('id, name, code')
      .eq('code', orgCode)
      .maybeSingle();
    if (!org) return json({ error: 'org_not_found' }, 404);

    const expiresAt = new Date(Date.now() + days * 86400_000).toISOString();
    // Retry on the (rare) code collision.
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = genCode();
      const { data: invite, error } = await admin
        .from('beta_invites')
        .insert({
          code,
          organization_id: org.id,
          role,
          max_uses: maxUses,
          expires_at: expiresAt,
          created_by: user.id,
        })
        .select('id, code, role, max_uses, expires_at')
        .single();
      if (!error && invite) {
        return json({ ok: true, invite: { ...invite, organization: org.name } });
      }
      if (error?.code !== '23505') return json({ error: 'insert_failed' }, 500);
    }
    return json({ error: 'code_generation_failed' }, 500);
  }

  if (action === 'list_orgs') {
    const { data: orgs, error } = await admin
      .from('organizations')
      .select('id, name, code, type, country, created_at')
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) return json({ error: 'list_failed' }, 500);
    return json({ ok: true, organizations: orgs ?? [] });
  }

  return json({ error: 'unknown_action' }, 400);
});
