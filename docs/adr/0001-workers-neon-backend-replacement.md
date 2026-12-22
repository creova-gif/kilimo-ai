# ADR 0001: Replace Supabase backend with Cloudflare Workers + Neon Free

- **Status:** Accepted (pending provisioning)
- **Date:** 2026-10-02
- **Owners:** Justin Mafie (`@creova-gif`)
- **Approvals:** Dr Mafie (2026-10-02 17:32 ET), Shield security review (2026-10-02 17:40 ET, required changes incorporated). Pending: Rex data-location clearance, Justin provisioning.
- **Linear:** CRE-117

## Context

kilimo-ai's Supabase project (`vwestumjbrpwlbsewupz`) is paused behind an
org-level unpaid invoice. On 2026-10-02 Justin decided to **replace** the
backend rather than restore it — consistent with the creova.one decision
(CRE-106) — targeting a $0/month footprint.

Data: fresh start. Schema only, with the 8 seed rows re-embedded. The paused
Supabase project cannot be exported while invoices are unpaid (unverified);
the backup download happens only if the invoices are settled (CRE-88).

## Decision

**Cloudflare Workers (`kilimo-api`) + Neon Free Postgres via Hyperdrive +
`node-postgres`. Not D1.**

- **Hyperdrive, cache-disabled** for all DB access (Shield). Included on
  Workers Free (~100k DB queries/day). Unverified: whether
  BEGIN/COMMIT/set_config count against that quota — if so, effective
  ceiling ≈ 25k DB requests/day.
- **Auth — Worker-side phone OTP:**
  - OTP: HMAC-SHA-256 with `OTP_PEPPER`, constant-time compare, single-use,
    new code invalidates the old. Attempt caps: per-code (5), per-phone
    rolling window, per-IP. Identical responses whether or not the number
    exists.
  - SMS-pumping controls: country-prefix allowlist (+255 + in-scope),
    Turnstile on send-code, global daily send cap tied to the SMS budget
    (CRE-152).
  - Mock OTP `123456` gated on `ALLOW_MOCK_OTP` env var; deploy/CI fails if
    set on prod.
  - ES256 JWTs, 15-min expiry. `alg` pinned to ES256; iss/aud/exp/nbf
    validated with ≤60s skew; `kid` resolved only against our own key set;
    `jku`/`x5u` ignored. 2 live keys, rotated every 90 days and on incident;
    old public key retained in JWKS ≥15 min. JWKS holds public keys only.
  - Refresh tokens: hashed, 256-bit, 30-day. Atomic rotation
    (`UPDATE … WHERE id=$1 AND used_at IS NULL RETURNING`), family
    revocation on reuse; logout revokes the family, phone change revokes all
    families. Stored in `expo-secure-store`.
- **AuthZ — Worker module + RLS:** per request
  `BEGIN → set_config(..., true) → queries → COMMIT`. Policies use
  `current_setting('app.user_id', true)::uuid`, fail closed. Every table:
  ENABLE + FORCE RLS with WITH CHECK. OTP/refresh tables in a separate
  `auth` schema reached only via SECURITY DEFINER functions. User id comes
  from the token only. Cross-user CI incl. unset-user case is a required
  check.
- **Logging:** never log OTP codes, tokens, or raw phones — hashed
  (`LOG_PEPPER`) or masked.
- **Vision/images:** Worker proxies only; client resizes to ≤1024px; 2MB cap
  enforced while streaming (not Content-Length); magic-byte check;
  EXIF/GPS stripped (flagged for Rex). Stored photos (if any): private
  storage, per-user prefix, short-lived signed URLs.
- **Search/AI:** text-embedding-3-small, `vector(1536)`, re-embed, pinned
  config; golden set v0 (~60 cases); human confirm on critical-derived
  tasks/SMS until precision ≥0.95 / recall ≥0.90; pesticide and dosage
  always human-confirmed. Proxy pins model+prompt, caps image size,
  schema-validates output.
- **Backups:** weekly `pg_dump` from a private ops repo
  (`creova-gif/kilimo-ops`), age-encrypted to a public key — private key
  held offline by Justin — stored on R2 Free. One restore drill.
- **Region (FLAGGED FOR REX):** proposed Neon `aws-eu-central-1`
  (Frankfurt). Cross-border either way; no real farmer data until cleared
  (CRE-83).
- **Realtime:** polling on active screens only, 30–60s with backoff +
  conditional requests.
- **Account:** shared Cloudflare account with creova.one; separate Workers,
  secrets, envs. One Cron Trigger on `kilimo-api` (≥15-min cadence) for
  notifications.

## Alternative considered

Workers + D1 (15–20 ed) — rejected: D1 lacks per-request transactions for
the `BEGIN → set_config → COMMIT` RLS pattern and has weaker pooling.

## Effort

Backend 15–23 ed · field pilot 41–66 ed · store-ready 71–116 ed.
Shield's required changes fit within the +5–8 ed security allowance.

## Provisioning (Justin — not started)

1. Neon Free project in `aws-eu-central-1`
2. `kilimo-api` Worker (staging + prod envs)
3. Hyperdrive config for Neon, cache-disabled
4. Worker secrets: 2× ES256 signing keys, OpenAI key, Africa's Talking
   sandbox creds, Neon creds via Hyperdrive, `OTP_PEPPER`, `LOG_PEPPER`,
   real Turnstile site key + secret, `ALLOW_MOCK_OTP` on staging only
5. Enable the Cron Trigger
6. Create private `creova-gif/kilimo-ops` + Actions secrets (read-only Neon
   dump credential, storage credentials, age public key)
7. Generate the age key pair; keep private key offline
8. Private R2 backup bucket
9. If v1 stores photos: private image bucket + per-user prefixes + signed
   URLs

## Consequences

- **Positive:** $0/month backend; per-request RLS transactions; the Worker
  enforces server-owned auth/limits the Supabase edge functions couldn't.
- **Trade-offs:** fresh-start data (no migration from paused Supabase);
  Neon's 6h/1GB Free restore window; SMS stays sandbox until budget
  approval (CRE-152); region decision blocked on Rex (CRE-83) — no real
  farmer data until then.
- **This ADR documents the approved plan.** `docs/ARCHITECTURE.md` still
  describes the legacy Supabase implementation and should be updated when
  the Worker lands.
