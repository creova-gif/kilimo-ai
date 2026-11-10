# 06. SYSTEM ARCHITECTURE & DATA FLOW SPECIFICATION
**Version:** 1.0  
**Classification Standard:** VERIFIED / DOCUMENTED / HYPOTHESIS / BLOCKED  
**Date:** 2026-10-28  
**Context:** Kilimo AI B2B2C Agricultural Operating System  

---

## 1. Executive Architecture Summary

Kilimo AI operates as a **two-layer distributed agricultural operating system**:
1. **Physical Operational Control Layer (Kilimo Enterprise OS):** Deployed at cooperative societies, wet mills, and export aggregation hubs. Executes real-time tare-deducted weighing, barcode badge scanning, lot assembly, and instant M-Pesa mobile payouts.
2. **Field-Edge Participation Layer (Kilimo Grower):** Deployed on farmer smartphones or accessible via USSD/SMS fallback. Houses the farmer's decentralized **Creova Agro-ID**, verified delivery receipts, crop disease vision diagnostics, and formal bank credit passport.

```
+-----------------------------------------------------------------------------------+
|                           KILIMO AI TWO-LAYER ARCHITECTURE                        |
+-----------------------------------------------------------------------------------+
|                                                                                   |
|  [ LAYER 1: FIELD-EDGE PARTICIPATION LAYER ]                                     |
|  - Smallholder Farmers & Extension Officers (React Native / Expo Mobile)          |
|  - Agro-ID QR Identity Passports (HMAC-SHA256 verified)                           |
|  - Swahili Voice & Vision Disease Cures (On-device + Offline RAG)                |
|  - Direct Soko Marketplace & Produce Offerings                                    |
|                                                                                   |
|                                     ▲                                             |
|                                     │ (SMS Receipts / QR Sync / Offline P2P)     |
|                                     ▼                                             |
|                                                                                   |
|  [ LAYER 2: PHYSICAL OPERATIONAL CONTROL LAYER ]                                  |
|  - Cooperative Wet Mills, Intake Clerks & Export Aggregators                      |
|  - 8-Second Fast-Intake (Container Tare Presets & Digital Scale Sync)             |
|  - Offline-First Durable SQLite Transactional Outbox                              |
|  - 1-Click M-Pesa B2C Advance Payout Execution                                    |
|  - EUDR Geolocation Polygon Polygon Assembly & Exporter Traceability Lots         |
|                                                                                   |
+-----------------------------------------------------------------------------------+
```

---

## 2. C4 Architecture Models

### 2.1 C4 Level 1: System Context Diagram

```mermaid
flowchart TD
    Farmer["Smallholder Farmer<br/>(Kilimo Grower Mobile / SMS)"]
    Clerk["Intake Clerk / Treasurer<br/>(Kilimo Enterprise Mobile)"]
    Buyer["International Exporter / Buyer<br/>(Kilimo Sourced Lots Web / API)"]
    Bank["Commercial Lender / SACCOS<br/>(Credit Passport API)"]

    Kilimo["KILIMO AI PLATFORM<br/>(Offline-First Mobile + Supabase Edge)"]

    SmsGateway["Cellular SMS Gateway<br/>(Africa's Talking / Twilio)"]
    PaymentGateway["M-Pesa / Mobile Money B2C<br/>(Vodacom Daraja / Flutterwave)"]
    Satellite["ESA Sentinel-2 Earth Observation<br/>(NDVI & Deforestation Verification)"]

    Farmer -->|"Presents Agro-ID / Scans Crops"| Kilimo
    Clerk -->|"Records Deliveries / Triggers Payouts"| Kilimo
    Kilimo -->|"Sends Instant Swahili Delivery SMS"| SmsGateway --> Farmer
    Kilimo -->|"Disburses Harvest Advances"| PaymentGateway --> Farmer
    Buyer -->|"Inspects EUDR Polygon Lots & Outturn"| Kilimo
    Bank -->|"Queries Underwriting Credit Passports"| Kilimo
    Kilimo -->|"Verifies Farm Canopy Cover"| Satellite
```

### 2.2 C4 Level 2: Container Diagram

```mermaid
flowchart TD
    subgraph MobileDevice["Clerk / Farmer Mobile Device (React Native / Expo)"]
        UI["React Native UI Screens<br/>(Figma / CREOVA Design Tokens)"]
        Zustand["Zustand State Stores<br/>(useEnterpriseStore, useSokoStore, useFarmDataStore)"]
        Outbox["Transactional Outbox Queue<br/>(AsyncStorage / SQLite Local DB)"]
        Crypto["Crypto Receipt Hasher<br/>(HMAC-SHA256 Verification)"]

        UI --> Zustand
        Zustand --> Outbox
        Zustand --> Crypto
    end

    subgraph Cloud["Cloud Infrastructure (Supabase / Edge Functions)"]
        API["PostgREST & Edge Functions<br/>(TypeScript / Deno Edge Workers)"]
        Postgres[("PostgreSQL 15 + PostGIS<br/>(Tenant RLS, Polygon Spatial Index)")]
        Storage["Encrypted Object Storage<br/>(Crop Images, Lot Waybills)"]
        Auth["Supabase Auth & RBAC<br/>(Clerk, Manager, Auditor, Farmer)"]

        API --> Postgres
        API --> Storage
        API --> Auth
    end

    Outbox -->|"Encrypted Batch Sync (HTTPS / Exponential Backoff)"| API
    UI -->|"Real-time Subscriptions"| API
```

