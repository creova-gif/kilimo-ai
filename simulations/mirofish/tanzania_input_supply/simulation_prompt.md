# Kilimo AI — MiroFish Multi-Agent Simulation Prompt Specification

## 1. Simulation Title & Context
**Project Name**: `Kilimo AI - Tanzania Input Supply & Agro-Dealer Network Pilot`  
**Target Environment**: Arusha & Kilimanjaro Agricultural Corridor (Arumeru, Karatu, Hai, Moshi Rural)  
**Simulation Period**: 30 Days (720 Simulated Hours, March 15 – April 15, peak Masika planting window)  
**Simulated Channels**: Multi-agent social network (Reddit & Twitter equivalents in OASIS) representing rural community discussions, agro-dealer peer groups, and cooperative barazas.

---

## 2. Natural Language Prediction Prompt (For MiroFish UI & API)

Paste the following prompt directly into the **Simulation Requirement** field of MiroFish:

```text
Simulate a 30-day planting season kickoff (March 15 to April 15) across Arusha and Kilimanjaro agricultural wards evaluating the rollout of Kilimo AI's WhatsApp Business PO dispatch and 6-digit OTP verification system for verified regional agro-dealers and smallholder maize/coffee farmers.

Predict the following outcomes:
1. Agro-Dealer Response & Compliance:
   - What percentage of automated WhatsApp PO requests are accepted within the 2-hour window across different dealer profiles (established wholesalers vs rural family shops)?
   - What are the primary triggers for PO rejections (e.g., physical stockouts, working capital lockup, skepticism of digital settlement)?
   - How does counter congestion from walk-in cash customers affect dealer WhatsApp response latency?

2. Smallholder Farmer Pickup & Trust Dynamics:
   - What is the completion rate of physical pickups using the 6-digit cryptographic OTP token at rural retail depots?
   - How do transportation costs (boda-boda fares 3,000–8,000 TZS) and distance (5–18 km) influence pickup promptness?
   - In the event of a counterfeit seed scare or stockout dispute, how rapidly does negative sentiment propagate through village social networks, and does the tamper-evident OTP receipt restore confidence?

3. Supply Shock & Price Arbitrage Resilience:
   - When early rains trigger a 25% regional fertilizer shortage, do agro-dealers honor Kilimo AI's locked pre-order price (98,000 TZS/50kg YARA Mila Power) or falsely claim stockouts to sell to walk-in cash buyers at a 15–25% black-market premium?
   - What minimum penalty or reputation rating mechanism in Kilimo AI is necessary to prevent dealer price-gouging?

4. Commercial Viability & Adoption Threshold:
   - What threshold of weekly digital PO volume or mobile money payout speed (e.g., instant Lipa Namba settlement) is required for agro-dealers to actively prefer Kilimo AI over traditional unrecorded cash sales?
```

---

## 3. Ontology Specification (MiroFish Graph Model)

When MiroFish processes `tanzania_agro_dealer_pilot.md`, it generates a 10-entity ontology and 8 edge types matching this structure:

### Entity Types (8 Specific + 2 Fallback)
1. `AgroDealer`: Brick-and-mortar farm input retailers (e.g., Mangi Farm Supplies, Meru Agro-Vet).
2. `SmallholderFarmer`: Small-scale growers (0.5–3.5 ha) of maize, coffee, and beans.
3. `CooperativeSociety`: Agricultural Marketing Co-operative Societies (AMCOS) and SACCO credit facilitators.
4. `ExtensionOfficer`: Ward Agricultural Extension Officers (WAEO) providing technical advisories.
5. `InputManufacturer`: Primary brand manufacturers and bulk importers (e.g., YARA Tanzania, Seed Co).
6. `LogisticsOperator`: Local transporters and rural motorcycle taxi (boda-boda) operators.
7. `RegulatoryAuthority`: Oversight bodies such as Tanzania Fertilizer Regulatory Authority (TFRA) and TOSCI.
8. `FinancialServiceProvider`: Mobile money networks (M-Pesa, Airtel Money) and rural credit institutions.
9. `Person`: Fallback for individual community members, hawkers, or family helpers.
10. `Organization`: Fallback for unclassified trade associations or informal village groups.

### Edge Types
- `ORDERS_INPUTS_FROM`: Farmer $\rightarrow$ AgroDealer (PO dispatch)
- `VERIFIES_OTP_WITH`: Farmer $\leftrightarrow$ AgroDealer (Handover token validation)
- `GUARANTEES_CREDIT_FOR`: CooperativeSociety $\rightarrow$ SmallholderFarmer
- `SUPPLIES_INVENTORY_TO`: InputManufacturer $\rightarrow$ AgroDealer
- `ADVISES_ON_AGRONOMY`: ExtensionOfficer $\rightarrow$ SmallholderFarmer
- `TRANSPORTS_GOODS_FOR`: LogisticsOperator $\rightarrow$ SmallholderFarmer
- `REGULATES_COMPLIANCE_OF`: RegulatoryAuthority $\rightarrow$ AgroDealer
- `SETTLES_PAYMENT_TO`: FinancialServiceProvider $\rightarrow$ AgroDealer

---

## 4. Key Performance Indicators (KPIs) to Track

| KPI | Target Benchmark | Failure Alarm Trigger |
| :--- | :--- | :--- |
| **PO Acceptance Rate within 2h** | $\ge 82\%$ | $< 65\%$ |
| **Average PO Response Latency** | $< 45\text{ minutes}$ | $> 120\text{ minutes}$ |
| **OTP Pickup Fulfillment Rate** | $\ge 90\%$ | $< 75\%$ |
| **Stockout Dispute Rate** | $\le 4\%$ | $> 10\%$ |
| **Price Arbitrage Violation Rate** | $\le 2\%$ | $> 8\%$ |
| **Farmer Net Trust Sentiment** | $\ge +0.60$ | $< +0.15$ |
