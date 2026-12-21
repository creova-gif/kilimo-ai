// KILIMO AI — PawaPay payout callback receiver.
//
// Public endpoint (verify_jwt = false in config.toml) because PawaPay
// cannot send a user JWT. Access is gated by a shared secret embedded in
// the callback URL path configured in the PawaPay dashboard:
//   https://<project>.supabase.co/functions/v1/pawapay-webhook/<PAWAPAY_WEBHOOK_SECRET>
//
// The handler only ever moves a b2c_payments row FORWARD to a terminal or
// processing state keyed by pawapay_payout_id — it cannot create rows,
// cannot touch other tables, and ignores unknown payoutIds.
//
// If PAWAPAY_CALLBACK_SIGNATURE_SECRET is set and PawaPay signed callbacks
// are enabled, the raw body's HMAC-SHA256 hex is checked against the
// `x-signature` header as an additional layer.

// @ts-nocheck — Deno runtime.
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { adminClient } from '../_shared/user.ts';

const TERMINAL = new Set(['COMPLETED', 'FAILED', 'REVERSED']);

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function mapStatus(status: unknown): string | null {
  switch (String(status ?? '').toUpperCase()) {
    case 'COMPLETED': return 'COMPLETED';
    case 'FAILED':
    case 'REJECTED': return 'FAILED';
    case 'PROCESSING':
    case 'PENDING':
    case 'ACCEPTED': return 'PROCESSING';
    case 'REFUNDED':
    case 'REVERSED': return 'REVERSED';
    default: return null;
  }
}

async function hmacHex(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('');
}

serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'METHOD_NOT_ALLOWED' }, 405);

  const url = new URL(req.url);
  const secret = Deno.env.get('PAWAPAY_WEBHOOK_SECRET') ?? '';
  const provided = url.pathname.split('/').filter(Boolean).pop() ?? '';
  if (!secret || provided !== secret) {
    return json({ error: 'FORBIDDEN' }, 403);
  }

  const raw = await req.text();

  // Optional signature check when configured.
  const sigSecret = Deno.env.get('PAWAPAY_CALLBACK_SIGNATURE_SECRET') ?? '';
  if (sigSecret) {
    const providedSig = req.headers.get('x-signature') ?? '';
    const expected = await hmacHex(sigSecret, raw);
    if (providedSig.toLowerCase() !== expected) {
      return json({ error: 'BAD_SIGNATURE' }, 401);
    }
  }

  let payload: any;
  try {
    payload = JSON.parse(raw);
  } catch {
    return json({ error: 'INVALID_JSON' }, 400);
  }

  // PawaPay callback carries payoutId + status at top level (status callback
  // payload); tolerate nested data wrappers defensively.
  const data = payload?.data && typeof payload.data === 'object' ? payload.data : payload;
  const payoutId = data?.payoutId;
  const mapped = mapStatus(data?.status);
  if (!payoutId || !mapped) return json({ error: 'UNRECOGNIZED_PAYLOAD' }, 400);

  const admin = adminClient();
  if (!admin) return json({ error: 'SERVER_NOT_CONFIGURED' }, 500);

  const { data: row } = await admin
    .from('b2c_payments')
    .select('id, status')
    .eq('pawapay_payout_id', payoutId)
    .maybeSingle();
  if (!row) return json({ ok: true, ignored: 'unknown_payout' }); // 200 so PawaPay doesn't retry forever

  // Never regress a terminal state.
  if (TERMINAL.has(row.status) && !TERMINAL.has(mapped)) {
    return json({ ok: true, ignored: 'terminal_state' });
  }

  const patch: Record<string, unknown> = { status: mapped };
  if (TERMINAL.has(mapped)) patch.settled_at = new Date().toISOString();
  const failureMsg = data?.failureReason?.failureMessage ?? data?.failureMessage;
  if (failureMsg) patch.failure_reason = String(failureMsg).slice(0, 500);
  if (data?.providerTransactionId) {
    patch.metadata = { providerTransactionId: data.providerTransactionId };
  }

  await admin.from('b2c_payments').update(patch).eq('id', row.id);
  return json({ ok: true });
});
