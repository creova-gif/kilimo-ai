# Kilimo AI — Dual-Product Repository Architecture

This document establishes the official product separation for the Kilimo AI project. Although housed within the same monorepo codebase, the project encompasses **two distinct products** with independent user personas, regulatory surfaces, operational environments, and git branch targets.

---

## Product Comparison Matrix

| Attribute | Product 1: Kilimo Farmer | Product 2: Kilimo Enterprise ERP |
| :--- | :--- | :--- |
| **Public Branding** | **Kilimo AI Mkulima** (*Farmer Mobile*) | **Kilimo Ushirika** (*Enterprise Co-op ERP*) |
| **Target Git Branch** | [`product/farmer-mobile`](file:///Users/justinmafie/kilimo-ai-v1) (tracks `origin/main`) | [`product/enterprise-erp`](file:///Users/justinmafie/kilimo-ai-v1) |
| **Primary User Persona** | Smallholder Farmers (Coffee, Maize, Cassava) | Wet Mill Clerks, Co-op Treasurers, Exporters, SACCO Officers |
| **Primary Form Factor** | Low-end Android Mobile ($< \$100$, 2GB RAM, Android Go) | Field Tablet/Mobile + Enterprise Web Portal |
| **Offline Strategy** | On-device agronomy rules, cached weather, local queue | Offline SQLite outbox, SHA-256 audit chaining, 2G edge compression |
| **Financial Nature** | Personal harvest income tracker & Agro-ID credit passport | Non-custodial M-Pesa B2C batch payout, escrow, double-entry ledger |
| **Hardware Surface** | Smartphone Camera & Microphone | RS-232 / BLE Weighbridges (Scaletec/Avery) & 58mm Thermal Printers |
| **Compliance Scope** | Kenya DPA, NDPA, POPIA data consent | EUDR Deforestation (Traces NT XML), County Cess (1%), IFRS Double-Entry |

---

## Product 1: Kilimo AI Mkulima (Farmer Mobile)

- **Dedicated Git Branch:** `product/farmer-mobile`
- **Target Persona:** Individual East African smallholder farmers owning 0.5 to 5 acres of land.
- **Core Feature Set:**
  1. **Sankofa Visual & Voice Crop Doctor:** Multimodal pest/disease diagnosis operating over Swahili/English speech and phone camera scans.
  2. **Agro-ID Digital Passport:** Ed25519 verifiable credential representing farm acreage, historical yield, and GPS boundary polygon.
  3. **Soko Crop Marketplace:** Peer-to-peer produce discovery and price benchmarks.
  4. **Soil & VRA Precision Advisory:** Variable rate fertilizer and drip irrigation scheduling.
  5. **Farmer Micro-Ledger:** Offline personal record of farm inputs, harvest costs, and cash flow.

---

## Product 2: Kilimo Ushirika (Enterprise Co-op ERP)

- **Dedicated Git Branch:** `product/enterprise-erp`
- **Target Persona:** Agricultural Marketing Co-operative Societies (FCS), wet mill pulp factories, commercial coffee offtakers, and international exporters.
- **Core Feature Set:**
  1. **8-Second High-Throughput Weighbridge Intake:**
     - Direct RS-232 serial and Bluetooth BLE scale capture (Gross, Tare, Net).
     - ESC/POS 58mm thermal slip generation sliced into MTU-safe chunks ($\le 64$ bytes).
  2. **Cryptographic Tamper-Proof Audit Chain:**
     - On-device SQLite outbox chaining previous receipt hashes with SHA-256 signatures to eliminate clerk weight tampering.
  3. **Sub-Saharan Rural Network Optimization:**
     - Gzip-compressed delta sync payloads profiled under 4.8 KB for intermittent 2G/EDGE networks.
     - Multi-channel instant farmer notifications: GSM-7 160-character compliant SMS and rich Swahili WhatsApp templates.
  4. **Non-Custodial Instant Mobile Money Payouts:**
     - Automated Safaricom Daraja B2C and PawaPay multi-MNO disbursements directly between co-op bank float and farmer wallets.
  5. **Cooperative Double-Entry Accounting Ledger:**
     - Specialized East African chart of accounts (`INVENTORY_CHERRY`, `MOBILE_MONEY_FLOAT`, `FARMER_PAYABLE`, `CESS_PAYABLE`, `SOCIETY_COMMISSION_PAYABLE`).
     - Real-time statutory 1% County Government produce cess accrual.
  6. **Automated Statement Ingestion & 2-Pass Reconciliation:**
     - Automated reconciliation of M-Pesa CSV statements against weighbridge intake tickets with exact and fuzzy matching.
     - Discrepancy resolution workbench with float health alerts.
  7. **EUDR Satellite Compliance & Traces NT XML Engine:**
     - Copernicus Sentinel-2 multispectral NDVI and forest cover loss auditing for European Union Deforestation Regulation readiness.
  8. **Multi-Agent Orchestration Architecture:**
     - Autonomous agent division: Finance, Inventory, Compliance, Agronomy, and SACCO Underwriting with human-in-the-loop approval thresholds.

---

## Branching & Release Policy

- **`main`**: Restricted trunk branch. Never receive direct feature pushes for either product without designated PR review.
- **`product/farmer-mobile`**: Active release branch for the smallholder consumer mobile app.
- **`product/enterprise-erp`**: Active release branch for the enterprise wet mill & cooperative ERP platform.
- **EAS Build Profiles:**
  - `eas build --profile farmer-production`: Builds Kilimo Mkulima APK/AAB (`com.jaymafie.kilimoai`).
  - `eas build --profile enterprise-production`: Builds Kilimo Ushirika Enterprise APK/AAB (`com.jaymafie.kilimoushirika`).
