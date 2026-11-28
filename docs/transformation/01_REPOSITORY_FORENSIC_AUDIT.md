# 01 — Repository Forensic Audit & Technical Inventory

**Document:** `docs/transformation/01_REPOSITORY_FORENSIC_AUDIT.md`  
**Version:** 1.0.0  
**Inspection Date:** 2026-10-28  
**Repository:** `https://github.com/creova-gif/kilimo-ai`  
**Inspected Commit SHA:** `9086654a9386c75529f52f3e827b5fc720eb991a`  
**Platform:** Expo SDK 54 / React Native 0.81.5 / React 19.1 / Supabase / PostgreSQL  

---

## 1. Tracked Source Files & Architecture Inventory

### 1.1 Applications & Client Entry Points
- **Root Entry & Layout:** [`app/_layout.tsx`](file:///Users/justinmafie/kilimo-ai-v1/app/_layout.tsx) (`VERIFIED`)
  - Configures Expo Router, `ThemeProvider`, `QueryClientProvider`, font loading (`InstrumentSerif`, `Inter`), notification listeners, and root modal stacks.
- **Farmer / Smallholder Mobile Shell (`apps/grow-mobile`):**
  - **Tabs Navigator:** [`app/(tabs)/_layout.tsx`](file:///Users/justinmafie/kilimo-ai-v1/app/(tabs)/_layout.tsx) (`VERIFIED`)
  - **Home Dashboard:** [`app/(tabs)/index.tsx`](file:///Users/justinmafie/kilimo-ai-v1/app/(tabs)/index.tsx) (`VERIFIED`) — Farm vitals, weather alerts, quick-action tiles, recent activity.
  - **Sankofa AI Advisor:** [`app/(tabs)/ai.tsx`](file:///Users/justinmafie/kilimo-ai-v1/app/(tabs)/ai.tsx) (`VERIFIED`) — Authenticated chat interface, audio speech integration, agronomic Q&A.
  - **Soko Marketplace Hub:** [`app/(tabs)/market.tsx`](file:///Users/justinmafie/kilimo-ai-v1/app/(tabs)/market.tsx) (`VERIFIED`) — Buy/Sell toggle, category carousels, benchmark price shields.
  - **Field Mapping & GIS:** [`app/(tabs)/map.tsx`](file:///Users/justinmafie/kilimo-ai-v1/app/(tabs)/map.tsx) (`VERIFIED`) — GPS boundary polygon capture, NDVI layer overlays.
  - **Features Hub:** [`app/(tabs)/features.tsx`](file:///Users/justinmafie/kilimo-ai-v1/app/(tabs)/features.tsx) (`VERIFIED`) — Role-gated feature directory with sparkline activity charts.
  - **Farmer Profile & Settings:** [`app/(tabs)/profile.tsx`](file:///Users/justinmafie/kilimo-ai-v1/app/(tabs)/profile.tsx) (`VERIFIED`).
- **Cooperative & Exporter ERP Shell (`apps/enterprise-field-mobile` & `apps/enterprise-web`):**
  - **Factory Weighing Clerk Intake:** [`app/enterprise/intake.tsx`](file:///Users/justinmafie/kilimo-ai-v1/app/enterprise/intake.tsx) (`VERIFIED`) — Member lookup, numeric gross/tare deduction, cherry grading (Grade 1 vs Buni), digital QR matrix receipt.
  - **Co-op Treasurer Reconciliation:** [`app/enterprise/reconciliation.tsx`](file:///Users/justinmafie/kilimo-ai-v1/app/enterprise/reconciliation.tsx) (`VERIFIED`) — Payout liability totals, 5.5:1 cherry-to-parchment conversion, deterministic anomaly alerts (>200kg).
  - **Exporter Sourced Lots & EUDR Traceability:** [`app/enterprise/lots.tsx`](file:///Users/justinmafie/kilimo-ai-v1/app/enterprise/lots.tsx) (`VERIFIED`) — Consignment bag aggregation, cupping scores, satellite farm polygons, and Certificate of Origin assembly.

---

### 1.2 State Management & Local Storage
- **`store/useEnterpriseStore.ts`** (`VERIFIED`)
  - Manages organizations (`exporter`, `cooperative`, `factory`), members, deliveries, and sourced lots.
  - Implements offline-first queueing (`syncStatus: 'queued'`), tare deduction, and SHA-256 receipt checksums.
  - Persisted locally via `zustand/middleware/persist` using `AsyncStorage`.
- **`store/useSokoStore.ts`** (`VERIFIED`)
  - Manages marketplace listings, negotiations, counter-offers, and multi-step fulfillment tracking (`confirmed`, `dispatched`, `in_transit`, `delivered`).
- **`store/useKilimoStore.ts`** (`VERIFIED`)
  - Manages active user role, language selection (`sw` vs `en`), theme, and onboarding state.
- **`store/useFarmDataStore.ts`** (`VERIFIED`)
  - Manages farm plots, crops, soil test logs, and task lists.
- **`store/useWalletAdminStore.ts`** (`VERIFIED`)
  - Manages cooperative ledger transactions and financial history.

---

### 1.3 Backend Database & Migration Schemas
- **Database Engine:** Supabase PostgreSQL with Row-Level Security (RLS) enabled on all tables (`VERIFIED`).
- **Migration History:**
  1. `20240101000000_initial_schema.sql`: Core users, profiles, farms, crops, tasks (`VERIFIED`).
  2. `20240102000000_knowledge_base.sql`: `knowledge_base` with `pgvector` extension for semantic retrieval (`VERIFIED`).
  3. `20240103000000_agro_ledger.sql`: Offline-first financial transactions table (`VERIFIED`).
  4. `20240104000000_push_notifications.sql`: Notification device tokens and queued dispatches (`VERIFIED`).
  5. `20261023000000_enterprise_cooperative_erp.sql`: Multi-tenant organizations, memberships, exporter-cooperative associations, delivery intakes, and export lots with strict RLS policies (`VERIFIED`).

---

### 1.4 Serverless Edge Functions (`supabase/functions/`)
- **`openai-proxy/index.ts`** (`VERIFIED`):
  - Authenticated proxy for GPT-4o chat and vision inference.
  - Enforces server-side allowlists, daily per-user token budgets, and capability registries.
  - Verified JWT required (`verify_jwt: true` in `supabase/config.toml`).
- **`rag-chat/index.ts`** (`VERIFIED`):
  - Semantic similarity search across `knowledge_base` using embeddings with keyword fallback.
- **`mint-agro-id/index.ts`** (`VERIFIED`):
  - Issues cryptographic Agro-ID hash credentials upon profile verification.
- **`verify-agro-id/index.ts`** (`VERIFIED`):
  - Intentionally public endpoint (`verify_jwt: false`) returning non-PII verification aggregates for third-party verifiers.
- **`sms-send/index.ts`** (`VERIFIED`):
  - Africa's Talking SMS integration for automated delivery and alert dispatch.
- **`process-notifications/index.ts`** (`VERIFIED`):
  - Batch Expo Push notification dispatcher triggered via cron secret.
- **`delete-account/index.ts`** (`VERIFIED`):
  - GDPR/PDPA compliant account and associated record purge.

---

### 1.5 Hardware, IoT & Sensing Modules
- **Location:** [`app/iot-systems.tsx`](file:///Users/justinmafie/kilimo-ai-v1/app/iot-systems.tsx) & [`store/useFarmDataStore.ts`](file:///Users/justinmafie/kilimo-ai-v1/store/useFarmDataStore.ts)
- **Status:** `OBSERVED / SIMULATED IN DEMO MODE`
- **Forensic Evidence:**
  - The UI presents sensor telemetry (soil moisture, temperature, battery voltage, solar input), but `app/iot-systems.tsx` explicitly warns that active device feeds are demo simulations.
  - No active BLE GATT service or MQTT client is compiled into the production binary.
  - Hardware specifications exist in desktop research (`KilimoAI_Hardware_IoT_Specification.docx`), but physical microcontroller firmware (ESP32/STM32) is not yet maintained in this repository.

---

### 1.6 Security, Secrets & Environment Configuration
- **Authentication:** Supabase Phone/Email OTP authentication (`VERIFIED`).
- **Access Control Matrix:** [`lib/access.tsx`](file:///Users/justinmafie/kilimo-ai-v1/lib/access.tsx) (`VERIFIED`).
  - Strict RBAC matrix across 8 canonical roles: `smallholder`, `farmer`, `farm_manager`, `commercial_farmer`, `commercial_admin`, `agribusiness`, `coop_leader`, `extension_officer`.
- **Secrets Management:**
  - Client code reads solely from public environment variables: `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_OPENWEATHER_API_KEY`.
  - Zero private service keys (`SUPABASE_SERVICE_ROLE_KEY`, `OPENAI_API_KEY`, `AFRICAS_TALKING_API_KEY`) are bundled into client builds (`VERIFIED`).

---

### 1.7 Automated Test Suites & Build Gates
- **Jest Test Runner:** 15 test suites, 105 tests (`VERIFIED`):
  - `__tests__/enterpriseErp.test.ts` (9 tests passing)
  - `__tests__/sokoStore.test.ts` (10 tests passing)
  - `__tests__/security.cre17.test.ts` (JWT & security policy tests passing)
  - `__tests__/ragKnowledge.test.ts` (Knowledge validation tests passing)
  - `__tests__/pushNotification.test.ts` (Notification tests passing)
  - `__tests__/contractsStore.test.ts` (Contracts tests passing)
  - `__tests__/irrigationPilot.domain.test.ts` (Domain logic passing)
  - `__tests__/irrigationPilot.storage.test.ts` (Storage passing)
  - `__tests__/irrigationPilot.route.test.tsx` (Route rendering passing)
  - `__tests__/diseaseDetector.test.ts` (AI detector passing)
  - `__tests__/ai.networkError.test.ts` (Network error handling passing)
  - `__tests__/ai.normalizeSeverity.test.ts` (Severity normalization passing)
  - `__tests__/credit.score.test.ts` (Credit score calculations passing)
  - `__tests__/farmDataMigration.test.ts` (Migration logic passing)
  - `__tests__/invokeAuthedFunction.test.ts` (Authenticated RPC passing)
- **TypeScript Typecheck:** `tsc --noEmit` &rarr; 0 errors (`VERIFIED`).
- **ESLint:** `eslint .` &rarr; 0 errors (`VERIFIED`).
