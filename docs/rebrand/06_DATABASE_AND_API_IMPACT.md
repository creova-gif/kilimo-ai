# 06 — Database & API Impact

## Zero schema change

This migration performs **no database migration** and **no API change**.
All brand-bearing DB identifiers and API surface names were classified
`REQUIRES_DATABASE_MIGRATION` / `REQUIRES_EXTERNAL_SERVICE_CHANGE` and
deliberately left unchanged.

## Database identifiers (layer 4 — unchanged)

- `agro_ledger`, `agro_ledger_summary` (view), `agro_profiles`
- `soko_*` marketplace tables
- `farmer_profiles`, `market_listings`, `knowledge_base`,
  `user_notifications`, `verification_requests`
- All 35 migration files in `supabase/migrations/` — untouched
- All RLS policies — untouched (security invariant; see `09_…`)

## Edge functions (17 — names unchanged)

Only **prompt text / comments inside** two functions were rebranded:

- `supabase/functions/openai-proxy` — system prompt `SANKOFA_SYSTEM` →
  `AGRONUDGE_SYSTEM` (env-var/prompt constant; the function name and
  deployment path are unchanged)
- `supabase/functions/rag-chat` — assistant persona text

`verify-agro-id` remains deliberately public (`verify_jwt=false`) — it
returns non-PII aggregate attestation bands only, per `supabase/config.toml`.
Its path and name are external contract: **unchanged**.

## API surface

- No REST/GraphQL route changed. No request/response field renamed.
- Minted-data prefixes preserved: `KAI-` (PlotBadge IDs, verified in
  `__tests__/verifyAgroId.hardOff.test.ts`), `KIL-` (invite codes minted in
  `beta-admin`), `KILIMO-CAL` (thermal-printer barcode).
- External provider identifiers (OpenAI model slugs, PawaPay, mobile-money
  providers) untouched.

## Stored data

No rows updated. Offline queues, persisted Zustand stores, and historical
receipts keep their original keys and signatures. Any persisted string that
could surface a legacy name is covered by the compat alias (see doc 05).
