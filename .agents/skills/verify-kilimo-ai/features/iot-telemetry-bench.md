# Pilot Hardware Telemetry Bench

Pilot Hardware Telemetry Bench on the IoT & Drone Systems screen lets a commercial farmer or field engineer run live calibration and payload decoding across all four physical pilot IoT systems in `lib/iot/hardwareTelemetryFleet.ts`: HerdTag LoRaWAN ear tags + RFID sorting gate, Heavy-Lift RTK Hexacopter multispectral NDVI/NDRE + soil mapping, Solar 4G Dual-Zone SDI-12 soil moisture/EC probes, and the Handheld AS7265x 18-channel UV/NIR grain spectrometer.

## Sub-features

- `iot-herdtag-lora` decodes a 14-byte hex LoRaWAN packet (`018501A400F001681E0F6E01093E`) for `TAG-COW-ARUSHA-04` and evaluates RFID gate sorting (`PASTURE` vs `ISOLATION_VET`).
- `iot-hexacopter-rtk` calculates spraying swath flow rate (`L/min`), coverage (`ha/hr`), multispectral NDVI/NDRE, and soil pH/NO3-N estimates.
- `iot-sdi12-solar` parses 3-depth SDI-12 soil moisture/temperature/EC probes (`10cm`, `30cm`, `60cm`), checks root-zone wilting risk, and runs dual-zone valve leak detection.
- `iot-as7265x-spectrometer` parses an 18-channel UV/NIR spectral vector for `COFFEE_PARCHMENT`, computes moisture % and aflatoxin risk, and formats the 4-line 128x64 OLED display payload.

## How to get to it (user POV)

- Open the `Mifumo ya IoT & Drones` (`IoT & Drone Systems`) screen at route `/iot-systems`.
- Inside the `Uhakiki wa Vifaa vya Majaribio (Pilot Telemetry)` banner at the top of the scroll view, tap each of the four hardware buttons:
  - `HerdTag LoRa + RFID`
  - `Hexacopter RTK + NDVI`
  - `Solar 4G SDI-12`
  - `AS7265x Spectrometer`

## Driving it with control-kilimo

Preconditions:

- `control-kilimo doctor` reports `"ok":true`.
- `useKilimoStore.getState().agroId.role` is `'commercial_farmer'`, `'farm_manager'`, `'commercial_admin'`, or `'farmer'` (`iot_systems` is `'none'` for `smallholder`, `agribusiness`, `coop_leader`, and `extension_officer`).

- **Run full journey.** Execute `.cursor/skills/verify-kilimo-ai/scripts/control-kilimo drive --feature iot-telemetry-bench --run-id verify_iot`. The harness mounts `app/iot-systems.tsx` and presses all four calibration buttons in sequence.
- **Inspect calibration state proof.** Read `.cursor/skills/verify-kilimo-ai/artifacts/iot-telemetry-bench/01-iot-calibration.state.json`. Confirm all four telemetry diagnostic strings are captured:
  - `calibratedSystems.herdTag` contains `[HerdTag LoRa] TAG-COW-ARUSHA-04: Temp 38.9°C | Rumination 420m | Bat 79% | RFID Gate -> PASTURE`
  - `calibratedSystems.hexacopter` contains `[Hexacopter RTK] Swath 5.5m (6.24 L/min, 8.32 ha/hr) | NDVI 0.75 (DENSE_VIGOROUS)`
  - `calibratedSystems.sdi12` contains `[SDI-12 4G Solar] Root Zone Avg VWC: 23.5% (Wilting Risk: NO) | Leak Check: SEALED OK`
  - `calibratedSystems.spectrometer` contains `[AS7265x UV/NIR] MOIST: 7.5% [PASS]` and `>> INTAKE APPROVED <<`

## Gotchas

- `app/iot-systems.tsx` starts with `devices: []` (zero fictional pre-connected devices) and displays a clear `ONYESHO LA MFANO` / `PROTOTYPE` notice for the simulated drone/valve toggles, while the Pilot Hardware Telemetry Bench executes the real deterministic parsers in `lib/iot/hardwareTelemetryFleet.ts`.
- If `agroId.role` is `'smallholder'`, the `Gate` wrapper renders `Hairuhusiwi` (`Not Available`) instead of the telemetry bench.
