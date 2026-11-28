# Kilimo AI — Beta Readiness QA Report

**Date:** 2026-11-23 · **Branch:** `enterprise-erp-dev` · **HEAD:** `6991ed8`
**Scope:** Full ecosystem audit — Mkulima farmer app, Ushirika enterprise ERP,
Soko marketplace, website surface, IoT, shared backend/AI/sync/security.

This report distinguishes **verified implementation** from design intent.
Anything not backed by code + tests is listed as a gap, not a feature.

---

## 1. Automated verification (all green)

| Check | Result |
|---|---|
| Jest | **76 suites / 800 tests passed** (~33s) |
| TypeScript (`tsc --noEmit`) | Clean, 0 errors |
| Sync modules | deliveries, members, Soko, EUDR lots, approvals — each with push/hydrate/retry tests |
| Approvals | 5 tests: insert shape, deduped retry, pending-guard decide, decided-insert path, hydration propagation |
| Lot sync | 3 tests: upsert shape, status mapping, outbox dedupe, hydration merge |

## 2. Surface-by-surface audit

### Mkulima farmer app (`app/(tabs)/`, `app/*.tsx`)
- **Real:** Agro Ledger, market listings (`market_listings`), farmer profiles,
  Agro ID mint + KYC review flow, Sankofa RAG chat via `rag-chat` Edge Function
  (pgvector retrieval → cited sources only), offline outbox (`lib/offline.ts`).
- **Honest:** demo/sample data carries MFANO labels; no fabricated "live" claims
  remain after the honesty sweep.

### Ushirika enterprise ERP (`app/enterprise/`)
- **Real & synced:** delivery intake (offline-first, photo/GPS evidence),
  member registry, Soko offers/fulfillments, EUDR lots (create → status advance
  → publish → approval), unified approvals inbox with role-gated RLS.
- **Sync contract (all entities):** local truth → best-effort push → deduped
  outbox retry → additive hydration → server decisions propagate.
- **SyncBadge** on every screen shows real queue state — never claims "live".

### Soko marketplace
- **Real:** listings/offers/fulfillments persist to Supabase with RLS + sync.
- **Boundary:** simulated escrow/payout flows are labeled; no fake settlement.

### Website
- **Design:** complete in Paper (homepage, Ushirika, Mkulima, pricing, about).
- **Code:** **none exists** — no public website in the repo. This is the
  largest product gap; benchmark recommends a new Next.js/Tailwind/Radix
  app on Vercel (`docs/design/COMPETITIVE_BENCHMARK.md`).

### IoT (`app/iot-systems.tsx`)
- **Prototype only:** parser/model code + simulation UI exist.
- **Not built:** device registry, provisioning, telemetry ingestion, tables.
- UI correctly marks everything MFANO/DEMO/SAMPLE. Do not ship as a feature.

## 3. Honesty audit findings (fixed this cycle)

| Finding | Resolution |
|---|---|
| "Real-time cryptographically checksummed delivery tickets" | Claim removed — sync-based, not streamed |
| Terms: "Real-time and historical crop price data" | Reworded to non-real-time description |
| Hardcoded `ONLINE` wifi badge in intake | Replaced by `SyncBadge` (real outbox state) |
| Reconciliation seeded figures (float, discrepancies, batch) | Bilingual MFANO/SAMPLE banner added |
| Approval data-layer bugs (dup hydration, retry dup, lost audit) | `client_ref` idempotency + decided-insert path + tests |

## 4. Known gaps / blockers

**Blocking beta (external — user-owned):**
1. `supabase db push` — 8+ migrations pending (incl. `eudr_lots`, `approvals`)
2. Deploy Edge Functions: `redeem-invite`, `beta-admin` (+ `BETA_ADMIN_EMAILS`)
3. Confirm via `supabase migration list` — files ≠ applied

**Engineering gaps (scoped, not blocking invite-only beta):**
4. EUDR gap-resolution workflow — server has `gap_reasons`/`plots_*`/consent
   fields; client model doesn't carry them yet
5. Command Center density pass for clerk roles (IA priority #1)
6. Reconciliation: real statement ingestion + PawaPay payout path
   (currently simulated + labeled)
7. `payout_batch` / `input_advance` approval producers — intentionally NOT
   wired until the underlying flows are real
8. Website implementation (new app)
9. IoT production infrastructure (device registry, telemetry ingestion)
10. Dependency audit: 128 known vulnerabilities — debt, needs dedicated pass
11. Leaked-password protection disabled in Supabase Auth — dashboard fix

## 5. Beta verdict

**Code-complete for invite-only beta *after* backend activation.** The sync,
approvals, EUDR-lot, and honesty foundations are real, tested, and verified.
The app will not fabricate features — gaps are labeled or absent.

**Not ready for:** public marketing claims, IoT marketing, real-money payout
claims, or EUDR regulatory assertions beyond "traceability tooling."

**Recommended gate before invites:** run the activation runbook
(`ENGINEERING_HANDOFF.md` §4), then verify one full loop on a real org:
intake → sync → approval → decision propagation across two devices.
