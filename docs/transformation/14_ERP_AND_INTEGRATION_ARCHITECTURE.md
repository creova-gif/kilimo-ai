# 14. AGRICULTURAL ERP & INTEGRATION ARCHITECTURE
**Version:** 1.0  
**Classification Standard:** VERIFIED / DOCUMENTED / HYPOTHESIS / BLOCKED  
**Date:** 2026-10-28  
**Context:** Wet Mill Processing, Tare Accounting, EUDR Sourced Lots, & M-Pesa B2C  

---

## 1. Agricultural Factory Intake & Tare Accounting Mechanics

### 1.1 The Physical Intake Problem
In traditional wet mills and coffee/tea collection points across Tanzania and East Africa, scale manipulation and arbitrary tare deductions represent the primary leakage point for smallholders. Corrupt clerks frequently:
- Add arbitrary tare (e.g. deducting 4.0 kg for a 1.2 kg sisal sack).
- Round weights down to the nearest 5 kg.
- Fail to provide physical or digital receipts at delivery time.

### 1.2 Kilimo AI Mathematical Specification

$$\text{Net Weight} = \text{Gross Weight} - \text{Container Tare Weight}$$

Where:
- $\text{Gross Weight} \ge \text{Container Tare Weight} > 0$
- **Tare Presets Table:**
  - `Gunny Bag (Sisal / Jute)`: $1.50 \text{ kg} \pm 0.05 \text{ kg}$
  - `Plastic Crate (Standard 40L)`: $2.00 \text{ kg} \pm 0.05 \text{ kg}$
  - `Plastic Bucket (20L)`: $0.50 \text{ kg} \pm 0.02 \text{ kg}$
  - `Custom / Multi-Bag Tare`: Explicitly calculated as $N \times \text{Unit Tare}$.

### 1.3 Outturn & Moisture Conversion Ratios
For wet-processed Arabica coffee (wet mill / pulpery operations):

$$\text{Estimated Parchment Yield} = \text{Net Cherry Weight} \times \text{Outturn Ratio}$$

Where standard green cherry-to-parchment outturn is typically **$1 : 5$ to $1 : 6$** (approximately $16\% - 20\%$ dry weight at standard $11.5\% - 12.0\%$ moisture content).
Kilimo AI tracks moisture at intake to penalize floaters/unripe cherries and reward ripe red cherry delivery:

| Quality Grade | Cherry Condition | Moisture Range | Deduction / Premium |
| :--- | :--- | :--- | :--- |
| **Grade A1 (Red Ripe)** | 100% ripe red cherries, zero floaters | $60\% - 65\%$ (wet cherry) | $+10\%$ Premium per kg |
| **Grade B (Mixed/Under-ripe)** | $10\% - 20\%$ green or over-ripe cherries | $60\% - 65\%$ | Base agreed co-op advance |
| **Grade C (Mbuni / Floaters)** | Dried on tree, stripped, or diseased | Variable | Diverted to commercial processing |

---

## 2. Automated M-Pesa B2C Batch Payout Architecture

### 2.1 Payout State Machine

```mermaid
stateDiagram-v2
    [*] --> DRAFT : Deliveries recorded at intake
    DRAFT --> CALCULATED : Manager compiles daily shift batch
    CALCULATED --> APPROVED : Treasurer performs 2-step verification
    APPROVED --> PROCESSING : M-Pesa B2C API invoked with Idempotency Key
    PROCESSING --> COMPLETED : Telco confirms disbursement (E.164 match)
    PROCESSING --> PARTIAL_FAILURE : Network timeout / Phone inactive
    PARTIAL_FAILURE --> RETRY_QUEUE : Safe exponential retry
    COMPLETED --> RECONCILED : SACCOS ledger debited & receipt issued
    RECONCILED --> [*]
```

### 2.2 Security & Idempotency Guarantees
- **Idempotency Key Formulation:**
  `hash("MPESA_B2C" + org_id + batch_id + delivery_ids.sort().join(","))`
  Guarantees that network retransmissions, duplicate taps, or clerk app restarts **never** execute double disbursements.
- **Two-Step Human Authorization:**
  In alignment with cooperative governance bylaws, payouts exceeding 500,000 TZS require:
  1. Intake Clerk submission.
  2. Society Treasurer or Manager PIN authorization.

