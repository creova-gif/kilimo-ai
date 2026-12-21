# 12 — Outstanding Decisions & Approvals Needed

Decisions the founder must make before later phases proceed. Nothing on this
list has been executed.

## 1. Naming (blocks Phase 2 user-facing renames)

- [ ] **Approve or replace the full working-name set** in
  `config/branding/brand-registry.json`. Flip `meta.approval.namingRegistryApproved`
  to `true` only after sign-off.
- [x] **Corporate working name — DECIDED: Teravy Labs.** Founder confirmed
  "Teravy Labs" as the working name (was "Teravyn Systems"). Note: "Teravy"
  remains phonetically similar to **Teravyn Global SA** (active Swiss company,
  Ecublens/EPFL, registered 2023 — precision-agriculture tech in its purpose).
  The name is approved as a *working* identity; a formal trademark
  knockout search (USPTO/CIPO/EUIPO) is still required before incorporation,
  domain registration, or public use — that item stays open below.
  The research-initiative slot `teravy-labs` now shares the corporate name —
  decide whether the research arm needs a distinct identity.
  Knock-out sweep updated (see `15_TRADEMARK_KNOCKOUT_REPORT.md`): the
  earlier "no direct use of the exact string" note was WRONG — **TeraVy**
  (teravy.com.br) is an active Brazilian software platform with the exact
  spelling, plus Teraví (BR education), TERAVY TECNOLOGIA LTDA (BR,
  dissolved 2021), and the flagged Teravyn Global SA. `teravy.com` is
  listed for sale on Atom (~$3.5k) — hold purchase until counsel clears.
  This is NOT a substitute for the formal USPTO/CIPO/EUIPO/KIPI search,
  which remains open. By the founder's own criterion ("if Teravy has no
  one we can use it"), Teravy FAILS the test — see doc 15 §6 for options
  (counsel opinion, Creova reuse, or a fanciful coinage session).
- [ ] **No corporate domain registered yet.** All registry emails/URLs use
  `.example.com` placeholders (`teravylabs.example.com`); legal/privacy contact
  addresses in the app use the same placeholder domain.
- [~] Trademark search for all 10 product names — preliminary indexed-web
  knockout **done, ~85 candidates swept**: `15_TRADEMARK_KNOCKOUT_REPORT.md`.
  **Applied decisions (PR #167): FurrowSignal → RillSignal, FurrowMap →
  RillMap** — "Furrow" element blocked in-sector; product branches renamed
  `product/rillsignal`, `product/rillmap`. **New finding: the "Palm"
  element is also saturated** (PalmApp CO — software+marketplace+AI,
  SmartPalm ×2, Sawit AI) so CropPalm needs a full swap — cleared
  candidates: **VeldKit** or **RillField**. Remaining: PlotBadge
  (keep-with-flag, no clean alternate found), Teravy Labs (fails the
  "no one uses it" bar — Teravyn Global SA is in-sector), and the four
  🟡 names proceed to formal search. Formal registry search by counsel
  still required — registries are bot-blocked to automation.

## 2. Scope / sequencing

- [ ] Confirm rebrand PRs target `dev` (feature/* → dev → staging → main).
- [ ] Confirm `feat/global-brand-migration` may be based on
  `feat/marketing-site` (it carries the current website + brand tokens) — else
  rebase onto `dev` and let website work follow the marketing merge.
- [ ] Coordinate with draft PR #82 (Figma → production reconciliation) — it
  touches app surfaces; decide ordering to avoid conflicts.
- [ ] Disposition of 21 open PRs (Dependabot sweep + #148/#153 dep fixes).

## 3. Infrastructure identity

- [x] **Repo renamed: `creova-gif/kilimo-ai` → `creova-gif/teravy-labs`**
  (founder-approved). GitHub redirects the old URL; local remote updated.
  External systems referencing the old name (self-hosted runner config,
  EAS, docs) still point at `kilimo-ai` — redirects cover git operations
  but hardcoded links should be updated as surfaces are touched.
- [x] **Product branches created** off `dev` tip (`aca25289`) matching the
  registry's canonical product IDs: `product/croppalm`, `product/farmmantle`,
  `product/cropstation`, `product/agronudge`, `product/furrowsignal`,
  `product/lotspoke`, `product/plotbadge`, `product/cropstall`,
  `product/furrowmap`, `product/teravy-labs`. Pre-existing stale pointers
  `product/farmer-mobile` (local-only) and `product/enterprise-erp`
  (ancestors of `dev`) remain — safe to delete if unused.
- [ ] Whether/when to change `com.jaymafie.kilimoai`, `kilimoai` scheme,
  `kilimo-ai` slug, `SITE_BASE_PATH`.
  Each is a separate approved change with store-listing/account impact.
- [ ] Domains: `teravylabs.example.com` and all `support@`/`https://` URLs in the
  registry are **placeholders** — real domain registration TBD.
- [ ] EAS owner `jaymafie` — move to an org account? (separate decision)

## 4. CI / verification

- [ ] **Self-hosted runner `kilimo-docker-runner` is OFFLINE.** Recent Validate
  jobs failed in ~8–10s (queue/checkout failure). Either restore the runner or
  approve local-only verification for this effort; green CI is not currently
  achievable. Prior `main` CI failure appears runner-related too.

## 5. Product architecture decisions deferred

- [ ] **CropStation** — no desktop app exists. Approve a separate
  implementation epic (architecture, offline model, equipment integration,
  framework choice) before any desktop branding is claimed.
- [ ] Localization architecture — no i18n framework today; approve introducing
  a dictionary (registry `localizationKeys` namespace is the target shape).
  **Proposal ready: `docs/rebrand/14_I18N_RECOMMENDATION.md`** (i18next +
  react-i18next, Swahili as source language).
- [ ] Market/country scope — global config (currencies, time zones, mobile
  money, regulations) needs a design pass; nothing fabricated in this phase.

## 6. Data & legal

- [ ] Migration approach (if any) for persisted `kilimo-*` storage keys —
  default is **keep forever + alias**, per backward-compat rules.
- [ ] Historical receipts/records keep original identity — confirm no
  retroactive rebranding of stored artifacts (policy already assumed).

## Approvals explicitly deferred by the brief

No PR merges, no force-push, no repo rename, no production deploy, no
store/infrastructure identifier changes — all require explicit founder approval
at Phase 7/8.
