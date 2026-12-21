# 00 — Executive Summary

**Rebrand:** Kilimo AI → **Teravyn Systems** (parent) + independently branded products.
**Status:** Phase 0/1 complete — audit + central brand registry delivered. All names **provisional** (no trademark clearance; "Teravyn" conflict-flagged).
**Branch:** `feat/global-brand-migration` (based on `feat/marketing-site`, which is `dev` + marketing-site/brand-token work; PRs target `dev`).
**Baseline:** `fe7ff3a2` (feat/marketing-site tip) · `dev` = `c12dddfd` · `main` = `493c03fc` (stale, Nov 2).

## What this audit found

- **Single Expo/React Native monolith** (`app/` 82 screens, `lib/` 73 modules, `components/`, `store/`, `hooks/`, `constants/`) + **Next.js marketing site** (`website/`) + **Supabase backend** (35 migrations, 17 edge functions, real RLS). No desktop codebase exists — **CropStation is an implementation gap**, not a rebrand.
- **Products live as modules inside the one app**, not separate codebases: farmer app (→ CropPalm), `app/enterprise` + `app/wallet-admin` ERP (→ FarmMantle), `app/soko` marketplace (→ CropStall), `lib/ai` + Sankofa chat (→ AgroNudge), `lib/iot` (→ FurrowSignal), EUDR lots/waybill (→ LotSpoke), `app/agroid` (→ PlotBadge), maps/Copernicus (→ FurrowMap).
- **~4,000+ legacy-name occurrences.** Kilimo ~2,735 across ~610 files; Agro-ID/agroid ~854; Soko ~566; Sankofa ~250; Mkulima ~133; Ushirika ~123. No new-brand names exist anywhere yet (0 hits for all 10 working identities).
- **Language-vs-brand ambiguity is the dominant classification problem.** `kilimo`, `soko`, `ushirika`, `mkulima` are Swahili words (agriculture, market, cooperative, farmer); a large share of occurrences are ordinary localized copy, not brand references. Indiscriminate find-and-replace would corrupt Swahili strings — explicitly ruled out by the brief and by evidence.
- **Hard do-not-rename surfaces identified:** `com.jaymafie.kilimoai`, `kilimoai` scheme, `kilimo-ai` slug, ~12 `kilimo-*` persisted storage/session keys, `soko_*`/`agro_*` DB identifiers, 17 edge-function names (incl. deliberately-public `verify-agro-id`), Supabase project ref `vwestumjbrpwlbsewupz`, EAS owner `jaymafie` / project `1ee34dcc…`.
- **No i18n framework.** English/Swahili are inline literals — the registry's `localizationKeys` define the target namespace; a dictionary is new architecture, not a refactor.

## Delivered this phase

- `config/branding/` — `brand-registry.json`, `brand-registry.schema.json`, `legacy-aliases.json`, `README.md` (Phase 1 central registry).
- `docs/rebrand/` — `00` (this file), `02` legacy brand inventory, `04` naming registry, `12` outstanding decisions.

## Blockers / watch items

- **CI runner `kilimo-docker-runner` is OFFLINE** — recent `Validate Code Changes` jobs failed in ~8–10s (queue/checkout failure). Verification must run locally until the runner is restored. Do not read green/red signals from PR checks meanwhile.
- `main` branch last CI run also failed fast (runner), independent of this migration.
- 21 open PRs, mostly Dependabot; draft #82 (Figma reconciliation) may conflict with app-surface edits — coordinate before Phase 2.
