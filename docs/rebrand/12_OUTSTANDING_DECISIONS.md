# 12 — Outstanding Decisions & Approvals Needed

Decisions the founder must make before later phases proceed. Nothing on this
list has been executed.

## 1. Naming (blocks Phase 2 user-facing renames)

- [ ] **Approve or replace the full working-name set** in
  `config/branding/brand-registry.json`. Flip `meta.approval.namingRegistryApproved`
  to `true` only after sign-off.
- [x] **Corporate working name — DECIDED: Rillstone Labs.** Founder confirmed
  "Rillstone Labs" as the working name (was "Teravyn Systems" → "Teravy Labs";
  superseded same date — "Teravy" collided with Teravyn Global SA, the active
  Swiss precision-agtech company, plus TeraVy, an exact-spelling Brazilian
  software platform). Rillstone Labs was selected after a ~120-candidate
  informal knock-out sweep: zero corporate use found; it anchors the Rill
  product family (RillField/RillSignal/RillMap/RillBadge). A formal trademark
  knockout search (USPTO/CIPO/EUIPO/KIPI) is still required before
  incorporation, domain registration, or public use — that item stays open
  below. The research arm's distinct identity is decided: **Rillstone Foundry**
  (`rillstone-foundry` slot, approved by founder 2026-12-22).
  Domain acquisition (e.g. rillstonelabs.com) remains to be checked and
  registered. The informal web sweep is NOT a substitute for the formal
  USPTO/CIPO/EUIPO/KIPI search, which remains open. Full sweep evidence:
  `15_TRADEMARK_KNOCKOUT_REPORT.md` (doc 15, §7 records the selection).
- [ ] **No corporate domain registered yet.** All registry emails/URLs use
  `.example.com` placeholders (`rillstonelabs.example.com`); legal/privacy contact
  addresses in the app use the same placeholder domain.
- [~] Trademark search for all 10 product names — preliminary indexed-web
  knockout **done, ~85 candidates swept**: `15_TRADEMARK_KNOCKOUT_REPORT.md`.
  **Applied decisions (PR #167): FurrowSignal → RillSignal, FurrowMap →
  RillMap** — "Furrow" element blocked in-sector; product branches renamed
  `product/rillsignal`, `product/rillmap`. **New finding: the "Palm"
  element is also saturated** (PalmApp CO — software+marketplace+AI,
  SmartPalm ×2, Sawit AI) so CropPalm needs a full swap — cleared
  candidates: **VeldKit** or **RillField**. **Resolved since (PR #167 +
  #168):** CropPalm → RillField, PlotBadge → RillBadge, and the corporate
  name Teravy Labs → Rillstone Labs (it had failed the "no one uses it"
  bar — Teravyn Global SA is in-sector). The four 🟡 names proceed to
  formal search. Formal registry search by counsel still required —
  registries are bot-blocked to automation.

## 2. Scope / sequencing

- [x] ~~Confirm rebrand PRs target `dev` (feature/* → dev → staging → main).~~
  **Decided by topology change:** dev was promoted into main via PR #191 and
  deleted (2026-12-22). Trunk is now `main`; all PRs target it directly.
- [ ] Confirm `feat/global-brand-migration` may be based on
  `feat/marketing-site` (it carries the current website + brand tokens) — else
  rebase onto `dev` and let website work follow the marketing merge.
- [ ] Coordinate with draft PR #82 (Figma → production reconciliation) — it
  touches app surfaces; decide ordering to avoid conflicts.
- [ ] Disposition of 21 open PRs (Dependabot sweep + #148/#153 dep fixes).

## 3. Infrastructure identity

- [x] **Repo renamed: `creova-gif/kilimo-ai` → `creova-gif/rillstone-labs`**
  (founder-approved). GitHub redirects the old URL; local remote updated.
  External systems referencing the old name (self-hosted runner config,
  EAS, docs) still point at `kilimo-ai` — redirects cover git operations
  but hardcoded links should be updated as surfaces are touched.
- [x] **Product branches created** matching the registry's canonical
  product IDs: `product/rillfield`, `product/farmmantle`,
  `product/cropstation`, `product/agronudge`, `product/rillsignal`,
  `product/lotspoke`, `product/rillbadge`, `product/cropstall`,
  `product/rillmap`, `product/rillstone-foundry`. Stale pointers
  `product/farmer-mobile` and `product/enterprise-erp` deleted 2026-12-21.
- [ ] Whether/when to change `com.jaymafie.kilimoai`, `kilimoai` scheme,
  `kilimo-ai` slug, `SITE_BASE_PATH`.
  Each is a separate approved change with store-listing/account impact.
- [ ] Domains: `rillstonelabs.example.com` and all `support@`/`https://` URLs in the
  registry are **placeholders** — real domain registration TBD. **RDAP check
  2026-12-21: `rillstonelabs.com`, `rillstone.dev`, `rillstone.africa`,
  `rillstonelabs.africa` and `rillstone.farm` are all UNREGISTERED** —
  register `rillstonelabs.com` promptly (no premium purchase needed).
  `rillstone.com` itself is taken (active through Oct 2027, Dreamscape
  registrar) — acquisition optional, not required.
- [ ] EAS owner `jaymafie` — move to an org account? (separate decision)

## 4. CI / verification

- [x] **Self-hosted runner `kilimo-docker-runner` is back ONLINE**
  (2026-12-21). Full pipelines green on PRs #166–#169 (lint, typecheck,
  tests, Expo web export). Single-runner serialization means queued jobs
  can wait several minutes — expected, not a failure.

## 5. Product architecture decisions deferred

- [x] **CropStation** — implementation epic APPROVED by founder 2026-12-22:
  `docs/rebrand/16_CROPSTATION_IMPLEMENTATION_EPIC.md` (Tauri 2 + React
  proposal, SQLite outbox, serial-scale sidecar). Open questions listed
  in doc 16 §7. No desktop codebase exists yet.
- [~] Localization architecture — **scaffold landed** (PR #167): i18next +
  react-i18next installed, `lib/i18n.ts`, `config/i18n/{en,sw}/` dictionaries,
  provider wired in `app/_layout.tsx`, `__tests__/i18n.test.ts`. Remaining:
  screen-by-screen string migration onto `t()`/`localizationKeys`. Proposal:
  `docs/rebrand/14_I18N_RECOMMENDATION.md`.
- [x] Market/country scope — design pass APPROVED by founder 2026-12-22:
  `docs/rebrand/17_MARKET_COUNTRY_CONFIG.md` (`config/markets/<ISO>.json`
  + `lib/markets.ts` resolver; TZ/KE seeds with `verify` sentinels).

## 6. Data & legal

- [ ] Migration approach (if any) for persisted `kilimo-*` storage keys —
  default is **keep forever + alias**, per backward-compat rules.
- [ ] Historical receipts/records keep original identity — confirm no
  retroactive rebranding of stored artifacts (policy already assumed).

## Approvals explicitly deferred by the brief

No PR merges, no force-push, no repo rename, no production deploy, no
store/infrastructure identifier changes — all require explicit founder approval
at Phase 7/8.
