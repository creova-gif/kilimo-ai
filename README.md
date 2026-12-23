> **Creova studio venture** — a venture-studio project by [Creova](https://github.com/creova-gif), not an open-source product launch.

# Teravy Labs

> **Rebrand in progress:** Kilimo AI is becoming Teravy Labs. Working product identities — CropPalm (farmer app), FarmMantle (cooperative ERP), AgroNudge (agricultural AI), PlotBadge (farmer identity), CropStall (marketplace) — are provisional pending trademark clearance. Source of truth: [`config/branding/brand-registry.json`](config/branding/brand-registry.json) · Migration record: [`docs/rebrand/`](docs/rebrand/). Internal identifiers (`useKilimoStore`, `control-kilimo`, `KilimoSupplyEscrow.tla`, this repo's slug) intentionally retain their names.

**An AI-native, offline-first agricultural operating system and cooperative ERP for East Africa (Tanzania & Kenya) — combining smallholder field management, verified input procurement, parametric drought insurance, EUDR-compliant commodity escrow, and Swahili voice/RAG agronomy in one universal application.**

![Status](https://img.shields.io/badge/status-active_development-yellow)
![Tests](https://img.shields.io/badge/tests-80_suites_%7C_827_passing-brightgreen)
![Formal Verification](https://img.shields.io/badge/TLA%2B-KilimoSupplyEscrow_verified-blue)
![Platform](https://img.shields.io/badge/platform-Expo_%2F_React_Native_%2F_Web-0a3d18)
![License](https://img.shields.io/badge/license-proprietary-red)




---

## 1. Problem Statement

Smallholder farmers and primary agricultural cooperatives in East Africa (starting in Arusha and Kilimanjaro, Tanzania, and expanding into Kenya) face four compounding structural bottlenecks:

1. **Fragmented Agronomic & Market Intelligence:** Market pricing, pest diagnostics, and variable-rate fertilizer recommendations are scattered across informal broker networks, radio broadcasts, and paper ledgers.
2. **Unreliable Input Supply Chains:** Farmers ordering certified seeds and fertilizers (`YaraMila POWER`, `SeedCo SC-627`, `Syngenta Belt`) experience stockouts and unconfirmed purchase orders at regional agro-dealers during critical planting windows.
3. **Climate & Settlement Risk:** Rain-fed smallholders lack accessible parametric drought protection, while cooperatives face delayed cross-border settlement and new **EU Deforestation Regulation (EUDR 2023/1115)** polygon-traceability mandates.
4. **Intermittent Rural Connectivity:** Wet-mill cherry intake, scale weighing, and field record-keeping frequently occur under 2G/EDGE or offline conditions where cloud-only web apps fail.

---

## 2. Solution Overview

Teravy Labs unifies two tightly integrated surfaces backed by a shared PostgreSQL + Row-Level Security (RLS) data plane:

- **Product 1 — CropPalm: Smallholder Farmer Mobile App (`app/(tabs)/`, `app/input-supply.tsx`, `app/insurance.tsx`):** Offline-first field tracking, bilingual (`sw`/`en`) AgroNudge AI/RAG agronomy assistant, PlotBadge financial attestation, WhatsApp Purchase Order dispatch with 6-digit depot OTP verification, and CHIRPS satellite-triggered parametric crop insurance.
- **Product 2 — FarmMantle: Enterprise Cooperative ERP & Export Portal (`app/enterprise/`):** Sub-8-second Bluetooth/RS-232 wet-mill cherry intake, multi-terminal conflict resolution, double-entry cooperative accounting (`lib/ledger/`), Cooperative Bulk Fertilizer Tenders with 90-minute SLA auto-cascade, Copernicus Sentinel-2 EUDR deforestation radar audits, TRACES-NT XML due-diligence packaging, and non-custodial USD/mobile-money escrow settlement.

---

## 3. Current Implementation Status

| Capability / Subsystem | Status | Evidence & Verification Boundary |
| :--- | :--- | :--- |
| **Database Schema & RLS Policies** | **Implemented** | 26 versioned SQL migrations in `supabase/migrations/` with explicit table grants, `security_invoker` views, and tenant/farmer RLS policies. |
| **PlotBadge vs. KYC Identity Architecture** | **Implemented** | Distinct state machines for instant offline-capable `mint-agro-id` vs. 24–48h backend `submit-verification` review (`__tests__/mobileAgroIdWaybill.test.tsx`). |
| **Verified Input Supply & 90m SLA Auto-Cascade** | **Implemented + TLA+ Verified** | `lib/supply/inputSupplierOrchestrator.ts`, `app/input-supply.tsx`, and `app/enterprise/index.tsx`. Formally model-checked in `docs/formal/KilimoSupplyEscrow.tla` (82 distinct states, zero invariant violations). |
| **Parametric Crop Insurance & CHIRPS Trigger** | **Implemented (Deterministic Gateway)** | `lib/insurance/parametricInsuranceGateway.ts` and `app/insurance.tsx` enrollment + satellite drought payout (`PWPY-...` settlement reference). |
| **Enterprise Cooperative ERP & EUDR Lots** | **Implemented** | `app/enterprise/index.tsx`, `app/enterprise/lots.tsx`, `lib/compliance/eudrDueDiligencePackager.ts`, and `supabase/functions/copernicus-statistics/`. |
| **Pilot IoT & Hardware Telemetry Bench** | **Implemented (Calibrated Parsers & Simulators)** | `lib/hardware/scaleDriver.ts` (RS-232/BLE scale parser) and `lib/iot/hardwareTelemetryFleet.ts` (`app/iot-systems.tsx`: HerdTag LoRaWAN, RTK Hexacopter NDVI, Solar 4G SDI-12, AS7265x grain spectrometer). Hardware drivers run deterministic protocol parsers and calibrated simulation benches when physical serial/BLE devices are not attached. |
| **SACCO Credit Score Engine (`CRE-179`)** | **Gated (Legal Hold)** | `lib/credit/` is locked to synthetic-only mode by build-time assertion `scripts/assert-credit-real-data-off.js` until formal legal clearance (`CRE-179`). |

---

## 4. System Architecture

```mermaid
flowchart TB
    subgraph Client["Universal Client Layer (Expo Router · React Native · Web)"]
        FarmerApp["Smallholder Farmer App<br/>(Fields · PlotBadge · Input Supply · Insurance · Voice AI)"]
        CoopERP["Enterprise Cooperative ERP<br/>(8s Wet-Mill Intake · Bulk Tenders · EUDR Lots · Treasury)"]
        OfflineQueue["Offline-First Sync Engine<br/>(Zustand + AsyncStorage Outbox · Multi-Terminal Sequencer)"]
    end

    subgraph Domain["Deterministic Domain & Verification Engines"]
        SupplyOrch["InputSupplierOrchestrator<br/>(90m SLA Auto-Cascade · 6-Digit OTP · TLA+ Verified)"]
        EscrowEngine["UnifiedMarketplaceEngine & pawaPay<br/>(Non-Custodial Escrow · Double-Entry Ledger)"]
        EudrEngine["EUDR Compliance & Parametric Insurance<br/>(Sentinel-2 NDVI · TRACES-NT XML · CHIRPS Rainfall)"]
        IoTBench["Hardware & IoT Telemetry Fleet<br/>(RS-232 Scale · LoRaWAN · SDI-12 · AS7265x NIR)"]
    end

    subgraph Backend["Supabase Cloud & Edge Plane"]
        EdgeFns["13 Deno Edge Functions<br/>(rag-chat · mint-agro-id · verify-agro-id · mobile-money-payout · copernicus-statistics)"]
        Postgres["PostgreSQL 16 + pgvector<br/>(25 Migrations · Enforced Row-Level Security · Legal-Hold Guards)"]
    end

    FarmerApp --> OfflineQueue
    CoopERP --> OfflineQueue
    FarmerApp --> Domain
    CoopERP --> Domain
    OfflineQueue --> EdgeFns
    Domain --> EdgeFns
    EdgeFns --> Postgres
```

---

## 5. Technology Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Application Framework** | React Native `0.81`, Expo SDK `54`, Expo Router, TypeScript | Universal iOS, Android, and responsive Web/Tablet runtime |
| **State & Offline Sync** | Zustand, `@react-native-async-storage/async-storage`, `lib/offline.ts` | Persistent offline queue, exponential backoff, and multi-terminal sequencing |
| **Backend & Edge Compute** | Supabase Edge Functions (Deno / TypeScript) | 13 serverless functions for AI proxy, RAG, KYC, PlotBadge, EUDR, and mobile-money webhooks |
| **Database & Vector Search** | PostgreSQL 16, `pgvector` (`vector(1536)`), Row-Level Security | Multi-tenant cooperative/farmer isolation and bilingual agronomic RAG |
| **Verification & Testing** | Jest (`jest-expo`), React Native Testing Library, TLA+ (`tlc`), `control-kilimo` | 80 test suites (827 tests), formal statechart model checking, and user-POV UI/state harness |

---

## 6. Engineering Decisions & Architectural Trade-Offs

### A. Decoupling Home Activation (`mint-agro-id`) from KYC (`submit-verification`)
- **Context:** Rural farmers frequently install the app offline or under weak 2G connectivity and need an immediate portable identity for cooperative weigh-station intake, whereas formal KYC document review takes 24–48 hours.
- **Decision:** Separated identity into two orthogonal state machines: **Home Activation** immediately mints an offline-capable `PlotBadge` (`pending` = local network retry), while **KYC** submits documents to `verification_requests` for asynchronous compliance review.
- **Trade-off:** Requires strict discipline so UI components never share status variables between the two flows, enforced by dedicated regression tests.

### B. TLA+-Verified 90-Minute Agro-Dealer SLA Auto-Cascade (`KilimoSupplyEscrow.tla`)
- **Context:** MiroFish multi-agent simulations of 1,000 smallholder farmers across Arusha and Kilimanjaro (`simulations/mirofish/tanzania_input_supply/`) showed that single-dealer stockouts and unacknowledged WhatsApp POs cause an 18.4% order failure rate during peak planting weeks.
- **Decision:** Modeled a non-custodial PO escrow state machine in TLA+ (`docs/formal/KilimoSupplyEscrow.tla`) and implemented `cascadeTimedOutPurchaseOrder(poId, 90)` in `lib/supply/inputSupplierOrchestrator.ts`. If the primary dealer (`SUP-TZ-ARU-001`) does not confirm within 90 minutes, reserved inventory is atomically restored and the order cascades to a verified regional backup dealer (`SUP-TZ-MOS-002`) while preserving the farmer's 6-digit pickup OTP.
- **Invariants Proven:** `NoInventoryOvercommit`, `FulfilledImpliesPaymentReleased`, `CancelledRestoresStock`, and `SingleSupplierAssignment`.

### C. Compile-Time & CI Legal-Hold Gate for Credit Scoring (`CRE-179`)
- **Context:** Automated SACCO credit underwriting carries regulatory obligations under East African data-protection and microfinance rules.
- **Decision:** Enforced a dual build-time (`babel.config.js` / `metro.config.js`) and CI (`scripts/assert-credit-real-data-off.js`) guard that fails the build if real-data credit scoring is enabled before legal sign-off (`CRE-179`).

---

## 7. Repository Structure

```text
kilimo-ai/
├── app/                          # Expo Router screens (mobile tabs + /enterprise ERP portal)
├── components/                   # Shared UI, EUDR Copernicus radar modal, reconciliation cards
├── lib/                          # Domain engines (supply, insurance, marketplace, ledger, compliance, iot, offline)
├── store/                        # Zustand stores (useKilimoStore, useFarmDataStore, useEnterpriseStore)
├── supabase/
│   ├── functions/                # 13 Deno Edge Functions + _shared auth/CORS/rate-limit utilities
│   └── migrations/               # 26 RLS-enforced PostgreSQL + pgvector migrations
├── simulations/mirofish/         # Arusha/Kilimanjaro supply-chain multi-agent simulation suite
├── docs/
│   ├── formal/                   # TLA+ formal specification (KilimoSupplyEscrow.tla & statechart)
│   ├── governance/               # Shared CREOVA engineering & governance standards
│   └── portfolio/                # Portfolio case studies & profile documentation
├── .cursor/skills/verify-kilimo-ai/ # Executable user-POV verification harness (control-kilimo)
└── __tests__/                    # 59 Jest unit, integration, and TLA+ statechart replay suites
```

---

## 8. Getting Started & Local Development

### Prerequisites
- Node.js `>= 20.x` and `npm`
- Optional: Supabase CLI (`npx supabase`) for local Edge Function and migration testing

### Installation
```bash
git clone https://github.com/creova-gif/teravy-labs.git
cd kilimo-ai
cp .env.example .env
npm ci
```

### Environment Variables
See [`.env.example`](./.env.example) for the complete variable contract:
- **Client-safe (`EXPO_PUBLIC_*`):** `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_APP_ENV`.
- **Server-only (Supabase Edge Function secrets — never prefixed with `EXPO_PUBLIC_`):** `OPENAI_API_KEY`, `AFRICAS_TALKING_API_KEY`, `AFRICAS_TALKING_USERNAME`, `CRON_SECRET`, `PAWAPAY_WEBHOOK_SECRET`.

### Running Locally
```bash
npm run dev        # Start Expo Metro bundler (iOS / Android / Web)
npm run web        # Launch web/tablet interface directly
```

---

## 9. Testing & End-to-End Verification

Teravy Labs enforces a multi-layer verification pipeline in CI ([`.github/workflows/ci-validate.yml`](./.github/workflows/ci-validate.yml)):

```bash
# 1. Static analysis & type checking (0 errors required)
npm run lint -- --quiet
npm run typecheck

# 2. Full Jest unit, domain & integration suite (80 suites, 827 tests)
npm test -- --watchAll=false

# 3. User-POV Verification Harness (mounts real screens, drives UI flows, writes proof artifacts)
.cursor/skills/verify-kilimo-ai/scripts/control-kilimo doctor
.cursor/skills/verify-kilimo-ai/scripts/control-kilimo drive --feature all --run-id verify_local
.cursor/skills/verify-kilimo-ai/scripts/control-kilimo cleanup --run-id verify_local

# 4. Legal-hold & production web bundle sanity check
node scripts/assert-credit-real-data-off.js
npx expo export --platform web --clear
```

---

## 10. Security Considerations & Known Limitations

- **Row-Level Security (RLS):** Every business table (`agro_ledger`, `agro_profiles`, `farmer_profiles`, `market_listings`, `knowledge_base`, `user_notifications`, `verification_requests`, `coop_members`, `eudr_lots`) enforces explicit RLS policies.
- **Public Attestation Endpoint (`verify-agro-id`):** Intentionally callable without a session (`verify_jwt = false`) to allow third-party buyers/SACCOs to scan a farmer's QR code; returns only non-PII aggregate financial-health bands (`healthy`, `building`), never raw ledger balances.
- **Known Limitations:**
  - `leaked-password-protection` in Supabase Auth requires enabling in the Supabase cloud dashboard (`Authentication -> Policies`).
  - Hardware scale (`lib/hardware/scaleDriver.ts`) and IoT sensors (`lib/iot/hardwareTelemetryFleet.ts`) use deterministic protocol parsers and calibrated simulation payloads when run on devices without physical RS-232/BLE/LoRa hardware attached.
  - Real-data SACCO credit underwriting remains disabled under legal hold (`CRE-179`).

---

## 11. Roadmap

- [x] Real database schema (26 migrations) with enforced RLS policies
- [x] Anti-fabrication UI & telemetry remediation
- [x] Offline-first task, delivery, and order sync queue (`lib/offline.ts`)
- [x] TLA+ formal verification of 90-minute agro-dealer PO auto-cascade (`KilimoSupplyEscrow.tla`)
- [x] Automated `control-kilimo` user-POV verification harness across 5 core journeys
- [ ] Live field cohort deployment with Arusha & Kilimanjaro primary cooperatives
- [ ] Legal clearance (`CRE-179`) to transition SACCO credit scoring from synthetic to live ledger data

---

## 12. Contributing & License

- **Contributing:** See [`CONTRIBUTING.md`](./CONTRIBUTING.md) and [`docs/governance/ENGINEERING_STANDARD.md`](./docs/governance/ENGINEERING_STANDARD.md).
- **Security Disclosures:** See [`SECURITY.md`](./SECURITY.md).
- **Changelog:** See [`CHANGELOG.md`](./CHANGELOG.md).
- **License:** Proprietary — © CREOVA. All rights reserved. Built by [Justin Mafie](https://github.com/creova-gif).
