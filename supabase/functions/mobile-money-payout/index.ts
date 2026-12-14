// KILIMO AI — Mobile money B2C payout dispatch (PawaPay).
//
// The ONLY place Kilimo talks to a payout provider. Secrets
// (PAWAPAY_API_TOKEN, PAWAPAY_ENV) live here, never in the client bundle.
//
// Actions (POST JSON):
//   dispatch — { paymentId, coopId, organizationId?, deliveryId?,
//                recipient: { phoneNumber, name?, memberNumber },
//                amount, currency, provider?, remarks?, metadata? }
//              Queues a row in b2c_payments and, when PAWAPAY_API_TOKEN is
//              configured, submits to PawaPay /v2/payouts. Idempotent on
//              paymentId: a repeat call returns the existing record.
//   status   — { paymentId } → returns the stored record (and refreshes
//              from PawaPay when a payoutId exists and env is configured).
//   list     — { coopId?, organizationId?, limit? } → org-scoped records.
//
// If PAWAPAY_API_TOKEN is absent the function still records the payout as
// QUEUED with provider 'SIMULATED' — the UI must keep showing the honest
// "queued / not connected to a live telco" state for those rows.
//
// JWT verification is on (config.toml). Authorization mirrors the
// b2c_payments RLS policy: the caller must be an active member of the
// resolved organization (organizationId, or coopId matching
// organizations.id/.code) for every action. Live dispatch with an
// unresolvable org is rejected — real money only moves with an
// identifiable, authorized org.

// @ts-nocheck — Deno runtime.
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { corsHeadersFor } from '../_shared/cors.ts';
import { adminClient, userFromRequest } from '../_shared/user.ts';

const PAWAPAY_SANDBOX = 'https://api.sandbox.pawapay.io';
const PAWAPAY_PROD = 'https://api.pawapay.io';
const PAWAPAY_TIMEOUT_MS = 15_000;

// Internal provider → PawaPay provider code (docs.pawapay.io/v2/docs/providers).
// Verify against the account's active-configuration endpoint after onboarding.
const PAWAPAY_PROVIDER_MAP: Record<string, string> = {
  MPESA_KE: 'MPESA_KEN',
  VODACOM_TZ: 'VODACOM_TZA',
  TIGO_TZ: 'TIGO_TZA',
  AIRTEL_TZ: 'AIRTEL_TZA',
  HALOTEL_TZ: 'HALOTEL_TZA',
  MTN_UG: 'MTN_MOMO_UGA',
  AIRTEL_UG: 'AIRTEL_OAPI_UGA',
  MTN_GH: 'MTN_MOMO_GHA',
  AIRTEL_GH: 'AIRTELTIGO_GHA',
  MTN_NG: 'MTN_MOMO_NGA',
  AIRTEL_NG: 'AIRTEL_NGA',
};

const CURRENCY_BY_PROVIDER: Record<string, string> = {
  MPESA_KE: 'KES',
  VODACOM_TZ: 'TZS',
  TIGO_TZ: 'TZS',
  AIRTEL_TZ: 'TZS',
  HALOTEL_TZ: 'TZS',
  MTN_UG: 'UGX',
  AIRTEL_UG: 'UGX',
  MTN_GH: 'GHS',
  AIRTEL_GH: 'GHS',
  MTN_NG: 'NGN',
  AIRTEL_NG: 'NGN',
};

function json(req: Request, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeadersFor(req), 'Content-Type': 'application/json' },
  });
}

function pawapayConfig() {
  const token = Deno.env.get('PAWAPAY_API_TOKEN') ?? '';
  const env = (Deno.env.get('PAWAPAY_ENV') ?? 'sandbox').toLowerCase();
  const base = env === 'production' || env === 'prod' ? PAWAPAY_PROD : PAWAPAY_SANDBOX;
  return { token, base, live: token.length > 0 };
}

// E.164 digits without '+', matching the client gateway's normalizePhoneNumber.
function normalizeMsisdn(phone: string): string {
  return phone.replace(/[\s\-()]/g, '').replace(/^\+/, '');
}

