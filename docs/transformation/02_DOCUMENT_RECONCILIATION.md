# 02 — Document Reconciliation & Contradiction Register

**Document:** `docs/transformation/02_DOCUMENT_RECONCILIATION.md`  
**Version:** 1.0.0  
**Inspection Date:** 2026-10-28  
**Scope:** Reconciles all root repo docs, desktop research archives (`/Desktop/research/startups/kilimo ai`), PRD versions, and founder strategy guides.

---

## 1. Document Inventory & Lineage Mapping

The Kilimo AI ecosystem contains multiple generations of strategic documents authored between August and October 2026. This register maps each document to its origin, identifies cross-document contradictions, and establishes the **canonical source of truth**.

| Document Artifact | Date / Origin | Stated Focus | Current Status | Canonical Authority |
| :--- | :--- | :--- | :--- | :--- |
| **`KILIMO_AI_PRD.md` (v1)** | Aug 2026 (Repo root) | Farmer super-app, 38 modules, Tanzania smallholder focus. | `SUPERSEDED` | Historical reference only. |
| **`KilimoAI_PRD_v2.docx`** | Aug 20, 2026 (Desktop) | Extended PRD with Selcom payment flow and Agro-ID specs. | `SUPERSEDED` | Portions incorporated into domain models. |
| **`KilimoAI_Hardware_IoT_Specification.docx`** | Aug 4, 2026 (Desktop) | ESP32/STM32 solar soil/weather hardware controller (*KilimoBox*). | `DEFERRED HYPOTHESIS` | Hardware manufacturing deferred; software telemetry prioritized. |
| **`agri.md`** | Sep 14, 2026 (Desktop) | Tanzania Agricultural Export Blueprint (Avocado, Cashew, Coffee). | `ACTIVE EVIDENCE` | Authoritative market data for East African export crops. |
| **`kilimo-ai-strategic-report-full.md`** | Oct 8, 2026 (Desktop) | Strategic & Technical Due-Diligence Report (Agri-OS Case Study). | `ACTIVE EVIDENCE` | Authoritative for B2B ERP wedge & integration patterns. |
| **`KILIMO_AI_UNIFIED_MASTER_PROMPT.md`** | Oct 22, 2026 (`docs/strategy/`) | Unified Master Plan for Kilimo Grow + Kilimo Enterprise. | `ACTIVE MANDATE` | Authoritative for anti-fabrication truth baselines. |
| **`MONOREPO_TARGET_ARCHITECTURE.md`** | Oct 22, 2026 (`docs/architecture/`) | Monorepo layout (`apps/`, `services/`, `packages/`, `infrastructure/`). | `ACTIVE ARCHITECTURE` | Canonical structural blueprint for codebase modularization. |
| **`KILIMO_AI_YC_OFFICE_HOURS_DESIGN_DOC.md`** | Oct 28, 2026 (`docs/strategy/`) | YC application narrative, founder wedge, and pilot plan. | `CANONICAL STRATEGY` | **Current authoritative business & product document.** |
| **`KILIMO_AI_CEO_REVIEW_EXPANSION_PLAN.md`** | Oct 28, 2026 (`docs/strategy/`) | Approved multi-stakeholder scope expansions (Credit, Escrow, Payouts). | `CANONICAL ROADMAP` | **Current authoritative engineering backlog.** |

---

## 2. Cross-Document Contradiction Register & Resolutions

### Contradiction 1: Farmer Super-App vs. Exporter/Cooperative ERP
- **The Conflict:** `KILIMO_AI_PRD.md` positions Kilimo as an all-in-one consumer application where smallholders pay for advisory and marketplace access. In contrast, `kilimo-ai-strategic-report-full.md` and the *YC Readiness Guide* demonstrate that smallholders will not pay software subscriptions out-of-pocket, and that the only viable commercial buyer is the **Exporter and Cooperative Society**.
- **Classification:** `VERIFIED CONTRADICTION`
- **Resolution (Canonical):** **The Two-Layer Platform Model.** Kilimo AI is an offline-first B2B agricultural operating system (Kilimo OS) deployed at cooperatives and wet mills, where software fees are funded via produce levies or exporter compliance budgets. The smallholder app (Kilimo Grower) is the field-edge participation interface for receipts, identity, and disease cures, not a standalone paid product.

---

### Contradiction 2: Hardware Manufacturing (*KilimoBox*) vs. Software-First Telemetry
- **The Conflict:** `KilimoAI_Hardware_IoT_Specification.docx` and `kilimo-box-financial-model-v2.xlsx` model mass production and distribution of custom solar-powered IoT sensor boxes ($150–$300 BOM). Conversely, the *Platform Audit* notes that the repository has zero firmware code, zero BLE/MQTT backend, and warns that hardware manufacturing at pre-seed will consume all runway before software adoption is proven.
- **Classification:** `VERIFIED CONTRADICTION`
- **Resolution (Canonical):** **Software-Only Launch Wedge.** KilimoBox hardware production is strictly **DEFERRED**. The pilot relies entirely on smartphone camera scanning, digital weighing scale RS-232/Bluetooth serial data, and open satellite earth observation (Sentinel-2 NDVI). No capital will be committed to hardware manufacturing until software contracts are active across 5+ cooperatives.

---

### Contradiction 3: Geographic Wedge (Tanzania Domestic vs. Kenya Coffee Export)
- **The Conflict:** Earlier Tanzanian documents focus on domestic food security (maize, beans, cassava) in Tanzania, while recent ERP research emphasizes the Kenya coffee cooperative supply chain.
- **Classification:** `VERIFIED CONTRADICTION`
- **Resolution (Canonical):** **Harmonized East African Cash-Crop Corridor.** Kenya Coffee serves as the rapid regulatory learning wedge for EUDR compliance and wet mill weighing operations. Tanzania's export corridor (Specialty Arabica Coffee in Kilimanjaro/Mbeya, Hass Avocado in the Southern Highlands, and Cashew in Mtwara/Lindi) represents the primary scale market where government tailwinds and duty-free trade preferences are strongest.

---

### Contradiction 4: Payment Processing (Direct Money Transmitter vs. Rail Integrator)
- **The Conflict:** Early pitch decks claimed Kilimo AI was building a "mobile money wallet and digital agricultural bank." `kilimo-ai-strategic-report-full.md` explicitly warns that becoming a licensed payment service provider (PSP) triggers heavy capital reserves and central bank licensing (BoT / CBK).
- **Classification:** `VERIFIED CONTRADICTION`
- **Resolution (Canonical):** **Non-Custodial Payment Orchestrator.** Kilimo AI does not hold customer funds, issue stored-value wallets, or intermediate credit. It functions strictly as a software reconciliation and instruction dispatch layer integrating with licensed telco B2C rails (Safaricom M-Pesa, Vodacom M-Pesa, Airtel Money) and licensed banks.

---

### Contradiction 5: Identity Primitive (Agro-ID as Mandatory Gate vs. Open Participation)
- **The Conflict:** Early specs required farmers to undergo multi-step KYC and verification before accessing any application features.
- **Classification:** `VERIFIED CONTRADICTION`
- **Resolution (Canonical):** **Progressive Trust & Non-Gated Access.** Farmers can freely use offline disease diagnosis and view market prices immediately. Creova Agro-ID is invoked only when financial transactions occur: receiving weigh-scale delivery receipts, executing advance payouts, or exporting credit passport credentials to lenders.
