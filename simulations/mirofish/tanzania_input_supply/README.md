# Kilimo AI × MiroFish Simulation Pilot: Tanzania Agro-Dealer & Input Supply Network

This directory contains the complete multi-agent simulation package for testing Kilimo AI's **Tanzania Agro-Dealer Input Supply & WhatsApp Business PO Workflow** using [MiroFish](https://github.com/666ghj/MiroFish.git) and CAMEL-AI OASIS.

---

## 📂 Package Contents

| File | Purpose |
| :--- | :--- |
| [`tanzania_agro_dealer_pilot.md`](./tanzania_agro_dealer_pilot.md) | **Seed Corpus (GraphRAG Ingestion)**: Comprehensive market, stakeholder, and workflow narrative across Arusha and Kilimanjaro. |
| [`simulation_prompt.md`](./simulation_prompt.md) | **Natural Language Prediction Prompt**: Detailed instructions, ontology mapping, and hypothesis guide for MiroFish. |
| [`simulation_prompt.json`](./simulation_prompt.json) | **Structured MiroFish Config**: Time horizons, scheduled shock events (early rains, counterfeit scare, power outage), and KPIs. |
| [`personas_dataset.json`](./personas_dataset.json) | **OASIS Agent Profiles**: 15 distinct stakeholder personas across 6 entity types with behavioral and economic attributes. |
| [`validate_seed_scenario.py`](./validate_seed_scenario.py) | **Verification Harness**: Validates schema compliance, character counts, and ontology coherence. |

---

## 🚀 How to Run the Simulation in MiroFish

### Step 1: Configure MiroFish Environment
In `tools/mirofish/.env` (copied from `.env.example`):
```env
LLM_API_KEY=your_openai_or_dashscope_api_key
LLM_BASE_URL=https://api.openai.com/v1  # or https://dashscope.aliyuncs.com/compatible-mode/v1
LLM_MODEL_NAME=gpt-4o-mini             # or qwen-plus

# Zep Cloud Knowledge Graph (free tier available at https://app.getzep.com/)
ZEP_API_KEY=your_zep_api_key_here
```

### Step 2: Install Dependencies & Start MiroFish Services
From `tools/mirofish/`:
```bash
# Option A: One-click setup
npm run setup:all

# Option B: Individual setup
npm run setup          # Frontend dependencies
npm run setup:backend  # Python backend dependencies via uv

# Start both services (Frontend on :3000, Backend on :5001)
npm run dev
```

### Step 3: Ingest Seed Corpus & Launch in Web UI
1. Navigate to `http://localhost:3000`.
2. Click **Create Project** $\rightarrow$ Name: `Kilimo AI - Tanzania Input Supply Pilot`.
3. Upload [`tanzania_agro_dealer_pilot.md`](./tanzania_agro_dealer_pilot.md).
4. Copy the natural language prompt from [`simulation_prompt.md`](./simulation_prompt.md) into the **Simulation Requirement** box.
5. Click **Build Graph & Generate Ontology** $\rightarrow$ MiroFish will construct the 10-entity graph in Zep.
6. Click **Generate Agent Profiles** $\rightarrow$ Imports or maps the personas.
7. Click **Run Simulation** (recommend 20–40 rounds for initial verification).
8. Once completed, inspect the interactive **ReportAgent** deduction for predicted dealer acceptance rates, OTP friction points, and counterfeit price-arbitrage risks.

---

## 🔄 Direct Mapping to Kilimo AI Production Codebase

Insights and thresholds derived from this simulation directly calibrate our production TypeScript engines:

1. **Dealer PO Timeout**:
   - Production setting: `lib/supply/inputSupplierOrchestrator.ts` $\rightarrow$ `DEFAULT_EXPIRATION_HOURS = 24`.
   - Simulation will determine if peak-hour WhatsApp timeout should be reduced to **2 hours** with auto-cascading to the next dealer.
2. **OTP Handover Security**:
   - Validates smallholder trust in the 6-digit cryptographic OTP verification and offline QR fallback when cellular networks falter.
3. **Escrow Liquidity Threshold**:
   - Calibrates the instant Lipa Namba / M-Pesa payout speed required to eliminate dealer price-arbitrage under fertilizer shortages.
