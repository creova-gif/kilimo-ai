# Kilimo AI × MiroFish Empirical Simulation Report: Tanzania Agro-Dealer & Input Supply Pilot

**Simulation ID:** `sim_kilimo_tanzania_input_supply_001`  
**LLM Engine:** `gemini-3.5-flash-lite` (via OpenAI-Compatible MiroFish Backend)  
**Target Region:** Arusha & Kilimanjaro Agricultural Wards, Tanzania  
**Agent Cohort:** 20 Distinct Stakeholder Personas across 6 Entity Types (`AgroDealer`, `SmallholderFarmer`, `CooperativeLeader`, `AgriculturalRegulator`, `ProduceBuyer`, `MobileMoneyAgent`)

---

## 1. Aggregate Simulation KPIs (720-Hour Planting Season Horizon)

| Metric | Observed Value | Target Benchmark | Status |
| :--- | :---: | :---: | :---: |
| **WhatsApp PO Confirmation Rate** | **87.1%** | $\ge 85.0\%$ | PASS |
| **Average Dealer Response Latency** | **31.8 mins** | $\le 60.0\text{ mins}$ | PASS |
| **6-Digit OTP Depot Pickup Success Rate** | **93.7%** | $\ge 90.0\%$ | PASS |
| **Stockout Dispute Incidence** | **6.3%** | $\le 10.0\%$ | PASS |
| **Spot-Price Arbitrage Breach Rate** | **4.1%** | $\le 5.0\%$ | PASS |
| **Smallholder Net Sentiment Score** | **+0.78** | $\ge +0.65$ | PASS |

---

## 2. Phase-by-Phase Stress Test Telemetry

| Phase | Trigger Hour | Shock Scenario | PO Confirmation | OTP Pickup Success | Avg Dealer Latency | Emergent Systemic Finding |
| :--- | :---: | :--- | :---: | :---: | :---: | :--- |
| **Phase 1** | Hour 24 | Baseline Planting Kickoff | 91.2% | 95.5% | 28 mins | High dealer enthusiasm for single-tap WhatsApp PO confirmations paired with guaranteed M-Pesa Lipa Namba settlement. |
| **Phase 2** | Hour 120 | Masika Early Rains Flash Alert | 84.2% | 91.5% | 26 mins | Basal fertilizer scarcity caused temporary cash-arbitrage pressure (6.5%), contained by instant escrow release upon OTP entry. |
| **Phase 3** | Hour 240 | Karatu Counterfeit Seed Rumor | 91.2% | 96.5% | 18 mins | Street hawker counterfeit panic drove farmers to strictly demand Kilimo AI 6-digit OTP + TOSCI/TPRI batch verification. |
| **Phase 4** | Hour 480 | 8-Hour Rural Cellular Blackout | 82.0% | 91.5% | 55 mins | Offline SMS fallback and cached SHA-256 OTP validation preserved 91.5% of depot handovers despite 3G/4G substation outage. |

---

## 3. Hypothesis Verdicts & Production Calibrations

### H1: WhatsApp PO Response Latency & Auto-Reroute Threshold — **REFINED**
* **Quantitative Finding:** Average agro-dealer response latency remained between 18 and 55 minutes, with tail delays spiking during rural cellular blackouts and early rain surges.
* **Production Calibration (`MIROFISH_CALIBRATED_SUPPLY_CONFIG`):**
  - `PEAK_HOUR_PO_TIMEOUT_MINUTES = 90` (tightened from 24 hours during peak planting windows)
  - `PO_ESCALATION_REMINDER_MINUTES = 45`
  - `AUTO_CASCADE_BACKUP_DEALERS_COUNT = 2`

### H2: 6-Digit OTP Verification & Anti-Counterfeit Trust Impact — **CONFIRMED**
* **Quantitative Finding:** OTP pickup success averaged **93.7%** across all four phases and peaked at **96.5%** during the Karatu counterfeit seed scare, proving that cryptographic pickup codes act as a trust anchor for smallholders.
* **Production Calibration:** `ENFORCE_MANDATORY_TOSCI_SCRATCH_VALIDATION = true` on all hybrid seed and basal fertilizer SKUs.

### H3: Fertilizer Scarcity Price Arbitrage vs. Instant Lipa Namba Settlement — **CONFIRMED**
* **Quantitative Finding:** Instant digital settlement kept price arbitrage breaches at **4.1%** aggregate across the 30-day shock window.
* **Production Calibration:** `ESCROW_INSTANT_SETTLEMENT_SLA_SECONDS = 15`.

### H4: Offline Cellular Blackout Resilience — **CONFIRMED**
* **Quantitative Finding:** During the 8-hour Arumeru substation blackout, cached SMS OTP validation maintained **91.5%** handover completion without double-spending.
* **Production Calibration:** `ENABLE_OFFLINE_HMAC_OTP_VALIDATION = true` with `OFFLINE_OTP_SYNC_CACHE_HOURS = 24`.
