# Kilimo AI Tanzania Input Supply & Agro-Dealer Network Pilot

## 1. Executive Summary & Geographic Context

The Kilimo AI Input Supply Pilot is deployed in Northern Tanzania, spanning the agricultural zones of Arusha Region (Arumeru District, Karatu Highlands) and Kilimanjaro Region (Hai District, Moshi Rural / Machame Ward). This territory encompasses over 250,000 smallholder farm families producing Arabica coffee, white maize (Staha, SC627), and dry beans (Lyamungu 90).

The pilot targets the critical 45-day window leading into the "Masika" long rains (March 15 – April 30), during which farmers must secure certified hybrid seed, basal fertilizers (DAP / YARA Mila Power), and crop protection chemicals. Historically, over 62% of smallholders in these wards experience input stockouts, travel up to 22 km to find authentic supplies, or fall victim to adulterated/counterfeit fertilizers and fake seeds sold by informal hawkers.

Kilimo AI introduces an offline-first mobile ordering and automated WhatsApp Business API purchase order (PO) dispatch pipeline. This system coordinates smallholder input demand with verified regional agro-dealers, locking in transparent prices, verifying inventory availability, and securing physical collection through a 6-digit cryptographic One-Time Password (OTP) workflow.

---

## 2. Market Stakeholders & Behavioral Profiles

### 2.1 Regional Agro-Dealers (Retail & Wholesale Duka la Pembejeo)
Regional agro-dealers operate brick-and-mortar storefronts in rural commercial centers such as Karatu Town, Usa River, Kibosho, and Boma la Ng'ombe.
- **Operating Realities**:
  - Tight gross margins of 8% to 14% on commodity fertilizers (e.g., YARA Mila Power, Minjingu Phosphate) and 12% to 18% on certified hybrid seed packets.
  - Highly constrained working capital: average rural dealer has 12,000,000 to 35,000,000 TZS ($4,600 – $13,500 USD) in liquid inventory capacity.
  - Deep distrust of delayed digital settlement. Dealers overwhelmingly prefer instant cash-and-carry or direct M-Pesa / Airtel Money merchant payments (Lipa Namba).
  - Variable smartphone and internet availability: dealers use mid-range Android smartphones (Tecno, Infinix) subject to midday grid load-shedding and cellular congestion on Vodacom / Tigo networks.
