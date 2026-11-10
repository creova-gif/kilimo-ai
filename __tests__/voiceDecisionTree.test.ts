/**
 * Unit Tests for Kilimo AI Voice Agronomy Decision Engine
 * Tests lib/agro/voiceDecisionTree.ts
 */

import {
  VOICE_PROMPT_CATALOG,
  PEST_KNOWLEDGE_BASE,
  evaluateDecisionTree,
  DecisionTreeSession,
  createDecisionTreeSession,
  resolveAgronomyInferenceMode,
  generateOfflineDecisionCard,
  getVoicePrompt,
  listPromptsByCrop,
  StapleCrop,
} from '../lib/agro/voiceDecisionTree';

describe('Voice Agronomy Decision Tree & Audio Prompt Engine', () => {
  const STAPLE_CROPS: StapleCrop[] = [
    'maize',
    'coffee',
    'cassava',
    'tomato',
    'banana',
    'potato',
    'rice',
    'beans',
    'tea',
    'sorghum',
  ];

  // ==========================================================================
  // 1. CATALOG INTEGRITY & PROMPT LOOKUP
  // ==========================================================================
  describe('VOICE_PROMPT_CATALOG Integrity & Querying', () => {
    test('contains essential system and navigation prompts', () => {
      expect(VOICE_PROMPT_CATALOG.prompt_welcome).toBeDefined();
      expect(VOICE_PROMPT_CATALOG.prompt_select_crop).toBeDefined();
      expect(VOICE_PROMPT_CATALOG.prompt_affected_part).toBeDefined();
      expect(VOICE_PROMPT_CATALOG.prompt_fallback_extension).toBeDefined();
      expect(VOICE_PROMPT_CATALOG.prompt_emergency_quarantine).toBeDefined();
    });

    test('every prompt has valid AAC file reference and duration > 0', () => {
      Object.values(VOICE_PROMPT_CATALOG).forEach((prompt) => {
        expect(prompt.id).toBeTruthy();
        expect(prompt.fileId.endsWith('.aac')).toBe(true);
        expect(prompt.durationSec).toBeGreaterThan(0);
        expect(prompt.swText.length).toBeGreaterThan(5);
        expect(prompt.enText.length).toBeGreaterThan(5);
        expect(['navigation', 'symptom_query', 'confirmation', 'remedy', 'system']).toContain(
          prompt.category
        );
      });
    });

    test('every single pest target in PEST_KNOWLEDGE_BASE maps to an audio prompt in the catalog', () => {
      STAPLE_CROPS.forEach((cropId) => {
        const pests = PEST_KNOWLEDGE_BASE[cropId];
        expect(pests.length).toBe(5);
        pests.forEach((pest) => {
          const prompt = VOICE_PROMPT_CATALOG[pest.audioPromptId];
          expect(prompt).toBeDefined();
          expect(prompt.id).toBe(pest.audioPromptId);
          expect(prompt.category).toBe('remedy');
        });
      });
    });

    test('getVoicePrompt returns prompt or undefined for missing keys', () => {
      const prompt = getVoicePrompt('sauti_maize_fall_armyworm');
      expect(prompt).toBeDefined();
      expect(prompt?.swText).toContain('funza wa jeshi');

      const missing = getVoicePrompt('non_existent_key_123');
      expect(missing).toBeUndefined();
    });

    test('listPromptsByCrop returns exactly 5 remedy prompts for each staple crop', () => {
      STAPLE_CROPS.forEach((crop) => {
        const prompts = listPromptsByCrop(crop);
        expect(prompts.length).toBe(5);
        prompts.forEach((p) => {
          expect(p.id.startsWith(`sauti_${crop}_`)).toBe(true);
        });
      });
    });
  });

  // ==========================================================================
  // 2. KNOWLEDGE BASE INTEGRITY (TOP 50 TARGETS)
  // ==========================================================================
  describe('Pest & Pathogen Knowledge Base (Top 50 East African Targets)', () => {
    test('contains exactly 10 staple East African crops with 5 targets each (50 total targets)', () => {
      expect(Object.keys(PEST_KNOWLEDGE_BASE).length).toBe(10);
      let totalPests = 0;
      STAPLE_CROPS.forEach((crop) => {
        const pests = PEST_KNOWLEDGE_BASE[crop];
        expect(pests).toBeDefined();
        expect(pests.length).toBe(5);
        totalPests += pests.length;
      });
      expect(totalPests).toBe(50);
    });

    test('all 50 targets have complete scientific, organic, and chemical control protocols', () => {
      Object.values(PEST_KNOWLEDGE_BASE).forEach((targets) => {
        targets.forEach((target) => {
          expect(target.scientificName).toBeTruthy();
          expect(target.nameSw).toBeTruthy();
          expect(target.nameEn).toBeTruthy();
          expect(target.affectedParts.length).toBeGreaterThan(0);
          expect(target.primarySymptoms.length).toBeGreaterThan(0);
          expect(target.organicControlSw).toBeTruthy();
          expect(target.organicControlEn).toBeTruthy();

          const chem = target.chemicalControl;
          expect(chem.activeIngredient).toBeTruthy();
          expect(chem.tradeNameExample).toBeTruthy();
          expect(chem.phiDays).toBeGreaterThanOrEqual(0);
          expect(typeof chem.toxicToPollinators).toBe('boolean');
          expect(typeof chem.ppeRequired).toBe('boolean');
        });
      });
    });

    test('flags high quarantine urgency correctly for regional devastation threats', () => {
      const mlnd = PEST_KNOWLEDGE_BASE.maize.find((p) => p.id === 'maize_lethal_necrosis');
      expect(mlnd?.urgency).toBe('EMERGENCY');

      const bxw = PEST_KNOWLEDGE_BASE.banana.find((p) => p.id === 'banana_xanthomonas_wilt');
      expect(bxw?.urgency).toBe('EMERGENCY');

      const cbsd = PEST_KNOWLEDGE_BASE.cassava.find((p) => p.id === 'cassava_brown_streak');
      expect(cbsd?.urgency).toBe('EMERGENCY');

      const lateBlight = PEST_KNOWLEDGE_BASE.tomato.find((p) => p.id === 'tomato_late_blight');
      expect(lateBlight?.urgency).toBe('EMERGENCY');
    });
  });

  // ==========================================================================
  // 3. DETERMINISTIC DECISION TREE EVALUATION FOR TOP PESTS
  // ==========================================================================
  describe('Deterministic Decision Tree Traversal for Staple Pests', () => {
    test('accurately identifies Fall Armyworm in Maize', () => {
      const result = evaluateDecisionTree('maize', {
        maize_part: 'leaf',
        maize_leaf_symptoms: 'ragged_holes_sawdust',
      });

      expect(result.fallbackRequired).toBe(false);
      expect(result.match?.id).toBe('fall_armyworm');
      expect(result.confidence).toBeGreaterThanOrEqual(70);
      expect(result.match?.chemicalControl.activeIngredient).toContain('Emamectin Benzoate');
      expect(result.matchedSymptoms).toContain('ragged_holes');
    });

    test('accurately identifies Maize Lethal Necrosis (MLND) in Maize', () => {
      const result = evaluateDecisionTree('maize', {
        maize_part: 'leaf',
        maize_leaf_symptoms: 'bleached_drying_leaves',
      });

      expect(result.fallbackRequired).toBe(false);
      expect(result.match?.id).toBe('maize_lethal_necrosis');
      expect(result.match?.urgency).toBe('EMERGENCY');
    });

    test('accurately identifies Coffee Berry Borer in Coffee', () => {
      const result = evaluateDecisionTree('coffee', {
        coffee_part: 'cob_fruit',
        coffee_berry_symptoms: 'pinhole_bore_in_berry',
      });

      expect(result.fallbackRequired).toBe(false);
      expect(result.match?.id).toBe('coffee_berry_borer');
      expect(result.match?.nameSw).toContain('Kipekecha Beri');
      expect(result.matchedSymptoms).toContain('berry_hole');
    });

    test('accurately identifies Coffee Leaf Rust in Coffee', () => {
      const result = evaluateDecisionTree('coffee', {
        coffee_part: 'leaf',
        coffee_leaf_symptoms: 'orange_powdery_pustules',
      });

      expect(result.fallbackRequired).toBe(false);
      expect(result.match?.id).toBe('coffee_leaf_rust');
      expect(result.confidence).toBeGreaterThanOrEqual(70);
    });

    test('accurately identifies Cassava Brown Streak Disease (CBSD) in Cassava', () => {
      const result = evaluateDecisionTree('cassava', {
        cassava_part: 'root',
        cassava_root_symptoms: 'corky_brown_rot',
      });

      expect(result.fallbackRequired).toBe(false);
      expect(result.match?.id).toBe('cassava_brown_streak');
      expect(result.match?.urgency).toBe('EMERGENCY');
      expect(result.matchedSymptoms).toContain('root_corky_necrosis');
    });

    test('accurately identifies Tomato Late Blight in Tomato', () => {
      const result = evaluateDecisionTree('tomato', {
        tomato_part: 'leaf',
        tomato_leaf_symptoms: 'water_soaked_mold',
      });

      expect(result.fallbackRequired).toBe(false);
      expect(result.match?.id).toBe('tomato_late_blight');
      expect(result.match?.chemicalControl.phiDays).toBe(7);
    });

    test('accurately identifies Tuta Absoluta leafminer in Tomato', () => {
      const result = evaluateDecisionTree('tomato', {
        tomato_part: 'leaf',
        tomato_leaf_symptoms: 'leaf_mines_frass',
      });

      expect(result.fallbackRequired).toBe(false);
      expect(result.match?.id).toBe('tuta_absoluta');
      expect(result.match?.chemicalControl.activeIngredient).toContain('Chlorantraniliprole');
    });

    test('accurately identifies Banana Xanthomonas Wilt (BXW) in Banana', () => {
      const result = evaluateDecisionTree('banana', {
        banana_part: 'stem',
        banana_stem_symptoms: 'yellow_bacterial_ooze',
      });

      expect(result.fallbackRequired).toBe(false);
      expect(result.match?.id).toBe('banana_xanthomonas_wilt');
      expect(result.match?.urgency).toBe('EMERGENCY');
    });

    test('accurately evaluates potato late blight symptoms', () => {
      const result = evaluateDecisionTree('potato', {
        potato_part: 'leaf',
        potato_leaf_symptoms: 'sym_potato_late_blight',
      });

      expect(result.fallbackRequired).toBe(false);
      expect(result.match?.id).toBe('potato_late_blight');
    });

    test('accurately evaluates rice blast symptoms', () => {
      const result = evaluateDecisionTree('rice', {
        rice_part: 'leaf',
        rice_leaf_symptoms: 'sym_rice_blast',
      });

      expect(result.fallbackRequired).toBe(false);
      expect(result.match?.id).toBe('rice_blast');
    });

    test('accurately evaluates bean anthracnose symptoms', () => {
      const result = evaluateDecisionTree('beans', {
        beans_part: 'leaf',
        beans_leaf_symptoms: 'sym_bean_anthracnose',
      });

      expect(result.fallbackRequired).toBe(false);
      expect(result.match?.id).toBe('bean_anthracnose');
    });

    test('accurately evaluates sorghum shoot fly symptoms', () => {
      const result = evaluateDecisionTree('sorghum', {
        sorghum_part: 'stem',
        sorghum_stem_symptoms: 'sym_stem_sorghum_shoot_fly',
      });

      expect(result.fallbackRequired).toBe(false);
      expect(result.match?.id).toBe('sorghum_shoot_fly');
    });
  });

  // ==========================================================================
  // 4. FALLBACK ON AMBIGUOUS, EMPTY OR CONTRADICTORY SYMPTOMS
  // ==========================================================================
  describe('Fallback Handling for Inconclusive or Zero-Match Symptoms', () => {
    test('triggers safe extension fallback when answers map is empty', () => {
      const result = evaluateDecisionTree('maize', {});
      expect(result.fallbackRequired).toBe(true);
      expect(result.match).toBeUndefined();
      expect(result.confidence).toBe(0);
      expect(result.reasonSw).toContain('afisa ugani');
      expect(result.reasonEn).toContain('extension officer');
    });

    test('triggers safe fallback when provided symptoms do not match any known pest', () => {
      const result = evaluateDecisionTree('maize', {
        maize_part: 'leaf',
        unknown_sym: 'random_alien_damage_symptom_xyz',
      });

      expect(result.fallbackRequired).toBe(true);
      expect(result.match).toBeUndefined();
      expect(result.confidence).toBeLessThan(50);
      expect(result.reasonSw).toContain('afisa ugani');
    });

    test('handles contradictory plant part and symptom combinations safely', () => {
      // Cassava brown streak corky rot is a root symptom, paired here with leaf without match
      const result = evaluateDecisionTree('cassava', {
        cassava_part: 'leaf',
        arbitrary_sym: 'unrelated_symptom',
      });

      expect(result.fallbackRequired).toBe(true);
      expect(result.match).toBeUndefined();
    });
  });

  // ==========================================================================
  // 5. PRE-HARVEST INTERVAL (PHI) & APPLICATION SAFETY
  // ==========================================================================
  describe('Pre-Harvest Interval (PHI) & Safety Precautions', () => {
    test('all chemical controls declare non-negative PHI days', () => {
      STAPLE_CROPS.forEach((crop) => {
        PEST_KNOWLEDGE_BASE[crop].forEach((pest) => {
          expect(pest.chemicalControl.phiDays).toBeGreaterThanOrEqual(0);
        });
      });
    });

    test('pollinator toxic chemicals require explicit PPE and warning alerts', () => {
      const faw = PEST_KNOWLEDGE_BASE.maize.find((p) => p.id === 'fall_armyworm');
      expect(faw?.chemicalControl.toxicToPollinators).toBe(true);
      expect(faw?.chemicalControl.ppeRequired).toBe(true);
      expect(faw?.chemicalControl.precautionsSw).toContain('nyuki');
    });
  });

  // ==========================================================================
  // 6. ADAPTIVE CONNECTIVITY ROUTER
  // ==========================================================================
  describe('Adaptive Connectivity Router (resolveAgronomyInferenceMode)', () => {
    test('resolves offline state to LOCAL_DECISION_TREE with zero network payload', () => {
      const routing = resolveAgronomyInferenceMode('offline');
      expect(routing.strategy).toBe('LOCAL_DECISION_TREE');
      expect(routing.useLocalAudioPrompts).toBe(true);
      expect(routing.enableMultimodalStreaming).toBe(false);
      expect(routing.maxPayloadBytes).toBe(0);
      expect(routing.expectedLatencyMs).toBeLessThanOrEqual(50);
    });

    test('resolves 2g_low_bandwidth to LOCAL_DECISION_TREE to preserve bandwidth', () => {
      const routing = resolveAgronomyInferenceMode('2g_low_bandwidth');
      expect(routing.strategy).toBe('LOCAL_DECISION_TREE');
      expect(routing.useLocalAudioPrompts).toBe(true);
      expect(routing.enableMultimodalStreaming).toBe(false);
    });

    test('resolves 3g_cellular to HYBRID_COMPRESSED mode', () => {
      const routing = resolveAgronomyInferenceMode('3g_cellular');
      expect(routing.strategy).toBe('HYBRID_COMPRESSED');
      expect(routing.useLocalAudioPrompts).toBe(true);
      expect(routing.enableMultimodalStreaming).toBe(false);
      expect(routing.maxPayloadBytes).toBeGreaterThan(0);
    });

    test('resolves 4g_wifi to CLOUD_MULTIMODAL with streaming enabled', () => {
      const routing = resolveAgronomyInferenceMode('4g_wifi');
      expect(routing.strategy).toBe('CLOUD_MULTIMODAL');
      expect(routing.useLocalAudioPrompts).toBe(false);
      expect(routing.enableMultimodalStreaming).toBe(true);
    });

    test('forceOffline option forces LOCAL_DECISION_TREE even if connection is 4G', () => {
      const routing = resolveAgronomyInferenceMode('4g_wifi', { forceOffline: true });
      expect(routing.strategy).toBe('LOCAL_DECISION_TREE');
      expect(routing.useLocalAudioPrompts).toBe(true);
    });

    test('batteryLow option forces LOCAL_DECISION_TREE to conserve device power', () => {
      const routing = resolveAgronomyInferenceMode('4g_wifi', { batteryLow: true });
      expect(routing.strategy).toBe('LOCAL_DECISION_TREE');
      expect(routing.reason).toContain('Battery conservation');
    });
  });

  // ==========================================================================
  // 7. STEP-BY-STEP SESSION NAVIGATION (DecisionTreeSession)
  // ==========================================================================
  describe('Step-by-Step DecisionTreeSession Traversal', () => {
    test('initializes session at root plant part query node', () => {
      const session = createDecisionTreeSession('maize');
      expect(session.getCropId()).toBe('maize');

      const initialNode = session.getCurrentNode();
      expect(initialNode).toBeDefined();
      expect(initialNode?.id).toBe('maize_part');
      expect(initialNode?.options.length).toBeGreaterThanOrEqual(3);
    });

    test('traverses step-by-step to diagnose Fall Armyworm', () => {
      const session = new DecisionTreeSession('maize');

      // Step 1: select leaf
      const nextNode = session.answerQuestion('maize_part', 'leaf');
      expect(nextNode).toBeDefined();
      expect(nextNode?.id).toBe('maize_leaf_symptoms');

      // Step 2: select ragged holes & sawdust
      const terminalNode = session.answerQuestion(
        'maize_leaf_symptoms',
        'ragged_holes_sawdust'
      );
      expect(terminalNode).toBeNull(); // Reached terminal diagnosis

      // Evaluate
      const evalResult = session.evaluateCurrentState();
      expect(evalResult.fallbackRequired).toBe(false);
      expect(evalResult.match?.id).toBe('fall_armyworm');
    });

    test('allows going back in history and changing answers', () => {
      const session = new DecisionTreeSession('maize');

      // Answer first question
      session.answerQuestion('maize_part', 'leaf');
      expect(session.getCurrentNode()?.id).toBe('maize_leaf_symptoms');

      // Go back
      const wentBack = session.goBack();
      expect(wentBack).toBe(true);
      expect(session.getCurrentNode()?.id).toBe('maize_part');
      expect(session.getAnswers().maize_part).toBeUndefined();

      // Go back at root returns false
      expect(session.goBack()).toBe(false);
    });

    test('reset clears all answers and returns to root node', () => {
      const session = new DecisionTreeSession('tomato');
      session.answerQuestion('tomato_part', 'leaf');
      session.answerQuestion('tomato_leaf_symptoms', 'water_soaked_mold');

      expect(Object.keys(session.getAnswers()).length).toBe(2);

      session.reset();
      expect(Object.keys(session.getAnswers()).length).toBe(0);
      expect(session.getCurrentNode()?.id).toBe('tomato_part');
      expect(session.getHistory().length).toBe(0);
    });

    test('throws error if answering question out of sequence or with invalid option', () => {
      const session = new DecisionTreeSession('coffee');
      expect(() => {
        session.answerQuestion('invalid_node_id', 'leaf');
      }).toThrow();

      expect(() => {
        session.answerQuestion('coffee_part', 'invalid_option_id');
      }).toThrow();
    });
  });

  // ==========================================================================
  // 8. OFFLINE DECISION CARD GENERATION
  // ==========================================================================
  describe('Offline Decision Card Generator (generateOfflineDecisionCard)', () => {
    test('generates complete offline decision card for matched pest', () => {
      const evalResult = evaluateDecisionTree('maize', {
        maize_part: 'leaf',
        maize_leaf_symptoms: 'ragged_holes_sawdust',
      });

      const card = generateOfflineDecisionCard(evalResult);

      expect(card.cardId).toContain('card_maize_fall_armyworm');
      expect(card.cropId).toBe('maize');
      expect(card.pestId).toBe('fall_armyworm');
      expect(card.pestNameSw).toBe('Funza wa Jeshi');
      expect(card.pestNameEn).toBe('Fall Armyworm');
      expect(card.confidencePercentage).toBeGreaterThanOrEqual(70);
      expect(card.urgency).toBe('HIGH');
      expect(card.actionChecklistSw.length).toBe(3);
      expect(card.actionChecklistEn.length).toBe(3);
      expect(card.chemicalRemedy.activeIngredient).toContain('Emamectin');
      expect(card.chemicalRemedy.phiDays).toBe(14);
      expect(card.chemicalRemedy.phiWarningBadgeSw).toContain('Siku 14');
      expect(card.audioPlayerPayload.fileIdentifier).toBe('remedy_maize_fall_armyworm.aac');
      expect(card.audioPlayerPayload.durationSeconds).toBeGreaterThan(0);
    });

    test('includes emergency quarantine banner when urgency is EMERGENCY', () => {
      const evalResult = evaluateDecisionTree('banana', {
        banana_part: 'stem',
        banana_stem_symptoms: 'yellow_bacterial_ooze',
      });

      const card = generateOfflineDecisionCard(evalResult);

      expect(card.isEmergency).toBe(true);
      expect(card.urgency).toBe('EMERGENCY');
      expect(card.emergencyBannerSw).toBeDefined();
      expect(card.emergencyBannerSw).toContain('ONYO LA DHARURA');
      expect(card.emergencyBannerEn).toContain('EMERGENCY QUARANTINE');
    });

    test('generates safe fallback card when evaluation result is inconclusive', () => {
      const fallbackResult = evaluateDecisionTree('maize', {});
      const card = generateOfflineDecisionCard(fallbackResult, { cropId: 'maize' });

      expect(card.pestId).toBe('unknown_pathogen');
      expect(card.confidencePercentage).toBe(0);
      expect(card.isEmergency).toBe(false);
      expect(card.emergencyBannerSw).toBeUndefined();
      expect(card.extensionSupportNoticeSw).toContain('Afisa Ugani');
      expect(card.audioPlayerPayload.audioPromptId).toBe('prompt_fallback_extension');
    });
  });
});
