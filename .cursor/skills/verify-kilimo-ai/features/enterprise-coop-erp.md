# Enterprise Cooperative ERP & Bulk Fertilizer Tender

Enterprise Cooperative ERP lets a cooperative general manager or agronomist oversee wet-mill cherry intake, EUDR lots, mobile-money treasury settlements, SACCO grower credit passports, and Cooperative Bulk Fertilizer Tenders with 90-minute SLA auto-cascade and 6-digit OTP warehouse fulfillment.

## Sub-features

- `coop-command-center` displays cooperative cherry intake KPIs, EUDR lot traceability, mobile-money settlement liability, and multi-tab navigation (`Overview`, `Intake`, `EUDR Lots`, `Treasury`, `Growers`, `Agronomy`).
- `coop-bulk-tender-generator` aggregates member soil telemetry (`soilPh`, nitrogen, phosphorus, potassium) into a wholesale Cooperative Bulk Fertilizer Tender (`YaraMila POWER`, ` Agricultural Lime`, `CAN 26% N`) with SACCO 80% checkoff advance calculations.
- `coop-tender-whatsapp-po` dispatches a formal WhatsApp Purchase Order (`PO-TZ-2026-XXXX`) to the primary regional agro-dealer (`Arusha Kilimo-Pembejeo Hub Ltd`) with a 6-digit warehouse pickup OTP.
- `coop-tender-sla-cascade` executes `cascadeTimedOutPurchaseOrder(poId, 90)` (`Hamisha Muuzaji Mbadala (SLA 90m)`) when the primary dealer exceeds the 90-minute confirmation SLA, transferring the tender to `Moshi Kilimanjaro Farmers Hub Ltd` (`SUP-TZ-MOS-002`).
- `coop-tender-otp-fulfill` confirms the inbound supplier webhook and verifies the 6-digit warehouse OTP (`Thibitisha OTP (...) & Kamilisha Zabuni`) to mark the bulk cooperative tender `FULFILLED`.

## How to get to it (user POV)

- Open the Enterprise Cooperative ERP Command Center at route `/enterprise`.
- Tap the `Agronomy` tab in the navigation bar.
- Tap `Tazama Zabuni` on the `COOPERATIVE BULK PROCUREMENT TENDER` card to open the Bulk Fertilizer Tender modal.
- Tap `Sajili PO kwa Muuzaji` to record the bulk tender PO with `Arusha Kilimo-Pembejeo Hub Ltd` (WhatsApp dispatch pending).
- Tap `Hamisha Muuzaji Mbadala (SLA 90m)` to cascade the timed-out PO to `Moshi Kilimanjaro Farmers Hub Ltd`.
- Tap `Thibitisha OTP (<otp>) & Kamilisha Zabuni` to verify the 6-digit OTP upon warehouse delivery.

## Driving it with control-kilimo

Preconditions:

- `control-kilimo doctor` reports `"ok":true`.
- `useEnterpriseStore.getState()` contains the default seeded cooperative organizations, soil telemetry records, and member rosters.

- **Run full journey.** Execute `.cursor/skills/verify-kilimo-ai/scripts/control-kilimo drive --feature enterprise-coop-erp --run-id verify_coop`. The harness mounts `app/enterprise/index.tsx`, navigates to `Agronomy`, opens the bulk tender modal (`Tazama Zabuni`), records the PO (`Sajili PO kwa Muuzaji`), triggers the 90m SLA auto-cascade (`Hamisha Muuzaji Mbadala (SLA 90m)`), and verifies the 6-digit OTP (`Thibitisha OTP (...) & Kamilisha Zabuni`).
- **Inspect WhatsApp PO dispatch proof.** Read `.cursor/skills/verify-kilimo-ai/artifacts/enterprise-coop-erp/01-coop-tender-dispatched.ui.txt` and `01-coop-tender-dispatched.state.json`. Confirm `✓ PO Imerekodiwa: PO-TZ-... -> Arusha Kilimo-Pembejeo Hub Ltd` and that the banner notes WhatsApp dispatch is pending.
- **Inspect 90m SLA auto-cascade proof.** Read `.cursor/skills/verify-kilimo-ai/artifacts/enterprise-coop-erp/02-coop-tender-cascaded.ui.txt` and `02-coop-tender-cascaded.state.json`. Confirm `⚡ 90m SLA Auto-Cascaded: PO-TZ-... -> Moshi Kilimanjaro Farmers Hub Ltd`.
- **Inspect OTP fulfillment proof.** Read `.cursor/skills/verify-kilimo-ai/artifacts/enterprise-coop-erp/03-coop-tender-fulfilled.ui.txt` and `03-coop-tender-fulfilled.state.json`. Confirm `✓ Tender Fulfilled & OTP Verified: PO-TZ-... · Moshi Kilimanjaro Farmers Hub Ltd`.

## Gotchas

- Both the desktop sidebar (when `width >= 960`) and the mobile horizontal tab strip render `Agronomy`; use `screen.getAllByText(/Agronomy/)[0]` when selecting the tab in tests.
- `handleDispatchCooperativeTenderPo` and `handleCascadeCooperativeTenderPo` are `async` functions; always wrap post-press assertions in `await waitFor(...)`.
