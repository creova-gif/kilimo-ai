# 05 — Backward Compatibility

The brief's constraint: rename display, preserve everything users depend on.
This migration touched **only** presentation-layer strings. Nothing a user
relies on for access, data, or function was renamed.

## Invariants preserved

| Surface | Identifier | Status |
|---------|-----------|--------|
| iOS bundle ID | `com.jaymafie.kilimoai` | unchanged |
| Android package | `com.jaymafie.kilimoai` | unchanged |
| Deep-link scheme | `kilimoai://` | unchanged |
| Expo slug | `kilimo-ai` | unchanged |
| EAS owner / projectId | `jaymafie` | unchanged |
| Supabase project ref | (unchanged) | unchanged |
| Edge functions (17) | `verify-agro-id`, `openai-proxy`, `beta-admin`, … | unchanged |
| DB tables/columns | `soko_*`, `agro_*`, `agro_ledger`, `market_listings`, … | unchanged |
| RLS policies | all | unchanged |
| Env vars | all | unchanged |
| Storage/session keys | `kilimo-*` (~12 persisted keys) | unchanged |
| Minted ID formats | `KAI-…` RillBadge IDs, `KIL-…` invites, `KILIMO-CAL` barcodes | unchanged |
| Provider/model identifiers | OpenAI model names, PawaPay, M-Pesa | unchanged |
| Offline sync queues | Zustand persist stores | unchanged |

## Compatibility aliases created

1. **Certification string** — a persisted certification value checked with
   `.includes('Sankofa AI Certified')` now also accepts
   `'AgroNudge Certified'`. Existing records carrying the old string remain
   valid; new records carry the new string.
2. **Website routes** — `/mkulima` → `redirect('/rillfield')`,
   `/ushirika` → `redirect('/farmmantle')`. Legacy inbound links resolve.
3. **Legacy alias map** — `config/branding/legacy-aliases.json` maps all 16
   legacy names to their working identities for programmatic consumers.

## Historical records

Receipts, transaction records, and historical artifacts are **not**
retroactively renamed — `simulations/mirofish/*.json` and any persisted
records retain their original strings. Signatures and formats are untouched.

## What a stored-name change would require (future, not done)

If the founder later wants layer-4 renames (DB tables, edge function names,
endpoint paths), each requires: a versioned migration, a compat alias or
redirect, a data-migration test, and rollback — none of which is performed
here. `verify-agro-id` is a **public** endpoint (deliberately
`verify_jwt=false`) consumed outside this codebase; renaming it requires a
versioned API transition, not a rename.
