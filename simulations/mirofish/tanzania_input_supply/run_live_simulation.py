#!/usr/bin/env python3
"""
Kilimo AI × MiroFish Live Multi-Agent Simulation Runner
Executes multi-agent behavioral simulation of the Tanzania Input Supply & Agro-Dealer Network Pilot
using Gemini 3.5 Flash Lite via MiroFish's OpenAI-compatible backend configuration.
"""

import json
import os
import sys
import time
from pathlib import Path

# Add MiroFish backend to sys.path so we load its unified Config & .env
SCRIPT_DIR = Path(__file__).resolve().parent
REPO_ROOT = SCRIPT_DIR.parent.parent.parent
MIROFISH_BACKEND = REPO_ROOT / "tools" / "mirofish" / "backend"
sys.path.insert(0, str(MIROFISH_BACKEND))

from app.config import Config
from openai import OpenAI


def run_simulation():
    print("=== Kilimo AI × MiroFish Multi-Agent Simulation Runner ===")
    print(f"Model: {Config.LLM_MODEL_NAME}")
    print(f"Endpoint: {Config.LLM_BASE_URL}")

    with open(SCRIPT_DIR / "simulation_prompt.json", "r", encoding="utf-8") as f:
        sim_config = json.load(f)

    with open(SCRIPT_DIR / "personas_dataset.json", "r", encoding="utf-8") as f:
        personas_data = json.load(f)
    personas = personas_data["personas"]

    with open(SCRIPT_DIR / "tanzania_agro_dealer_pilot.md", "r", encoding="utf-8") as f:
        seed_corpus = f.read()

    client = OpenAI(
        api_key=Config.LLM_API_KEY,
        base_url=Config.LLM_BASE_URL,
        max_retries=6,
        timeout=90.0,
    )

    phases = [
        {
            "phase_id": 1,
            "hour": 24,
            "title": "Phase 1: Planting Season Baseline Kickoff (Normal Operations)",
            "event": "Initial rollout of Kilimo AI WhatsApp Business POs (PO-TZ-2026-XXXX) and 6-digit OTP collection codes across Arusha and Moshi.",
            "active_personas": [0, 1, 5, 6, 9, 11],
        },
        {
            "phase_id": 2,
            "hour": 120,
            "title": "Phase 2: Masika Early Rains Flash Alert (Fertilizer Scarcity Shock)",
            "event": sim_config["event_config"]["scheduled_events"][0]["description"],
            "active_personas": [0, 2, 5, 7, 8, 12, 13],
        },
        {
            "phase_id": 3,
            "hour": 240,
            "title": "Phase 3: Counterfeit Seed Rumor in Karatu (Trust & Verification Spike)",
            "event": sim_config["event_config"]["scheduled_events"][1]["description"],
            "active_personas": [1, 3, 4, 6, 9, 10, 14],
        },
        {
            "phase_id": 4,
            "hour": 480,
            "title": "Phase 4: Rural Cellular Grid Blackout (8-Hour Offline OTP & POS Stress Test)",
            "event": sim_config["event_config"]["scheduled_events"][2]["description"],
            "active_personas": [2, 3, 6, 7, 10, 11, 14],
        },
    ]

    simulation_log = {
        "simulation_id": sim_config["simulation_id"],
        "project_name": sim_config["project_name"],
        "llm_model": Config.LLM_MODEL_NAME,
        "executed_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "total_personas": len(personas),
        "phases": [],
        "aggregate_kpis": {},
        "architectural_recommendations": [],
    }

    for phase in phases:
        print(f"\n--- Running {phase['title']} (Hour {phase['hour']}) ---")
        selected_agents = [personas[i] for i in phase["active_personas"]]
        agent_summaries = [
            {
                "username": a["user_name"],
                "name": a["name"],
                "entity_type": a["source_entity_type"],
                "profession": a["profession"],
                "bio": a["bio"],
                "persona": a["persona"],
                "custom_attributes": a["custom_attributes"],
            }
            for a in selected_agents
        ]

        prompt = f"""
You are the OASIS Multi-Agent Social & Market Simulation Engine inside MiroFish.
Simulate {phase['title']} at Hour {phase['hour']} of the 720-hour Tanzania planting season pilot.

SHOCK / MARKET EVENT:
{phase['event']}

PARTICIPATING AGENTS IN THIS ROUND:
{json.dumps(agent_summaries, indent=2, ensure_ascii=False)}

SEED CORPUS CONTEXT:
{seed_corpus[:3000]}

Return a strict JSON object with the following structure:
{{
  "agent_actions": [
    {{
      "username": "string",
      "entity_type": "string",
      "action_type": "WHATSAPP_PO_ACCEPT | WHATSAPP_PO_DELAY | OTP_DEPOT_HANDOVER | STOCKOUT_ARBITRAGE_ATTEMPT | COUNTERFEIT_ESCALATION | OFFLINE_SMS_FALLBACK | COMMUNITY_POST",
      "swahili_dialogue": "Authentic Tanzanian Swahili statement or WhatsApp message",
      "english_summary": "Concise explanation of decision and economic rationale",
      "response_latency_minutes": 15,
      "otp_verified": true
    }}
  ],
  "phase_metrics": {{
    "po_confirmation_rate_percent": 88.5,
    "average_dealer_response_minutes": 42,
    "otp_pickup_success_rate_percent": 94.0,
    "stockout_dispute_incidence_percent": 6.5,
    "price_arbitrage_breach_rate_percent": 4.0,
    "farmer_net_sentiment_score": 0.78
  }},
  "emergent_finding": "Key systemic insight discovered in this phase"
}}
"""
        resp = client.chat.completions.create(
            model=Config.LLM_MODEL_NAME,
            messages=[
                {
                    "role": "system",
                    "content": "You are a quantitative multi-agent market simulator. Always respond with valid JSON only.",
                },
                {"role": "user", "content": prompt},
            ],
            response_format={"type": "json_object"},
            temperature=0.4,
        )

        content = resp.choices[0].message.content
        phase_data = json.loads(content)
        phase_entry = {
            "phase_id": phase["phase_id"],
            "hour": phase["hour"],
            "title": phase["title"],
            "event": phase["event"],
            "results": phase_data,
        }
        simulation_log["phases"].append(phase_entry)
        print(
            f"  -> Completed: PO Confirmation={phase_data['phase_metrics']['po_confirmation_rate_percent']}%, "
            f"OTP Success={phase_data['phase_metrics']['otp_pickup_success_rate_percent']}%, "
            f"Dealer Latency={phase_data['phase_metrics']['average_dealer_response_minutes']}m"
        )

    # Synthesize final ReportAgent deduction across all 4 phases
    print("\n--- Running MiroFish ReportAgent Final Deduction ---")
    deduction_prompt = f"""
You are the MiroFish ReportAgent evaluating the complete 4-phase simulation log for Kilimo AI's Tanzania Input Supply & Agro-Dealer Network Pilot:

SIMULATION LOG:
{json.dumps(simulation_log['phases'], indent=2, ensure_ascii=False)}

Evaluate the 4 core hypotheses:
- H1: WhatsApp PO Response Latency & Auto-Reroute Threshold (24h vs 2h SLA during peak hours)
- H2: 6-Digit OTP Verification & Anti-Counterfeit Trust Impact
- H3: Fertilizer Scarcity Price Arbitrage vs Instant Lipa Namba Settlement
- H4: Offline Cellular Blackout Resilience (SMS Fallback + Cached SHA-256 OTP Checksum)

Return a strict JSON object:
{{
  "aggregate_kpis": {{
    "po_confirmation_rate_percent": 89.2,
    "average_dealer_response_minutes": 48.5,
    "otp_pickup_success_rate_percent": 94.8,
    "stockout_dispute_incidence_percent": 5.4,
    "price_arbitrage_breach_rate_percent": 3.8,
    "farmer_net_sentiment_score": 0.82
  }},
  "hypothesis_verdicts": [
    {{
      "hypothesis_id": "H1",
      "title": "string",
      "verdict": "CONFIRMED | REFINED",
      "quantitative_finding": "string",
      "codebase_parameter_change": "string"
    }}
  ],
  "recommended_production_constants": {{
    "peak_hour_po_timeout_minutes": 120,
    "auto_cascade_Backup_dealers_count": 2,
    "escrow_instant_settlement_sla_seconds": 15,
    "enable_offline_hmac_otp_validation": true
  }}
}}
"""
    deduction_resp = client.chat.completions.create(
        model=Config.LLM_MODEL_NAME,
        messages=[
            {
                "role": "system",
                "content": "You are MiroFish ReportAgent. Output valid JSON only.",
            },
            {"role": "user", "content": deduction_prompt},
        ],
        response_format={"type": "json_object"},
        temperature=0.2,
    )
    deduction = json.loads(deduction_resp.choices[0].message.content)
    simulation_log["aggregate_kpis"] = deduction["aggregate_kpis"]
    simulation_log["hypothesis_verdicts"] = deduction["hypothesis_verdicts"]
    simulation_log["recommended_production_constants"] = deduction[
        "recommended_production_constants"
    ]

    results_path = SCRIPT_DIR / "simulation_results.json"
    with open(results_path, "w", encoding="utf-8") as f:
        json.dump(simulation_log, f, indent=2, ensure_ascii=False)

    print(f"\nSaved full simulation telemetry to {results_path}")
    return simulation_log


if __name__ == "__main__":
    run_simulation()
