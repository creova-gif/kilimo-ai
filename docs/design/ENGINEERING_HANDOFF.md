# Kilimo AI — Engineering Handoff & Implementation Roadmap

Deliverable #10. Audience: whoever picks up design→code translation next.
Companion docs: `ERP_IA_AND_CAPABILITY_GAP.md` (what exists / what's
missing), `AI_INTERACTION_GUIDELINES.md`, `DESIGN_SYSTEM_COMPONENTS.md`,
`docs/brand/BRAND_KIT.md` + `kilimo-tokens.json`.

## 1. Architecture in one paragraph

One Expo/React Native codebase serves farmer app (`app/(tabs)`), enterprise
ERP (`app/enterprise/`), and Soko (`app/soko/`). Supabase provides Postgres
(RLS on every table), Auth, Edge Functions, and pgvector RAG. Local-first
sync: Zustand stores are UI truth; mutations enqueue typed items into a
persistent outbox (`store/useKilimoStore.ts` → `lib/offline.ts`
`processSyncQueue`); on mount/reconnect each domain hydrates server rows
additively. Fail-closed: demo orgs and unauthenticated sessions never push.

## 2. Sync contract (the pattern every entity follows)

```
local mutation → store update → best-effort push (upsert/update by natural
key or client_ref) → on failure enqueue deduped outbox item → processSyncQueue
retry → hydrateX() additive merge on mount + reconnect → server decisions
propagate onto tracked local ids
```

Implemented for: `enterprise_delivery`, `coop_member`, `soko_*`,
`eudr_lot`, `approval`, `b2c_payout`, `market_order`, `scan_result`,
`task_complete`, `irrigation_log`, `voice_note`, `intake_receipt_notification`.

When adding a new synced entity: table + real RLS policies (not just
`ENABLE ROW LEVEL SECURITY`), a `lib/<domain>/…Sync.ts` or self-contained
module, queue-type union entry, `processSyncQueue` branch, hydration call
in `lib/offline.ts` **and** `app/enterprise/_layout.tsx`, tests mirroring
`__tests__/memberSync.test.ts` / `lotSync.test.ts` / `approvalsSync.test.ts`.

## 3. Shipped on `enterprise-erp-dev` (this program)

| Commit | Content |
|---|---|
| `73a5d1e` | ERP IA + capability-gap doc |
| `51f9a80` | `eudr_lots` + `approvals` migrations (RLS included) |
| `1da0467` | `lotSync.ts` + queue/hydration wiring |
| `a3389bb` | publish→push trigger |
| `3520582` | lotSync tests |
| `4f568a8` | approvals store/sync/hydration |
| `b6d1c97` | approvals inbox UI + badge + tests |
| `8e24cb0` | `requestApproval` producers + `client_ref` dedupe + decided-insert |
| `36b0cd2` | AI interaction guidelines |
| `d78cf83` | needs-you strip on Command Center |

## 4. Activation runbook (blocking — user action)

```bash
supabase link --project-ref <ref>
supabase db push                       # applies all pending migrations
supabase migration list                # verify, don't assume
supabase functions deploy redeem-invite beta-admin
# set BETA_ADMIN_EMAILS in function secrets/dashboard
```

Then validate RLS with real accounts: clerk reads `clerk`-gated approvals
but cannot see `admin`-gated ones; treasurer can decide `treasurer`+`clerk`.

## 5. Roadmap (sequenced)

**P0 — activate what exists**
1. `supabase db push` + function deploys + `BETA_ADMIN_EMAILS` (above).
2. Smoke-test invite redemption → org provisioning → first delivery sync.

**P1 — close the loop on shipped surfaces**
3. Command Center density pass for clerk role (IA priority #1): tighter
   KPI grid, inline anomaly count, fewer decorative cards.
4. `SyncBadge` in the top bar of every `app/enterprise/*` screen (component
   spec ready; derive from `syncQueue` — small, mechanical).
5. Lot intake/creation UI — today lots are seed data; publish is the only
   live mutation. Needed before `eudr_lot_review` approvals have real volume.
6. EUDR gap-resolution workflow matching the Paper screen (gap_reasons →
   resolution → sign-off), backed by `eudr_lots` columns already present.

**P2 — honest next features**
7. Wire `payout_batch`/`input_advance` approval producers **only after**
   the PawaPay B2C path replaces the simulated disbursement in
   `reconciliation.tsx`/`index.tsx` (`handleExecutePayout` is setTimeout).
8. AI→approval path: `AiSuggestionCard` + `requestApproval` once `rag-chat`
   exposes a confidence band (see AI guidelines §7).
9) Website: remaining Paper pages → then a real web build (repo has no
   website today; wappalyzer refs suggest Next.js on Vercel).

**P3 — do not build yet**
10. Livestock ERP, GL, transport/logistics, SSO, live IoT claims — all
    absent from the backend; keep them out of marketing until real.

## 6. Known debt / risks

- `reconciliation.tsx` `reconciliationReport` mixes real deliveries with
  hardcoded figures (`totalDisbursed = 1450200`, `batchId 'MPESA-RECON-2026-B1'`,
  `matchedCount` fallback 194) — flagged, not yet fixed.
- Simulated payout UI in two places (above) — highest fabrication risk.
- `eudr_lots`/`approvals` migrations unverified against live DB until push.
- GitHub remote moved to `creova-solutions/kilimo-ai`; pushes still work
  via redirect — update remote when convenient.
- 128 dependency vulnerabilities reported on default branch — schedule
  `npm audit` triage before public beta.
- GitHub Actions unavailable (subscription limit) — local `npx tsc
  --noEmit` + `npx jest` are the practical gates.

## 7. Definition of done for new work

Typecheck clean · Jest green · new tables have real RLS policies ·
demo/sample data labeled `MFANO`/`SAMPLE` and never pushed · no "Live"
labels without real-time backing · sync follows §2 contract · tests mirror
existing sync suites.
