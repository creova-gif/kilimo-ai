# Kilimo AI — Ecosystem Audit, Architecture Review & Roadmap

**Date:** 2026-11-20 · **Branch audited:** `enterprise-erp-dev` (local `kilimo-ai-v1`, 2 commits ahead of origin) · **Repo:** `github.com/creova-gif/kilimo-ai` (only Kilimo repo in the org — no separate website/ERP/IoT repos exist)

Evidence basis: repository inspection, 18 migrations, 8 edge functions, 9 Zustand stores, 59 Jest suites / 670 tests green, `tsc --noEmit` clean. Stale PWA-era audit docs were disregarded.

---

## 1. Current-State Audit — What Actually Exists

| Component | Status | Evidence |
|---|---|---|
| Mobile app (Expo SDK 54 / RN / Expo Router) | **Implemented, partially verified** | ~70 routes in `app/`; dual web+mobile target; offline outbox (`lib/offline.ts`, `useSyncEngine`); Agro ID + KYC verification flows; 670 tests pass |
| Farmer surfaces (ledger, market, tasks, weather, AI chat, voice) | **Implemented; mixed real/simulated** | `agro_ledger`/`farmer_profiles` real tables; market listings real-empty after seed removal; Sankofa AI now grounded via `rag-chat` (this sprint) |
| Enterprise "ERP" | **Prototype / client-side simulation** | `app/enterprise/*` (6 screens) + `store/useEnterpriseStore.ts` — pure Zustand/AsyncStorage, **zero Supabase calls**. Backend tables exist (`20261023000000_enterprise_cooperative_erp.sql`: organizations, memberships, intake lots, escrow) but are not wired to the UI |
| Wallet admin | **Prototype** | `app/wallet-admin/*` + `useWalletAdminStore` — same pattern, no backend wiring |
| Public website | **Missing** | No marketing site, no separate repo, no landing pages. Only in-app `privacy.tsx`/`terms.tsx` legal pages |
| IoT platform | **Partially implemented (parsers/models only)** | `lib/iot/lorawanIngest.ts` (ChirpStack/Helium payload decoders, 15-min rollups, agronomic alerts), `lib/iot/hardwareTelemetryFleet.ts` (HerdTag livestock, drones, irrigation controller, spectrometer models), `lib/hardware/` scale + thermal printer drivers — all client-side TS; **no MQTT broker, no device registry table, no provisioning, no real device connectivity** |
| Agricultural AI | **Implemented (RAG layer); not specialized** | `rag-chat` + `openai-proxy` edge functions, `knowledge_base` pgvector (now vector(1536)), `lib/agri-ai.ts`, `ai-training-hub`/`ai-admin` screens, `claim_ai_call` budget guard. Generic OpenAI models + retrieval — no fine-tuned ag model |
| Backend | **Implemented, partially verified** | Supabase Postgres (18 migrations), Auth, 8 edge functions, RLS real on core tables. **Migration application on prod unverified** (local stack down; `supabase migration list` not run against linked project) |
| Payments | **Simulated** | `lib/payments/mobileMoneyGateway.ts` in-memory Map; honest "queued" UI after this sprint's fixes; no Daraja/PawaPay calls; Africa's Talking SMS scaffolded but uncredentialed |
| CI/CD | **Implemented** | `.github/workflows/ci-validate.yml` (lint+typecheck+test on PRs to dev/staging/main), `eas-build.yml`; EAS preview/prod profiles exist but env vars are `REPLACE_WITH_*` placeholders |
| Escrow / contracts / EUDR / SLA cascade | **Implemented as domain logic; client-side** | `lib/escrow/`, `lib/compliance/tracesXmlGenerator.ts`, contracts screens, `useContractsStore` — deterministic state machines, mostly un-persisted to backend |

### Verified vs. claimed

- **Verified working:** typecheck, 670 tests, offline sync engine, RLS policies in migrations, edge function auth patterns, honest-label remediation (this sprint + earlier anti-fabrication PRs).
- **Implemented but unverified:** whether all 18 migrations are applied to the production Supabase project; whether edge functions are deployed with secrets (`OPENAI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`); FCM/APNs delivery; real SMS.
- **Simulated/prototype:** mobile-money gateway, ERP data layer, wallet admin, IoT telemetry ingestion, market price feed (static benchmark, now labeled), upgrade/billing screen.

