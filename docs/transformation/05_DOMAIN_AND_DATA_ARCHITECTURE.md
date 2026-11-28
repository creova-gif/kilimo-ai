# 05. AGRICULTURAL DOMAIN & DATA ARCHITECTURE
**Version:** 1.0  
**Classification Standard:** VERIFIED / DOCUMENTED / HYPOTHESIS / BLOCKED  
**Date:** 2026-11-07  
**Context:** Canonical Agricultural Entities, Invariants, Lineage, and RLS Governance  

---

## 1. Domain Entities & Relationship Matrix

Kilimo AI defines 22 authoritative agricultural domain entities structured across **Operational**, **Agronomic**, **Traceability**, and **Financial** boundaries:

```mermaid
erDiagram
    ORGANIZATION ||--o{ COLLECTION_CENTER : operates
    ORGANIZATION ||--o{ FARMER : registers
    ORGANIZATION ||--o{ SOURCED_LOT : aggregates
    FARMER ||--o{ FARM_PLOT : owns
    FARM_PLOT ||--o{ FIELD_SEASON : cultivates
    FIELD_SEASON ||--o{ PLANTING_EVENT : initiates
    FIELD_SEASON ||--o{ SENSOR_DEVICE : monitored_by
    FIELD_SEASON ||--o{ OBSERVATION : logs
    FIELD_SEASON ||--o{ HARVEST_DELIVERY : yields
    COLLECTION_CENTER ||--o{ HARVEST_DELIVERY : receives
    HARVEST_DELIVERY }o--|| SOURCED_LOT : assembled_into
    HARVEST_DELIVERY ||--o{ PAYMENT_INSTRUCTION : generates
    PAYMENT_INSTRUCTION ||--|| PAYMENT_RECONCILIATION : settles
    FARMER ||--o{ CREDIT_PASSPORT : builds
    ORGANIZATION ||--o{ AUDIT_EVENT : records
```

---

## 2. Entity Dictionary & Invariants

### 2.1 Core Entities

| Entity | Description | Primary Key & Identifiers | Key Invariant / Business Rule |
| :--- | :--- | :--- | :--- |
| **`Organization`** | Cooperative society, commercial estate, or export firm | `id: UUIDv4`, `code: string` | Root tenant boundary for Row-Level Security (RLS). |
| **`CollectionCenter`** | Physical wet mill, buying center, or pulpery station | `id: UUIDv4`, `parent_org_id: UUIDv4` | Must possess calibrated scale and geo-coordinates. |
| **`Farmer`** | Agricultural producer / member | `id: UUIDv4`, `agro_id: string` | Agro-ID identity distinct from national ID; HMAC verifiable. |
| **`FarmPlot`** | Land parcel perimeter | `id: UUIDv4`, `gps_polygon: Polygon` | Coordinate precision $\ge 6$ decimal places (WGS 84). |
| **`FieldSeason`** | Crop growing period (e.g. Main Crop 2026) | `id: UUIDv4`, `plot_id: UUIDv4` | Closed date interval; bounds agronomic events. |
| **`HarvestDelivery`** | Physical delivery ticket at scale | `id: UUIDv4`, `receipt_checksum: string` | $\text{Net} = \text{Gross} - \text{Tare} > 0$. Strictly monotonic. |
| **`SourcedLot`** | Aggregated export parcel (60kg bags) | `id: UUIDv4`, `lot_number: string` | Deforestation baseline post-Dec 31, 2020 verified. |
| **`PaymentInstruction`**| Batch payout record for M-Pesa B2C | `id: UUIDv4`, `idempotency_hash: string` | Must prevent double-execution via conversation IDs. |
| **`CreditPassport`** | Transparent smallholder credit scorecard | `id: UUIDv4`, `farmer_id: UUIDv4` | 300–850 range based on verified delivery history. |
| **`AuditEvent`** | Immutable append-only operational log | `id: UUIDv4`, `timestamp: ISO8601` | Tamper-evident; zero delete/update permissions. |

---

## 3. Physical Measurement Standards & Units

All physical records strictly adhere to the International System of Units (SI) with East African trade standards:

- **Mass:** Kilograms ($\text{kg}$) to 2 decimal places ($0.01\text{ kg}$ resolution). Standard export packaging: $60.00\text{ kg}$ net GrainPro/Jute bags.
- **Moisture Content:** Percentage ($\%$) moisture wet basis, target $10.5\% - 11.5\%$ for export green coffee.
- **Land Area:** Metric hectares ($\text{ha}$) and traditional acres ($1\text{ ha} = 2.47105\text{ acres}$).
- **Currency:** ISO 4217 Currency Codes (`KES` Kenya Shilling, `TZS` Tanzania Shilling, `USD` US Dollar for export contracts).
- **Time Representation:** ISO 8601 Extended Format (`YYYY-MM-DDTHH:mm:ss.sssZ`) UTC with device local time offset recorded.

---

## 4. Multi-Tenant Data Isolation & RLS Security

### 4.1 Row-Level Security (RLS) Policy Formulation
Supabase PostgreSQL tables enforce strict tenant boundaries via `organization_id`:

```sql
-- Security Policy: Cooperative Data Isolation
CREATE POLICY tenant_isolation_produce_deliveries ON produce_deliveries
  FOR ALL
  USING (
    organization_id IN (
      SELECT organization_id FROM user_memberships
      WHERE user_id = auth.uid()
    )
  );

-- Security Policy: Exporter Read Access to Sourced Lots
CREATE POLICY exporter_lot_visibility ON export_sourced_lots
  FOR SELECT
  USING (
    exporter_org_id IN (
      SELECT organization_id FROM user_memberships
      WHERE user_id = auth.uid()
    )
  );
```

### 4.2 Data Lineage & Cryptographic Origin Proofs
Every `HarvestDelivery` computes an HMAC-SHA256 signature combining:
`deliveryId + memberNumber + netWeightKg + timestampISO + organizationSecret`
When batches are assembled into a `SourcedLot`, the consignment checksum is the Merkle root of all contributing delivery receipts. If a clerk alters a delivery ticket post-intake, the export lot origin checksum immediately breaks during customs audit.
