# Parametric Crop Insurance & CHIRPS Trigger

Insurance Hub lets a farmer assess plot climate risk via CHIRPS rainfall and Sentinel-2 NDVI, enroll in partner coverage (`Jubilee Insurance`, `NIC Insurance`, `Reliance Insurance`, `Britam`, `ACRE Africa`), activate the policy with M-Pesa, and trigger automated PawaPay payout settlement when satellite rainfall falls below the 50mm drought threshold.

## Sub-features

- `insurance-risk-card` computes and displays plot risk score and `<50mm` CHIRPS rainfall trigger threshold from `ParametricInsuranceGateway`.
- `insurance-enroll-wizard` opens the 3-step prefilled Agro ID enrollment modal, calculates the 30% cooperative subsidy, and activates the statutory policy (`status: 'active'`).
- `insurance-satellite-trigger` runs a DEMO evaluation (`34.2mm < 50mm` sample reading — no live CHIRPS feed), files a claim for review WITHOUT a payout reference, and updates the policy to `status: 'claimed'`. No money is dispatched.

## How to get to it (user POV)

- Open the `Bima ya Kilimo` screen at route `/insurance` from the Features Hub (`app/features.tsx`).
- Tap `Omba Bima · Apply Now` on an available policy card under `Chagua Sera · Available Coverage`.
- Tap `Continue` on Step 1 (Personal & Agro ID) and Step 2 (Farm Details), then tap `Wasilisha Ombi` (`Submit Application`) on Step 3 (premium payment is not yet connected).
- Under `Sera Zangu · My Policies`, tap `Kagua Satelaiti (CHIRPS Trigger)` on the active policy card.

## Driving it with control-kilimo

Preconditions:

- `control-kilimo doctor` reports `"ok":true`.
- `useKilimoStore.getState().agroId` is populated with a verified farmer profile.
- All policies in `useFarmDataStore.getState().insurance` start in `'browse'` status.

- **Run full journey.** Execute `.cursor/skills/verify-kilimo-ai/scripts/control-kilimo drive --feature parametric-insurance --run-id verify_insurance`. The harness mounts `app/insurance.tsx`, taps `Omba Bima · Apply Now`, advances through Steps 1–3, and submits payment.
- **Inspect active policy proof.** Read `.cursor/skills/verify-kilimo-ai/artifacts/parametric-insurance/01-policy-enrolled.state.json`. Confirm `policy.status` is `"active"`, `policy.statutoryPolicyNumber` is populated, and `policy.triggerThresholdMm` is `50`.
- **Trigger CHIRPS satellite evaluation.** The harness taps `Kagua Satelaiti (CHIRPS Trigger)` on the active policy card.
- **Inspect settled payout proof.** Read `.cursor/skills/verify-kilimo-ai/artifacts/parametric-insurance/02-satellite-payout.state.json` and `02-satellite-payout.ui.txt`. Confirm `policy.status` is `"claimed"`, `policy.payoutTxId` is undefined, and the UI does NOT render any PawaPay disbursement reference.

## Gotchas

- `handleEnrollSubmit` and `handleInspectSatelliteTrigger` are asynchronous (`await gateway.requestPartnerPolicy(...)` and `await gateway.evaluateSatelliteTrigger(...)`). Always `waitFor` the store transition before asserting or snapshotting.
- Roles `agribusiness` and `coop_leader` have `insurance: 'none'` in `lib/access.tsx` and will see the `Haipatikani` empty state instead of the Insurance Hub.
