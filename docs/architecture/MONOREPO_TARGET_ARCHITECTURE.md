# Kilimo AI — Target Monorepo Architecture Blueprint

**Status:** APPROVED TARGET ARCHITECTURE  
**Document Version:** 1.0.0  
**Effective Date:** 2026-10-22  
**Ecosystem:** Kilimo AI (Kilimo Grow & Kilimo Enterprise)

---

## 1. Monorepo Structural Blueprint

The target unified codebase for Kilimo AI is structured as a modular monorepo that shares core agricultural models, permissions, design tokens, and infrastructure across both smallholder farmer mobile journeys and enterprise exporter/cooperative workflows.

```text
kilimo-ai/
│
├── apps/
│   ├── grow-mobile/                 # Smallholder farmer mobile application (React Native / Expo)
│   ├── enterprise-web/              # Exporter & Co-op executive/treasurer web portal (Next.js / Vite)
│   └── enterprise-field-mobile/     # Wet mill factory clerk weighing & scouting app (React Native / Expo)
│
├── services/
│   ├── identity/                    # Authentication, multi-tenant orgs, staff roles, clerk/farmer identity
│   ├── agricultural-core/           # Crop agronomy, East African varieties, soil pH, disease ontologies
│   ├── enterprise-operations/       # Intake weighing, tare deductions, cherry-to-parchment outturn, payouts
│   ├── intelligence/                # RAG knowledge retrieval, computer vision diagnosis, yield forecasting
│   └── integrations/                # Africa's Talking SMS, M-Pesa / Selcom, EUDR registries, OpenWeather
│
├── packages/
│   ├── domain-models/               # Canonical TypeScript domain types & Zod validation schemas
│   ├── api-contracts/               # Supabase Edge Functions & REST RPC request/response contracts
│   ├── permissions/                 # Role-Based Access Control (RBAC) rules & policy matrices
│   ├── design-system/               # CREOVA design tokens, typography, glassmorphism mobile components
│   └── evaluation/                  # Automated test fixtures, ground-truth agronomy benchmarks, audit suites
│
├── infrastructure/
│   ├── database/                    # PostgreSQL table definitions, triggers, and RLS security policies
│   ├── migrations/                  # Versioned Supabase SQL migration scripts
│   ├── monitoring/                  # Sentry crash reporting, OpenTelemetry spans, audit log collectors
│   └── deployment/                  # EAS build configurations, GitHub Actions CI/CD pipelines
│
└── docs/
    ├── architecture/                # System diagrams, monorepo target blueprints, sequence flows
    ├── product/                     # PRDs, job-to-be-done definitions, user journey blueprints
    ├── security/                    # RLS verification, cryptographic receipt specs, EUDR compliance
    └── experiments/                 # Agronomic pilot telemetry, field trial notes, A/B test logs
```

---

## 2. Domain & Application Boundaries

### 2.1 Applications (`apps/`)

| Application | Primary Persona | Stack & Target | Core Responsibilities |
| :--- | :--- | :--- | :--- |
| **`apps/grow-mobile/`** | Smallholder Farmers (Kenya & Tanzania) | React Native (Expo SDK 54, New Architecture), iOS & Android | Farm boundary mapping, crop disease photo diagnosis, Sankofa AI advisor, offline farm logs, Soko marketplace. |
| **`apps/enterprise-field-mobile/`** | Wet Mill Factory Clerks & Field Scouts | React Native (Expo SDK 54), ruggedized Android/iOS | Offline-first weighing intake, digital tare deductions, cryptographic delivery receipts, member quick-add at gate. |
| **`apps/enterprise-web/`** | Exporter Sourcing Leads & Co-op Treasurers | Modern Web (Vite / Next.js, React 19) | Batch payout reconciliation, anomaly detection, export lot formation, EUDR satellite polygon verification, document assembly. |

---

### 2.2 Shared Core Services (`services/`)

Each service encapsulates business domain logic with zero circular dependencies:

1. **`services/identity/`**:
   - Manages Organizations (`exporter`, `cooperative`, `factory`), Memberships, and Roles (`clerk`, `treasurer`, `exporter_staff`, `admin`).
   - Generates JWT claims and enforces multi-tenant row-level security barriers.
2. **`services/agricultural-core/`**:
   - Manages agronomy models: Coffee (SL28, SL34, Ruiru 11, Batian), Tea, Maize, Avocado, Horticulture.
   - Soil pH, N-P-K nutrient recommendations, and disease etiology (CBD, CLR, Fall Armyworm).
3. **`services/enterprise-operations/`**:
   - Cherry gross/tare weighing math.
   - Outturn yield modeling ($5.5\text{kg ripe cherry} \to 1\text{kg parchment}$).
   - Advance rate liability calculations (Grade 1 Cherry vs Buni).
   - EUDR consignment aggregation and tamper-proof SHA-256 ledger origin hashes.
4. **`services/intelligence/`**:
   - Vector-embedded RAG agronomic knowledge corpus (`pgvector` in Supabase).
   - Computer vision plant pathology inference.
   - Microclimate weather impact advisory.
5. **`services/integrations/`**:
   - Africa's Talking SMS delivery dispatch.
   - Selcom / M-Pesa mobile money payment gateways.
   - OpenWeather localized East African grid integration.
   - EUDR / Global Forest Watch satellite deforestation registry checks.

---

### 2.3 Shared Foundational Packages (`packages/`)

1. **`packages/domain-models/`**:
   - Pure, dependency-free TypeScript interfaces: `EnterpriseDelivery`, `SourcedLot`, `CoOpMember`, `EnterpriseOrg`, `MarketListing`.
2. **`packages/api-contracts/`**:
   - Strict TypeScript request and response types for all backend RPCs and edge functions.
3. **`packages/permissions/`**:
   - Canonical role matrix defining `'full' | 'basic' | 'none'` access per feature across the smallholder-to-enterprise continuum.
4. **`packages/design-system/`**:
   - CREOVA design tokens: `#22d15a` (Emerald Lime), `#2E6F40` (Forest Green), `#FCFBF7` (Alabaster Cream), `#080A08` (Obsidian Night).
   - Font family definitions: `InstrumentSerif` (display numbers) and `Inter` (body typography).
   - High sunlight contrast accessibility standards ($\ge 48$dp touch targets, AAA legibility).
5. **`packages/evaluation/`**:
   - Test suites, simulated factory deliveries, and verification benchmarks.

---

## 3. Incremental Migration Path from Current Codebase

To prevent disruption to active development and preserve 100% clean test and build gates, the repository migrates progressively:

```
[Current Single Expo App]
  ├── app/                  --> maps to apps/grow-mobile/ & apps/enterprise-field-mobile/
  ├── store/                --> maps to services/enterprise-operations/ & packages/domain-models/
  ├── lib/access.tsx        --> maps to packages/permissions/
  ├── constants/Theme.ts    --> maps to packages/design-system/
  ├── supabase/             --> maps to infrastructure/database/ & infrastructure/migrations/
  └── docs/                 --> mirrors target docs/ hierarchy immediately
```

### Invariant Rules During Transition:
- **Zero Broken Paths:** All existing imports (`@/components/...`, `store/...`, `lib/...`) remain functional.
- **Continuous Build Gates:** Every commit must pass `npm test` (all Jest suites), `npm run typecheck` (`tsc --noEmit`), and `npm run lint`.
- **Anti-Fabrication:** All enterprise calculations (tare deductions, 5.5:1 outturn, EUDR GPS coordinates) must be deterministic and mathematically sound.
