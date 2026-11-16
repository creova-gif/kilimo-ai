# Kilimo AI verification map

This directory is the maintained source for verifying the user-facing behavior of Kilimo AI across its mobile farmer app and Enterprise ERP portal. Read the index before driving the app, then use the matching feature file as the recipe.

## Baseline preconditions

- Run `.cursor/skills/verify-kilimo-ai/scripts/control-kilimo doctor` and require `"ok":true`.
- Each verification run uses an isolated scratch directory `/tmp/kilimo-verify-$RUN_ID` and an isolated in-memory `AsyncStorage` store.
- Seed `useKilimoStore` with a verified `commercial_farmer` Agro ID (`AGRO-TZ-ARU-001`, `Juma Kimei`, `Arusha, Tanzania`) unless a feature test specifically verifies RBAC denial.
- Start with `orders: []` and `ledger: []` in `useFarmDataStore` so every created order or claim is attributable to the current run.
- Never delete `.cursor/skills/verify-kilimo-ai/artifacts/` during cleanup.

## Driving conventions

- Start every recipe from the baseline state unless its preconditions say otherwise.
- Prefer visible Swahili/English button labels, `accessibilityLabel`, and `testID` over component tree indices.
- Treat every command as literal. Keep quoted names and flags unchanged.
- Run feature journeys through `.cursor/skills/verify-kilimo-ai/scripts/control-kilimo drive --feature <id> --run-id <run-id>`.
- Run cleanup through `.cursor/skills/verify-kilimo-ai/scripts/control-kilimo cleanup --run-id <run-id>`.

## Proof and skip reporting

- Capture both the user action and the resulting state at each step, not only the final screen.
- UI proof includes a `.ui.txt` snapshot of all rendered strings on screen.
- State proof includes a `.state.json` dump of the persisted Zustand store (`useFarmDataStore`, `useKilimoStore`) and native alert payloads.
- CLI proof includes `jest-report.json`, `stdout.log`, and `stderr.log`.
- Report an unreachable path with the attempted command and the unmet precondition (such as RBAC role gating in `lib/access.tsx`).
- Do not report a skipped entry point as verified through a different path.

## Feature entry contract

Each feature file starts with an H1 title and one paragraph describing the user-visible behavior. It then uses exactly four H2 sections in this order.

1. `Sub-features` lists short IDs with one line for each behavior.
2. `How to get to it (user POV)` lists every user entry point.
3. `Driving it with control-kilimo` starts with `Preconditions:` and uses labeled bullets that pair each user action with an exact command and observable result.
4. `Gotchas` lists traps that can waste or invalidate a verification run.

## Features

- [Input Supply & WhatsApp PO Dispatch](./input-supply.md) covers agro-dealer filtering, WhatsApp PO creation, 90-minute SLA auto-cascade, 6-digit OTP generation, and depot delivery confirmation.
- [Parametric Crop Insurance & CHIRPS Trigger](./parametric-insurance.md) covers Agro ID prefilled policy enrollment, M-Pesa premium activation, and automated CHIRPS satellite drought payout.
- [Exporter Sourced Lots & EUDR Radar](./enterprise-eudr-lots.md) covers Unified Marketplace coffee lot publishing, non-custodial USD escrow locking & settlement release, and Sentinel-2 EUDR deforestation radar auditing.
- [Enterprise Cooperative ERP & Bulk Fertilizer Tender](./enterprise-coop-erp.md) covers Cooperative Bulk Fertilizer Tender generation, WhatsApp PO dispatch, 90-minute SLA auto-cascade to backup agro-dealer, and 6-digit warehouse OTP fulfillment.
- [Pilot Hardware Telemetry Bench](./iot-telemetry-bench.md) covers live calibration of HerdTag LoRaWAN ear tags, RTK Hexacopter multispectral mapping, Solar 4G SDI-12 soil probes, and the AS7265x grain spectrometer.
