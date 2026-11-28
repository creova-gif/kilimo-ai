# Kilimo AI — Tanzania Horticultural Association (TAHA) Decision Brief

**Presentation Date:** Late October 2026  
**Audience:** Tanzania Horticultural Association (TAHA) Leadership & Commercial Growers  
**Core Demonstration:** The Manual-First Irrigation Decision Pilot (`/irrigation-pilot`)  
**Product Truth Status:** Isolated Deterministic Synthetic Proof (Zero Unverified Claims)

---

## 1. Executive Summary & Problem Reality

High-value horticulture in Tanzania (tomatoes, onions, chili, green beans) carries heavy input costs:
- Pumping fuel and grid power represent up to 25–35% of recurrent operating expenditure.
- Inherited irrigation heuristics lead to either over-watering (root rot, nutrient leaching, high power bills) or under-watering (blossom end rot, moisture stress, lower export grading).
- Farm managers currently manage decisions through fragmented WhatsApp messages, voice calls, and generic ChatGPT queries that lack field context, soil data, and execution accountability.

Kilimo AI provides a **persistent, field-specific agricultural decision loop** that turns observations into verified, traceable work orders and measurable cost savings.

---

## 2. Live Demonstration Flow (5-Minute Hard Gate)

The live presentation demonstrates the isolated `/irrigation-pilot` route:

```
[1. Observe Field] ➔ [2. Deterministic Recommendation] ➔ [3. Human Decision / Override] ➔ [4. Tamper-Proof Work Receipt]
```

1. **Step 1: Capture Field Observation**
   - Field: `Demo Field A` (Tomato, vegetative stage).
   - Sensor inputs: Soil moisture status (Dry/Moist/Wet), observable leaf curl/stress, recent local rainfall.
2. **Step 2: Deterministic Policy Evaluation**
   - Evaluates against an immutable, agronomist-approved rule set (not an unpredictable LLM hallucination).
   - Transparent rationale: shows exactly why a volume is recommended or why data collection is required.
3. **Step 3: Farm Manager Decision & Override**
   - The farm manager maintains complete authority: **Accept**, **Override** (with required agronomic reason code), or **Reject**.
   - Assigns task to a named field worker with clear pump duration and volume targets.
4. **Step 4: Durable Event Ledger & Work Receipt**
   - Commits the action into an append-only, checksum-verified local ledger (tolerant of zero-connectivity field conditions).
   - Generates a bilingual (Swahili/English) printable/shareable execution receipt.

---

## 3. Product Truth & Anti-Fabrication Commitment

In accordance with Kilimo AI's strict product-truth standard:
- **No fake IoT claims:** We do not claim live in-ground sensors before hardware is procured, calibrated, and proven. The initial pilot is **manual-first**.
- **No black-box AI:** Decisions rely on deterministic, agronomist-verified agronomy tables. AI is used solely for natural-language translation and explanation.
- **Offline Reliability:** Verified with durable transactional local SQLite storage and atomic replay.

---

## 4. The TAHA Pilot Proposal (90-Day Validation)

| Phase | Duration | Scope | Deliverables |
| :--- | :--- | :--- | :--- |
| **Phase 1: Baseline** | Weeks 1–2 | 5–10 TAHA member farms | Measure baseline water, power, labor, and crop yield metrics under current heuristics. |
| **Phase 2: Manual Loop** | Weeks 3–8 | Single block per farm | Run daily manual-first irrigation decisions with assigned farm workers. |
| **Phase 3: Economic Audit** | Weeks 9–12 | Comparison & Review | Measure water/fuel savings (target: 15–25% reduction) and grading improvements. |

---

## 5. Requested Decision

**Requested Action from TAHA Leadership:**
1. **Pilot Approval:** Authorize a formal 10-farm commercial horticulture pilot.
2. **Liaison Agronomist:** Appoint a TAHA technical agronomist to review and sign the regional crop water-requirement decision policy.
3. **Timeline:** Formal kickoff by November 15, 2026.