---

## 3. Exporter Sourced Lot Assembly State Machine

For high-value specialty crops (Arabica coffee, organic cocoa, macadamia, cashew), buyers demand mill-to-shipment traceability.

```
+---------------------------------------------------------------------------------------+
|                       KILIMO EXPORT SOURCED LOT ASSEMBLY                              |
+---------------------------------------------------------------------------------------+
|                                                                                       |
|  [ STAGE 1: INTAKE & TARE LOCK ]                                                      |
|  - 100+ Smallholder deliveries received at Wet Mill Collection Point.                 |
|  - Gross, container tare, and net weights locked and HMAC-signed.                     |
|                                                                                       |
|                                     │                                                 |
|                                     ▼                                                 |
|  [ STAGE 2: PROCESSING & FERMENTATION ]                                               |
|  - Depulping -> 36-hour water fermentation -> Washing -> Sun-drying on raised beds.  |
|  - Lot Batch Code assigned: e.g. `LOT-2026-KBO-001`.                                 |
|                                                                                       |
|                                     │                                                 |
|                                     ▼                                                 |
|  [ STAGE 3: DRY MILLING & BAGGING ]                                                   |
|  - Parchment hulled, sized, and sorted (Screens 17/18 AA, Screen 16 AB, PB).          |
|  - Packaged into 60kg GrainPro-lined bags with unique serialized QR barcoding.        |
|                                                                                       |
|                                     │                                                 |
|                                     ▼                                                 |
|  [ STAGE 4: EUDR COMPLIANCE STATEMENT GENERATION ]                                    |
|  - System aggregates all GPS farm polygons of contributing smallholders.             |
|  - Verifies zero deforestation against 2020 baseline satellite benchmarks.           |
|  - Exports signed EU Deforestation Regulation (EUDR) Reference XML / JSON.           |
|                                                                                       |
|                                     │                                                 |
|                                     ▼                                                 |
|  [ STAGE 5: CONTAINER LOADING & CUSTOMS CLEARANCE ]                                   |
|  - 320 bags (19.2 Metric Tons) loaded into 20ft shipping container at Dar es Salaam.   |
|  - Container Seal Number & Bill of Lading bound to Digital Lot Certificate.           |
|                                                                                       |
+---------------------------------------------------------------------------------------+
```

---

## 4. European Union Deforestation Regulation (EUDR) Protocol

### 4.1 Legal Obligation
Under EU Regulation 2023/1115 (EUDR), coffee, cocoa, soy, palm oil, cattle, timber, and rubber exported into the European Union must prove:
1. They were produced on land that has not been subject to deforestation after **December 31, 2020**.
2. They were harvested in accordance with the relevant legislation of the country of production.
3. They are covered by a **Due Diligence Statement (DDS)** containing exact geolocation coordinates.

### 4.2 Spatial Data Constraints
- **Plots $< 4 \text{ Hectares}$:** Single GPS point (Latitude, Longitude to $\ge 6$ decimal places).
- **Plots $\ge 4 \text{ Hectares}$:** Continuous closed polygon of coordinates defining the farm perimeter.
- **Kilimo Implementation (`store/useEnterpriseStore.ts` & `app/enterprise/lots.tsx`):**
  Kilimo automatically calculates total contributing smallholders, centroid coordinates, bounding box polygons, and checks against forest canopy loss indices before generating the exporter clearance manifest.

---

## 5. Enterprise Implementation Verification

| Integration Component | Codebase Implementation Path | Status |
| :--- | :--- | :--- |
| **Fast-Intake Tare Presets** | `app/enterprise/intake.tsx` / `app/enterprise/fast-intake.tsx` | VERIFIED |
| **Co-op Reconciliation & Tare Audit** | `app/enterprise/reconciliation.tsx` | VERIFIED |
| **Traceable Sourced Lots & EUDR** | `app/enterprise/lots.tsx` | VERIFIED |
| **Enterprise Zustand Store** | `store/useEnterpriseStore.ts` | VERIFIED |
| **Automated Jest Unit Tests** | `__tests__/enterpriseErp.test.ts` | VERIFIED (100% Pass) |