---

## 3. Entity-Relationship Model (Core Agricultural ERP)

```mermaid
erDiagram
    ORGANIZATION ||--o{ FARMER : registers
    ORGANIZATION ||--o{ COLLECTION_CENTER : operates
    ORGANIZATION ||--o{ EXPORT_LOT : aggregates
    FARMER ||--o{ FARM_PLOT : owns
    FARM_PLOT ||--o{ HARVEST_DELIVERY : originates
    COLLECTION_CENTER ||--o{ HARVEST_DELIVERY : receives
    HARVEST_DELIVERY }o--|| EXPORT_LOT : bundled_into
    HARVEST_DELIVERY ||--o{ PAYOUT_TRANSACTION : triggers
    FARMER ||--o{ CREDIT_PASSPORT : accumulates

    ORGANIZATION {
        string id PK
        string name
        string reg_number
        string country_code
        timestamp created_at
    }

    FARMER {
        string id PK
        string org_id FK
        string national_id_hash
        string full_name
        string phone_number
        string agro_id_code
        string primary_crop
        timestamp registered_at
    }

    FARM_PLOT {
        string id PK
        string farmer_id FK
        float size_acres
        polygon gps_polygon
        string eudr_compliance_status
        timestamp surveyed_at
    }

    HARVEST_DELIVERY {
        string id PK
        string org_id FK
        string farmer_id FK
        string plot_id FK
        string collection_center_id FK
        string export_lot_id FK
        float gross_weight_kg
        float tare_weight_kg
        float net_weight_kg
        string container_type
        string quality_grade
        float moisture_percentage
        float unit_price_tzs
        float total_value_tzs
        string receipt_hash
        string sync_status
        timestamp delivered_at
    }

    EXPORT_LOT {
        string id PK
        string org_id FK
        string lot_code
        string destination_country
        float total_net_kg
        string eudr_diligence_statement_id
        string status
        timestamp sealed_at
    }

    PAYOUT_TRANSACTION {
        string id PK
        string delivery_id FK
        string farmer_phone
        float amount_tzs
        string mpesa_conversation_id
        string status
        timestamp executed_at
    }

    CREDIT_PASSPORT {
        string farmer_id PK
        int total_deliveries
        float lifetime_metric_tons
        float avg_moisture_score
        float adherence_rate
        int credit_score_rating
        timestamp last_computed_at
    }
```

---

## 4. End-to-End Data Flow Diagrams (DFDs)

### 4.1 Flow A: Happy Path — 8-Second Fast Intake to M-Pesa Advance

```mermaid
sequenceDiagram
    autonumber
    actor Farmer as Smallholder Farmer
    actor Clerk as Intake Clerk
    participant App as Mobile Fast-Intake (App)
    participant Outbox as Offline Storage (Local)
    participant Server as Kilimo Edge Engine (Cloud)
    participant Telco as M-Pesa / SMS Gateway

    Farmer->>Clerk: Delivers cherry in 1.5kg Gunny Bags
    Clerk->>App: Scans Farmer Agro-ID QR Badge (Camera)
    App->>App: Auto-resolves Farmer: Juma Mndeme (#TZ-KLM-0941)
    Clerk->>App: Taps Container Preset: [Gunny Bag (1.5 kg)]
    Clerk->>App: Enters Digital Scale Gross Weight: [52.8 kg]
    App->>App: Computes Net: 52.8 - 1.5 = 51.3 kg Net Cherry
    App->>App: Computes Advance: 51.3 kg * 1,200 TZS = 61,560 TZS
    App->>App: Signs Receipt HMAC-SHA256 (Tamper-Proof Proof)
    App->>Outbox: Commits Record to Local Durable Store (0ms latency)
    App-->>Clerk: Haptic Vibration + Audio "Chime" + Green Badge
    
    par Async Cloud Sync & SMS Notification
        Outbox->>Server: Syncs Delivery Payload (Background Network Worker)
        Server->>Telco: Dispatches Instant Swahili SMS Receipt
        Telco-->>Farmer: SMS: "Umewasilisha kg 51.3 za kahawa Daraja 1..."
    and Batch Payout Execution
        Clerk->>App: Approves Batch Advance Payout
        App->>Server: Submits Signed Payout Batch
        Server->>Telco: Calls M-Pesa B2C Open API
        Telco-->>Farmer: M-Pesa Notification: Recv 61,560 TZS from Kilimanjaro Co-op
    end
```

### 4.2 Flow B: Nil Path — First Time Farmer (Zero Historical Records)

