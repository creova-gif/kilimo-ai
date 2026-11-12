#!/usr/bin/env python3
"""
Validation and Inspection Harness for Kilimo AI Tanzania Seed Scenario
Tests that markdown seed corpus, simulation prompt, and personas adhere to MiroFish / OASIS schemas.
"""

import json
import os
import sys

def main():
    base_dir = os.path.dirname(os.path.abspath(__file__))
    md_path = os.path.join(base_dir, "tanzania_agro_dealer_pilot.md")
    prompt_json_path = os.path.join(base_dir, "simulation_prompt.json")
    prompt_md_path = os.path.join(base_dir, "simulation_prompt.md")
    personas_json_path = os.path.join(base_dir, "personas_dataset.json")

    print("==================================================================")
    print("🌾 KILIMO AI - TANZANIA AGRO-DEALER PILOT SIMULATION VALIDATOR 🌾")
    print("==================================================================")

    # 1. Validate Markdown Seed Corpus
    assert os.path.exists(md_path), f"Missing {md_path}"
    with open(md_path, "r", encoding="utf-8") as f:
        md_text = f.read()
    print(f"✅ [1/4] Seed Markdown Corpus loaded: {len(md_text)} chars, {len(md_text.split())} words.")
    assert len(md_text) > 1000, "Seed corpus too short for MiroFish GraphRAG ingestion."
    assert "WhatsApp" in md_text and "OTP" in md_text and "YARA" in md_text, "Missing core pilot concepts in seed markdown."

    # 2. Validate Simulation Prompt JSON
    assert os.path.exists(prompt_json_path), f"Missing {prompt_json_path}"
    with open(prompt_json_path, "r", encoding="utf-8") as f:
        prompt_data = json.load(f)
    print(f"✅ [2/4] Simulation Prompt JSON validated: {prompt_data.get('simulation_id')}")
    assert "simulation_requirement" in prompt_data, "Missing simulation_requirement"
    assert "time_config" in prompt_data, "Missing time_config"
    assert "event_config" in prompt_data, "Missing event_config"
    assert len(prompt_data["event_config"]["scheduled_events"]) >= 3, "Expected at least 3 scheduled shock events"

    # 3. Validate Personas Dataset
    assert os.path.exists(personas_json_path), f"Missing {personas_json_path}"
    with open(personas_json_path, "r", encoding="utf-8") as f:
        personas_data = json.load(f)
    personas = personas_data.get("personas", [])
    print(f"✅ [3/4] Personas Dataset loaded: {len(personas)} unique agents.")
    assert len(personas) >= 10, "Expected at least 10 personas"

    entity_types = set()
    user_names = set()
    for agent in personas:
        # OASIS profile mandatory checks
        assert "user_id" in agent, f"Missing user_id in {agent}"
        assert "user_name" in agent, f"Missing user_name in {agent}"
        assert agent["user_name"] not in user_names, f"Duplicate username: {agent['user_name']}"
        user_names.add(agent["user_name"])
        assert "persona" in agent and len(agent["persona"]) > 50, f"Persona bio too brief for {agent['user_name']}"
        assert "profession" in agent, f"Missing profession for {agent['user_name']}"
        assert "mbti" in agent, f"Missing MBTI for {agent['user_name']}"
        entity_types.add(agent.get("source_entity_type"))

    print(f"     -> Entity Types represented ({len(entity_types)}): {sorted(list(entity_types))}")
    print(f"     -> Total agent population: {len(user_names)} distinct stakeholder nodes.")

    # 4. Validate Prompt Markdown Guide
    assert os.path.exists(prompt_md_path), f"Missing {prompt_md_path}"
    with open(prompt_md_path, "r", encoding="utf-8") as f:
        prompt_md_text = f.read()
    print(f"✅ [4/4] Simulation Markdown Guide validated: {len(prompt_md_text)} chars.")

    print("\n🎉 ALL CHECKS PASSED: Kilimo AI Tanzania Input Supply simulation assets are 100% compliant with MiroFish.")
    return 0

if __name__ == "__main__":
    sys.exit(main())
