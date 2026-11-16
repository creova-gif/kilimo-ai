# Input Supply & WhatsApp PO Dispatch

Input Supply lets a farmer or cooperative clerk browse sample regional agro-dealers (`Mfano Agrovet Arusha`, `Mfano Mbegu Arusha`, `Mfano Dawa Dar es Salaam`) — all seed suppliers are labeled MFANO and carry no real verification, record a structured purchase order locally (WhatsApp dispatch pending), receive a 6-digit pickup OTP code, and confirm depot collection.

## Sub-features

- `supply-browse` lists verified agro-dealers and filters them by category (`Yote`, `Mbolea`, `Mbegu`, `Dawa`, `Jumla`).
- `supply-open-po` opens the structured PO modal (`Agiza Pembejeo`) for a chosen supplier with verified catalogue items.
- `supply-dispatch-whatsapp` dispatches the PO (`PO-TZ-2026-XXXX`), generates a 6-digit `pickupVerificationCode`, and records an in-app notification.
- `supply-cascade-90m-sla` cascades a timed-out PO after 90 minutes from the primary Arusha dealer (`SUP-TZ-ARU-001`) to the backup Kilimanjaro dealer (`SUP-TZ-MOS-002`) via `Hamisha kwa Muuzaji Mbadala (SLA Dakika 90)`.
- `supply-confirm-otp` confirms depot pickup using the 6-digit OTP and moves the order from `Maagizo Yangu` (`placed`) to `Historia ya Uwasilishaji` (`delivered`).

## How to get to it (user POV)

- Open the `Hifadhi ya Pembejeo` screen at route `/input-supply` from the Features Hub (`app/features.tsx`).
- Tap `Agiza Sampuli` on any verified supplier card to open the order sheet.
- Tap `Thibitisha Agizo` inside the modal to record the order (WhatsApp dispatch is not yet connected — the PO is stored locally with its OTP).
- Tap `Thibitisha Kuchukua Dukani (Weka OTP)` on the active order card and choose `Ndiyo, Nimechukua` in the confirmation dialog.

## Driving it with control-kilimo

Preconditions:

- `control-kilimo doctor` reports `"ok":true`.
- `useKilimoStore.getState().agroId.role` is `'commercial_farmer'` or `'farmer'` (`input_supply` is gated in `lib/access.tsx`).
- `useFarmDataStore.getState().orders` is empty (`[]`).

- **Run full journey.** Execute `.cursor/skills/verify-kilimo-ai/scripts/control-kilimo drive --feature input-supply --run-id verify_supply`. The harness mounts `app/input-supply.tsx`, presses `Agiza Sampuli` on `Mfano Agrovet Arusha`, selects `YARA Mila Power 50kg (NPK Planting)`, and presses `Thibitisha Agizo`.
- **Inspect dispatched PO state.** Read `.cursor/skills/verify-kilimo-ai/artifacts/input-supply/01-po-dispatched.state.json`. Confirm `order.poNumber` matches `^PO-TZ-2026-\d{4}$`, `order.pickupVerificationCode` matches `^\d{6}$`, `order.status` is `"placed"`, and `notifications[0].title` is `"Agizo Limehifadhiwa"`.
- **Inspect dispatched UI snapshot.** Read `.cursor/skills/verify-kilimo-ai/artifacts/input-supply/01-po-dispatched.ui.txt`. Confirm the screen renders `NAMBA YA SIRI YA KUCHUKULIA DUKANI (OTP)`, the `PO RECORDED` badge, and the 6-digit OTP code.
- **Confirm OTP depot collection.** The harness presses `Thibitisha Kuchukua Dukani (Weka OTP)` and confirms `Ndiyo, Nimechukua` in the alert dialog.
- **Inspect delivered proof.** Read `.cursor/skills/verify-kilimo-ai/artifacts/input-supply/02-po-delivered.state.json` and `02-po-delivered.ui.txt`. Confirm `order.status` is `"delivered"` and the UI displays `Historia ya Uwasilishaji` and `Imefika`.

## Gotchas

- `DEMO_AGRO_ID` or any profile with `role: 'smallholder'` renders the RBAC fallback (`Haipatikani — Input supply haipatikani kwa jukumu lako`) because `MATRIX.smallholder.input_supply` is `'none'` in `lib/access.tsx`. Always seed `role: 'commercial_farmer'` or `'farmer'`.
- Confirming delivery triggers `Alert.alert('Thibitisha Kuchukua Mzigo Dukani', ...)`; the `onAdvance(order.id, 'delivered')` callback only fires when the `Ndiyo, Nimechukua` alert button handler is invoked.
- Seed suppliers (`s1` through `s9` in `useFarmDataStore`) fall back to the default verified Tanzanian catalogue (`CAT-TZ-YARA-01`, `CAT-TZ-SEED-01`, `CAT-TZ-PEST-01`) when `orchestrator.getCatalogue(supplier.id)` is queried with a store supplier ID.
