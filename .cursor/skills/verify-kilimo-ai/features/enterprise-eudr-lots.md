# Exporter Sourced Lots & EUDR Radar

Exporter Sourced Lots lets an export operations manager or cooperative director inspect aggregated coffee lots (`AA`, `AB`), verify EU Deforestation Regulation (EUDR 2023/1115) polygon compliance via Sentinel-2 radar, publish lots to the Unified Produce Marketplace with non-custodial USD escrow locked, and export TRACES-NT XML due diligence packages.

## Sub-features

- `lots-kpi-filter` displays total export bags, SCA cupping score, EUDR compliance percentage, and filters lots by `All`, `Ready to Export`, `Cupped`, and `Processing`.
- `lots-marketplace-escrow` publishes a sourced coffee lot to `UnifiedMarketplaceEngine`, creates an export order, locks non-custodial USD escrow (`ESCROW_FUNDED`), and binds a SHA-256 EUDR DDS reference (`sha256_...`).
- `lots-sentinel2-radar` opens `CopernicusEudrAuditModal` (`testID="radar-audit-btn-<lotId>"`) showing multi-temporal canopy loss and TRACES-NT XML export controls.

## How to get to it (user POV)

- Open the `Shehena za Kahawa` / `Sourced Coffee Lots` screen at route `/enterprise/lots` (or from the Enterprise ERP portal at `/enterprise`).
- Tap `Chapisha Soko & Funga Escrow (USD)` (`Publish to Marketplace & Lock Escrow`) on a sourced lot card.
- Tap `Ukaguzi wa Satelaiti EUDR` (`Sentinel-2 Radar Audit`) on the lot card to inspect the Copernicus deforestation audit modal.

## Driving it with control-kilimo

Preconditions:

- `control-kilimo doctor` reports `"ok":true`.
- `useEnterpriseStore.getState().lots` contains the default seeded export lots (`lot-001`, etc.).

- **Run full journey.** Execute `.cursor/skills/verify-kilimo-ai/scripts/control-kilimo drive --feature enterprise-eudr-lots --run-id verify_lots`. The harness mounts `app/enterprise/lots.tsx`, presses `Chapisha Soko & Funga Escrow (USD)` on the first lot, and then presses `Ukaguzi wa Satelaiti EUDR`.
- **Inspect escrow proof.** Read `.cursor/skills/verify-kilimo-ai/artifacts/enterprise-eudr-lots/01-lot-escrow-funded.ui.txt` and `01-lot-escrow-funded.state.json`. Confirm the UI displays `MKT-ORD-... · ESCROW FUNDED`, the USD contract value, and `DDS: sha256_...`.
- **Inspect Sentinel-2 radar audit proof.** Read `.cursor/skills/verify-kilimo-ai/artifacts/enterprise-eudr-lots/02-eudr-radar-audit.ui.txt`. Confirm the Copernicus EUDR audit modal renders the polygon ID, centroid coordinates, and deforestation-free verification status.

## Gotchas

- `EnterpriseLotsScreen` uses `Svg` and `Rect` from `react-native-svg` inside the certificate modal and Copernicus radar modal; `jest-expo` transforms `react-native-svg` via `transformIgnorePatterns` in `jest.config.js`.
- Exporting TRACES-NT XML invokes React Native's `Share.share({ title, message })`; spy on `Share.share` when capturing the emitted XML string in automated runs.