// Resolve the telco provider from MSISDN prefix (mirrors client gateway).
function resolveProvider(msisdn: string): string {
  if (msisdn.startsWith('255')) {
    const p = msisdn.substring(3, 5);
    if (['74', '75', '76'].includes(p)) return 'VODACOM_TZ';
    if (['71', '65', '67'].includes(p)) return 'TIGO_TZ';
    if (p === '62' || p === '65') return 'AIRTEL_TZ';
    return 'AIRTEL_TZ';
  }
  if (msisdn.startsWith('254')) {
    const p = msisdn.substring(3, 5);
    if (['70', '71', '72', '74', '79', '11'].includes(p)) return 'MPESA_KE';
    return 'AIRTEL_KE';
  }
  if (msisdn.startsWith('256')) {
    const p = msisdn.substring(3, 5);
    if (['77', '78', '76'].includes(p)) return 'MTN_UG';
    return 'AIRTEL_UG';
  }
  if (msisdn.startsWith('233')) return 'MTN_GH';
  if (msisdn.startsWith('234')) return 'MTN_NG';
  return 'UNKNOWN';
}

async function pawapayRequest(path: string, init: RequestInit) {
  const { token, base } = pawapayConfig();
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), PAWAPAY_TIMEOUT_MS);
  try {
    const res = await fetch(`${base}${path}`, {
      ...init,
      signal: ctrl.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(init.headers ?? {}),
      },
    });
    const body = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, body };
  } finally {
    clearTimeout(t);
  }
}

