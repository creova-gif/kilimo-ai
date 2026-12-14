# Ushirika ERP — Information Architecture & Capability Gap Analysis

> Status: design authority for the ERP redesign. Every row is classified against the
> **actual code**, not aspiration. Companion to `docs/brand/BRAND_KIT.md` and the
> Paper file *Kilimo AI — Brand Identity Kit*.

## 1. What exists today (verified)

The "ERP" is not a separate web app — it is the `app/enterprise/` section of the
same Expo/React Native codebase, rendered responsively. Persistence is real:
Supabase tables + RLS + a Zustand outbox (`lib/offline.ts`) that queues and
retries deliveries, members, and Soko entities.

| Surface | Route | Backing data | State |
|---|---|---|---|
| Command Center (dashboard) | `enterprise/index.tsx` | `enterprise_deliveries`, `co_op_members`, org KPIs | **Functional** — needs density pass |
| Cherry Intake & Tare | `enterprise/intake.tsx`, `fast-intake.tsx` | `enterprise_deliveries` (push/hydrate/retry) | **Functional** — best-in-class offline UX |
| EUDR Sourced Lots | `enterprise/lots.tsx` | seed lot store (client-side) | **Partial** — no server table yet |
| Treasury & Payouts | `enterprise/index.tsx` (tab) | PawaPay B2C edge functions, audit log | **Partial** — payout dispatch real; ledger is client-side |
| Growers & Credit Agro-ID | `enterprise/index.tsx` (tab) | `co_op_members`, `agro_ledger` | **Functional** — member registry real |
| Agronomy & Outturn | `enterprise/index.tsx` (tab) | client store | **Prototype** |
| Contracts | `enterprise/contracts.tsx` | client store + escrow instruction generation | **Partial** — settlement instruction is generated, not executed |
| Reconciliation | `enterprise/reconciliation.tsx` | client store | **Prototype** |
| Invite / org provisioning | `app/invite.tsx`, `beta_invites`, `redeem-invite`, `beta-admin` | real tables + edge functions | **Functional** — needs activation (db push + deploy) |

Farmer-side surfaces that feed the ERP: `(tabs)` home/fields/action/ai/profile,
`market.tsx` (Soko), `finance.tsx`, `inventory.tsx`, `tasks.tsx`,
`crop-planning.tsx`, `iot-systems.tsx` (simulation), `agro-id.tsx`,
`verification/*`, `soko/*`.

## 2. Capability matrix vs. the 15 requested areas

| # | Capability area | Verdict | Evidence / gap |
|---|---|---|---|
| 1 | Executive dashboards & KPIs | **Partial** | Command Center exists; KPI cards are client-aggregated, no role-based variants |
| 2 | Farm/estate/field/plot mgmt | **Partial** | `field/`, `farm-twin/`, plot refs exist farmer-side; no org-level estate hierarchy |
| 3 | Crop planning & operations | **Partial** | `crop-planning.tsx`, `crop-library.tsx` farmer-side; not org-scoped |
| 4 | Livestock | **Exists (farmer)** | `livestock.tsx` — not wired into ERP scope |
| 5 | Inventory / warehouses / inputs | **Partial** | `inventory.tsx`, `input-supply.tsx` farmer-side; no warehouse/lot stock model |
| 6 | Procurement & suppliers | **Partial** | `input-supply.tsx` PO modal — supplier seeds now honestly labeled MFANO; no approval workflow |
| 7 | Sales / customers / orders | **Partial** | Soko listings/offers/fulfillments real + synced; no order-management back office |
| 8 | Finance / budgets / reporting | **Partial** | `finance.tsx`, `mobile-money.tsx`, `wallet-admin/`; treasury tab partial; no GL |
| 9 | Workforce / roles / tasks | **Partial** | `organization_memberships` roles exist (clerk/admin/treasurer); `tasks.tsx` farmer-side only |
| 10 | Logistics / transport | **Missing** | No transport module |
| 11 | IoT devices & monitoring | **Prototype** | `iot-systems.tsx` simulation UI only — no device registry, ingestion, or telemetry tables |
| 12 | Weather / geospatial / satellite | **Partial** | `map.tsx`, `forecast.tsx`, NDVI references in `vra-setup.tsx` (preview-grade) |
| 13 | AI copilots & analytics | **Partial** | Sankofa `rag-chat` grounded Q&A real (pgvector); VRA prescription is preview-only; no agent actions in ERP |
| 14 | Notifications / approvals / audit | **Partial** | `user_notifications` table real; audit logs exist for payouts/deliveries; no unified approval inbox |
| 15 | Admin / security / org settings | **Partial** | Org membership + RLS real; no settings UI, no SSO, leaked-password protection off |