---

## 2. Four-Pillar Assessment

### Pillar 1 — Mobile App: **retain Expo, it's the right choice**

The RN/Expo decision is sound for low-end Android + intermittent connectivity. Do **not** rewrite. Gaps for rural deployment:

- Offline sync covers tasks/listings; extend coverage audit to ledger writes and field captures.
- Bundle/startup performance on ≤2GB RAM devices unmeasured; `mobile-performance` pass needed pre-beta.
- Push notifications (FCM/APNs) not configured — beta blocker for alerts.
- Accessibility/i18n: Swahili strings exist throughout; formal a11y audit not done.
- Role-based UX (farmer vs. field officer vs. co-op clerk) exists implicitly via separate route trees — needs a real RBAC story tied to `organization_memberships`.

### Pillar 2 — ERP: **re-scope before building**

Current ERP is a well-designed *prototype*: org tenancy model, wet-mill intake with cryptographic receipts, escrow state machine, EUDR/TRACES XML generation — all real domain logic, zero backend persistence. The migration already defines the schema; the missing work is **wiring stores → Supabase with RLS**, not new features.

Do not build the 14-module ERP in the prompt. The beachhead (per repo docs: Kenya/Tanzania coffee cooperative → wet mill → exporter) needs only: org onboarding, clerk intake, lot reconciliation, payout calculation, audit trail. That is ~80% built client-side; convert to server-backed.

Compliance note: TRA/VFD EFD integration is **not present** and should not be built until a paying ERP customer requires it — flag as Phase 2.

### Pillar 3 — Website: **missing entirely — cheapest high-leverage gap**

No public site exists. For an invite-only beta this is lower priority than payments/credentials, but a single-page credibility site (mission, product screenshots, contact/demo form) is a small build (Astro/Next static) that unblocks partnerships and app-store listings. Recommend a separate `kilimo-website` repo (or `website/` in a monorepo — but this repo is app-shaped; separate repo cleaner).

### Pillar 4 — IoT: **honest prototype, needs a real thin slice**

What exists is genuinely good *parsing and domain modeling* — LoRaWAN decoders for real sensor hardware (Dragino LSE01, Milesight EM500), agronomic alert rules, rollups. What's missing is everything between radio and database: no ChirpStack/Helium webhook endpoint, no `devices`/`telemetry` tables, no device provisioning, no auth. The pragmatic path: a Supabase edge function receiving ChirpStack webhooks → `device_telemetry` table (Timescale-style partitioning or plain Postgres + BRIN) → existing rollup/alert libs run server-side. One pilot deployment (e.g., 5–10 soil probes on one farm) validates the whole chain before any platform investment.

---

## 3. AI Infrastructure Assessment

| Layer | Status |
|---|---|
| Retrieval (RAG) | **Working after this sprint** — `rag-chat` + pgvector `knowledge_base`, JWT auth, budget guard, sources + provenance, professional-confirmation flag, keyword fallback |
| Foundation models | Generic OpenAI via `openai-proxy`/`rag-chat`; no agricultural fine-tune — **correctly not claimed** |
| Specialized ag AI | Planned only. Realistic path: (a) grow `knowledge_base` into structured crop/disease/market datasets, (b) eval harness on agronomist-labeled Q&A, (c) fine-tune open-weight (e.g., Llama/Qwen) only after ~1k+ verified QA pairs exist — months away, not a beta item |
| Multimodal (imagery) | `diseaseDetector.ts` exists — check whether heuristic or model-backed; satellite/NDVI is simulation-tier |
| MLOps | None — no eval sets, no drift monitoring, no model registry. Add an eval harness before any fine-tuning claims |

**Recommendation:** for beta, "AI-assisted with grounded retrieval + honest disclaimers" is the sellable truth. Fine-tuning is a 90-day+ research track, not a launch feature.

---

## 4. Unified Architecture

