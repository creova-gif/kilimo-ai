// KILIMO AI — Beta invite redemption.
//
// POST JSON: { code: "KIL-XXXXXXXX" }
//
// Validates the invite (exists, not expired, uses remaining), upserts an
// organization_memberships row for the JWT user with the invite's role,
// and consumes one use. Idempotent: re-redeeming an already-joined org
// returns ok without double-counting the invite use.
//
// JWT verification is on (config.toml). The beta_invites table has RLS
// enabled with zero client policies — this function is the only path in.

// @ts-nocheck — Deno runtime.
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { corsHeadersFor } from '../_shared/cors.ts';
import { adminClient, userFromRequest } from '../_shared/user.ts';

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

  let code = '';
  try {
    code = String((await req.json())?.code ?? '').trim().toUpperCase();
  } catch {
    return json({ error: 'invalid_body' }, 400);
  }
  if (!code) return json({ error: 'code_required' }, 400);

  const admin = adminClient();
  if (!admin) return json({ error: 'server_misconfigured' }, 500);

  const { data: invite, error: inviteError } = await admin
    .from('beta_invites')
    .select('id, organization_id, role, max_uses, uses, expires_at')
    .eq('code', code)
    .maybeSingle();

  if (inviteError) return json({ error: 'lookup_failed' }, 500);
  if (!invite) return json({ error: 'invalid_code' }, 404);
  if (invite.expires_at && new Date(invite.expires_at).getTime() <= Date.now()) {
    return json({ error: 'code_expired' }, 410);
  }

  // Idempotent re-redeem: if the user already holds a membership in this
  // org, succeed without consuming another use.
  const { data: existing } = await admin
    .from('organization_memberships')
    .select('id')
    .eq('organization_id', invite.organization_id)
    .eq('user_id', user.id)
    .maybeSingle();

  if (!existing) {
    if (invite.uses >= invite.max_uses) return json({ error: 'code_exhausted' }, 410);

    // Consume a use atomically; the uses <= max_uses check + conditional
    // update guards against two simultaneous redeems racing past the limit.
    const { data: consumed, error: consumeError } = await admin
      .from('beta_invites')
      .update({ uses: invite.uses + 1 })
      .eq('id', invite.id)
      .eq('uses', invite.uses)
      .lt('uses', invite.max_uses)
      .select('id');
    if (consumeError || !consumed?.length) return json({ error: 'code_exhausted' }, 410);

    const { error: memberError } = await admin.from('organization_memberships').upsert(
      {
        organization_id: invite.organization_id,
        user_id: user.id,
        role: invite.role,
        is_active: true,
      },
      { onConflict: 'organization_id,user_id' }
    );
    if (memberError) {
      // Roll the consumed use back so a failed membership write doesn't
      // burn the invite.
      await admin
        .from('beta_invites')
        .update({ uses: invite.uses })
        .eq('id', invite.id);
      return json({ error: 'membership_failed' }, 500);
    }
  }

  const { data: org } = await admin
    .from('organizations')
    .select('id, name, code, type, country')
    .eq('id', invite.organization_id)
    .single();

  return json({ ok: true, organization: org, role: invite.role });
});
