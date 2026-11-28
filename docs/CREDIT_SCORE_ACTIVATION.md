# Credit Score Activation Runbook (CRE-179 legal hold)

The Agro-ID credit score is **implemented and tested but legally held to
synthetic data**. This document is the checklist for flipping it to real
farmer data once legal (Rex / Kito) clears.

## Current posture (do not weaken)

- `lib/credit/score.ts` — transparent rule-based score (300–850), five
  explainable factors. No black-box ML.
- `lib/credit/dataSourceGuard.ts` — rejects any ledger entry whose
  `source` is `self_reported`, `verified`, or missing (all pre-CRE-179
  persisted entries look like this) **unless** the allow flag is exactly
  `'true'` **and** the build is non-production. Production is hard-closed
  regardless of the flag.
- `scripts/assert-credit-real-data-off.js` — CI/EAS/bundle gate; fails the
  build if either flag spelling is set for production/preview.
- `app/agro-id.tsx` — renders the honest "unavailable while we complete
  regulatory registration" fallback when no score is computable.

## What "cleared" means operationally

1. **Legal sign-off recorded** — written confirmation from Rex/Kito that
   scoring real farmer ledger data is permitted (data-protection review of
   `agro_ledger`, `agro_profiles`, `farmer_profiles` usage; SACCO
   disclosure terms).
2. **Flag semantics decided** — the flag is per-environment:
   - Client (Expo, inlined at build): `EXPO_PUBLIC_CREDIT_SCORE_ALLOW_REAL_DATA=true`
   - Server (edge functions): `CREDIT_SCORE_ALLOW_REAL_DATA=true`
   Both must be set together or the score will compute on device but any
   server-side scoring path stays closed.
3. **Staged rollout** — enable first on a non-production EAS profile
   (`preview`), run the synthetic fixture suite plus a real-data smoke
   test against a staging Supabase project, then production last.

## Activation steps (in order)

1. Confirm legal clearance is documented (link ticket/thread in the PR).
2. Set `EXPO_PUBLIC_CREDIT_SCORE_ALLOW_REAL_DATA=true` in the EAS
   environment for the target profile only. Run `eas env:list` to verify
   it did not leak into `production`.
3. Set `CREDIT_SCORE_ALLOW_REAL_DATA=true` via
   `supabase secrets set` for the target project only.
4. Rebuild the app (`eas build`) — the flag is inlined at bundle time;
   OTA updates will NOT pick it up.
5. Verify: sign in as a farmer with real ledger entries → `/agro-id`
   shows a score with all five factors populated; sign in as a farmer
   with an empty ledger → still shows the honest unavailable state.
6. Rollback = unset both flags and rebuild. The guard fails closed, so a
   missed rollback on one platform degrades to synthetic-only, never to
   an error.

## What stays true after activation

- Scores remain explainable — every factor shows its point contribution.
- The legal-hold migration (`20261009000000_agro_ledger_legal_hold.sql`)
  keeps ledger rows marked; do not bulk-relabel `source` values.
- SACCO/lender distribution (`lib/credit/saccoUnderwriter.ts`) is a
  separate integration — activation does not imply lenders can pull
  scores; that needs its own consent + API surface.