```
                 ┌─────────────────────────────────────────────┐
                 │         SHARED PLATFORM (Supabase)          │
                 │  Auth+JWT · Postgres(RLS) · Edge Functions   │
                 │  Storage · Realtime · pgvector · Cron        │
                 └───────┬──────────────┬──────────────┬───────┘
                         │              │              │
        ┌────────────────┘              │              └────────────────┐
        ▼                               ▼                               ▼
 ┌─────────────┐               ┌────────────────┐              ┌────────────────┐
 │ Mobile App  │               │  ERP Web (new  │              │  IoT Ingest    │
 │ Expo RN     │               │  or app route) │              │  Edge Function │
 │ (farmers +  │               │  org tenancy,  │              │  ChirpStack/   │
 │  field ops) │               │  intake, escrow│              │  Helium webhook│
 └─────────────┘               └────────────────┘              └───────┬────────┘
        ▲                               ▲                              │
        │                               │                              ▼
        │                        ┌────────────────┐              ┌────────────┐
        │                        │ devices/       │              │ LoRaWAN    │
        │                        │ telemetry TS   │              │ gateways → │
        │                        │ tables (new)   │              │ sensors    │
        └────────────────────────┴────────────────┴──────────────┴────────────┘

   Website (static, separate repo) → links to app + demo request; shares brand only.
```

**Boundaries:** one Supabase project is correct at this scale — do not split. ERP and mobile share `organizations`/`organization_memberships` for tenancy. IoT telemetry lands in Postgres tables consumed by the same edge-function/rollup layer. Website is fully separate (static hosting: Cloudflare Pages/Netlify/Vercel — all have free tiers).

**Data ownership:** farmer data → `farmer_profiles`/`agro_ledger`; org data → `organizations`/ERP tables (RLS by membership); device data → new `devices`/`device_telemetry` with org-scoped RLS. Never let client-supplied `userId`/`orgId` authorize — JWT-derived identity only (already enforced in `rag-chat`; apply same pattern everywhere).

---

## 5. Technical Debt & Security Report (prioritized)

| # | Risk | Severity | Status |
|---|---|---|---|
| 1 | Prod Supabase migration state unverified (18 files in git; history of unapplied migrations in this repo) | **Critical** | Run `supabase migration list` against linked project; apply the 2 new RAG migrations + `reembed_missing` |
| 2 | Mobile-money payouts simulated; no provider callback path | **Critical** (if real money moves) | UI now honest; real Daraja/PawaPay integration still required before paid payouts |
| 3 | ERP/wallet stores never touch Supabase — data lives in AsyncStorage per device | **High** | Wire to backend or explicitly label demo |
| 4 | `eas.json` placeholder secrets | **High** | Set real values in EAS dashboard |
| 5 | Missing credentials: Africa's Talking, M-Pesa/Daraja, FCM/APNs | **High** | Business action |
| 6 | Leaked-password protection disabled (Supabase dashboard) | Medium | Dashboard toggle |
| 7 | IoT has no auth/provisioning story — first real device integration must not reuse farmer JWTs | Medium | Design device-cert auth before pilot |
| 8 | Open PRs #57/#66/#71/#86/#87 target `main`; intent now duplicated on `enterprise-erp-dev` | Medium | Merge/close decision; port #86 credit-score guard + #87 audit CI still pending |
| 9 | `package.json` 0.1.0 vs `app.json` 1.0.0 version drift | Low | Align at release |
| 10 | `simulations/mirofish`, `vendor/` plugin dirs in repo — bloat, potential confusion | Low | Consider gitignore/submodule decision |

---

## 6. Product Gap Analysis (beta scope)

**Have (real):** auth+verification, Agro ID, ledger, tasks+offline sync, RAG-grounded AI, market listings (empty-honest), enterprise intake domain logic, escrow/EUDR logic, 670-test suite, CI.

