# 09 — Security & Compliance

## Security posture unchanged

The rebrand modified display strings only. Every security control is intact:

- **RLS** — real policies on every table; zero touched.
- **Auth** — Supabase Auth flows unchanged; `leaked-password-protection`
  (dashboard-only setting) noted in `CLAUDE.md` is outside code scope.
- **`verify-agro-id`** — remains `verify_jwt=false` *by design*: a public
  attestation endpoint returning non-PII aggregate bands only. Not "fixed."
- **RLS/`security_invoker`** views unchanged.
- **Approval gates** — payout/compliance actions still route through named
  human approvals; no auto-approve introduced.
- **No secrets** — no credentials, keys, or env values were modified or logged.

## Safeguards preserved (per brief §11)

- Legal holds and synthetic-data restrictions — untouched.
- Regulated financial-service safeguards — payout dispatch still requires
  human approval + provider dispatch + statement matching.
- Anti-fabrication standard — no "live"/"settled"/"active" label added
  anywhere; renamed product labels describe modules truthfully.

## Legal entity references

`app/terms.tsx`, `app/privacy.tsx`, `app/legal/*` now name the corporate
entity **Rillstone Labs Ltd.** Contact emails remain `legal@kilimo.ai` /
`privacy@kilimo.ai` — placeholder domains pending founder decision (doc 12).
The legal text body otherwise unchanged — jurisdiction, arbitration
(Tanzania Institute of Arbitrators), and data-policy clauses untouched.

## Regulatory notes

- EUDR traceability copy updated for new product names only; the
  consent/attestation/human-review controls are unmodified.
- `REGULATORY_REFERENCE` occurrences (e.g., KEBS limits, EUDR statute) are
  not brand references and were not renamed.

## Trademark risk

All names are `provisional`; "Rillstone" has a known potential conflict. No
name is asserted as legally cleared in any user-facing or store-facing
surface — the legal pages use the working entity name pending the founder's
final naming registry.
