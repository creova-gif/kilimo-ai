---
name: verify-kilimo-ai
description: "Verify Kilimo AI user-facing behavior across the React Native / Expo mobile app and Enterprise ERP web/tablet screens using the control-kilimo harness. Reach for this skill whenever you need to prove UI, store, or domain behavior end-to-end from a user's point of view."
---

# Verify Kilimo AI

This skill drives the real Kilimo AI Expo Router screens (`app/input-supply.tsx`, `app/insurance.tsx`, `app/enterprise/lots.tsx`, `app/enterprise/index.tsx`, `app/iot-systems.tsx`) and their underlying Zustand stores and domain engines (`InputSupplierOrchestrator`, `ParametricInsuranceGateway`, `UnifiedMarketplaceEngine`, `hardwareTelemetryFleet`) using the executable `control-kilimo` harness.

Read [`.cursor/skills/verify-kilimo-ai/features/README.md`](features/README.md) first to select the mapped feature recipe.

## Launch

Kilimo AI runs as an Expo Router universal app (`react-native` + `react-native-web`). Each verification run executes in its own isolated process and scratch directory (`/tmp/kilimo-verify-$RUN_ID`) with an isolated in-memory `AsyncStorage` backing store so two concurrent runs never collide or corrupt a developer's active Metro session.

1. Ensure dependencies are installed (`node_modules` present) and the TypeScript build is clean:
   ```bash
   npm run typecheck
   ```
2. Run the readiness check via `control-kilimo doctor`:
   ```bash
   .cursor/skills/verify-kilimo-ai/scripts/control-kilimo doctor
   ```
   Ready means `control-kilimo doctor` outputs JSON with `"ok":true`, a valid `node` version, a valid `jest` version, and the active git branch and revision.

## Doctor

Run this read-only check before driving any feature or whenever a run behaves unexpectedly:

```bash
.cursor/skills/verify-kilimo-ai/scripts/control-kilimo doctor
```

Expected output format:
```json
{"ok":true,"app":"kilimo-ai","surface":"react-native-expo-and-enterprise-erp","branch":"enterprise-erp-dev","revision":"<short-sha>","node":"v22.x","jest":"29.7.0","repoRoot":"/Users/justinmafie/kilimo-ai-v1"}
```

If `"ok"` is not `true`, fix the missing Node/Jest runtime before driving the app.

## Drive

Use `.cursor/skills/verify-kilimo-ai/scripts/control-kilimo drive` to execute a mapped user journey. The harness mounts the real screen component from `app/`, interacts through user-visible labels and accessibility roles (`fireEvent.press`, `fireEvent.changeText`), and records both UI snapshots and store/domain side effects.

```bash
# Drive a single mapped feature:
.cursor/skills/verify-kilimo-ai/scripts/control-kilimo drive --feature input-supply --run-id verify_01

# Available feature IDs:
#   input-supply          -> app/input-supply.tsx (WhatsApp PO + 90m SLA cascade + 6-digit OTP pickup)
#   parametric-insurance  -> app/insurance.tsx (Jubilee enrollment + CHIRPS drought payout)
#   enterprise-eudr-lots  -> app/enterprise/lots.tsx (USD escrow lock + release + Sentinel-2 EUDR radar)
#   enterprise-coop-erp   -> app/enterprise/index.tsx (Coop Bulk Fertilizer Tender + 90m SLA cascade + OTP)
#   iot-telemetry-bench   -> app/iot-systems.tsx (HerdTag LoRa, Hexacopter RTK, SDI-12, AS7265x)
#   all                   -> runs all mapped features sequentially
```

Stable handle rules:
- Always target visible Swahili/English button text, `accessibilityLabel`, or `testID` (such as `Agiza Sampuli`, `Tuma kwa WhatsApp`, `Thibitisha Kuchukua Dukani (Weka OTP)`, `Kagua Satelaiti (CHIRPS Trigger)`, `radar-audit-btn-<lotId>`).
- Respect RBAC role gates (`lib/access.tsx`). Features like `input_supply` and `iot_systems` require `agroId.role` set to `'commercial_farmer'` or `'farmer'`; `'smallholder'` is gated out of `input_supply` and `iot_systems` by design.

## Evidence

Every `control-kilimo drive --feature <feature>` run writes proof artifacts to `.cursor/skills/verify-kilimo-ai/artifacts/<feature>/`:

- `jest-report.json`: Full Jest execution report with assertion counts, timing, and pass/fail status.
- `stdout.log` and `stderr.log`: Complete terminal transcript of the verification run.
- `<step>.ui.txt`: Rendered visible text tree captured directly from the screen after the user action.
- `<step>.state.json`: Second-view state inspection proving the side effects in `useFarmDataStore`, `useKilimoStore`, `Alert.alert` dispatches, and domain orchestrators.

Proof standards:
- Exercise the real user path on the mounted screen component, never internal store setters alone.
- Capture both the intermediate state (e.g., `01-po-dispatched.state.json` showing `status: "placed"` and the 6-digit `pickupVerificationCode`) and the completed state (`02-po-delivered.state.json` showing `status: "delivered"`).
- External native boundaries (`AsyncStorage`, `expo-haptics`, `expo-router`, `Alert.alert`, `Share.share`) are isolated at the React Native boundary while all domain engines (`InputSupplierOrchestrator`, `ParametricInsuranceGateway`, `UnifiedMarketplaceEngine`, `hardwareTelemetryFleet`) run unmocked.

## Cleanup

Tear down the scratch state created by a verification run without deleting proof artifacts:

```bash
# Clean up a specific run ID:
.cursor/skills/verify-kilimo-ai/scripts/control-kilimo cleanup --run-id verify_01

# Or clean up all verification scratch directories:
.cursor/skills/verify-kilimo-ai/scripts/control-kilimo cleanup
```

Cleanup only removes `/tmp/kilimo-verify-*` scratch directories and any PID recorded inside them. It never kills processes by name and never deletes `.cursor/skills/verify-kilimo-ai/artifacts/`.

## Helpers

- `.cursor/skills/verify-kilimo-ai/scripts/control-kilimo`: Executable CLI wrapper supporting `doctor`, `drive --feature <id> [--run-id <id>] [--artifact-dir <dir>]`, and `cleanup [--run-id <id>]`.
- `.cursor/skills/verify-kilimo-ai/scripts/verifyFeatureHarness.test.tsx`: React Native Testing Library driver invoked by `control-kilimo drive`.
