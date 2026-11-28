# Changelog

All notable, verified engineering changes to **Kilimo AI** (`creova-solutions/kilimo-ai`) are documented in this file.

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