**Missing for invite-only beta (500 farmers / 10 co-ops / 5 agribusinesses):**
1. Verified prod DB + deployed edge functions + secrets.
2. Real or explicitly-disabled payment path (decide: Daraja integration OR beta = ledger-only, no payouts).
3. Co-op/ERP pilot path backed by real DB rows (wire `useEnterpriseStore` → Supabase).
4. Push notifications working (or SMS fallback via Africa's Talking).
5. A way for invited users to get in — invite codes are not implemented (check: no invite table/migration exists → **build or use manual auth-user provisioning**).
6. Public website (nice-to-have for beta, required for launch).

---

## 7. MVP Recommendation

**Initial customer:** 3–5 agricultural cooperatives / wet mills in Tanzania (coffee or cashew — matches existing EUDR/intake code which was designed for coffee).

**Minimum demo-able loop:** co-op clerk logs cherry deliveries on a tablet → tamper-evident lot receipts → treasurer sees payout liability → farmer sees delivery record in mobile app → Sankofa answers agronomy questions grounded in knowledge base. Payments shown as *ledger entries*, not money movement, until Daraja is live.

**Commercial hypothesis to validate:** co-ops pay per-active-member/month or per-ton intake fee; farmer app free. Do not price IoT until a pilot proves sensor-driven decisions change outcomes.

---

## 8. Roadmap

- **Now (this week):** verify/apply migrations on prod; deploy `rag-chat`+`reembed_missing`; set EAS secrets; decide payment posture for beta; resolve open-PR strategy.
- **30 days:** wire enterprise stores to Supabase (org tenancy + intake + reconciliation read/write); invite mechanism; FCM/APNs + AT credentials live; first website landing page; port PR #86/#87.
- **60 days:** IoT pilot — one farm, ≤10 LoRaWAN soil/weather probes, ChirpStack webhook → edge function → `device_telemetry`; irrigation alerts (advisory only, no actuation); beta cohort onboarded.
- **90 days:** payment integration (PawaPay aggregator is lower-integration-cost than direct Daraja for multi-network TZ); eval harness for RAG quality; EUDR pilot with one co-op; decide ERP module expansion based on pilot usage.
- **Later:** ag-model fine-tuning *only after* data/eval foundation exists; TRA/EFD when ERP customer requires; regional expansion.

---

## 9. Sprint 01 Backlog (engineering, unblocked)

| Task | Depends on | Acceptance criteria | Tests |
|---|---|---|---|
| Verify prod migrations (`supabase migration list`, apply pending) | Supabase CLI auth | All 18 applied; `match_knowledge` is vector(1536) | Manual + `migration list` output |
| Run `reembed_missing` on prod | Migrations applied | All `knowledge_base` rows have non-null embeddings | Row count query |
| Deploy `rag-chat` + secrets check | OPENAI_API_KEY set | Authenticated call returns sources | Edge function smoke test |
| Invite-only registration gate | Decision: codes vs manual provisioning | Non-invited signup blocked/flagged | Jest + manual |
| Wire `useEnterpriseStore` intake → Supabase tables | RLS policies verified on org tables | Clerk intake persists server-side, survives reinstall | Integration test |
| Set real `eas.json` env vars (via EAS secrets, not literals) | EAS dashboard access | Preview build boots against prod Supabase | EAS build |
| Port PR #86 (synthetic credit guard) + #87 (npm audit CI) | Branch decision | Guard blocks real-data claims; CI fails on high vulns | Existing suites |
| Website v0 (static landing + demo form) | None | Deployed URL, honest product claims, contact capture | Manual review |

---

## 10. Infrastructure & Cost Assessment

| Item | Now | Beta (500 users) | Notes |
|---|---|---|---|
| Supabase | Pro plan assumed | Pro ($25/mo) likely sufficient; Edge Function invocations + OpenAI embeddings are main variable cost | Monitor `claim_ai_call` budgets |
| OpenAI | Per-call via edge functions | Est. $0.002–0.01/query; budget-capped | Already guarded |
| EAS | Build credits | Android preview builds ~$1–3/build (or free tier limits) | FCM/APNs free |
| Africa's Talking SMS | Not credentialed | ~TZS 15–25/SMS; OTP+alerts for 500 users ≈ low hundreds USD/mo | Get credentials |
| M-Pesa/PawaPay | Simulated | Daraja free to integrate but needs business registration; PawaPay % per txn | Business blocker |
| IoT pilot | None | 10 probes + gateway ≈ $500–1,500 hardware one-time; ChirpStack can self-host free or Helium paid | Validate before scaling |
| Website | None | $0 on Cloudflare Pages/Netlify free tier | — |
| GCP | Not used | Keep Supabase-only until scale forces otherwise; avoid splitting infra prematurely | Credits noted but unnecessary now |

---

## Bottom line

The codebase is **much further along than its docs suggest** — the anti-fabrication remediation means what you see labeled "demo/simulated" is honestly labeled. The critical path to beta is not features; it's **verification and wiring**: prove migrations are live, deploy edge functions, get credentials, wire the ERP store to the schema that already exists, and decide the payment posture. The website and true IoT platform are real gaps but correctly sequenced *after* the beta wedge (co-op intake + ledger + grounded AI) is proven with paying pilots.