**Honest summary:** the ERP is a *wet-mill/cooperative operations* product
(intake → lots → treasury → growers), not a generic agribusiness ERP. That is a
strength — depth in one vertical beats shallow everywhere. The redesign should
lean into the co-op/processor persona, not pretend to be SAP-for-farms.

## 3. Target information architecture

Two surfaces, one data model:

```
USHIRIKA ERP (responsive web + tablet)
├── Command Center          (role-aware KPI home)
├── Operations
│   ├── Intake & Weighbridge   ← highest traffic; mobile-first capture
│   ├── EUDR Lots & Traceability
│   ├── Contracts & Settlements
│   └── Reconciliation
├── People
│   ├── Growers (member registry + Agro ID credit band)
│   ├── Staff & Roles
│   └── Field Tasks & Approvals
├── Commerce
│   ├── Soko Orders & Fulfillment
│   ├── Input Procurement
│   └── Buyers & Prices
├── Finance
│   ├── Treasury & Payouts (PawaPay)
│   ├── Ledger & Statements
│   └── Reports
├── Intelligence
│   ├── Sankofa Copilot (grounded, confidence-scored)
│   ├── Agronomy & Outturn
│   └── Risk & Alerts
└── Admin
    ├── Organization & Factories
    ├── Invite & Access
    └── Audit Log
```

**Mobile ERP = the field edge of the same IA**, not a parallel app:

```
FIELD APP (offline-first)
├── Intake (weigh/grade/photo/GPS)      → enterprise_deliveries
├── My Tasks & Approvals                → same rows web shows
├── Member Lookup                       → co_op_members
├── Sync Status & Conflict Resolution   → outbox queue
└── Alerts                              → user_notifications
```

Rule: **capture on mobile, decide on web, verify on both.** Anything a clerk
creates at the gate must appear identically in the web Command Center; anything
an admin approves on web must be actionable on mobile.

## 4. UX redesign priorities (ranked by impact)

1. **Command Center density pass** — replace card-stack with a data-table-first
   layout for clerk/admin roles; keep cards for owner/overview. Serif numerals
   for KPIs per brand kit.
2. **Unified approvals inbox** — today approvals are scattered (contracts,
   payouts, EUDR lots). One "Needs you" queue, role-filtered, with two-tap
   approve/decline — matches the Paper *Tasks & Approvals* mobile screen.
3. **Sync status as a first-class surface** — `offline-queue.tsx` exists;
   promote pending/conflict state into the top bar of every ERP screen
   (amber `MFANO`-style treatment reserved for *unsynced*, not sample data —
   separate token needed: `sync.pending`).
4. **EUDR lots → server persistence** — currently client store only; needs a
   `eudr_lots` table + RLS before web/mobile can share it.
5. **Agronomy & Outturn honesty pass** — mark prototype modules visibly
   (brand rule: demo states are labeled, never implied live).
6. **Member edit/delete + delivery void flow** — registry is append-only today;
   clerks need correction paths with audit trail.
7. **Web breakpoints** — ERP must work at 1280px desktop and 768px tablet;
   intake flows must remain thumb-reachable on phones.

## 5. Token & component deltas needed

From `docs/brand/kilimo-tokens.json`:

- Add `sync.pending` (amber, distinct from `demo`) and `sync.failed` (red-text-safe).
- Add `ai.suggestion` surface color (dark forest `#0A3D18` with gold accent) —
  visually separates AI output from verified operational data, per AI-UX rules.
- Data-viz palette (6 colors, all AA-safe on `#F8FAF8` and `#0A3D18`) for
  delivery trends, EUDR compliance rings, treasury charts.

Components to spec next (Paper → code): `KpiCard`, `DataTable` (sort/filter/
bulk), `StatusPill` (semantic variants), `SyncBadge`, `AiSuggestionCard`
(confidence + sources + approve/reject), `MemberPicker` (org-scoped search),
`EmptyState`/`ErrorState`/`OfflineBanner`.

## 6. Explicit non-goals for beta

- No livestock ERP module, no GL accounting, no transport/logistics, no SSO.
- No "live IoT" claims — IoT remains simulation until registry/ingestion exist.
- No marketplace order back-office beyond what Soko sync already does.
- Credit scoring stays behind the legal flag (`CREDIT_SCORE_ACTIVATION.md`).

## 7. Dependency order

```
activate backend (db push + functions deploy)
  → eudr_lots + server persistence for lots/reconciliation
  → unified approvals model (single approvals table + RLS)
  → Command Center density redesign (Paper → code)
  → mobile field flows for approvals/tasks
  → AI copilot ERP actions (permission-checked, human-approved)
```