```mermaid
sequenceDiagram
    autonumber
    actor Farmer as Unregistered Farmer
    actor Clerk as Intake Clerk
    participant App as Fast-Intake UI

    Farmer->>Clerk: Arrives at wet mill with first harvest
    Clerk->>App: Taps "Fast Add Farmer" (Offline-Ready)
    Clerk->>App: Inputs Full Name: "Amina Bakari", Phone: "0755123456", Village: "Machame"
    App->>App: Generates Local Agro-ID: `TZ-MCH-9812` + Client UUID
    App->>App: Generates On-Device Agro-ID QR Code for Farmer
    App->>App: Binds Delivery immediately to new Agro-ID
    Note over App: Zero blocking network calls. Full offline enrollment.
```

### 4.3 Flow C: Empty State — Off-Season / Zero Intake Day

```mermaid
sequenceDiagram
    autonumber
    actor Clerk as Intake Clerk
    participant App as Dashboard / Intake View

    Clerk->>App: Opens Kilimo Enterprise Dashboard
    App->>App: Queries active shift records in Local Outbox
    Note over App: Zero records found for Current Date
    App-->>Clerk: Honest Empty State: "Hakuna mzigo uliopokelewa leo."<br/>Shows quick actions: [Anza Kupokea Mzigo] [Kagua Maghala]
```

### 4.4 Flow D: Error & Disconnection Path — Total Offline Recovery & Reconnection

```mermaid
sequenceDiagram
    autonumber
    actor Clerk as Intake Clerk
    participant Outbox as Local Outbox Queue
    participant Sync as Background Sync Worker
    participant Server as Supabase Cloud

    Note over Clerk, Outbox: Cellular Network DOWN (No 3G/Edge signal)
    Clerk->>Outbox: Records 147 Deliveries throughout day
    Outbox->>Outbox: Stores all 147 items with status = `PENDING_SYNC`
    Note over Sync: Periodic ping detects 0 network connectivity (Backoff 30s)
    
    Note over Clerk, Outbox: Evening: Clerk walks to village center with Wi-Fi / 4G
    Sync->>Server: Ping handshake: Connection RESTORED
    Sync->>Server: Sends 147 Records with Client Idempotency Keys
    Server->>Server: De-duplicates any previously received payloads
    Server->>Server: Applies batch transaction & updates EUDR polygons
    Server-->>Sync: HTTP 200 OK: 147 Acknowledged IDs
    Sync->>Outbox: Flushes queue: status = `CONFIRMED_SYNCED`
    Outbox-->>Clerk: Banner changes: "Rekodi zote 147 zimelandishwa kikamilifu!"
```

---

## 5. Offline-First Architecture & Transactional Outbox Specification

### 5.1 Storage Schema
The local outbox utilizes encrypted key-value or local SQLite persistence:
- **`outbox_events`**:
  - `id`: UUIDv4 (client-generated, idempotent)
  - `event_type`: `'DELIVERY_RECORDED' | 'PAYOUT_REQUESTED' | 'FARMER_ENROLLED'`
  - `payload`: JSON-serialized domain model
  - `receipt_signature`: HMAC-SHA256 signature generated using clerk's local session key
  - `status`: `'PENDING_LOCAL' | 'TRANSMITTING' | 'ACKNOWLEDGED' | 'CONFLICT'`
  - `retry_count`: Integer (exponential backoff capped at 24 hours)
  - `created_at`: ISO8601 UTC timestamp
  - `synced_at`: Nullable ISO8601 UTC timestamp

### 5.2 Conflict Resolution Invariant
- **Rule 1 (Strict Monotonic Tare):** Once a scale reading is signed with a container preset, it cannot be overridden by last-write-wins. Any correction requires a signed debit/credit adjustment entry linked to the original `delivery_id`.
- **Rule 2 (Clock Skew Mitigation):** Deliveries store both `device_timestamp` and `server_received_timestamp`. Discrepancies greater than 2 hours flag the record for manager audit review but do not block intake processing.

---

## 6. Architecture Verification Status

| Component | Status | Verification Reference |
| :--- | :--- | :--- |
| **Local Store Persistence** | VERIFIED | `store/useEnterpriseStore.ts` & `__tests__/enterpriseErp.test.ts` |
| **Container Tare Math** | VERIFIED | `app/enterprise/intake.tsx` & `store/useEnterpriseStore.ts` |
| **Soko Marketplace State** | VERIFIED | `store/useSokoStore.ts` & `__tests__/sokoStore.test.ts` |
| **Credit Scoring Pipeline** | VERIFIED | `lib/credit/passport.ts` & `__tests__/credit.score.test.ts` |
| **EUDR Geolocation Assembly** | VERIFIED | `app/enterprise/lots.tsx` & `store/useEnterpriseStore.ts` |
| **M-Pesa B2C Live Gateway** | HYPOTHESIS | Production API credentials required for Daraja live testing |
| **Cellular SMS Gateway** | DOCUMENTED | Africa's Talking API client in `lib/sms/index.ts` |
