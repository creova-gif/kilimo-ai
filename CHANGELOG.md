# Changelog

All notable, verified engineering changes to **Kilimo AI** (`creova-solutions/kilimo-ai`) are documented in this file.

## [0.5.0] - 2026-11-28 (Branch: `enterprise-erp-dev`, merged to `dev` via PR #115)

### Security
- **`mobile-money-payout` org-membership authorization:** `dispatch`, `status`, and `list` actions now resolve the organization (`organizationId`, or `coopId` -> `organizations.id`/`.code`) and require active membership, mirroring the `b2c_payments` RLS policy. Closes three authorization holes: live dispatch without an org check, full IDOR over payout records (MSISDNs, names, amounts), and PII leakage via the idempotent-return path. Unresolvable live orgs fail closed with `ORG_UNRESOLVED`; `SIMULATED` mode stays open for demo orgs.
- **`submit-verification` verified-status protection:** re-submitting a KYC document no longer downgrades a `verified` profile back to `pending`.
- **Session restore resilience:** `restoreSession` now prefers refresh-token-backed `auth.getSession()` over the cached ~1h access JWT, so cold starts no longer silently lose the Agro ID after token expiry.

### Fixed
- **Notifications pipeline (was dead since day one):** `useNotifications` queried a non-existent `notifications` table and read `n.content` (actual column is `body`); both the history fetch and realtime channel are now wired to `user_notifications`.
- **`process-notifications` one-shot bug:** the `.is('last_insight_sent_at', null)` selector meant each user received exactly one notification ever; now selects on 24h staleness.
- **Anti-fabrication sweep:** removed a forged mobile-money `SUCCESS` webhook in `app/upgrade.tsx` (generated a fake `MPESA-*` ref, wrote a ledger entry, and granted the tier with no money moved — now honestly deferred outside demo mode); removed `Math.random()`-generated farm sensor vitals from production (demo-mode gated); removed a hardcoded identical credit score shown for every cooperative member; stopped pre-filling fabricated bank deposit references; removed fabricated TARI citations and false `LIVE`/`AI ENGINE` badges from LLM fallbacks.
- **Unbounded queries bounded:** `useTasks` (500), `fetchLedger` (1000), enterprise dashboard lists capped at 50 with honest `+N more` counts; wallet-admin transactions/payout requests and enterprise soil telemetry retention capped at 1000.

### Added
- **Realtime publication migration (`20261124000000_realtime_publication`):** adds `user_notifications` and `market_listings` to the `supabase_realtime` publication (previously implicit dashboard state).
- **Offline/stale-data disclosures:** bilingual amber banners on the ERP dashboard and market screen when `isOffline`, including live queued-sync counts.
- **Dependency hygiene:** `npm audit` reports 0 vulnerabilities on this branch (CVE overrides for `decode-uri-component` and `image-size`).

## [0.4.0] - 2026-11-22 (Branch: `enterprise-erp-dev` / `product/enterprise-erp`)

### Added
- **TLA+ Formally Verified 90-Minute Agro-Dealer SLA Auto-Cascade (`KilimoSupplyEscrow.tla`):**
  - Modeled and model-checked the purchase order escrow state machine (`CREATED` -> `DISPATCHED_WHATSAPP` -> `CASCADED_TO_BACKUP` / `CANCELLED_NO_BACKUP_STOCK` -> `CONFIRMED_BY_DEALER` -> `FULFILLED_ESCROW_RELEASED`) across 56 distinct states with zero deadlocks or invariant violations (`NoInventoryOvercommit`, `FulfilledImpliesPaymentReleased`, `CancelledRestoresStock`).
  - Implemented `cascadeTimedOutPurchaseOrder(poId, elapsedMinutes)` in `lib/supply/inputSupplierOrchestrator.ts` and wired interactive 90m SLA auto-cascade controls in both `app/input-supply.tsx` and the Cooperative Bulk Fertilizer Tender modal in `app/enterprise/index.tsx`.
- **Exporter Non-Custodial USD Escrow Settlement (`app/enterprise/lots.tsx`):**
  - Added end-to-end delivery & cupping verification (`handleReleaseLotEscrow`) advancing `UnifiedMarketplaceEngine` orders from `ESCROW_FUNDED` through `INSPECTION_PASSED` and `GOODS_DISPATCHED` to `DELIVERED_AND_RELEASED`.
- **Project-Local Verification Skill (`verify-kilimo-ai`):**
  - Built executable `.cursor/skills/verify-kilimo-ai/scripts/control-kilimo` (`doctor`, `drive`, `cleanup`) and React Native Testing Library harness covering 5 user journeys (`input-supply`, `parametric-insurance`, `enterprise-eudr-lots`, `enterprise-coop-erp`, `iot-telemetry-bench`) with retained `.ui.txt` and `.state.json` proof artifacts.
- **Portfolio & Governance Documentation:**
  - Added `docs/governance/ENGINEERING_STANDARD.md` and `docs/portfolio/PROFILE_README.md`.

### Fixed
- **CI Linter & Workflow Configuration:**
  - Updated `eslint.config.mjs` to exclude vendored plugin trees (`vendor/**`, `tools/**`, `.agents/**`, `.cursor/**`, `.claude/**`, `website/**`, `attached_assets/**`) from application lint runs.
  - Updated `.github/workflows/ci-validate.yml` from `actions/setup-node@v7` to `actions/setup-node@v4` and enabled validation on `enterprise-erp-dev` and `product/enterprise-erp`.

## [0.3.0] - 2026-11-12

### Added
- **Four Strategic Platform Pillars (`__tests__/platformPillarsIntegration.test.ts`):**
  - Pillar 1: Verified Agro-Dealer Input Supply & WhatsApp PO Orchestration (`lib/supply/inputSupplierOrchestrator.ts`).
  - Pillar 2: Parametric Crop Insurance & CHIRPS Satellite Drought Trigger (`lib/insurance/parametricInsuranceGateway.ts`, `app/insurance.tsx`).
  - Pillar 3: Unified Agricultural Marketplace & Non-Custodial Escrow (`lib/marketplace/unifiedMarketplaceEngine.ts`, `app/enterprise/lots.tsx`).
  - Pillar 4: Pilot IoT Hardware Telemetry Bench (`lib/iot/hardwareTelemetryFleet.ts`, `app/iot-systems.tsx`) supporting HerdTag LoRaWAN, RTK Hexacopter NDVI, Solar 4G SDI-12 soil probes, and AS7265x grain spectrometers.
- **MiroFish Multi-Agent Simulation Suite (`simulations/mirofish/tanzania_input_supply/`):**
  - Calibrated 1,000-farmer / 24-agro-dealer Arusha & Kilimanjaro supply-chain simulation establishing the 90-minute PO auto-cascade SLA and 25% regional safety-stock buffer.
