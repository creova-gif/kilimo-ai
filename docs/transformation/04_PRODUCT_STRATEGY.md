# 04. PRODUCT STRATEGY & COMMERCIAL BEACHHEAD SPECIFICATION
**Version:** 1.0  
**Classification Standard:** VERIFIED / DOCUMENTED / HYPOTHESIS / BLOCKED  
**Date:** 2026-11-07  
**Context:** Wedge Evaluation, Buyer Alignment, Unit Economics, and Pilot North-Star  

---

## 1. The Three Commercial Wedges Compared

To scale Kilimo AI across Tanzania, Kenya, and Sub-Saharan Africa without bleeding capital on unmonetizable features, we evaluated three distinct strategic wedges:

| Strategic Wedge | Wedge Mechanics | Economic Buyer | Daily Operator | Monetization Feasibility | Pilot Blockers | Recommendation |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Wedge A: Exporter / Co-op Scale Intake & Tare Audits** | 8-second fast tare intake, digital scale lock, EUDR deforestation-free lot proof, M-Pesa B2C batch disbursement | Cooperative Society / Exporter Managing Director | Factory Intake Weighing Clerk | **HIGH (B2B SaaS / Consignment fee per kg)** | Scale calibration certification, clerk training | **PRIMARY COMMERCIAL BEACHHEAD (LEAD)** |
| **Wedge B: Smallholder Direct Advisory & Disease Vision** | Swahili-first voice & camera plant doctor, crop calendar, localized weather, Soko marketplace | Smallholder Farmer / Agronomy NGO | Smallholder Farmer / Family labor | **LOW (Farmers refuse upfront software fees)** | Digital literacy, smartphone penetration, willingness to pay | **COMPLEMENTARY ADOPTION LAYER (FREE)** |
| **Wedge C: IoT Farm Monitoring & Sensor Hardware** | LoRaWAN / 4G soil probes, automated drip valves, real-time NPK & moisture telemetry | Large Commercial Estate / Irrigation Project | Estate Farm Agronomist | **MEDIUM (Hardware upfront CapEx friction)** | Hardware import tariffs, field maintenance, battery theft | **FUTURE COMMERCIAL ADD-ON** |

---

## 2. Reconciling Farmer-First Advisory vs Exporter-Led ERP

Historical startup failure in African AgTech (e.g. WeFarm, Twiga's early models) stem from trying to charge smallholder farmers directly for software subscriptions. Smallholders live in cash-constrained, seasonal cash-flow environments where software is perceived as an intangible cost.

### The Two-Layer Operating System Resolution:
1. **The Physical Operational Control Layer (Kilimo Enterprise OS):**
   - Funded by the **economic buyer** (cooperatives and exporters who lose 4% to 8% of revenue annually through clerk tare inflation and face $\$3B+$ export bans under European Union Deforestation Regulation EU 2023/1115).
   - Charged via a B2B SaaS monthly base fee ($\$150 - \$450/\text{wet mill}$) plus a $\$0.005/\text{kg}$ digital traceability fee.
2. **The Field-Edge Participation Layer (Kilimo Grower):**
   - Distributed **free of charge** to smallholder farmers.
   - Generates verified Agro-ID identity, tamper-evident digital receipts via instant SMS, and AI crop disease diagnosis.
   - Funded through produce deductions at final payout or sponsored by SACCO input lenders seeking low default rates.

---

## 3. Product Value Proposition & Customer Journey

### 3.1 Jobs-To-Be-Done (JTBD)
- **Cooperative Board / Treasurer:** *"When harvest intake begins, I want verifiable digital scale weights and tare deductions so that tare fraud is eliminated and my society does not face unbacked advance payout deficits."*
- **Exporter Sourcing Director:** *"When shipping coffee to the EU, I want geolocation polygons and satellite deforestation certificates so that my containers clear customs under EUDR Regulation 2023/1115 without detention."*
- **Smallholder Farmer:** *"When I deliver my cherry, I want an instant Swahili SMS receipt showing my gross weight, container tare, net weight, and advance cash so that the clerk cannot cheat me."*

### 3.2 Service Blueprint

```
+-----------------------------------------------------------------------------------------+
|                                SERVICE BLUEPRINT PIPELINE                               |
+-----------------------------------------------------------------------------------------+
|                                                                                         |
|  [ PHYSICAL INTAKE AT FACTORY GATE ]                                                    |
|  1. Farmer arrives at wet mill with cherry in sisal bags or crates.                     |
|  2. Clerk scans farmer's Agro-ID QR badge (or fast-adds phone number).                  |
|  3. Clerk taps 1-tap Container Preset: [Gunny Bag 1.5kg].                               |
|  4. Scale gross weight entered: 52.8 kg -> Instant Net: 51.3 kg.                        |
|  5. SHA-256 tamper-evident receipt minted (<8 seconds total).                           |
|                                                                                         |
|                                     │                                                   |
|                                     ▼                                                   |
|  [ INSTANT NOTIFICATION & OUTBOX SYNC ]                                                 |
|  6. Instant Swahili SMS sent to farmer's phone: "Kilimo Risiti #C7A8: kg 51.3..."       |
|  7. Record committed to local durable SQLite queue; synced to cloud on network ping.    |
|                                                                                         |
|                                     │                                                   |
|                                     ▼                                                   |
|  [ TREASURY RECONCILIATION & DISBURSEMENT ]                                             |
|  8. Cooperative Treasurer reviews daily shift advance liability (KES/TZS).              |
|  9. Treasurer clicks "1-Click M-Pesa B2C Payout" with idempotency protection.           |
|  10. Smallholders receive instant mobile money credits on their phones.                 |
|                                                                                         |
|                                     │                                                   |
|                                     ▼                                                   |
|  [ EXPORT LOT ASSEMBLY & EUDR CLEARANCE ]                                               |
|  11. Wet mill pulps, ferments, and sun-dries parchment coffee.                          |
|  12. Lots assembled into 60kg bags (Screens 17/18 AA, Screen 16 AB).                    |
|  13. Exporter downloads signed EUDR Due Diligence Statement (JSON/XML) for EU TRACES.   |
|                                                                                         |
+-----------------------------------------------------------------------------------------+
```

---

## 4. North-Star Commercial Metrics & Pilot Gates

### 4.1 Unit Economics Hypotheses
- **Average Wet Mill Throughput:** $250,000\text{ kg cherry / season}$ ($\sim 45\text{ Metric Tons dry parchment}$).
- **Historical Tare Leakage Rate:** $3.5\% - 5.0\%$ of gross intake ($\sim \$8,000 - \$14,000\text{ loss per mill}$).
- **Kilimo Enterprise Pricing:**
  - Base software fee: $\$250 / \text{station / season}$.
  - Traceability surcharge: $\$0.005 / \text{kg net cherry}$.
  - Total Kilimo revenue per mill: $\$1,500 / \text{season}$.
  - Net client savings: $\$6,500 - \$12,500\text{ net margin increase for cooperative}$.

### 4.2 Pilot Gate Criteria (Othaya & Kilimanjaro Trials)
- **Gate 1 (Throughput):** $\ge 90\%$ of deliveries processed in $<10\text{ seconds}$ per farmer.
- **Gate 2 (Offline Resilience):** Zero lost transactions during $\ge 48\text{ hours}$ of simulated cellular outage.
- **Gate 3 (Reconciliation Accuracy):** Zero discrepancies between physical scale tare sum and digital ledger payout instructions.
- **Gate 4 (EUDR Compliance):** $100\%$ contributing smallholders mapped to verified deforestation-free GPS polygons.