// PawaPay payoutId must be a UUID (minLength 36). Derive a stable UUIDv5-style
// id from our paymentId so retries map to the same upstream payout — but keep
// the stored pawapay_payout_id authoritative once created.
async function uuidFromString(input: string): Promise<string> {
  const data = new TextEncoder().encode(`kilimo-b2c:${input}`);
  const hash = await crypto.subtle.digest('SHA-256', data);
  const b = new Uint8Array(hash).slice(0, 16);
  b[6] = (b[6] & 0x0f) | 0x50; // version 5
  b[8] = (b[8] & 0x3f) | 0x80; // variant
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function mapPayoutStatus(status: string): string {
  switch ((status ?? '').toUpperCase()) {
    case 'COMPLETED': return 'COMPLETED';
    case 'FAILED':
    case 'REJECTED': return 'FAILED';
    case 'PROCESSING':
    case 'PENDING': return 'PROCESSING';
    case 'REFUNDED':
    case 'REVERSED': return 'REVERSED';
    default: return 'DISPATCHED';
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Resolve the organization a request claims to act for. Callers pass a uuid
// via organizationId, or a local identifier via coopId which may be an
// organizations.id uuid or an organizations.code value (the client-side
// resolveOrgUuid maps local store slugs → code → uuid).
async function resolveAuthOrgId(admin: any, organizationId: unknown, coopId: unknown): Promise<string | null> {
  if (typeof organizationId === 'string' && organizationId) return organizationId;
  const coop = typeof coopId === 'string' ? coopId : '';
  if (!coop) return null;
  if (UUID_RE.test(coop)) {
    const { data } = await admin.from('organizations').select('id').eq('id', coop).maybeSingle();
    if (data?.id) return data.id;
  }
  const { data } = await admin.from('organizations').select('id').eq('code', coop).maybeSingle();
  return data?.id ?? null;
}

// Mirrors the b2c_payments RLS policy: payout rows are readable/writable only
// by active members of the owning org. The service-role client bypasses RLS,
// so this check is the only enforcement.
async function isActiveOrgMember(admin: any, orgId: string, userId: string): Promise<boolean> {
  const { data } = await admin
    .from('organization_memberships')
    .select('id')
    .eq('organization_id', orgId)
    .eq('user_id', userId)
    .eq('is_active', true)
    .maybeSingle();
  return !!data;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeadersFor(req) });
  if (req.method !== 'POST') return json(req, { error: 'METHOD_NOT_ALLOWED' }, 405);

  const user = await userFromRequest(req);
  if (!user) return json(req, { error: 'UNAUTHORIZED' }, 401);

  const admin = adminClient();
  if (!admin) return json(req, { error: 'SERVER_NOT_CONFIGURED' }, 500);

  let body: any;
  try {
    body = await req.json();
  } catch {
    return json(req, { error: 'INVALID_JSON' }, 400);
  }
  const action = body?.action ?? 'dispatch';

  // ---------- list ----------
  if (action === 'list') {
    const { organizationId, coopId, limit = 100 } = body ?? {};
    const authOrgId = await resolveAuthOrgId(admin, organizationId, coopId);
    if (!authOrgId || !(await isActiveOrgMember(admin, authOrgId, user.id))) {
      return json(req, { error: 'NOT_ORG_MEMBER' }, 403);
    }
    const { data, error } = await admin
      .from('b2c_payments')
      .select('*')
      .eq('organization_id', authOrgId)
      .order('created_at', { ascending: false })
      .limit(Math.min(limit, 500));
    if (error) return json(req, { error: 'QUERY_FAILED', detail: error.message }, 500);
    return json(req, { records: data ?? [] });
  }

  // ---------- status ----------
  if (action === 'status') {
    const paymentId = body?.paymentId;
    if (!paymentId) return json(req, { error: 'MISSING_PAYMENT_ID' }, 400);
    const { data: row } = await admin
      .from('b2c_payments')
      .select('*')
      .eq('payment_id', paymentId)
      .maybeSingle();
    if (!row) return json(req, { error: 'NOT_FOUND' }, 404);

    // RLS parity: only active members of the owning org may read a payout.
    const rowOrgId = row.organization_id ?? (await resolveAuthOrgId(admin, null, row.coop_id));
    if (!rowOrgId || !(await isActiveOrgMember(admin, rowOrgId, user.id))) {
      return json(req, { error: 'NOT_ORG_MEMBER' }, 403);
    }

    // Refresh from PawaPay when we have a live payout reference.
    const cfg = pawapayConfig();
    if (cfg.live && row.pawapay_payout_id && ['QUEUED', 'DISPATCHED', 'PROCESSING'].includes(row.status)) {
      const res = await pawapayRequest(`/v2/payouts/${row.pawapay_payout_id}`, { method: 'GET' });
      const d = res.body?.data;
      if (res.ok && d?.status) {
        const mapped = mapPayoutStatus(d.status);
        if (mapped !== row.status) {
          const patch: Record<string, unknown> = { status: mapped };
          if (mapped === 'COMPLETED' || mapped === 'FAILED' || mapped === 'REVERSED') patch.settled_at = new Date().toISOString();
          if (d.failureReason?.failureMessage) patch.failure_reason = d.failureReason.failureMessage;
          await admin.from('b2c_payments').update(patch).eq('id', row.id);
          row.status = mapped;
        }
      }
    }
    return json(req, { record: row });
  }

  // ---------- dispatch ----------
  const {
    paymentId, coopId, organizationId, deliveryId,
    recipient, amount, currency, provider: requestedProvider,
    remarks, metadata,
  } = body ?? {};

  if (!paymentId || !coopId || !recipient?.phoneNumber || !(amount > 0)) {
    return json(req, { error: 'MISSING_REQUIRED_FIELDS' }, 400);
  }

  // Idempotent: an existing paymentId returns its current record — but only
  // to active members of the org that owns it (same rule as `status`).
  const { data: existing } = await admin
    .from('b2c_payments')
    .select('*')
    .eq('payment_id', paymentId)
    .maybeSingle();
  if (existing) {
    const existingOrgId = existing.organization_id ?? (await resolveAuthOrgId(admin, null, existing.coop_id));
    if (!existingOrgId || !(await isActiveOrgMember(admin, existingOrgId, user.id))) {
      return json(req, { error: 'NOT_ORG_MEMBER' }, 403);
    }
    return json(req, { record: existing, duplicate: true });
  }

  const msisdn = normalizeMsisdn(String(recipient.phoneNumber));
  const provider = requestedProvider || resolveProvider(msisdn);
  const pawapayProvider = PAWAPAY_PROVIDER_MAP[provider] ?? null;
  const cfg = pawapayConfig();
  const canDispatchLive = cfg.live && pawapayProvider && provider !== 'UNKNOWN' && provider !== 'AIRTEL_KE';

  // Authorization: when the org resolves (organizationId, or coopId matching
  // an organizations.id/.code) the caller must be an active member. When it
  // cannot be resolved we only allow the SIMULATED path — real money never
  // moves without an identifiable, authorized org.
  const authOrgId = await resolveAuthOrgId(admin, organizationId, coopId);
  if (authOrgId) {
    if (!(await isActiveOrgMember(admin, authOrgId, user.id))) {
      return json(req, { error: 'NOT_ORG_MEMBER' }, 403);
    }
  } else if (canDispatchLive) {
    return json(req, { error: 'ORG_UNRESOLVED' }, 403);
  }

  const feeAmount = 0; // Provider fees are settled by PawaPay; we record gross.
  const row = {
    payment_id: paymentId,
    organization_id: authOrgId,
    coop_id: coopId,
    delivery_id: deliveryId ?? null,
    recipient_msisdn: msisdn,
    recipient_name: recipient.name ?? recipient.fullName ?? null,
    member_number: recipient.memberNumber ?? null,
    amount,
    currency: currency || CURRENCY_BY_PROVIDER[provider] || 'TZS',
    provider: canDispatchLive ? provider : 'SIMULATED',
    pawapay_provider: pawapayProvider,
    status: 'QUEUED',
    fee_amount: feeAmount,
    metadata: metadata ?? {},
  };

  const { data: inserted, error: insErr } = await admin
    .from('b2c_payments')
    .insert(row)
    .select('*')
    .single();
  if (insErr) {
    // Unique-violation race → return the winner's row.
    if (insErr.code === '23505') {
      const { data: winner } = await admin.from('b2c_payments').select('*').eq('payment_id', paymentId).maybeSingle();
      if (winner) return json(req, { record: winner, duplicate: true });
    }
    return json(req, { error: 'INSERT_FAILED', detail: insErr.message }, 500);
  }

  if (!canDispatchLive) {
    // Honest simulated path: stays QUEUED until a provider is configured.
    return json(req, { record: inserted, dispatched: false, simulated: true });
  }

  const payoutId = await uuidFromString(paymentId);
  const customerMessage = (remarks || 'Kilimo payout').replace(/[^a-zA-Z0-9 ]/g, '').slice(0, 22) || 'Kilimo payout';

  const res = await pawapayRequest('/v2/payouts', {
    method: 'POST',
    body: JSON.stringify({
      payoutId,
      recipient: {
        type: 'MMO',
        accountDetails: { provider: pawapayProvider, phoneNumber: msisdn },
      },
      clientReferenceId: paymentId.slice(0, 64),
      customerMessage,
      amount: String(Math.round(amount)),
      currency: row.currency,
      metadata: { coopId, deliveryId: deliveryId ?? undefined, kilimoPaymentId: paymentId },
    }),
  });

  const status = res.body?.status;
  const patch: Record<string, unknown> = { pawapay_payout_id: payoutId, dispatched_at: new Date().toISOString() };

  if (res.ok && (status === 'ACCEPTED' || status === 'DUPLICATE_IGNORED')) {
    patch.status = 'DISPATCHED';
  } else {
    patch.status = 'FAILED';
    patch.failure_reason = res.body?.failureReason?.failureMessage
      ?? `PawaPay HTTP ${res.status}`;
    patch.settled_at = new Date().toISOString();
  }

  const { data: updated } = await admin
    .from('b2c_payments')
    .update(patch)
    .eq('id', inserted.id)
    .select('*')
    .single();

  return json(req, { record: updated ?? { ...inserted, ...patch }, dispatched: patch.status === 'DISPATCHED' });
});