- **Key Retailers in the Pilot**:
  1. *Mangi Farm Supplies (Moshi Town / Machame)*: High-volume distributor with established credit lines with YARA Tanzania; digitally literate, active WhatsApp user.
  2. *Meru Agro-Vet Duka (Usa River, Arumeru)*: Medium-sized family business run by a retired agricultural extension officer; cautious about credit, highly skeptical of digital platforms until cash clears.
  3. *Karatu Kilimo Hub (Karatu High Street)*: High seasonal foot traffic; prone to aggressive stock rationing and cash spot-price surcharges when supply trucks from Arusha are delayed.
  4. *Hai Farmers Pride (Boma la Ng'ombe)*: Cooperative-aligned retail depot with dedicated storage for hybrid seeds; responsive to structured WhatsApp orders.
  5. *Northern Seed & Chemical Supply (Tengeru)*: Specializes in horticultural pesticides and foliar fertilizers; tech-forward, uses POS tablets.

### 2.2 Smallholder Farmers (Wakulima Wadogo)
- **Landholding & Cropping Profile**:
  - Cultivate 0.5 to 3.5 hectares of intercropped maize, beans, and coffee.
  - Average household cash reserves dedicated to planting inputs: 75,000 to 220,000 TZS ($29 – $85 USD).
  - Transportation: Dependent on shared rural passenger vans (daladala) or motorcycle taxis (boda-boda), incurring 3,000 to 8,000 TZS per pickup journey.
- **Technology & Literacy**:
  - Approximately 48% own basic Android smartphones with WhatsApp; 52% rely on KaiOS feature phones or basic 2G phones accessing Kilimo AI via rural village kiosks or cooperative extension officers.
  - Universal awareness of input counterfeits: farmers inspect packaging seals rigorously and seek verification before parting with hard-earned cash.
  - High sensitivity to stockout risk: if an agro-dealer does not have the promised item upon arrival, farmers face wasted transit fares and severe schedule disruption.

### 2.3 Cooperative Societies & Extension Facilitators (AMCOS & WAEO)
- **Ward Agricultural Extension Officers (WAEO)**:
  - Employed by the Ministry of Agriculture; act as trusted community advisors.
  - Validate agro-dealer integrity and verify input specifications against national Tanzania Fertilizer Regulatory Authority (TFRA) standards.
- **Agricultural Marketing Co-operative Societies (AMCOS)**:
  - Facilitate bulk ordering and SACCO input advance credit against expected coffee harvest deliveries.
  - Require auditable proof-of-fulfillment records before guaranteeing payments to participating agro-dealers.

### 2.4 Tier-1 Distributors & Manufacturers (Suppliers of Record)
- **YARA Tanzania & Seed Co Ltd**:
  - Wholesalers supplying regional agro-dealers on 14-day credit terms or upfront bank transfers.
  - Monitor downstream retail pricing to prevent brand reputational damage caused by black-market markups during planting rushes.

---

## 3. The Kilimo AI Technical Mechanism & Workflow

### 3.1 Order Staging & Supplier Selection
1. **Farmer Input Request**: A smallholder farmer uses the Kilimo AI Android app (offline SQLite queue with auto-sync) or visits a cooperative POS terminal to request:
   - 2 × 50kg bags of YARA Mila Power (Basal Fertilizer, MSRP 98,000 TZS/bag)
   - 1 × 10kg pouch of Seed Co SC627 Hybrid Maize Seed (MSRP 45,000 TZS)
2. **Proximity & Inventory Routing**: The Kilimo AI `InputSupplierOrchestrator` engine evaluates regional verified agro-dealers within a 15 km radius, checking verified stock levels, historical WhatsApp response rate, and regulatory TFRA license status.

### 3.2 WhatsApp Business Interactive Purchase Order (PO)
1. **Automated Message Generation**: Kilimo AI compiles an interactive WhatsApp Cloud API template sent directly to the selected agro-dealer's verified business phone number:
   ```text
   KILIMO AI - AGRO-DEALER PURCHASE ORDER #PO-2026-ARU-0481
   
   Habari Mangi Farm Supplies!
   Mkulima Juma Kimei anaomba oda ya pembejeo ifuatayo:
   
   - YARA Mila Power (50kg) x 2: 196,000 TZS
   - Seed Co SC627 Maize (10kg) x 1: 45,000 TZS
   Jumla: 241,000 TZS
   
   Tafadhali thibitisha uwepo wa mzigo ndani ya saa 2:
   [THIBITISHA ODA (Accept)]  [HAKUNA MZIGO (Decline)]
   ```
2. **Dealer Response Handling**:
   - **Acceptance**: Dealer taps "[THIBITISHA ODA]". The system transitions the PO state to `CONFIRMED_BY_SUPPLIER`, reserves the inventory in the dealer's digital ledger for 24 hours, and notifies the farmer.
   - **Timeout / Rejection**: If the dealer fails to respond within 2 hours or taps "[HAKUNA MZIGO]", the orchestrator re-routes the order to the next nearest verified depot (e.g., Meru Agro-Vet).

### 3.3 The 6-Digit Cryptographic OTP Pickup & Settlement Workflow
1. **Pickup Token Issuance**: The farmer's app receives a time-stamped 6-digit numeric OTP (e.g., `839-204`) with an offline QR code containing an HMAC-SHA256 signature generated by Kilimo AI.
2. **Physical Collection at Duka**:
   - The farmer travels to the dealer storefront.
   - The farmer presents the 6-digit OTP code to the counter clerk.
   - The dealer enters the code into the Kilimo AI Web ERP / POS or sends the digits via WhatsApp response (`PICKUP 839204`).
3. **Verification & Reconciliation**:
   - The backend validates the OTP against the active PO.
   - Upon successful verification:
     * Goods are officially handed over to the farmer.
     * Dealer digital inventory count decrements immediately.
     * Settlement trigger dispatches payment from Kilimo AI SACCO escrow/mobile money wallet directly to the dealer's Lipa Namba.
     * Digital receipt with tamper-evident audit hash is pushed to both parties.

---

## 4. Key Behavioral Hypotheses & Simulation Dynamics

### 4.1 Dealer Adoption & Friction Points
- **WhatsApp Latency**: Will dealers respond to automated WhatsApp alerts within the 2-hour window during morning peak shop hours when walk-in cash customers crowd the counter?
- **Price Gouging / Arbitrage**: When heavy Masika rains commence and road transport from Arusha slows down, regional spot prices for DAP fertilizer spike by 15-25%. Will dealers honor Kilimo AI reserved pricing at 98,000 TZS, or will they falsely claim stockouts to sell to walk-in buyers at 115,000 TZS?
- **OTP Verification Hesitation**: Will counter clerks faithfully verify the 6-digit OTP before handing over heavy bags, or will they attempt manual off-platform workarounds?

### 4.2 Farmer Behavioral Friction
- **Transportation Coordination**: Farmers traveling 10+ km via boda-boda require absolute certainty that their seed and fertilizer are physically held behind the counter. How does a single stockout dispute impact village-wide community trust?
- **Digital Divide & Literacy**: Can older farmers navigate the 6-digit OTP code received via SMS/app, or do they rely on extension officers and younger relatives?

### 4.3 Policy & Supply Shock Scenarios
- **Scenario A (Normal Planting Season)**: Stable input supply, steady rains, predictable inventory levels.
- **Scenario B (Early Onset Rains & Fertilizer Scarcity)**: Rains start 10 days early; Arusha central warehouse runs out of YARA Mila Power; dealers face stock rationing; illicit hawkers flood the market with counterfeit seed.
- **Scenario C (Network Blackout & Power Outage)**: Cellular data tower failure in Karatu for 18 hours; testing offline SMS fallback and delayed OTP synchronization.

---

## 5. Objectives of the MiroFish Multi-Agent Simulation

Through MiroFish's multi-agent swarm intelligence simulation, we aim to rehearse this pilot in a high-fidelity digital sandbox before deploying capital and physical inventory in Tanzania:
1. **Forecast Dealer Compliance**: Determine the percentage of purchase orders confirmed and honored within 120 minutes across varied dealer personality types.
2. **Identify Price Arbitrage Breakpoints**: Pinpoint the exact regional supply deficit percentage that triggers dealers to break contract pricing in favor of black-market cash sales.
3. **Test Farmer Trust Dynamics**: Measure how stockout incidents and OTP friction propagate through farmer community social networks (word of mouth, village barazas, WhatsApp farmer groups).
4. **Quantify Working Capital Constraints**: Evaluate whether guaranteed 24-hour SACCO digital escrow settlement induces dealers to prioritize Kilimo AI orders over traditional walk-in customers.
