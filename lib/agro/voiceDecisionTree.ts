/**
 * KILIMO AI — On-Device Swahili / English Voice Agronomy Decision Engine
 *
 * Implements the edge audio architecture specified in CEO Plan Expansion (Proposal 1):
 * - Ultra-compact audio prompt catalog with compressed AAC keys
 * - Top 50 East African staple agricultural pests and pathogens
 * - Deterministic, step-by-step interactive voice decision tree
 * - Offline decision card generator for React Native UI
 * - Adaptive connectivity router (Offline / 2G / 3G / 4G)
 *
 * Designed for 1GB-2GB Android Go devices under zero/low bandwidth in East Africa.
 */

// ============================================================================
// 1. CORE DOMAIN TYPES & ENUMS
// ============================================================================

export type StapleCrop =
  | 'maize'
  | 'coffee'
  | 'cassava'
  | 'tomato'
  | 'banana'
  | 'potato'
  | 'rice'
  | 'beans'
  | 'tea'
  | 'sorghum';

export type PlantPart = 'leaf' | 'stem' | 'cob_fruit' | 'root' | 'flower';

export type UrgencyLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'EMERGENCY';

export type AudioPromptCategory =
  | 'navigation'
  | 'symptom_query'
  | 'confirmation'
  | 'remedy'
  | 'system';

export interface AudioPrompt {
  id: string;
  fileId: string;
  swText: string;
  enText: string;
  durationSec: number;
  category: AudioPromptCategory;
}

export interface ChemicalControlProtocol {
  activeIngredient: string;
  tradeNameExample: string;
  phiDays: number; // Pre-Harvest Interval in days
  swText: string;
  enText: string;
  precautionsSw: string;
  precautionsEn: string;
  toxicToPollinators: boolean;
  ppeRequired: boolean;
}

export interface PestTarget {
  id: string;
  cropId: StapleCrop;
  nameSw: string;
  nameEn: string;
  scientificName: string;
  urgency: UrgencyLevel;
  affectedParts: PlantPart[];
  primarySymptoms: string[];
  organicControlSw: string;
  organicControlEn: string;
  chemicalControl: ChemicalControlProtocol;
  audioPromptId: string;
}

export interface DecisionOption {
  id: string;
  swLabel: string;
  enLabel: string;
  audioPromptId?: string;
  associatedSymptoms: string[];
  associatedPart?: PlantPart;
  nextNodeId?: string;
}

export interface DecisionNode {
  id: string;
  cropId: StapleCrop;
  questionSw: string;
  questionEn: string;
  audioPromptId: string;
  options: DecisionOption[];
}

export interface EvaluationResult {
  match?: PestTarget;
  confidence: number; // 0 to 100
  fallbackRequired: boolean;
  reasonSw: string;
  reasonEn: string;
  matchedSymptoms: string[];
}

export type ConnectivityState =
  | 'offline'
  | '2g_low_bandwidth'
  | '3g_cellular'
  | '4g_wifi';

export type InferenceStrategy =
  | 'LOCAL_DECISION_TREE'
  | 'HYBRID_COMPRESSED'
  | 'CLOUD_MULTIMODAL';

export interface AgronomyInferenceRouting {
  strategy: InferenceStrategy;
  reason: string;
  maxPayloadBytes: number;
  expectedLatencyMs: number;
  useLocalAudioPrompts: boolean;
  enableMultimodalStreaming: boolean;
}

export interface OfflineDecisionCard {
  cardId: string;
  timestamp: string;
  cropId: StapleCrop | string;
  pestId: string;
  pestNameSw: string;
  pestNameEn: string;
  scientificName: string;
  confidencePercentage: number;
  urgency: UrgencyLevel;
  isEmergency: boolean;
  emergencyBannerSw?: string;
  emergencyBannerEn?: string;
  actionChecklistSw: string[];
  actionChecklistEn: string[];
  organicRemedySw: string;
  organicRemedyEn: string;
  chemicalRemedy: {
    activeIngredient: string;
    tradeName: string;
    phiDays: number;
    instructionsSw: string;
    instructionsEn: string;
    ppeRequired: boolean;
    toxicToPollinators: boolean;
    phiWarningBadgeSw: string;
    phiWarningBadgeEn: string;
  };
  audioPlayerPayload: {
    audioPromptId: string;
    fileIdentifier: string;
    durationSeconds: number;
    autoPlayRecommended: boolean;
  };
  extensionSupportNoticeSw: string;
  extensionSupportNoticeEn: string;
}

// ============================================================================
// 2. AUDIO PROMPT CATALOG (VOICE_PROMPT_CATALOG)
// ============================================================================

export const VOICE_PROMPT_CATALOG: Record<string, AudioPrompt> = {
  // Navigation & System Prompts
  prompt_welcome: {
    id: 'prompt_welcome',
    fileId: 'nav_welcome.aac',
    swText: 'Karibu kwenye Kilimo AI sauti ya mkulima. Chagua zao unalotaka kuchunguza.',
    enText: 'Welcome to Kilimo AI voice agronomy. Select the crop you want to inspect.',
    durationSec: 3.5,
    category: 'system',
  },
  prompt_select_crop: {
    id: 'prompt_select_crop',
    fileId: 'nav_select_crop.aac',
    swText: 'Chagua zao lako kuu: Mahindi, Kahawa, Muhogo, Nyanya, Ndizi, Viazi, Mpunga, Maharage, Chai, au Mtama.',
    enText: 'Select your crop: Maize, Coffee, Cassava, Tomato, Banana, Potato, Rice, Beans, Tea, or Sorghum.',
    durationSec: 5.2,
    category: 'navigation',
  },
  prompt_affected_part: {
    id: 'prompt_affected_part',
    fileId: 'nav_affected_part.aac',
    swText: 'Ni sehemu gani ya mmea imeathirika zaidi? Majani, shina, tunda, mizizi, au maua?',
    enText: 'Which part of the plant is most affected? Leaves, stem, fruit/cob, roots, or flowers?',
    durationSec: 4.1,
    category: 'symptom_query',
  },
  prompt_symptom_detail: {
    id: 'prompt_symptom_detail',
    fileId: 'nav_symptom_detail.aac',
    swText: 'Madoa au uharibifu unaonekanaje? Sikiliza machaguo yafuatayo kisha thibitisha.',
    enText: 'What do the spots or damage look like? Listen to the following options and confirm.',
    durationSec: 3.8,
    category: 'symptom_query',
  },
  prompt_confirm_diagnosis: {
    id: 'prompt_confirm_diagnosis',
    fileId: 'nav_confirm_diagnosis.aac',
    swText: 'Uchunguzi umekamilika. Sikiliza maelekezo ya kutibu ugonjwa huu au kuangamiza wadudu.',
    enText: 'Diagnosis complete. Listen to the guidelines for treatment or pest management.',
    durationSec: 4.0,
    category: 'confirmation',
  },
  prompt_fallback_extension: {
    id: 'prompt_fallback_extension',
    fileId: 'sys_fallback_extension.aac',
    swText: 'Dalili hazikutosha kufanya utambuzi sahihi. Tafadhali wasiliana na afisa ugani wa eneo lako kwa usaidizi zaidi.',
    enText: 'Symptoms were inconclusive. Please consult your local agricultural extension officer for professional inspection.',
    durationSec: 5.5,
    category: 'system',
  },
  prompt_emergency_quarantine: {
    id: 'prompt_emergency_quarantine',
    fileId: 'sys_emergency_quarantine.aac',
    swText: 'Onyo la dharura! Mmea wako una dalili za ugonjwa unaoangamiza haraka. Zuia usafirishaji wa miche au mbegu mara moja.',
    enText: 'Emergency warning! Your plant shows signs of a rapid quarantine pathogen. Halt all movement of planting material immediately.',
    durationSec: 6.2,
    category: 'system',
  },
  prompt_phi_warning: {
    id: 'prompt_phi_warning',
    fileId: 'sys_phi_warning.aac',
    swText: 'Zingatia muda wa usalama kabla ya kuvuna baada ya kutumia dawa ya kemikali.',
    enText: 'Strictly observe the Pre-Harvest Interval (PHI) after applying chemical pesticides.',
    durationSec: 3.9,
    category: 'remedy',
  },

  // 1. Maize Remedies (5)
  sauti_maize_fall_armyworm: {
    id: 'sauti_maize_fall_armyworm',
    fileId: 'remedy_maize_fall_armyworm.aac',
    swText: 'Huyu ni funza wa jeshi. Weka majivu au mchanga kwenye kiini cha jani, au nyunyiza Emamectin Benzoate jioni.',
    enText: 'This is Fall Armyworm. Apply wood ash or sand into the whorl, or spray Emamectin Benzoate during late evening.',
    durationSec: 6.0,
    category: 'remedy',
  },
  sauti_maize_lethal_necrosis: {
    id: 'sauti_maize_lethal_necrosis',
    fileId: 'remedy_maize_lethal_necrosis.aac',
    swText: 'Ugonjwa hatari wa unyaufu wa mahindi. Ng’oa na choma moto mimea yote iliyoathirika mara moja.',
    enText: 'Maize Lethal Necrosis Disease. Rogue and burn all infected plants immediately to prevent regional devastation.',
    durationSec: 6.5,
    category: 'remedy',
  },
  sauti_maize_stem_borer: {
    id: 'sauti_maize_stem_borer',
    fileId: 'remedy_maize_stem_borer.aac',
    swText: 'Kipekecha shina la mahindi. Tumia teknolojia ya push-pull kwa kupanda Desmodium au tumia Deltamethrin.',
    enText: 'Maize Stem Borer. Intercrop with Desmodium under push-pull system or apply Deltamethrin granules.',
    durationSec: 5.8,
    category: 'remedy',
  },
  sauti_maize_gray_leaf_spot: {
    id: 'sauti_maize_gray_leaf_spot',
    fileId: 'remedy_maize_gray_leaf_spot.aac',
    swText: 'Madoa ya kijivu ya majani. Fanya mzunguko wa mazao na nyunyiza dawa ya Azoxystrobin kabla ya kutoa mbelewele.',
    enText: 'Gray Leaf Spot. Practice crop rotation and apply Azoxystrobin fungicide prior to silking.',
    durationSec: 5.4,
    category: 'remedy',
  },
  sauti_maize_streak_virus: {
    id: 'sauti_maize_streak_virus',
    fileId: 'remedy_maize_streak_virus.aac',
    swText: 'Virusi vya michirizi ya mahindi huenezwa na wadudu warukao. Panda mbegu zilizoidhinishwa na tibu mbegu.',
    enText: 'Maize Streak Virus is transmitted by leafhoppers. Plant certified tolerant seed and apply seed dressing.',
    durationSec: 5.7,
    category: 'remedy',
  },

  // 2. Coffee Remedies (5)
  sauti_coffee_berry_borer: {
    id: 'sauti_coffee_berry_borer',
    fileId: 'remedy_coffee_berry_borer.aac',
    swText: 'Kipekecha beri za kahawa. Kusanya na choma beri zote zilizoanguka ardhini na tumia mitego ya pombe.',
    enText: 'Coffee Berry Borer. Strip all remaining cherries, collect ground berries, and deploy Brocap alcohol traps.',
    durationSec: 6.1,
    category: 'remedy',
  },
  sauti_coffee_leaf_rust: {
    id: 'sauti_coffee_leaf_rust',
    fileId: 'remedy_coffee_leaf_rust.aac',
    swText: 'Kutu ya majani ya kahawa. Punguza matawi ili kuruhusu hewa na nyunyiza dawa ya shaba kabla ya mvua kuanza.',
    enText: 'Coffee Leaf Rust. Prune canopy for aeration and spray Copper Oxychloride before seasonal rains.',
    durationSec: 5.9,
    category: 'remedy',
  },
  sauti_coffee_wilt_disease: {
    id: 'sauti_coffee_wilt_disease',
    fileId: 'remedy_coffee_wilt_disease.aac',
    swText: 'Mnyauko wa kahawa hauna tiba. Ng’oa mti, choma mizizi yote, na disinfecting zana za kukatia matawi.',
    enText: 'Coffee Wilt Disease has no chemical cure. Uproot and burn the tree, and sterilize all cutting tools.',
    durationSec: 6.4,
    category: 'remedy',
  },
  sauti_coffee_berry_disease: {
    id: 'sauti_coffee_berry_disease',
    fileId: 'remedy_coffee_berry_disease.aac',
    swText: 'Chule ya kahawa hushambulia beri changa. Tumia dawa ya shaba na Tebuconazole mara baada ya maua kutunga.',
    enText: 'Coffee Berry Disease attacks young green berries. Apply copper fungicide combined with Tebuconazole.',
    durationSec: 5.8,
    category: 'remedy',
  },
  sauti_coffee_antestia_bug: {
    id: 'sauti_coffee_antestia_bug',
    fileId: 'remedy_coffee_antestia_bug.aac',
    swText: 'Kunguni wa kahawa husababisha beri kuwa na doa jeusi ndani. Punguza matawi na tumia dawa ya pyrethrum.',
    enText: 'Antestia bug causes black potato flavor defect. Prune open branches and spray botanical pyrethrum.',
    durationSec: 5.5,
    category: 'remedy',
  },

  // 3. Cassava Remedies (5)
  sauti_cassava_brown_streak: {
    id: 'sauti_cassava_brown_streak',
    fileId: 'remedy_cassava_brown_streak.aac',
    swText: 'Michirizi ya kahawia ya muhogo huoza mizizi. Tumia vipandikizi safi vilivyoidhinishwa pekee.',
    enText: 'Cassava Brown Streak Disease causes root rot necrosis. Use only clean, certified tolerant stem cuttings.',
    durationSec: 6.0,
    category: 'remedy',
  },
  sauti_cassava_mosaic_disease: {
    id: 'sauti_cassava_mosaic_disease',
    fileId: 'remedy_cassava_mosaic_disease.aac',
    swText: 'Magonjwa ya chule ya muhogo. Ng’oa mimea yenye majani yaliyosinyaa na panda aina kinzani kama Kiroba.',
    enText: 'Cassava Mosaic Disease. Rogue stunted mosaic plants and plant resistant clones such as Kiroba.',
    durationSec: 5.8,
    category: 'remedy',
  },
  sauti_cassava_bacterial_blight: {
    id: 'sauti_cassava_bacterial_blight',
    fileId: 'remedy_cassava_bacterial_blight.aac',
    swText: 'Kipupwe cha bakteria ya muhogo. Kata na choma sehemu zilizonyauka na dhibiti wadudu shambani.',
    enText: 'Cassava Bacterial Blight. Prune and destroy blighted stems and disinfect knives between cuts.',
    durationSec: 5.3,
    category: 'remedy',
  },
  sauti_cassava_green_mite: {
    id: 'sauti_cassava_green_mite',
    fileId: 'remedy_cassava_green_mite.aac',
    swText: 'Utitiri wa kijani wa muhogo. Nyunyiza maji yenye sabuni hafifu au mafuta ya mwarobaini chini ya majani.',
    enText: 'Cassava Green Mite. Spray neem seed extract or release predatory mites on leaf undersides.',
    durationSec: 5.6,
    category: 'remedy',
  },
  sauti_cassava_mealybug: {
    id: 'sauti_cassava_mealybug',
    fileId: 'remedy_cassava_mealybug.aac',
    swText: 'Vidukari vya muhogo hufunika kilele kwa unga mweupe. Tumia nyigu rafiki wa Anagyrus au piga maji kwa shinikizo.',
    enText: 'Cassava Mealybug produces white waxy bunches on tips. Conserve Anagyrus parasitoid wasps.',
    durationSec: 5.9,
    category: 'remedy',
  },

  // 4. Tomato Remedies (5)
  sauti_tomato_late_blight: {
    id: 'sauti_tomato_late_blight',
    fileId: 'remedy_tomato_late_blight.aac',
    swText: 'Kipupwe kikavu cha nyanya. Nyunyiza Metalaxyl na Mancozeb mara moja, epuka kumwagilia majani maji juu.',
    enText: 'Tomato Late Blight. Apply Metalaxyl plus Mancozeb immediately; avoid overhead sprinkler irrigation.',
    durationSec: 6.1,
    category: 'remedy',
  },
  sauti_tomato_tuta_absoluta: {
    id: 'sauti_tomato_tuta_absoluta',
    fileId: 'remedy_tomato_tuta_absoluta.aac',
    swText: 'Kipekecha nyanya Tuta Absoluta. Weka mitego ya taa au pheromone na nyunyiza Chlorantraniliprole.',
    enText: 'Tomato Leafminer Tuta Absoluta. Install pheromone traps and spray Chlorantraniliprole.',
    durationSec: 5.7,
    category: 'remedy',
  },
  sauti_tomato_bacterial_wilt: {
    id: 'sauti_tomato_bacterial_wilt',
    fileId: 'remedy_tomato_bacterial_wilt.aac',
    swText: 'Mnyauko wa bakteria kwenye udongo hauna dawa. Ng’oa mmea na fanya mzunguko na mahindi au nyasi.',
    enText: 'Bacterial Wilt is soil-borne with no cure. Remove wilted plant and rotate fields with non-solanaceous crops.',
    durationSec: 6.2,
    category: 'remedy',
  },
  sauti_tomato_yellow_leaf_curl: {
    id: 'sauti_tomato_yellow_leaf_curl',
    fileId: 'remedy_tomato_yellow_leaf_curl.aac',
    swText: 'Kujikunja majani ya njano huenezwa na nzi weupe. Tumia mitego ya njano na nyunyiza Acetamiprid.',
    enText: 'Tomato Yellow Leaf Curl Virus is vectored by whiteflies. Use yellow sticky sheets and Acetamiprid.',
    durationSec: 5.5,
    category: 'remedy',
  },
  sauti_tomato_early_blight: {
    id: 'sauti_tomato_early_blight',
    fileId: 'remedy_tomato_early_blight.aac',
    swText: 'Kipupwe cha mapema chenye pete za duara. Weka matandazo kuzuia udongo kurukia majani na nyunyiza Mancozeb.',
    enText: 'Early Blight shows concentric target spots. Mulch soil to prevent rain splash and apply Mancozeb.',
    durationSec: 5.4,
    category: 'remedy',
  },

  // 5. Banana Remedies (5)
  sauti_banana_xanthomonas_wilt: {
    id: 'sauti_banana_xanthomonas_wilt',
    fileId: 'remedy_banana_xanthomonas_wilt.aac',
    swText: 'Mnyauko wa bakteria wa ndizi. Kata kigogo kimoja kilichoathirika, ondoa nundu kwa mti wenye panda, choma moto.',
    enText: 'Banana Xanthomonas Wilt. Practice Single Diseased Stem Removal (SDSR), debud with forked stick, sterilize tools.',
    durationSec: 6.3,
    category: 'remedy',
  },
  sauti_banana_black_sigatoka: {
    id: 'sauti_banana_black_sigatoka',
    fileId: 'remedy_banana_black_sigatoka.aac',
    swText: 'Sigatoka nyeusi ya ndizi. Kata majani yaliyoathirika na fukia chini, boresha mifereji ya maji bustanini.',
    enText: 'Black Sigatoka. De-leaf severely spotted leaves and bury them; improve drainage between mats.',
    durationSec: 5.6,
    category: 'remedy',
  },
  sauti_banana_fusarium_wilt_panama: {
    id: 'sauti_banana_fusarium_wilt_panama',
    fileId: 'remedy_banana_fusarium_wilt_panama.aac',
    swText: 'Mnyauko wa Panama huishi ardhini kwa miaka. Weka karantini, usichukue machipukizi kutoka shamba lenye ugonjwa.',
    enText: 'Panama Fusarium Wilt survives in soil for decades. Quarantine mat; never transplant suckers from infected zones.',
    durationSec: 6.4,
    category: 'remedy',
  },
  sauti_banana_bunchy_top: {
    id: 'sauti_banana_bunchy_top',
    fileId: 'remedy_banana_bunchy_top.aac',
    swText: 'Kilele cha ndizi huenezwa na vidukari. Nyunyiza mafuta ya taa au dawa ya wadudu kuua vidukari kisha ng’oa shina.',
    enText: 'Banana Bunchy Top Virus. Kill aphid vectors before digging out the entire diseased stool.',
    durationSec: 6.0,
    category: 'remedy',
  },
  sauti_banana_weevil: {
    id: 'sauti_banana_weevil',
    fileId: 'remedy_banana_weevil.aac',
    swText: 'Mundu wa ndizi hutoboa corm chini. Weka mitego ya magogo ya migomba iliyokatwa nusu na unga wa mwarobaini.',
    enText: 'Banana Weevil bores into the corm. Set split pseudostem traps and apply neem powder at the base.',
    durationSec: 5.7,
    category: 'remedy',
  },

  // 6. Potato Remedies (5)
  sauti_potato_late_blight: {
    id: 'sauti_potato_late_blight',
    fileId: 'remedy_potato_late_blight.aac',
    swText: 'Ukungu wa viazi mviringo. Inua matuta kwa udongo wa kutosha na nyunyiza Cymoxanil kabla ya kuanza kuoza.',
    enText: 'Potato Late Blight. Hill up soil ridges deeply over tubers and apply Cymoxanil plus Mancozeb.',
    durationSec: 5.7,
    category: 'remedy',
  },
  sauti_potato_bacterial_ring_rot: {
    id: 'sauti_potato_bacterial_ring_rot',
    fileId: 'remedy_potato_bacterial_ring_rot.aac',
    swText: 'Kuoza kwa duara la viazi. Panda viazi mbegu vilivyothibitishwa na disinfecting visu vya kukatia.',
    enText: 'Bacterial Ring Rot. Plant certified disease-free tubers and disinfect seed-cutting blades with bleach.',
    durationSec: 5.9,
    category: 'remedy',
  },
  sauti_potato_tuber_moth: {
    id: 'sauti_potato_tuber_moth',
    fileId: 'remedy_potato_tuber_moth.aac',
    swText: 'Nondo wa viazi hutaga mayai kwenye viazi vilivyo wazi. Funika kwa majani ya mkaratusi ghala na fanya matuta marefu.',
    enText: 'Potato Tuber Moth. Maintain high ridges in field and cover stored tubers with dry Eucalyptus leaves.',
    durationSec: 5.8,
    category: 'remedy',
  },
  sauti_potato_cyst_nematode: {
    id: 'sauti_potato_cyst_nematode',
    fileId: 'remedy_potato_cyst_nematode.aac',
    swText: 'Minyoo ya vivimbe vya viazi. Fanya mzunguko wa miaka mitano bila viazi au nyanya, weka mbolea ya samadi.',
    enText: 'Potato Cyst Nematode. Rotate non-solanaceous crops for 5 years and incorporate heavy organic compost.',
    durationSec: 6.0,
    category: 'remedy',
  },
  sauti_potato_blackleg_soft_rot: {
    id: 'sauti_potato_blackleg_soft_rot',
    fileId: 'remedy_potato_blackleg_soft_rot.aac',
    swText: 'Mguu mweusi wa viazi huanzia kwenye mbegu iliyo na unyevu. Panda mbegu nzima zisizokatwa na rekebisha mfereji.',
    enText: 'Potato Blackleg Soft Rot. Plant whole uncut seed tubers and avoid planting in waterlogged soils.',
    durationSec: 5.8,
    category: 'remedy',
  },

  // 7. Rice Remedies (5)
  sauti_rice_blast: {
    id: 'sauti_rice_blast',
    fileId: 'remedy_rice_blast.aac',
    swText: 'Kipupwe cha mpunga. Epuka mbolea ya urea iliyozidi, weka mbolea ya silikoni na nyunyiza Tricyclazole.',
    enText: 'Rice Blast. Avoid excessive nitrogen fertilizer, apply silicon nutrients, and spray Tricyclazole.',
    durationSec: 5.6,
    category: 'remedy',
  },
  sauti_rice_bacterial_leaf_blight: {
    id: 'sauti_rice_bacterial_leaf_blight',
    fileId: 'remedy_rice_bacterial_leaf_blight.aac',
    swText: 'Ugonjwa wa bakteria wa majani ya mpunga. Kausha shamba kwa siku chache na tumia dawa ya shaba.',
    enText: 'Bacterial Leaf Blight of Rice. Drain the paddy intermittently for aeration and apply copper hydroxide.',
    durationSec: 5.5,
    category: 'remedy',
  },
  sauti_rice_yellow_mottle: {
    id: 'sauti_rice_yellow_mottle',
    fileId: 'remedy_rice_yellow_mottle.aac',
    swText: 'Virusi vya madoa ya njano ya mpunga. Ng’oa miche ya kwanza yenye madoa na safisha nyasi kando ya mifereji.',
    enText: 'Rice Yellow Mottle Virus. Rogue infected seedlings immediately and eradicate grassy weed hosts along bunds.',
    durationSec: 5.9,
    category: 'remedy',
  },
  sauti_rice_african_rice_gall_midge: {
    id: 'sauti_rice_african_rice_gall_midge',
    fileId: 'remedy_rice_african_rice_gall_midge.aac',
    swText: 'Inzi wa vivimbe vya mpunga hufanya majani kuwa kama kitunguu. Panda mapema na linda nyigu wa asili.',
    enText: 'African Rice Gall Midge causes silver onion shoot galls. Plant synchronously early in rainy season.',
    durationSec: 5.7,
    category: 'remedy',
  },
  sauti_rice_stem_borer: {
    id: 'sauti_rice_stem_borer',
    fileId: 'remedy_rice_stem_borer.aac',
    swText: 'Kipekecha shina la mpunga husababisha panikoli kuwa nyeupe tupu. Jaza shamba maji baada ya kuvuna kuua funza.',
    enText: 'Rice Stem Borer causes whiteheads. Submerge stubble under water post-harvest to drown larvae.',
    durationSec: 5.8,
    category: 'remedy',
  },

  // 8. Beans Remedies (5)
  sauti_beans_bean_anthracnose: {
    id: 'sauti_beans_bean_anthracnose',
    fileId: 'remedy_beans_bean_anthracnose.aac',
    swText: 'Kimeta cha maharage huonyesha madoa meusi chini ya majani. Usipalilie kukiwa na umande na nyunyiza Mancozeb.',
    enText: 'Bean Anthracnose forms dark sunken vein lesions. Never weed when foliage is wet; apply Mancozeb.',
    durationSec: 5.8,
    category: 'remedy',
  },
  sauti_beans_angular_leaf_spot: {
    id: 'sauti_beans_angular_leaf_spot',
    fileId: 'remedy_beans_angular_leaf_spot.aac',
    swText: 'Madoa ya pembe ya majani ya maharage. Panda mbegu safi, fanya mzunguko na mahindi na nyunyiza Azoxystrobin.',
    enText: 'Angular Leaf Spot in beans. Use certified clean seed, rotate with maize, and spray Azoxystrobin.',
    durationSec: 5.7,
    category: 'remedy',
  },
  sauti_beans_bean_fly_stem_maggot: {
    id: 'sauti_beans_bean_fly_stem_maggot',
    fileId: 'remedy_beans_bean_fly_stem_maggot.aac',
    swText: 'Inzi wa shina la maharage hupasua shina chini. Inua udongo kufunika shina kusaidia kutoa mizizi mipya.',
    enText: 'Bean Fly Stem Maggot cracks the lower collar. Mound moist soil around stem bases to stimulate new roots.',
    durationSec: 5.9,
    category: 'remedy',
  },
  sauti_beans_bean_common_mosaic: {
    id: 'sauti_beans_bean_common_mosaic',
    fileId: 'remedy_beans_bean_common_mosaic.aac',
    swText: 'Virusi vya chule ya maharage. Dhibiti vidukari kwa sabuni ya mimea na usipande mbegu kutoka mmea mgonjwa.',
    enText: 'Bean Common Mosaic Virus. Suppress aphid vectors with potassium soap and rogue mottled plants.',
    durationSec: 5.5,
    category: 'remedy',
  },
  sauti_beans_bean_rust: {
    id: 'sauti_beans_bean_rust',
    fileId: 'remedy_beans_bean_rust.aac',
    swText: 'Kutu ya maharage hutokeza unga wa kahawia chini ya jani. Nyunyiza Tebuconazole au unga wa kiberiti.',
    enText: 'Bean Rust causes brown powdery pustules. Spray wettable sulfur powder or systemic Tebuconazole.',
    durationSec: 5.6,
    category: 'remedy',
  },

  // 9. Tea Remedies (5)
  sauti_tea_tea_red_spider_mite: {
    id: 'sauti_tea_tea_red_spider_mite',
    fileId: 'remedy_tea_tea_red_spider_mite.aac',
    swText: 'Utitiri mwekundu wa chai hufanya majani kuwa ya shaba. Nyunyiza maji yenye shinikizo kubwa au mafuta ya mwarobaini.',
    enText: 'Tea Red Spider Mite causes bronzing. Spray high pressure cold water mist or botanical neem extract.',
    durationSec: 5.7,
    category: 'remedy',
  },
  sauti_tea_blister_blight: {
    id: 'sauti_tea_blister_blight',
    fileId: 'remedy_tea_blister_blight.aac',
    swText: 'Kipupwe cha malengelenge ya chai. Punguza vivuli vya miti ili jua la asubuhi lipige vichaka, nyunyiza shaba.',
    enText: 'Tea Blister Blight. Thin shade trees for morning sunlight penetration; spray copper oxychloride after plucking.',
    durationSec: 5.9,
    category: 'remedy',
  },
  sauti_tea_black_rot: {
    id: 'sauti_tea_black_rot',
    fileId: 'remedy_tea_black_rot.aac',
    swText: 'Kuoza kweusi kwa majani ya chai. Kata na choma matawi yaliyosononeka na boresha mifereji ya maji.',
    enText: 'Black Rot in tea mats leaves together. Prune out infected branchlets and improve field air drainage.',
    durationSec: 5.5,
    category: 'remedy',
  },
  sauti_tea_tea_mosquito_bug: {
    id: 'sauti_tea_tea_mosquito_bug',
    fileId: 'remedy_tea_tea_mosquito_bug.aac',
    swText: 'Kunguni wa chai hutoboa machipukizi machanga. Vuna chai kwa mzunguko wa siku 7 hadi 10 ili kuondoa mayai.',
    enText: 'Tea Mosquito Bug punctures fresh shoots. Maintain strict 7-day plucking rounds to disrupt egg cycles.',
    durationSec: 5.8,
    category: 'remedy',
  },
  sauti_tea_grey_blight: {
    id: 'sauti_tea_grey_blight',
    fileId: 'remedy_tea_grey_blight.aac',
    swText: 'Kipupwe cha kijivu cha chai hushambulia majani yaliyojeruhiwa. Kuwa mwangalifu wakati wa kuchuma na nyunyiza Carbendazim.',
    enText: 'Tea Grey Blight invades mechanically damaged leaves. Minimize plucking wounds and maintain bush nutrition.',
    durationSec: 5.7,
    category: 'remedy',
  },

  // 10. Sorghum Remedies (5)
  sauti_sorghum_sorghum_head_smut: {
    id: 'sauti_sorghum_sorghum_head_smut',
    fileId: 'remedy_sorghum_sorghum_head_smut.aac',
    swText: 'Koga la kichwa cha mtama hufunika ushungi mzima kwa unga mweusi. Weka mfuko kichwani kabla ya kukata na choma moto.',
    enText: 'Sorghum Head Smut transforms heads into black spore masses. Bag infected heads before cutting to prevent spore spread.',
    durationSec: 6.2,
    category: 'remedy',
  },
  sauti_sorghum_sorghum_anthracnose: {
    id: 'sauti_sorghum_sorghum_anthracnose',
    fileId: 'remedy_sorghum_sorghum_anthracnose.aac',
    swText: 'Kimeta cha mtama huonyesha madoa ya duara na uwekundu katikati ya jani. Panda aina kinzani kama Macia au Gadam.',
    enText: 'Sorghum Anthracnose causes circular leaf lesions with red midribs. Plant resistant varieties like Macia or Gadam.',
    durationSec: 5.9,
    category: 'remedy',
  },
  sauti_sorghum_sorghum_shoot_fly: {
    id: 'sauti_sorghum_sorghum_shoot_fly',
    fileId: 'remedy_sorghum_sorghum_shoot_fly.aac',
    swText: 'Inzi wa chipukizi la mtama huua jani la kati. Panda mapema mwanzoni kabisa mwa mvua na tibu mbegu kabla ya kupanda.',
    enText: 'Sorghum Shoot Fly causes deadheart in seedlings. Sow early at rain onset and use insecticidal seed dressing.',
    durationSec: 5.8,
    category: 'remedy',
  },
  sauti_sorghum_striga_weed_parasite: {
    id: 'sauti_sorghum_striga_weed_parasite',
    fileId: 'remedy_sorghum_striga_weed_parasite.aac',
    swText: 'Kwekwe vimelea cha kidozi Striga hunyonya mizizi ya mtama. Panda zao la Desmodium katikati na ng’oa kwekwe kabla ya kutoa mbegu.',
    enText: 'Striga witchweed parasitizes sorghum roots. Intercrop with Desmodium under push-pull and pull striga before flowering.',
    durationSec: 6.3,
    category: 'remedy',
  },
  sauti_sorghum_sorghum_ergot: {
    id: 'sauti_sorghum_sorghum_ergot',
    fileId: 'remedy_sorghum_sorghum_ergot.aac',
    swText: 'Ugonjwa wa asali ya mtama hutiririsha utomvu mtamu kisha kuwa miili migumu meusi. Epuka kupanda kwa kuchelewa.',
    enText: 'Sorghum Ergot exudes sticky sweet honeydew. Synchronize planting to avoid cool rainy weather during flowering.',
    durationSec: 5.9,
    category: 'remedy',
  },
};

// ============================================================================
// 3. PEST & PATHOGEN KNOWLEDGE BASE (TOP 50 EAST AFRICAN TARGETS)
// ============================================================================

export const PEST_KNOWLEDGE_BASE: Record<StapleCrop, PestTarget[]> = {
  // 1. MAIZE
  maize: [
    {
      id: 'fall_armyworm',
      cropId: 'maize',
      nameSw: 'Funza wa Jeshi',
      nameEn: 'Fall Armyworm',
      scientificName: 'Spodoptera frugiperda',
      urgency: 'HIGH',
      affectedParts: ['leaf', 'cob_fruit', 'stem'],
      primarySymptoms: [
        'ragged_holes',
        'sawdust_frass',
        'leaf_whorl_damage',
        'ear_rot',
      ],
      organicControlSw:
        'Weka majivu safi ya jiko au mchanga kwenye kiini cha majani (whorl). Tumia mafuta ya mwarobaini au dondoo ya pilipili.',
      organicControlEn:
        'Apply fine dry wood ash or sand directly into the leaf whorl. Spray aqueous neem kernel extract or chili drench.',
      chemicalControl: {
        activeIngredient: 'Emamectin Benzoate 5% SG',
        tradeNameExample: 'Prove 1.92 EC / Ampligo',
        phiDays: 14,
        swText:
          'Nyunyiza Emamectin Benzoate au Chlorantraniliprole majira ya jioni funza wanapojitokeza kula.',
        enText:
          'Spray Emamectin Benzoate or Chlorantraniliprole during late evening when larvae actively feed.',
        precautionsSw:
          'Vaa nguo za kujikinga (PPE). Usinyunyize karibu na vyanzo vya maji au nyuki wanaochavusha.',
        precautionsEn:
          'Wear full PPE. Toxic to bees and aquatic organisms; avoid spraying during active honeybee flight.',
        toxicToPollinators: true,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_maize_fall_armyworm',
    },
    {
      id: 'maize_lethal_necrosis',
      cropId: 'maize',
      nameSw: 'Ugonjwa wa Unyaufu wa Mahindi (MLND)',
      nameEn: 'Maize Lethal Necrosis Disease',
      scientificName: 'MCMV + SCMV Complex',
      urgency: 'EMERGENCY',
      affectedParts: ['leaf', 'stem', 'cob_fruit'],
      primarySymptoms: [
        'bleached_margins',
        'leaf_necrosis',
        'severe_stunting',
        'barren_cobs',
        'premature_drying',
      ],
      organicControlSw:
        'Ng’oa na choma moto mimea yote iliyoathirika. Panda mbegu zilizoidhinishwa pekee na weka mzunguko wa mazao.',
      organicControlEn:
        'Immediately rogue and burn infected plants. Sow only certified virus-free seed and rotate with non-cereals.',
      chemicalControl: {
        activeIngredient: 'Imidacloprid (for insect vectors)',
        tradeNameExample: 'Confidor 200 SL',
        phiDays: 21,
        swText:
          'Hakuna tiba ya kemikali kwa virusi. Dhibiti wadudu waenezao (thrips na aphid) kwa Imidacloprid.',
        enText:
          'No curative chemical exists for viruses. Suppress vector thrips and aphids using Imidacloprid.',
        precautionsSw:
          'Dawa ya wadudu inapaswa kutumiwa kwa tahadhari ili kuzuia ukinzani wa wadudu.',
        precautionsEn:
          'Rotate insecticide chemical classes to prevent vector resistance. Toxic to beneficial pollinators.',
        toxicToPollinators: true,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_maize_lethal_necrosis',
    },
    {
      id: 'maize_stem_borer',
      cropId: 'maize',
      nameSw: 'Kipekecha Shina la Mahindi',
      nameEn: 'Maize Stem Borer',
      scientificName: 'Busseola fusca',
      urgency: 'MEDIUM',
      affectedParts: ['stem', 'leaf'],
      primarySymptoms: [
        'stem_bore_holes',
        'deadheart_wilting',
        'internal_stem_frass',
      ],
      organicControlSw:
        'Teknolojia ya Push-Pull: panda Desmodium katikati ya mistari na nyasi za tembo (Napier) kingazoni.',
      organicControlEn:
        'Implement Push-Pull strategy with Desmodium intercrop and Napier grass border traps.',
      chemicalControl: {
        activeIngredient: 'Deltamethrin 0.5% Granules',
        tradeNameExample: 'Bulldock / Decis',
        phiDays: 14,
        swText:
          'Weka chembechembe za Deltamethrin kwenye kiini cha mmea wakati mmea una urefu wa magoti.',
        enText:
          'Place Deltamethrin granules directly into funnel whorls when plants reach knee height.',
        precautionsSw:
          'Usinyunyize mchana jua kali; hakikisha chembechembe hazipeperushwi na upepo.',
        precautionsEn:
          'Apply under calm wind conditions; avoid ingestion and direct contact with skin.',
        toxicToPollinators: false,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_maize_stem_borer',
    },
    {
      id: 'gray_leaf_spot',
      cropId: 'maize',
      nameSw: 'Madoa ya Kijivu ya Majani',
      nameEn: 'Gray Leaf Spot',
      scientificName: 'Cercospora zeae-maydis',
      urgency: 'MEDIUM',
      affectedParts: ['leaf'],
      primarySymptoms: [
        'rectangular_spots',
        'gray_leaf_blight',
        'vein_bounded_lesions',
      ],
      organicControlSw:
        'Fukia mabaki ya mazao ardhini baada ya kuvuna. Panda aina za mbegu zenye ustahimilivu na fanya mzunguko na mikunde.',
      organicControlEn:
        'Plow under crop residues after harvest. Utilize tolerant hybrids and rotate with legumes.',
      chemicalControl: {
        activeIngredient: 'Azoxystrobin + Difenoconazole',
        tradeNameExample: 'Amistar Top',
        phiDays: 21,
        swText:
          'Nyunyiza dawa ya kuvu wakati madoa ya kwanza yanapoanza kuonekana kwenye majani ya chini.',
        enText:
          'Apply strobilurin/triazole fungicide at the first sign of lower canopy lesions prior to tasseling.',
        precautionsSw: 'Vaa miwani ya usalama na glavu kuzuia kero ya macho.',
        precautionsEn:
          'Wear eye protection and nitrile gloves to prevent irritation.',
        toxicToPollinators: false,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_maize_gray_leaf_spot',
    },
    {
      id: 'maize_streak_virus',
      cropId: 'maize',
      nameSw: 'Virusi vya Michirizi ya Mahindi (MSV)',
      nameEn: 'Maize Streak Virus',
      scientificName: 'Maize streak virus (MSV)',
      urgency: 'HIGH',
      affectedParts: ['leaf', 'stem'],
      primarySymptoms: [
        'chlorotic_streaks',
        'stunting',
        'yellow_stripes',
        'small_ears',
      ],
      organicControlSw:
        'Panda mapema mara tu mvua inapoanza. Ng’oa magugu yote jamii ya nyasi karibu na shamba.',
      organicControlEn:
        'Plant synchronously with the earliest rains. Eliminate graminaceous weeds bordering the field.',
      chemicalControl: {
        activeIngredient: 'Imidacloprid (Seed Treatment)',
        tradeNameExample: 'Gaucho 600 FS',
        phiDays: 14,
        swText:
          'Tibu mbegu kabla ya kupanda ili kuua wadudu warukao (Cicadulina) wanaosambaza virusi.',
        enText:
          'Dress seed with systemic neonicotinoid to protect young shoots from leafhopper feeding.',
        precautionsSw:
          'Kamwe usitumie mbegu zilizotiwa dawa kwa chakula cha binadamu au mifugo.',
        precautionsEn:
          'Treated seed is poisonous; strictly forbid human and animal consumption.',
        toxicToPollinators: true,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_maize_streak_virus',
    },
  ],

  // 2. COFFEE
  coffee: [
    {
      id: 'coffee_berry_borer',
      cropId: 'coffee',
      nameSw: 'Kipekecha Beri za Kahawa',
      nameEn: 'Coffee Berry Borer',
      scientificName: 'Hypothenemus hampei',
      urgency: 'HIGH',
      affectedParts: ['cob_fruit'],
      primarySymptoms: [
        'berry_hole',
        'tunneling',
        'premature_drop',
        'blackened_beans',
      ],
      organicControlSw:
        'Kusanya beri zote zilizoanguka ardhini (usafi wa shamba). Weka mitego ya Brocap yenye mchanganyiko wa pombe.',
      organicControlEn:
        'Strip post-harvest berries and collect fallen ground cherry. Install Brocap alcohol bottle traps.',
      chemicalControl: {
        activeIngredient: 'Beauveria bassiana / Chlorpyrifos',
        tradeNameExample: 'Broadstrike / Botanigard',
        phiDays: 21,
        swText:
          'Nyunyiza bio-dawa ya Beauveria bassiana au kemikali ndani ya siku 90-120 baada ya maua kutunga.',
        enText:
          'Spray entomopathogenic Beauveria bassiana or approved chemical within 90-120 days post-flowering.',
        precautionsSw:
          'Usipulize wakati nyuki wanachavusha maua ya kahawa. Vaa mavazi ya kujilinda kikamilifu.',
        precautionsEn:
          'Avoid application during active bloom to safeguard pollinators. Full protective clothing mandatory.',
        toxicToPollinators: true,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_coffee_berry_borer',
    },
    {
      id: 'coffee_leaf_rust',
      cropId: 'coffee',
      nameSw: 'Kutu ya Majani ya Kahawa',
      nameEn: 'Coffee Leaf Rust',
      scientificName: 'Hemileia vastatrix',
      urgency: 'HIGH',
      affectedParts: ['leaf'],
      primarySymptoms: [
        'orange_rust_powder',
        'leaf_drop',
        'yellow_leaf_spots',
        'defoliation',
      ],
      organicControlSw:
        'Punguza matawi ili kuruhusu mwanga na hewa. Nyunyiza mchanganyiko wa shaba na chokaa (Bordeaux mixture).',
      organicControlEn:
        'Prune dense canopies to improve sunlight and air circulation. Apply preventive copper Bordeaux mixture.',
      chemicalControl: {
        activeIngredient: 'Copper Oxychloride 50% WP / Triadimefon',
        tradeNameExample: 'Kocide 2000 / Bayleton',
        phiDays: 21,
        swText:
          'Nyunyiza dawa ya shaba kabla ya kuanza kwa msimu wa mvua ili kuzuia viini kuota.',
        enText:
          'Apply preventive Copper Oxychloride prior to the onset of the seasonal rains.',
        precautionsSw:
          'Zuia kuvuta vumbi la shaba; tumia barakoa ya kuzuia vumbi.',
        precautionsEn:
          'Do not inhale copper dust; respirator mask required during mixing.',
        toxicToPollinators: false,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_coffee_leaf_rust',
    },
    {
      id: 'coffee_wilt_disease',
      cropId: 'coffee',
      nameSw: 'Mnyauko wa Kahawa',
      nameEn: 'Coffee Wilt Disease',
      scientificName: 'Gibberella xylarioides',
      urgency: 'EMERGENCY',
      affectedParts: ['stem', 'leaf', 'root'],
      primarySymptoms: [
        'vascular_staining',
        'sudden_wilting',
        'dieback',
        'blue_black_wood_stain',
      ],
      organicControlSw:
        'Ng’oa mti wote mzima, choma moto shambani pamoja na mizizi. Disinfect visu na zana zote kwa moto au jiki.',
      organicControlEn:
        'Completely uproot and burn the affected tree in-situ. Sterilize shears and machetes with fire or bleach.',
      chemicalControl: {
        activeIngredient: 'None (Systemic fungal vascular infection)',
        tradeNameExample: 'No Chemical Cure',
        phiDays: 0,
        swText:
          'Hakuna dawa ya kemikali inayoweza kuponya ugonjwa huu. Zuia kueneza kwa zana za kukatia.',
        enText:
          'No chemical cure exists. Prevent cross-contamination by strict farm hygiene and resistant Robusta clones.',
        precautionsSw:
          'Usiwahi kusafirisha miche au udongo kutoka shamba lililoambukizwa.',
        precautionsEn:
          'Quarantine infected area; never move rootstock or soil out of the farm parcel.',
        toxicToPollinators: false,
        ppeRequired: false,
      },
      audioPromptId: 'sauti_coffee_wilt_disease',
    },
    {
      id: 'coffee_berry_disease',
      cropId: 'coffee',
      nameSw: 'Chule ya Kahawa (CBD)',
      nameEn: 'Coffee Berry Disease',
      scientificName: 'Colletotrichum kahawae',
      urgency: 'HIGH',
      affectedParts: ['cob_fruit', 'flower'],
      primarySymptoms: [
        'sunken_anthracnose_lesions',
        'mummified_berries',
        'dark_berry_scabs',
      ],
      organicControlSw:
        'Punguza matawi yaliyokufa na dhibiti kivuli. Panda aina sugu kama Ruiru 11 au Batian.',
      organicControlEn:
        'Prune out dead wood and optimize shade trees. Plant resistant cultivars like Ruiru 11 or Batian.',
      chemicalControl: {
        activeIngredient: 'Copper Hydroxide + Tebuconazole',
        tradeNameExample: 'Kocide / Folicur',
        phiDays: 28,
        swText:
          'Nyunyiza dawa mara tu baada ya maua kupukutika na beri changa zinapoanza kuumbika.',
        enText:
          'Commence protective spray program immediately following pinhead cherry formation.',
        precautionsSw: 'Zingatia muda wa siku 28 kabla ya kuchuma kahawa.',
        precautionsEn:
          'Maintain strict 28-day pre-harvest interval before cherry harvesting.',
        toxicToPollinators: false,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_coffee_berry_disease',
    },
    {
      id: 'antestia_bug',
      cropId: 'coffee',
      nameSw: 'Kunguni wa Kahawa',
      nameEn: 'Antestia Bug',
      scientificName: 'Antestiopsis orbitalis',
      urgency: 'MEDIUM',
      affectedParts: ['cob_fruit', 'flower', 'leaf'],
      primarySymptoms: [
        'biting_damage',
        'bean_blackening',
        'flower_drop',
        'fan_branching',
      ],
      organicControlSw:
        'Punguza matawi ya ndani ya mti ili kuingiza jua. Fuga kuku shambani au tumia dondoo ya pareto.',
      organicControlEn:
        'Prune interior suckers to open canopy to full sun. Allow poultry to forage or spray natural pyrethrum.',
      chemicalControl: {
        activeIngredient: 'Lambda-cyhalothrin 5% EC',
        tradeNameExample: 'Karate 5 EC',
        phiDays: 14,
        swText:
          'Nyunyiza Lambda-cyhalothrin iwapo hesabu inazidi kunguni 2 kwa kila mti.',
        enText:
          'Apply Lambda-cyhalothrin when scouting exceeds threshold of 2 bugs per coffee tree.',
        precautionsSw: 'Hatari kubwa kwa nyuki. Nyunyiza wakati nyuki wametulia.',
        precautionsEn:
          'Extremely toxic to honeybees. Only spray during twilight or non-blooming periods.',
        toxicToPollinators: true,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_coffee_antestia_bug',
    },
  ],

  // 3. CASSAVA
  cassava: [
    {
      id: 'cassava_brown_streak',
      cropId: 'cassava',
      nameSw: 'Michirizi ya Kahawia ya Muhogo (CBSD)',
      nameEn: 'Cassava Brown Streak Disease',
      scientificName: 'Cassava brown streak virus (CBSV)',
      urgency: 'EMERGENCY',
      affectedParts: ['root', 'stem', 'leaf'],
      primarySymptoms: [
        'root_corky_necrosis',
        'brown_stripes_radial',
        'constriction',
        'stem_streaks',
      ],
      organicControlSw:
        'Panda vipandikizi safi kutoka kwa wazalishaji waliothibitishwa. Ng’oa mmea wote unaoonyesha dalili za njano kwenye mishipa.',
      organicControlEn:
        'Plant only certified clean stem cuttings. Rogue and destroy plants showing chlorotic feathery vein symptoms.',
      chemicalControl: {
        activeIngredient: 'None (Virus transmitted by whiteflies)',
        tradeNameExample: 'No Direct Chemical Cure',
        phiDays: 0,
        swText:
          'Hakuna dawa ya mizizi ya muhogo. Dhibiti nzi weupe (whiteflies) unaweza kupunguza kuenea.',
        enText:
          'No chemical remedies root necrosis. Targeted whitefly vector suppression reduces field spread.',
        precautionsSw:
          'Usiwahi kutumia machipukizi kutoka shamba lililoathirika.',
        precautionsEn:
          'Strictly prohibit sharing of vegetative planting material from infected zones.',
        toxicToPollinators: false,
        ppeRequired: false,
      },
      audioPromptId: 'sauti_cassava_brown_streak',
    },
    {
      id: 'cassava_mosaic_disease',
      cropId: 'cassava',
      nameSw: 'Magonjwa ya Chule ya Muhogo (CMD)',
      nameEn: 'Cassava Mosaic Disease',
      scientificName: 'African cassava mosaic virus (ACMV)',
      urgency: 'HIGH',
      affectedParts: ['leaf', 'stem'],
      primarySymptoms: [
        'mosaic_pattern',
        'leaf_distortion',
        'curling',
        'stunting',
      ],
      organicControlSw:
        'Panda aina sugu zilizoidhinishwa (kama Kiroba, Mkombozi). Ng’oa mara moja miche yote michanga yenye majani yaliyosinyaa.',
      organicControlEn:
        'Plant resistant improved varieties (e.g. Kiroba, Mkombozi). Systematically rogue infected seedlings.',
      chemicalControl: {
        activeIngredient: 'Potassium salts of fatty acids / Imidacloprid',
        tradeNameExample: 'Savona / Confidor (for whitefly vector)',
        phiDays: 14,
        swText:
          'Dhibiti nzi weupe wanaoruka kwa sabuni maalum ya kilimo au Imidacloprid.',
        enText:
          'Target whitefly vectors on leaf undersides using insecticidal soaps or systemic Imidacloprid.',
        precautionsSw: 'Vaa miwani ya usalama na glavu wakati wa kunyunyiza.',
        precautionsEn: 'Wear protective goggles and gloves during application.',
        toxicToPollinators: true,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_cassava_mosaic_disease',
    },
    {
      id: 'cassava_bacterial_blight',
      cropId: 'cassava',
      nameSw: 'Kipupwe cha Bakteria ya Muhogo',
      nameEn: 'Cassava Bacterial Blight',
      scientificName: 'Xanthomonas axonopodis pv. manihotis',
      urgency: 'HIGH',
      affectedParts: ['leaf', 'stem'],
      primarySymptoms: [
        'water_soaked_spots',
        'leaf_blight',
        'gum_exudate',
        'dieback',
      ],
      organicControlSw:
        'Kata sehemu zilizoathirika na choma moto. Fanya mzunguko wa mazao na tumia vipandikizi visivyo na maambukizi.',
      organicControlEn:
        'Prune blighted stem tops and burn. Rotate fields and select stem cuttings from clean parent plots.',
      chemicalControl: {
        activeIngredient: 'Copper Oxychloride 50% WP',
        tradeNameExample: 'Cobox / Cuprocaffaro',
        phiDays: 14,
        swText:
          'Nyunyiza dawa ya shaba kupunguza kasi ya maambukizi ya bakteria wakati wa unyevu mwingi.',
        enText:
          'Apply preventive copper-based bactericide during high humidity flush periods.',
        precautionsSw:
          'Epuka kunyunyiza kabla ya mvua kubwa ili dawa isisafishwe.',
        precautionsEn:
          'Allow adequate drying time before anticipated heavy rainfall.',
        toxicToPollinators: false,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_cassava_bacterial_blight',
    },
    {
      id: 'cassava_green_mite',
      cropId: 'cassava',
      nameSw: 'Utitiri wa Kijani wa Muhogo',
      nameEn: 'Cassava Green Mite',
      scientificName: 'Mononychellus tanajoa',
      urgency: 'MEDIUM',
      affectedParts: ['leaf'],
      primarySymptoms: [
        'green_mite_speckles',
        'bronzing',
        'candle_stick',
        'leaf_drop',
      ],
      organicControlSw:
        'Nyunyiza dondoo ya mbegu za mwarobaini au sabuni ya asili. Hifadhi adui wa asili wa utitiri.',
      organicControlEn:
        'Spray aqueous neem extract or organic soap solution. Conserve biological predatory phytoseiid mites.',
      chemicalControl: {
        activeIngredient: 'Abamectin 1.8% EC',
        tradeNameExample: 'Dynamec 1.8 EC',
        phiDays: 7,
        swText:
          'Nyunyiza Abamectin chini ya majani wakati wa kiangazi utitiri unapozaliana kwa wingi.',
        enText:
          'Apply Abamectin thoroughly to leaf undersides during dry seasonal flare-ups.',
        precautionsSw: 'Hatari kwa viumbe vya majini; usimwage kwenye mifereji.',
        precautionsEn:
          'Toxic to fish and aquatic life; do not contaminate irrigation canals.',
        toxicToPollinators: true,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_cassava_green_mite',
    },
    {
      id: 'cassava_mealybug',
      cropId: 'cassava',
      nameSw: 'Vidukari vya Muhogo',
      nameEn: 'Cassava Mealybug',
      scientificName: 'Phenacoccus manihoti',
      urgency: 'MEDIUM',
      affectedParts: ['leaf', 'stem'],
      primarySymptoms: [
        'white_wax_clusters',
        'bunchy_top',
        'stunting',
        'curled_leaves',
      ],
      organicControlSw:
        'Tumia maji yenye shinikizo kuondoa nta nyeupe. Weka nyigu wa kibaolojia (Anagyrus lopezi).',
      organicControlEn:
        'Blast clusters with high-pressure water spray. Introduce or protect Anagyrus lopezi parasitic wasps.',
      chemicalControl: {
        activeIngredient: 'Deltamethrin / Potassium Soap',
        tradeNameExample: 'Decis 2.5 EC',
        phiDays: 14,
        swText:
          'Nyunyiza Deltamethrin iliyochanganywa na sabuni kidogo ili kupenya nta ya unga mweupe.',
        enText:
          'Apply synthetic pyrethroid with a non-ionic wetting agent to penetrate waxy secretions.',
        precautionsSw: 'Vaa barakoa na nguo ndefu kuzuia ngozi kuwashwa.',
        precautionsEn:
          'Wear protective overalls and mask to avoid cutaneous irritation.',
        toxicToPollinators: true,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_cassava_mealybug',
    },
  ],

  // 4. TOMATO
  tomato: [
    {
      id: 'tomato_late_blight',
      cropId: 'tomato',
      nameSw: 'Kipupwe Kikavu cha Nyanya',
      nameEn: 'Tomato Late Blight',
      scientificName: 'Phytophthora infestans',
      urgency: 'EMERGENCY',
      affectedParts: ['leaf', 'stem', 'cob_fruit'],
      primarySymptoms: [
        'water_soaked_blight',
        'white_fuzzy_mold',
        'rapid_rot',
        'greasy_fruit_lesions',
        'brown_fruit_rot',
      ],
      organicControlSw:
        'Kata majani ya chini ili yasiguse udongo. Epuka kumwagilia kwa mfumo wa kunyunyizia juu ya majani; nyunyiza dawa ya shaba.',
      organicControlEn:
        'Strip lower leaves touching soil. Avoid overhead sprinklers; spray copper fungicide as preventative.',
      chemicalControl: {
        activeIngredient: 'Metalaxyl 8% + Mancozeb 64% WP',
        tradeNameExample: 'Ridomil Gold MZ',
        phiDays: 7,
        swText:
          'Nyunyiza Ridomil Gold mara moja ugonjwa unapoanza, hasa wakati wa mawingu na mvua.',
        enText:
          'Apply systemic Metalaxyl + Mancozeb curative fungicide upon first lesion appearance during cool wet weather.',
        precautionsSw:
          'Zingatia siku 7 za usalama kabla ya kuvuna na kuuza sokoni.',
        precautionsEn:
          'Observe strict 7-day PHI prior to picking fruit for market.',
        toxicToPollinators: false,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_tomato_late_blight',
    },
    {
      id: 'tuta_absoluta',
      cropId: 'tomato',
      nameSw: 'Kipekecha Nyanya (Tuta Absoluta)',
      nameEn: 'Tomato Leafminer',
      scientificName: 'Phthorimaea absoluta',
      urgency: 'EMERGENCY',
      affectedParts: ['leaf', 'stem', 'cob_fruit'],
      primarySymptoms: [
        'transparent_leaf_mines',
        'frass_in_mines',
        'blotches',
        'fruit_entry_holes',
        'internal_mining',
      ],
      organicControlSw:
        'Weka mitego ya pheromone (Delta traps) na mitego ya maji yenye taa usiku. Nyunyiza Bacillus thuringiensis (Bt).',
      organicControlEn:
        'Install sex pheromone delta traps and light water pans. Spray biological Bacillus thuringiensis (Bt).',
      chemicalControl: {
        activeIngredient: 'Chlorantraniliprole 18.5% SC / Spinosad',
        tradeNameExample: 'Coragen 20 SC / Tracer',
        phiDays: 3,
        swText:
          'Nyunyiza Coragen au Spinosad mapema asubuhi kabla nondo hawajajificha.',
        enText:
          'Spray translaminar Chlorantraniliprole or Spinosad targeting early instar leaf mines.',
        precautionsSw:
          'Badilisha kundi la dawa ili kuzuia nondo kuzoea kemikali.',
        precautionsEn:
          'Strictly rotate insecticide IRAC groups to prevent rapid resistance buildup.',
        toxicToPollinators: true,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_tomato_tuta_absoluta',
    },
    {
      id: 'bacterial_wilt',
      cropId: 'tomato',
      nameSw: 'Mnyauko wa Bakteria',
      nameEn: 'Bacterial Wilt',
      scientificName: 'Ralstonia solanacearum',
      urgency: 'EMERGENCY',
      affectedParts: ['stem', 'root', 'leaf'],
      primarySymptoms: [
        'sudden_wilting',
        'vascular_browning',
        'bacterial_streaming',
        'green_wilting',
      ],
      organicControlSw:
        'Ng’oa mti wote na tupa mbali. Fanya mzunguko wa miaka 3 bila mazao jamii ya nyanya, viazi au pilipili; tumia miche iliyopandikizwa.',
      organicControlEn:
        'Rogue infected plants immediately. Practice 3-year rotation away from Solanaceae; use grafted resistant rootstocks.',
      chemicalControl: {
        activeIngredient: 'None (Soil-borne vascular bacterial infection)',
        tradeNameExample: 'No Curative Chemical',
        phiDays: 0,
        swText:
          'Hakuna dawa ya kemikali ya kumwaga ardhini kuponya. Fanya udongo kuwa na hewa na chokaa.',
        enText:
          'No chemical soil drenches cure Ralstonia. Soil solarization and liming help lower inoculum.',
        precautionsSw:
          'Maji ya umwagiliaji yasipite kutoka shamba lenye ugonjwa kwenda lingine.',
        precautionsEn:
          'Prevent irrigation runoff from infected parcels into uninfected fields.',
        toxicToPollinators: false,
        ppeRequired: false,
      },
      audioPromptId: 'sauti_tomato_bacterial_wilt',
    },
    {
      id: 'tomato_yellow_leaf_curl',
      cropId: 'tomato',
      nameSw: 'Kujikunja Majani ya Njano (TYLCV)',
      nameEn: 'Tomato Yellow Leaf Curl Virus',
      scientificName: 'Tomato yellow leaf curl virus',
      urgency: 'HIGH',
      affectedParts: ['leaf', 'stem'],
      primarySymptoms: [
        'yellow_leaf_curl',
        'upward_cupping',
        'bushy_growth',
        'flower_abortion',
      ],
      organicControlSw:
        'Weka matandazo ya fedha (reflective mulch) kuzuia nzi weupe kutua. Tumia mitego ya gundi ya rangi ya manjano.',
      organicControlEn:
        'Use reflective silver plastic mulch to deter landing whiteflies. Install yellow sticky boards.',
      chemicalControl: {
        activeIngredient: 'Acetamiprid 20% SP / Imidacloprid',
        tradeNameExample: 'Mospilan 20 SP',
        phiDays: 7,
        swText:
          'Nyunyiza Acetamiprid ili kuua nzi weupe wanaobeba virusi hivi.',
        enText:
          'Apply systemic neonicotinoid targeting whitefly nymphs under foliage.',
        precautionsSw: 'Usinyunyize wakati maua yamefunguka na nyuki wanazuru.',
        precautionsEn:
          'Do not apply during peak blossom visitation by honeybees.',
        toxicToPollinators: true,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_tomato_yellow_leaf_curl',
    },
    {
      id: 'early_blight',
      cropId: 'tomato',
      nameSw: 'Kipupwe cha Mapema',
      nameEn: 'Early Blight',
      scientificName: 'Alternaria solani',
      urgency: 'MEDIUM',
      affectedParts: ['leaf', 'stem', 'cob_fruit'],
      primarySymptoms: [
        'target_rings',
        'concentric_circles',
        'yellow_halo',
        'stem_cankers',
      ],
      organicControlSw:
        'Tandaza nyasi kavu chini ya mimea kuzuia maji ya udongo kurukia majani. Kata majani ya chini yenye madoa.',
      organicControlEn:
        'Mulch soil bed with clean dry grass to prevent rain splash. Prune defoliated lower branches.',
      chemicalControl: {
        activeIngredient: 'Mancozeb 80% WP / Chlorothalonil',
        tradeNameExample: 'Dithane M-45',
        phiDays: 7,
        swText:
          'Nyunyiza Mancozeb kila baada ya siku 7 hadi 10 wakati wa vipindi vya unyevu.',
        enText:
          'Apply protectant Mancozeb on a 7-10 day schedule during humid growth flushes.',
        precautionsSw:
          'Vaa barakoa ya kuzuia vumbi wakati wa kuchanganya dawa.',
        precautionsEn:
          'Dust mask and goggles required during powder measurement and tank mixing.',
        toxicToPollinators: false,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_tomato_early_blight',
    },
  ],

  // 5. BANANA
  banana: [
    {
      id: 'banana_xanthomonas_wilt',
      cropId: 'banana',
      nameSw: 'Mnyauko wa Bakteria wa Ndizi (BXW)',
      nameEn: 'Banana Xanthomonas Wilt',
      scientificName: 'Xanthomonas vasicola pv. musacearum',
      urgency: 'EMERGENCY',
      affectedParts: ['leaf', 'stem', 'cob_fruit', 'flower'],
      primarySymptoms: [
        'yellow_bacterial_ooze',
        'internal_browning',
        'wilting',
        'premature_fruit_ripening',
        'brown_staining_pulp',
      ],
      organicControlSw:
        'Kata kigogo kimoja kilichoathirika pekee (SDSR). Vunja nundu ya maua kwa mti wenye panda mara tu ndizi zote zinapotoka. Choma zana kwa moto.',
      organicControlEn:
        'Single Diseased Stem Removal (SDSR). Debud male floral buds using a forked wooden stick. Flame-sterilize tools.',
      chemicalControl: {
        activeIngredient: 'None (Systemic bacterial wilt)',
        tradeNameExample: 'No Chemical Cure',
        phiDays: 0,
        swText:
          'Hakuna kemikali ya kuponya. Dhibiti usafi wa shamba na disinfecting mapanga kwa jiki au moto.',
        enText:
          'No curative bactericide. Strictly disinfect cutting machetes with sodium hypochlorite (bleach) or flame.',
        precautionsSw:
          'Usiwahi kutumia panga lililokata mgomba mgonjwa kwenye mgomba mzima bila kulisafisha.',
        precautionsEn:
          'Never use unsterilized machetes between different banana stools.',
        toxicToPollinators: false,
        ppeRequired: false,
      },
      audioPromptId: 'sauti_banana_xanthomonas_wilt',
    },
    {
      id: 'black_sigatoka',
      cropId: 'banana',
      nameSw: 'Sigatoka Nyeusi',
      nameEn: 'Black Sigatoka',
      scientificName: 'Pseudocercospora fijiensis',
      urgency: 'HIGH',
      affectedParts: ['leaf'],
      primarySymptoms: [
        'black_streaks',
        'leaf_necrosis',
        'premature_leaf_death',
        'leaf_skirt',
      ],
      organicControlSw:
        'Kata majani yote yaliyoathirika na fukia chini au tandaza yakauke. Boresha upandaji kwa kuacha nafasi ya mita 3 kwa 3.',
      organicControlEn:
        'De-leaf severely necrotic leaves and place them face-down. Widen plant spacing to 3m x 3m for airflow.',
      chemicalControl: {
        activeIngredient: 'Propiconazole 25% EC / Mancozeb',
        tradeNameExample: 'Tilt 250 EC',
        phiDays: 14,
        swText:
          'Nyunyiza dawa ya kuvu iliyochanganywa na mafuta ya madini (mineral oil) wakati wa majira ya mvua.',
        enText:
          'Apply systemic triazole mixed with agricultural mineral oil during active rainfall flushes.',
        precautionsSw:
          'Zingatia usalama wa mikondo ya maji inayopita migombani.',
        precautionsEn:
          'Prevent drift into drainage ditches and nearby water sources.',
        toxicToPollinators: false,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_banana_black_sigatoka',
    },
    {
      id: 'fusarium_wilt_panama',
      cropId: 'banana',
      nameSw: 'Mnyauko wa Panama (Fusarium)',
      nameEn: 'Fusarium Wilt Tropical Race',
      scientificName: 'Fusarium oxysporum f. sp. cubense',
      urgency: 'EMERGENCY',
      affectedParts: ['root', 'stem', 'leaf'],
      primarySymptoms: [
        'yellowing_lower_leaves',
        'petiole_buckling',
        'leaf_skirt',
        'vascular_discoloration_red_brown',
      ],
      organicControlSw:
        'Weka uzio kuzunguka shamba lililoathirika. Panda miche ya maabara (tissue culture) ya aina sugu pekee.',
      organicControlEn:
        'Fence off infected mats to contain soil spread. Replant solely with clean tissue-culture certified plantlets.',
      chemicalControl: {
        activeIngredient: 'None (Soil persistent chlamydospores)',
        tradeNameExample: 'No Chemical Solution',
        phiDays: 0,
        swText:
          'Hakuna tiba ya kemikali. Kuvu huishi ardhini zaidi ya miaka 30.',
        enText:
          'No chemical eradication exists; chlamydospores remain viable in field soils for over 30 years.',
        precautionsSw:
          'Usiruhusu mifugo au viatu vyenye tope kutoka shamba hilo kwenda mashamba mengine.',
        precautionsEn:
          'Sanitize boots and prevent livestock movement across infested parcels.',
        toxicToPollinators: false,
        ppeRequired: false,
      },
      audioPromptId: 'sauti_banana_fusarium_wilt_panama',
    },
    {
      id: 'banana_bunchy_top',
      cropId: 'banana',
      nameSw: 'Ugonjwa wa Kilele cha Ndizi (BBTV)',
      nameEn: 'Banana Bunchy Top Virus',
      scientificName: 'Banana bunchy top virus',
      urgency: 'EMERGENCY',
      affectedParts: ['leaf', 'stem'],
      primarySymptoms: [
        'bunched_upright_leaves',
        'chlorotic_margins',
        'morse_code_dots',
        'severe_stunting',
      ],
      organicControlSw:
        'Ua vidukari kwanza kabla ya kung’oa mgomba ili wasirukie migomba mingine. Ng’oa shina lote pamoja na mizizi.',
      organicControlEn:
        'Spray insecticidal soap or kerosene on aphids prior to uprooting stool to stop vector dispersion.',
      chemicalControl: {
        activeIngredient: 'Imidacloprid / Dimethoate (for vector aphids)',
        tradeNameExample: 'Rogor 40 EC',
        phiDays: 14,
        swText:
          'Choma au nyunyiza dawa ya kuua vidukari vya mgomba (Pentalonia nigronervosa).',
        enText:
          'Inject or drench pseudostem with aphicide targeting Pentalonia nigronervosa colonies.',
        precautionsSw:
          'Dawa hii ina sumu kali; tumia glavu na usile chakula ukiwa unafanya kazi.',
        precautionsEn:
          'Organophosphate/neonicotinoid hazard; wear chemical-resistant rubber gloves.',
        toxicToPollinators: true,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_banana_bunchy_top',
    },
    {
      id: 'banana_weevil',
      cropId: 'banana',
      nameSw: 'Mundu wa Ndizi',
      nameEn: 'Banana Weevil Borer',
      scientificName: 'Cosmopolites sordidus',
      urgency: 'MEDIUM',
      affectedParts: ['root', 'stem'],
      primarySymptoms: [
        'corm_tunneling',
        'weevil_larvae',
        'snapping_pseudostem',
        'yellowing_mat',
      ],
      organicControlSw:
        'Kata mashina yaliyovunwa vipande vidogo na tandaza kama matandazo yakauke haraka. Weka mitego ya magogo.',
      organicControlEn:
        'Chop harvested pseudostems into thin strips so they dry out rapidly. Deploy split pseudostem disc traps.',
      chemicalControl: {
        activeIngredient: 'Fipronil 5% SC / Chlorpyrifos',
        tradeNameExample: 'Regent 50 SC',
        phiDays: 14,
        swText:
          'Weka dawa kwenye shina la mgomba chini au chovya miche ya kupanda kwenye mmumunyo wa dawa.',
        enText:
          'Dip new suckers in insecticidal solution before transplanting, or apply granular insecticide around base.',
        precautionsSw: 'Hatari kwa ndege na wanyama wadogo wa shambani.',
        precautionsEn:
          'Handle with extreme caution; avoid granular spillage accessible to domestic birds.',
        toxicToPollinators: true,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_banana_weevil',
    },
  ],

  // 6. POTATO
  potato: [
    {
      id: 'potato_late_blight',
      cropId: 'potato',
      nameSw: 'Ukungu wa Viazi Mviringo',
      nameEn: 'Potato Late Blight',
      scientificName: 'Phytophthora infestans',
      urgency: 'EMERGENCY',
      affectedParts: ['leaf', 'stem', 'root'],
      primarySymptoms: [
        'water_soaked_spots',
        'white_underside_mold',
        'rapid_dieback',
        'brown_tuber_rot',
      ],
      organicControlSw:
        'Inua matuta ya viazi yawe marefu ili spora zisisafirishwe na maji hadi kwenye viazi. Panda mbegu safi.',
      organicControlEn:
        'Build high soil ridges over tubers to prevent spore wash-down. Plant certified disease-free seed tubers.',
      chemicalControl: {
        activeIngredient: 'Cymoxanil + Mancozeb / Fluopicolide',
        tradeNameExample: 'Curzate / Infinito',
        phiDays: 7,
        swText:
          'Nyunyiza dawa ya kuvu yenye kupenya ndani ya jani kabla na wakati wa kipindi cha ukungu.',
        enText:
          'Apply translaminar Cymoxanil + Mancozeb at the earliest onset of cool, damp weather conditions.',
        precautionsSw: 'Zingatia siku 7 kabla ya kuvuna viazi kwa chakula.',
        precautionsEn: 'Respect mandatory 7-day PHI prior to digging tubers.',
        toxicToPollinators: false,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_potato_late_blight',
    },
    {
      id: 'bacterial_ring_rot',
      cropId: 'potato',
      nameSw: 'Kuoza kwa Duara la Bakteria',
      nameEn: 'Bacterial Ring Rot',
      scientificName: 'Clavibacter sepedonicus',
      urgency: 'HIGH',
      affectedParts: ['root', 'stem'],
      primarySymptoms: [
        'vascular_ring_softening',
        'creamy_ooze_press',
        'skin_cracking',
      ],
      organicControlSw:
        'Panda viazi vidogo vizima bila kuvikata. Safisha ghala na kreti kwa dawa ya jiki au maji moto.',
      organicControlEn:
        'Plant whole, uncut certified seed tubers. Thoroughly disinfect storerooms and crates with bleach.',
      chemicalControl: {
        activeIngredient: 'None (Systemic quarantine bacterium)',
        tradeNameExample: 'No Chemical Treatment',
        phiDays: 0,
        swText:
          'Hakuna dawa ya kemikali. Tupa na teketeza viazi vyote vilivyoonyesha dalili za kuoza.',
        enText:
          'No chemical cure available. Discard and burn all symptomatic tubers to stop storage rot spread.',
        precautionsSw:
          'Usinunue mbegu kutoka vyanzo visivyothibitishwa kisheria.',
        precautionsEn:
          'Never acquire non-certified seed tubers from open unmonitored markets.',
        toxicToPollinators: false,
        ppeRequired: false,
      },
      audioPromptId: 'sauti_potato_bacterial_ring_rot',
    },
    {
      id: 'potato_tuber_moth',
      cropId: 'potato',
      nameSw: 'Nondo wa Viazi',
      nameEn: 'Potato Tuber Moth',
      scientificName: 'Phthorimaea operculella',
      urgency: 'HIGH',
      affectedParts: ['root', 'leaf'],
      primarySymptoms: [
        'tuber_tunnels',
        'frass_eyes',
        'wrinkled_tubers',
        'leaf_mines',
      ],
      organicControlSw:
        'Funika viazi ghalani kwa majani makavu ya mkaratusi au pilipili mtama. Inua matuta shamba lisiwe na nyufa.',
      organicControlEn:
        'Store tubers under dry Eucalyptus or Lantana leaves. Maintain crack-free soil ridges in the field.',
      chemicalControl: {
        activeIngredient: 'Bacillus thuringiensis / Deltamethrin',
        tradeNameExample: 'Dipel / Decis 2.5 EC',
        phiDays: 14,
        swText:
          'Nyunyiza Bacillus thuringiensis shambani au weka unga wa Deltamethrin kwenye viazi vya mbegu pekee.',
        enText:
          'Apply Bt on field foliage or dust Deltamethrin powder on certified SEED potatoes only.',
        precautionsSw: 'Kamwe usitie unga wa kemikali kwenye viazi vya kula.',
        precautionsEn:
          'Strictly never apply synthetic dusts to ware potatoes intended for eating.',
        toxicToPollinators: true,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_potato_tuber_moth',
    },
    {
      id: 'potato_cyst_nematode',
      cropId: 'potato',
      nameSw: 'Minyoo ya Vivimbe vya Viazi (PCN)',
      nameEn: 'Potato Cyst Nematode',
      scientificName: 'Globodera rostochiensis',
      urgency: 'HIGH',
      affectedParts: ['root', 'leaf'],
      primarySymptoms: [
        'root_cysts_golden',
        'root_branching_excess',
        'patchy_yellowing',
        'stunting',
      ],
      organicControlSw:
        'Fanya mzunguko mrefu wa miaka 5 kwa kupanda nafaka au mikunde. Weka mbolea nyingi ya samadi iliyoiva.',
      organicControlEn:
        'Implement 5-year crop rotation with non-hosts (maize, beans). Incorporate well-cured livestock manure.',
      chemicalControl: {
        activeIngredient: 'Oxamyl / Fluopyram',
        tradeNameExample: 'Vydate 10G / Velum Prime',
        phiDays: 30,
        swText:
          'Weka nematicide wakati wa kupanda viazi kwenye mistari iliyopendekezwa.',
        enText:
          'Incorporate nematicide at furrow planting in accordance with regulatory label guidelines.',
        precautionsSw: 'Sumu kali sana; usitumie bila uangalizi wa kitaalamu.',
        precautionsEn:
          'Extremely hazardous nematicide; restricted application license and heavy PPE required.',
        toxicToPollinators: true,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_potato_cyst_nematode',
    },
    {
      id: 'blackleg_soft_rot',
      cropId: 'potato',
      nameSw: 'Mguu Mweusi wa Viazi',
      nameEn: 'Blackleg Soft Rot',
      scientificName: 'Pectobacterium atrosepticum',
      urgency: 'HIGH',
      affectedParts: ['stem', 'root'],
      primarySymptoms: [
        'inky_black_stem',
        'hollow_stem',
        'slimy_decay',
        'wilting',
      ],
      organicControlSw:
        'Vuna wakati ardhi imekauka, epuka kuvuna wakati wa matope. Kausha viazi kivulini kabla ya kuweka ghalani.',
      organicControlEn:
        'Harvest solely in dry weather; cure tubers under shade before bin storage to heal skin wounds.',
      chemicalControl: {
        activeIngredient: 'Copper Hydroxide (Seed dip)',
        tradeNameExample: 'Champion WP',
        phiDays: 0,
        swText:
          'Chovya mbegu kwenye dawa ya shaba kabla ya kuhifadhi au kupanda.',
        enText:
          'Dip seed tubers in copper protectant wash to suppress surface bacterial loading.',
        precautionsSw: 'Hakikisha viazi vimekauka kabisa baada ya kuchovya.',
        precautionsEn: 'Ensure tubers air-dry completely prior to packing.',
        toxicToPollinators: false,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_potato_blackleg_soft_rot',
    },
  ],

  // 7. RICE
  rice: [
    {
      id: 'rice_blast',
      cropId: 'rice',
      nameSw: 'Kipupwe cha Mpunga (Blast)',
      nameEn: 'Rice Blast',
      scientificName: 'Magnaporthe oryzae',
      urgency: 'HIGH',
      affectedParts: ['leaf', 'stem', 'cob_fruit'],
      primarySymptoms: [
        'spindle_shaped_lesions',
        'diamond_spots',
        'gray_center',
        'neck_rot',
      ],
      organicControlSw:
        'Weka mbolea ya samadi na silikoni. Epuka kuzidisha mbolea ya urea (naitrojeni) na choma mabaki ya mpunga uliougua.',
      organicControlEn:
        'Apply silicate fertilizer. Avoid excessive nitrogen/urea applications and burn blast-infested straw.',
      chemicalControl: {
        activeIngredient: 'Tricyclazole 75% WP / Isoprothiolane',
        tradeNameExample: 'Beam 75 WP / Fuji-One',
        phiDays: 21,
        swText:
          'Nyunyiza Tricyclazole kabla ya panikoli kufunguka (booting stage).',
        enText:
          'Apply Tricyclazole preventatively at late tillering and early panicle boot stage.',
        precautionsSw:
          'Usinyunyize majini iwapo unafuga samaki kwenye mashamba ya mpunga.',
        precautionsEn:
          'Highly toxic in integrated rice-fish farming ecosystems.',
        toxicToPollinators: false,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_rice_blast',
    },
    {
      id: 'bacterial_leaf_blight',
      cropId: 'rice',
      nameSw: 'Ugonjwa wa Bakteria wa Majani ya Mpunga',
      nameEn: 'Bacterial Leaf Blight',
      scientificName: 'Xanthomonas oryzae pv. oryzae',
      urgency: 'HIGH',
      affectedParts: ['leaf'],
      primarySymptoms: [
        'wavy_marginal_stripes',
        'milky_dew_drops',
        'straw_colored_drying',
      ],
      organicControlSw:
        'Kausha shamba kwa siku chache kuruhusu udongo kupumua. Usikate ncha za majani wakati wa kupandikiza.',
      organicControlEn:
        'Drain paddy water intermittently for soil aeration. Never clip seedling leaf tips at transplanting.',
      chemicalControl: {
        activeIngredient: 'Copper Hydroxide + Kasugamycin',
        tradeNameExample: 'Kasumin 2L',
        phiDays: 14,
        swText:
          'Nyunyiza dawa ya bakteria mapema asubuhi dalili za mwanzo zikionekana.',
        enText:
          'Apply antibiotic/copper bactericide Kasugamycin upon early detection along leaf margins.',
        precautionsSw: 'Vaa vifaa vya kujikinga wakati wa kupuliza.',
        precautionsEn: 'Wear protective coveralls and face shield.',
        toxicToPollinators: false,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_rice_bacterial_leaf_blight',
    },
    {
      id: 'rice_yellow_mottle',
      cropId: 'rice',
      nameSw: 'Virusi vya Madoa ya Njano (RYMV)',
      nameEn: 'Rice Yellow Mottle Virus',
      scientificName: 'Rice yellow mottle virus',
      urgency: 'EMERGENCY',
      affectedParts: ['leaf', 'stem'],
      primarySymptoms: [
        'yellow_orange_streaks',
        'stunting',
        'reduced_tillering',
        'sterility',
      ],
      organicControlSw:
        'Ng’oa na zika miche yote yenye madoa ya njano. Panda kwa wakati mmoja na wakulima wengine bondeni.',
      organicControlEn:
        'Rogue and bury all yellow mottled hills. Synchronize planting calendar across the irrigation scheme.',
      chemicalControl: {
        activeIngredient: 'None (Virus transmitted by beetles and rats)',
        tradeNameExample: 'No Curative Chemical',
        phiDays: 0,
        swText:
          'Dhibiti mbawakawa (chrysomelid beetles) wanaosambaza virusi kwa kunyunyiza Lambda-cyhalothrin.',
        enText:
          'Suppress beetle vectors (Chaetocnema) along bunds with perimeter pyrethroid barrier sprays.',
        precautionsSw:
          'Usiruhusu maji ya shamba lililoambukizwa kuingia kwenye vitalu vipya.',
        precautionsEn:
          'Do not direct drainage water from infested plots into nursery beds.',
        toxicToPollinators: true,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_rice_yellow_mottle',
    },
    {
      id: 'african_rice_gall_midge',
      cropId: 'rice',
      nameSw: 'Inzi wa Vivimbe vya Mpunga',
      nameEn: 'African Rice Gall Midge',
      scientificName: 'Orseolia oryzivora',
      urgency: 'MEDIUM',
      affectedParts: ['leaf', 'stem'],
      primarySymptoms: ['tubular_silver_gall', 'onion_shoot', 'no_panicle'],
      organicControlSw:
        'Panda mpunga mara tu msimu unapoanza. Hifadhi nyigu wa asili wanaokula mayai ya inzi huyu.',
      organicControlEn:
        'Plant early with initial rains. Conserve natural Platygaster diplosisae parasitoid wasps.',
      chemicalControl: {
        activeIngredient: 'Chlorpyrifos 10% Granules',
        tradeNameExample: 'Pyrifos 10G',
        phiDays: 14,
        swText:
          'Weka chembechembe za dawa kwenye maji ya shamba siku 15-20 baada ya kupandikiza.',
        enText:
          'Broadcast granular insecticide in shallow standing water 15-20 days after transplanting.',
        precautionsSw: 'Hatari kubwa kwa samaki na bata wa mpungani.',
        precautionsEn:
          'Highly toxic to fish and ducks frequenting irrigation plots.',
        toxicToPollinators: true,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_rice_african_rice_gall_midge',
    },
    {
      id: 'rice_stem_borer',
      cropId: 'rice',
      nameSw: 'Kipekecha Shina la Mpunga',
      nameEn: 'Rice Stem Borer',
      scientificName: 'Chilo zacconius',
      urgency: 'MEDIUM',
      affectedParts: ['stem', 'cob_fruit'],
      primarySymptoms: [
        'deadheart',
        'whitehead_empty_panicle',
        'frass_in_stem',
      ],
      organicControlSw:
        'Jaza maji shambani baada ya kuvuna ili kuzamisha na kuua viwavi kwenye mabua. Weka mitego ya taa usiku.',
      organicControlEn:
        'Submerge and plow stubble under water after harvest to kill diapausing larvae. Deploy night light traps.',
      chemicalControl: {
        activeIngredient: 'Cartap Hydrochloride 50% SP / Fipronil',
        tradeNameExample: 'Padan 50 SP',
        phiDays: 21,
        swText:
          'Nyunyiza wakati nondo wanapoanza kutaga mayai kabla ya funza kuingia ndani ya shina.',
        enText:
          'Spray Cartap Hydrochloride during peak moth flight prior to larval boring into stems.',
        precautionsSw:
          'Vaa viatu virefu vya mpira (gum boots) na nguo za usalama.',
        precautionsEn:
          'Wear tall rubber gumboots and protective gear in wet paddies.',
        toxicToPollinators: true,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_rice_stem_borer',
    },
  ],

  // 8. BEANS
  beans: [
    {
      id: 'bean_anthracnose',
      cropId: 'beans',
      nameSw: 'Kimeta cha Maharage',
      nameEn: 'Bean Anthracnose',
      scientificName: 'Colletotrichum lindemuthianum',
      urgency: 'HIGH',
      affectedParts: ['leaf', 'cob_fruit', 'stem'],
      primarySymptoms: [
        'brick_red_vein_lesions',
        'sunken_pod_cankers',
        'pink_spore_masses',
      ],
      organicControlSw:
        'Panda mbegu safi zilizoidhinishwa. Usiingie kupalilia au kuvuna maharage wakati majani yana umande wa asubuhi.',
      organicControlEn:
        'Sow certified disease-free seed. Never weed, cultivate, or harvest when vines are wet with morning dew.',
      chemicalControl: {
        activeIngredient: 'Mancozeb 80% WP / Carbendazim',
        tradeNameExample: 'Dithane M-45 / Bavistin',
        phiDays: 14,
        swText:
          'Nyunyiza dawa ya kuvu mara tu unapoona madoa mekundu chini ya mishipa ya majani.',
        enText:
          'Apply protectant fungicide at the first appearance of reddish-purple vein lesions on leaf undersides.',
        precautionsSw: 'Zingatia siku 14 kabla ya kuvuna mikunde mibichi.',
        precautionsEn:
          'Strictly maintain 14-day PHI for green pod harvesting.',
        toxicToPollinators: false,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_beans_bean_anthracnose',
    },
    {
      id: 'angular_leaf_spot',
      cropId: 'beans',
      nameSw: 'Madoa ya Pembe ya Majani ya Maharage',
      nameEn: 'Angular Leaf Spot',
      scientificName: 'Pseudocercospora griseola',
      urgency: 'MEDIUM',
      affectedParts: ['leaf', 'cob_fruit', 'stem'],
      primarySymptoms: [
        'angular_spots',
        'vein_limited_lesions',
        'leaf_drop',
        'pod_blotches',
      ],
      organicControlSw:
        'Fanya mzunguko wa miaka 2 na mahindi au mtama. Fukia mabaki yote ya maharage baada ya kuvuna.',
      organicControlEn:
        'Rotate with maize or sorghum for at least 2 seasons. Deeply plow bean crop residues.',
      chemicalControl: {
        activeIngredient: 'Copper Oxychloride / Azoxystrobin',
        tradeNameExample: 'Amistar Top',
        phiDays: 14,
        swText:
          'Nyunyiza dawa ya shaba kabla ya kuanza kutoa maua ikiwa hali ya hewa ni ya mvua na upepo.',
        enText:
          'Apply copper or azoxystrobin prior to flowering during warm, rainy weather.',
        precautionsSw: 'Usivute ukungu wa dawa; vaa barakoa safi.',
        precautionsEn: 'Do not breathe spray mist; wear a fitted particle mask.',
        toxicToPollinators: false,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_beans_angular_leaf_spot',
    },
    {
      id: 'bean_fly_stem_maggot',
      cropId: 'beans',
      nameSw: 'Inzi wa Shina la Maharage',
      nameEn: 'Bean Stem Maggot (Bean Fly)',
      scientificName: 'Ophiomyia phaseoli',
      urgency: 'HIGH',
      affectedParts: ['stem', 'root', 'leaf'],
      primarySymptoms: [
        'swollen_collar',
        'cracked_stem_base',
        'adventitious_roots',
        'yellowing_seedlings',
      ],
      organicControlSw:
        'Inua udongo kufunika sehemu ya chini ya shina (earthing up) kusaidia mmea kutoa mizizi mipya.',
      organicControlEn:
        'Hill up moist soil around seedling stems to stimulate adventitious root formation.',
      chemicalControl: {
        activeIngredient: 'Thiamethoxam 350 FS (Seed treatment) / Diazinon',
        tradeNameExample: 'Cruiser 350 FS',
        phiDays: 14,
        swText:
          'Tibu mbegu na Thiamethoxam kabla ya kupanda; hii inalinda mmea mchanga kwa wiki 3 za kwanza.',
        enText:
          'Dress seed with systemic Thiamethoxam prior to planting for 3-week seedling protection.',
        precautionsSw: 'Mbegu zilizotiwa dawa ni sumu kwa binadamu na kuku.',
        precautionsEn:
          'Dressed seed is lethal to birds and humans; wash hands after handling.',
        toxicToPollinators: true,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_beans_bean_fly_stem_maggot',
    },
    {
      id: 'bean_common_mosaic',
      cropId: 'beans',
      nameSw: 'Virusi vya Chule ya Maharage (BCMV)',
      nameEn: 'Bean Common Mosaic Virus',
      scientificName: 'Bean common mosaic virus',
      urgency: 'HIGH',
      affectedParts: ['leaf', 'cob_fruit'],
      primarySymptoms: [
        'mosaic_mottling',
        'leaf_blistering',
        'downward_cupping',
        'stunting',
      ],
      organicControlSw:
        'Panda mbegu zilizothibitishwa pekee. Ng’oa miche yote yenye majani yaliyosinyaa na dhibiti vidukari.',
      organicControlEn:
        'Sow certified virus-free seed. Rogue puckered plants and spray botanical soap against aphids.',
      chemicalControl: {
        activeIngredient: 'Pirimicarb / Lambda-cyhalothrin (for aphids)',
        tradeNameExample: 'Pirimor 50 WG',
        phiDays: 14,
        swText:
          'Nyunyiza dawa ya kuua vidukari ili kuzuia kusambaza virusi kwa mimea mingine.',
        enText:
          'Apply selective aphicide Pirimicarb to prevent vector movement between plants.',
        precautionsSw:
          'Dawa ya vidukari inapaswa kupulizwa chini ya majani walipojificha.',
        precautionsEn:
          'Target aphid colonies concentrated on young shoots and leaf undersides.',
        toxicToPollinators: true,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_beans_bean_common_mosaic',
    },
    {
      id: 'bean_rust',
      cropId: 'beans',
      nameSw: 'Kutu ya Maharage',
      nameEn: 'Bean Rust',
      scientificName: 'Uromyces appendiculatus',
      urgency: 'MEDIUM',
      affectedParts: ['leaf', 'cob_fruit'],
      primarySymptoms: [
        'reddish_brown_pustules',
        'yellow_halo',
        'leaf_scorching',
        'defoliation',
      ],
      organicControlSw:
        'Panda nafasi ya kutosha kuruhusu upepo kukauka majani. Nyunyiza unga wa kiberiti (sulfur).',
      organicControlEn:
        'Widen row spacing to facilitate canopy drying. Dust with wettable elemental sulfur powder.',
      chemicalControl: {
        activeIngredient: 'Tebuconazole 250 EC / Mancozeb',
        tradeNameExample: 'Folicur 250 EC',
        phiDays: 14,
        swText:
          'Nyunyiza Tebuconazole mara tu vipele vya kwanza vya rangi ya kutu vinapoonekana.',
        enText:
          'Apply triazole fungicide Tebuconazole at first observation of rust pustules.',
        precautionsSw:
          'Usipulize kiberiti wakati joto linapozidi nyuzi 30C kuzuia kuunguza majani.',
        precautionsEn:
          'Do not apply sulfur when temperatures exceed 30°C to avoid foliage phytotoxicity.',
        toxicToPollinators: false,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_beans_bean_rust',
    },
  ],

  // 9. TEA
  tea: [
    {
      id: 'tea_red_spider_mite',
      cropId: 'tea',
      nameSw: 'Utitiri Mwekundu wa Chai',
      nameEn: 'Tea Red Spider Mite',
      scientificName: 'Oligonychus coffeae',
      urgency: 'MEDIUM',
      affectedParts: ['leaf'],
      primarySymptoms: [
        'bronzing_leaf_surface',
        'red_mite_specks',
        'leaf_leathery',
        'defoliation',
      ],
      organicControlSw:
        'Piga maji baridi kwa shinikizo kubwa chini ya majani. Nyunyiza dondoo ya mafuta ya mwarobaini.',
      organicControlEn:
        'High pressure cold water canopy washing. Spray botanical neem seed oil extract.',
      chemicalControl: {
        activeIngredient: 'Hexythiazox 5% EC / Fenpyroximate',
        tradeNameExample: 'Nissorun 5 EC',
        phiDays: 7,
        swText:
          'Nyunyiza dawa ya utitiri mara baada ya kuvuna chai ili kuheshimu siku 7 za usalama.',
        enText:
          'Apply selective miticide immediately following a harvest round to honor 7-day PHI.',
        precautionsSw:
          'Kamwe usichume majani ya chai kabla ya muda wa siku 7 kuisha.',
        precautionsEn:
          'Strictly no plucking during 7-day interval following acaricide application.',
        toxicToPollinators: true,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_tea_tea_red_spider_mite',
    },
    {
      id: 'blister_blight',
      cropId: 'tea',
      nameSw: 'Kipupwe cha Malengelenge ya Chai',
      nameEn: 'Blister Blight',
      scientificName: 'Exobasidium vexans',
      urgency: 'HIGH',
      affectedParts: ['leaf', 'stem'],
      primarySymptoms: [
        'blister_like_swellings',
        'white_velvety_underside',
        'curled_tender_shoots',
      ],
      organicControlSw:
        'Punguza matawi ya miti ya kivuli ili jua la asubuhi likaushe majani ya chai. Chuma chai mara kwa mara.',
      organicControlEn:
        'Prune shade trees to let morning sunshine dry tea bushes. Maintain short plucking cycles.',
      chemicalControl: {
        activeIngredient: 'Copper Oxychloride 50% WP + Nickel Chloride',
        tradeNameExample: 'Cobox 50 WP',
        phiDays: 5,
        swText:
          'Nyunyiza dawa ya shaba mara tu baada ya kuchuma chai wakati wa misimu ya ukungu.',
        enText:
          'Apply Copper Oxychloride immediately after each plucking round during overcast misty weather.',
        precautionsSw:
          'Zingatia usalama wa chai inayopelekwa kiwandani kutokuwa na mabaki ya shaba yaliyozidi.',
        precautionsEn:
          'Observe factory copper residue threshold standards strictly.',
        toxicToPollinators: false,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_tea_blister_blight',
    },
    {
      id: 'black_rot',
      cropId: 'tea',
      nameSw: 'Kuoza Kweusi kwa Majani ya Chai',
      nameEn: 'Black Rot of Tea',
      scientificName: 'Corticium theae',
      urgency: 'MEDIUM',
      affectedParts: ['leaf', 'stem'],
      primarySymptoms: [
        'irregular_black_brown_patches',
        'leaves_matted_together',
        'fungal_threads',
      ],
      organicControlSw:
        'Kata matawi yaliyoathirika na choma. Boresha mifereji ya maji ili kusiwe na unyevu uliokithiri.',
      organicControlEn:
        'Prune and burn infected shoots and entangled leaves. Improve bush ventilation and drainage.',
      chemicalControl: {
        activeIngredient: 'Copper Hydroxide 77% WP',
        tradeNameExample: 'Kocide 2000',
        phiDays: 14,
        swText:
          'Nyunyiza dawa ya shaba katikati ya vichaka vya chai kabla ya kuanza kwa msimu wa mvua kubwa.',
        enText:
          'Spray copper fungicide thoroughly into the bush frame prior to the long rains.',
        precautionsSw:
          'Vaa barakoa ya kuzuia vumbi na miwani wakati wa kupuliza ndani ya vichaka.',
        precautionsEn:
          'Protective mask and glasses essential during dense under-bush application.',
        toxicToPollinators: false,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_tea_black_rot',
    },
    {
      id: 'tea_mosquito_bug',
      cropId: 'tea',
      nameSw: 'Kunguni wa Chai (Helopeltis)',
      nameEn: 'Tea Mosquito Bug',
      scientificName: 'Helopeltis schoutedeni',
      urgency: 'HIGH',
      affectedParts: ['leaf', 'stem'],
      primarySymptoms: [
        'sunken_brown_spots',
        'curling_young_shoots',
        'dieback_tips',
      ],
      organicControlSw:
        'Vuna machipukizi yote machanga mara kwa mara kila baada ya siku 7 ili kuondoa mayai yao.',
      organicControlEn:
        'Maintain a strict 7-day plucking round to physically remove eggs inserted into shoots.',
      chemicalControl: {
        activeIngredient: 'Bifenthrin 10% EC / Thiamethoxam',
        tradeNameExample: 'Talstar 10 EC',
        phiDays: 7,
        swText:
          'Nyunyiza Bifenthrin mara baada ya kuchuma chai iwapo uharibifu unaonekana zaidi ya asilimia tano.',
        enText:
          'Apply Bifenthrin immediately after plucking when field scouting detects over 5% shoot damage.',
        precautionsSw:
          'Sumu kwa nyuki; nyunyiza jioni au mapema sana kabla ya wadudu rafiki kuanza kuruka.',
        precautionsEn:
          'Bee toxicity risk; restrict spraying to late evening twilight hours.',
        toxicToPollinators: true,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_tea_tea_mosquito_bug',
    },
    {
      id: 'grey_blight',
      cropId: 'tea',
      nameSw: 'Kipupwe cha Kijivu cha Chai',
      nameEn: 'Grey Blight of Tea',
      scientificName: 'Pestalotiopsis theae',
      urgency: 'LOW',
      affectedParts: ['leaf'],
      primarySymptoms: [
        'greyish_concentric_patches',
        'black_tiny_pustules',
        'scorched_tips',
      ],
      organicControlSw:
        'Epuka kuchubua au kukata majani vibaya wakati wa kuchuma. Boresha mbolea ya samadi na madini ya potashi.',
      organicControlEn:
        'Minimize mechanical injury during plucking. Maintain balanced soil potassium and organic mulch.',
      chemicalControl: {
        activeIngredient: 'Carbendazim 50% WP / Copper Oxychloride',
        tradeNameExample: 'Bavistin 50 WP',
        phiDays: 14,
        swText:
          'Nyunyiza dawa ya kuvu iwapo ugonjwa unasambaa kwa kasi baada ya kukata chai (pruning).',
        enText:
          'Apply protectant fungicide if infection escalates following bush pruning recovery.',
        precautionsSw: 'Zingatia muda wa usalama kabla ya kuanza kuchuma tena.',
        precautionsEn:
          'Adhere strictly to 14-day safety window before resuming green leaf harvest.',
        toxicToPollinators: false,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_tea_grey_blight',
    },
  ],

  // 10. SORGHUM
  sorghum: [
    {
      id: 'sorghum_head_smut',
      cropId: 'sorghum',
      nameSw: 'Koga la Kichwa cha Mtama',
      nameEn: 'Sorghum Head Smut',
      scientificName: 'Sporisorium reilianum',
      urgency: 'HIGH',
      affectedParts: ['cob_fruit'],
      primarySymptoms: [
        'large_smut_gall',
        'black_sooty_spores',
        'shredded_vascular_fibers',
      ],
      organicControlSw:
        'Weka mfuko wa karatasi kwenye kichwa kilichoathirika kabla ya kukata na kuchoma ili spora zisisambae upeponi.',
      organicControlEn:
        'Carefully enclose smutted head inside a plastic/paper bag before cutting to prevent spore dispersal; burn.',
      chemicalControl: {
        activeIngredient: 'Thiram + Carboxin (Seed dressing)',
        tradeNameExample: 'Vitavax 200 FF',
        phiDays: 0,
        swText:
          'Tibu mbegu kabla ya kupanda kwa dawa ya kuzuia koga kuota kutoka ardhini.',
        enText:
          'Treat seed with systemic Carboxin fungicide dressing before planting.',
        precautionsSw: 'Mbegu zilizotiwa dawa ni hatari kuliwa na mifugo.',
        precautionsEn:
          'Dressed seeds are poisonous; strictly do not feed to poultry or livestock.',
        toxicToPollinators: false,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_sorghum_sorghum_head_smut',
    },
    {
      id: 'sorghum_anthracnose',
      cropId: 'sorghum',
      nameSw: 'Kimeta cha Mtama',
      nameEn: 'Sorghum Anthracnose',
      scientificName: 'Colletotrichum sublineolum',
      urgency: 'MEDIUM',
      affectedParts: ['leaf', 'stem', 'cob_fruit'],
      primarySymptoms: [
        'spindle_shaped_cankers',
        'black_fruiting_bodies',
        'midrib_reddening',
      ],
      organicControlSw:
        'Panda aina za mtama zenye ustahimilivu kama Macia au Gadam. Fanya mzunguko wa mazao na kunde au njegere.',
      organicControlEn:
        'Sow anthracnose-tolerant varieties (e.g. Macia, Gadam). Rotate fields with cowpeas or pigeon peas.',
      chemicalControl: {
        activeIngredient: 'Propiconazole 25% EC / Azoxystrobin',
        tradeNameExample: 'Tilt 250 EC',
        phiDays: 21,
        swText:
          'Nyunyiza dawa ya kuvu kabla ya mtama kutoa ushungi iwapo kuna mvua na joto jingi.',
        enText:
          'Apply triazole/strobilurin fungicide prior to boot emergence during warm, humid spells.',
        precautionsSw:
          'Zingatia siku 21 kabla ya kuvuna nafaka kwa chakula au pombe.',
        precautionsEn:
          'Maintain 21-day safety interval for grain or malting harvest.',
        toxicToPollinators: false,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_sorghum_sorghum_anthracnose',
    },
    {
      id: 'sorghum_shoot_fly',
      cropId: 'sorghum',
      nameSw: 'Inzi wa Chipukizi la Mtama',
      nameEn: 'Sorghum Shoot Fly',
      scientificName: 'Atherigona soccata',
      urgency: 'HIGH',
      affectedParts: ['leaf', 'stem'],
      primarySymptoms: [
        'deadheart_seedling',
        'foul_odor_rotting_shoot',
        'pinhead_maggot',
      ],
      organicControlSw:
        'Panda mapema sana mara tu matone ya kwanza ya mvua yanapoanza. Pandisha kiwango cha mbegu kisha punguza mimea iliyoathirika.',
      organicControlEn:
        'Sow immediately with onset of first rains. Increase seeding rate and thin out deadheart seedlings.',
      chemicalControl: {
        activeIngredient: 'Imidacloprid 600 FS (Seed dressing)',
        tradeNameExample: 'Gaucho 600 FS',
        phiDays: 14,
        swText:
          'Tibu mbegu za mtama kwa dawa ya Imidacloprid kabla ya kupanda.',
        enText:
          'Apply neonicotinoid seed dressing to protect seedlings during first 4 weeks.',
        precautionsSw: 'Vaa glavu wakati wa kuchanganya dawa na mbegu.',
        precautionsEn:
          'Rubber gloves and dust mask mandatory when seed dressing.',
        toxicToPollinators: true,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_sorghum_sorghum_shoot_fly',
    },
    {
      id: 'striga_weed_parasite',
      cropId: 'sorghum',
      nameSw: 'Kwekwe Vimelea cha Kidozi (Striga)',
      nameEn: 'Striga Witchweed',
      scientificName: 'Striga hermonthica',
      urgency: 'EMERGENCY',
      affectedParts: ['root', 'stem', 'leaf'],
      primarySymptoms: [
        'parasitic_plants_around_base',
        'chlorosis_stunting',
        'drought_wilting_look',
      ],
      organicControlSw:
        'Panda Desmodium katikati ya mistari ya mtama (Push-pull). Ng’oa kwekwe wa Striga kwa mikono kabla ya kutoa maua na mbegu.',
      organicControlEn:
        'Intercrop silverleaf Desmodium (suicidal germination). Hand-pull striga stems before flower and seed set.',
      chemicalControl: {
        activeIngredient: '2,4-D Amine (Spot spray)',
        tradeNameExample: 'Weedone 2,4-D',
        phiDays: 0,
        swText:
          'Nyunyiza dawa ya kwekwe 2,4-D kwa uangalifu kwenye majani ya Striga pekee bila kugusa mtama.',
        enText:
          'Spot spray post-emergence selective herbicide 2,4-D directly onto emerged Striga foliage.',
        precautionsSw:
          'Usinyunyize wakati kuna upepo; inaweza kuharibu mazao mengine ya mikunde jirani.',
        precautionsEn:
          'High drift hazard to neighboring broadleaf crops (beans, cowpeas). Spray only on calm days.',
        toxicToPollinators: false,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_sorghum_striga_weed_parasite',
    },
    {
      id: 'sorghum_ergot',
      cropId: 'sorghum',
      nameSw: 'Ugonjwa wa Asali ya Mtama (Ergot)',
      nameEn: 'Sorghum Ergot',
      scientificName: 'Claviceps africana',
      urgency: 'HIGH',
      affectedParts: ['cob_fruit'],
      primarySymptoms: [
        'sticky_honeydew_droplets',
        'white_milky_ooze',
        'hard_dark_sclerotia',
      ],
      organicControlSw:
        'Panda mbegu kwa wakati mmoja ili kuzuia mtama kuchanua maua wakati wa baridi na mvua nyingi. Vuna kwa wakati.',
      organicControlEn:
        'Synchronize planting so flowering avoids cold, wet periods. Harvest prompt upon physiological maturity.',
      chemicalControl: {
        activeIngredient: 'Tebuconazole 250 EC',
        tradeNameExample: 'Folicur 250 EC',
        phiDays: 14,
        swText:
          'Nyunyiza dawa ya kuvu wakati asilimia 20 hadi 50 ya maua yanapofunguka.',
        enText:
          'Apply protective triazole spray during 20% to 50% anthesis (flowering).',
        precautionsSw:
          'Asali ya ergot inaweza kugeuka sumu kwa mifugo; usilishe masuke yenye sclerotia.',
        precautionsEn:
          'Ergot honeydew forms toxic alkaloid sclerotia; strictly prohibit feeding infected heads to livestock.',
        toxicToPollinators: false,
        ppeRequired: true,
      },
      audioPromptId: 'sauti_sorghum_sorghum_ergot',
    },
  ],
};

// ============================================================================
// 4. DECISION TREE NODES PER CROP
// ============================================================================

export function buildDecisionTreeNodes(cropId: StapleCrop): DecisionNode[] {
  switch (cropId) {
    case 'maize':
      return [
        {
          id: 'maize_part',
          cropId: 'maize',
          questionSw: 'Ni sehemu gani ya mmea wa mahindi imeathirika zaidi?',
          questionEn: 'Which part of the maize plant is most affected?',
          audioPromptId: 'prompt_affected_part',
          options: [
            {
              id: 'leaf',
              swLabel: 'Majani',
              enLabel: 'Leaves',
              associatedSymptoms: [],
              associatedPart: 'leaf',
              nextNodeId: 'maize_leaf_symptoms',
            },
            {
              id: 'stem',
              swLabel: 'Shina',
              enLabel: 'Stem',
              associatedSymptoms: [],
              associatedPart: 'stem',
              nextNodeId: 'maize_stem_symptoms',
            },
            {
              id: 'cob_fruit',
              swLabel: 'Gunzi au Mahindi',
              enLabel: 'Cob / Ears',
              associatedSymptoms: [],
              associatedPart: 'cob_fruit',
              nextNodeId: 'maize_cob_symptoms',
            },
          ],
        },
        {
          id: 'maize_leaf_symptoms',
          cropId: 'maize',
          questionSw: 'Uharibifu kwenye majani ya mahindi unaonekanaje?',
          questionEn: 'What do the maize leaf symptoms look like?',
          audioPromptId: 'prompt_symptom_detail',
          options: [
            {
              id: 'ragged_holes_sawdust',
              swLabel: 'Matundu makubwa na unga kama wa msumeno (sawdust)',
              enLabel: 'Ragged chewed holes with sawdust-like frass',
              associatedSymptoms: [
                'ragged_holes',
                'sawdust_frass',
                'leaf_whorl_damage',
              ],
            },
            {
              id: 'yellow_parallel_streaks',
              swLabel: 'Michirizi ya njano inayofanana pembezoni mwa mishipa',
              enLabel: 'Fine continuous yellow/white chlorotic streaks',
              associatedSymptoms: [
                'chlorotic_streaks',
                'yellow_stripes',
                'stunting',
              ],
            },
            {
              id: 'rectangular_gray_spots',
              swLabel: 'Madoa ya mstatili ya kijivu yaliyobanwa na mishipa',
              enLabel: 'Rectangular gray lesions bounded by leaf veins',
              associatedSymptoms: [
                'rectangular_spots',
                'gray_leaf_blight',
                'vein_bounded_lesions',
              ],
            },
            {
              id: 'bleached_drying_leaves',
              swLabel:
                'Majani kugeuka meupe pembezoni na kukauka kwa ghafla (MLND)',
              enLabel: 'Bleached leaf margins and extensive drying necrosis',
              associatedSymptoms: [
                'bleached_margins',
                'leaf_necrosis',
                'severe_stunting',
              ],
            },
          ],
        },
        {
          id: 'maize_stem_symptoms',
          cropId: 'maize',
          questionSw: 'Ni dalili gani unaziona kwenye shina la mahindi?',
          questionEn: 'What symptoms do you observe on the maize stem?',
          audioPromptId: 'prompt_symptom_detail',
          options: [
            {
              id: 'stem_bore_holes_deadheart',
              swLabel: 'Matundu madogo ya kuingilia na kiini cha juu kukauka',
              enLabel: 'Bore holes on stem and deadheart wilting of whorl',
              associatedSymptoms: [
                'stem_bore_holes',
                'deadheart_wilting',
                'internal_stem_frass',
              ],
            },
            {
              id: 'stem_rot_drying',
              swLabel: 'Shina kusinyaa na kudumaa kabisa bila kutobolewa',
              enLabel: 'Severe stunting and generalized stem necrosis',
              associatedSymptoms: ['severe_stunting', 'leaf_necrosis'],
            },
          ],
        },
        {
          id: 'maize_cob_symptoms',
          cropId: 'maize',
          questionSw: 'Uharibifu kwenye gunzi la mahindi unaonekanaje?',
          questionEn: 'What damage is visible on the maize cob?',
          audioPromptId: 'prompt_symptom_detail',
          options: [
            {
              id: 'caterpillar_chewing_kernels',
              swLabel:
                'Funza kutafuna mbegu na kinyesi chenye unyevu kwenye ncha',
              enLabel: 'Caterpillar boring into ear tip with moist frass',
              associatedSymptoms: ['ear_rot', 'ragged_holes', 'sawdust_frass'],
            },
            {
              id: 'barren_stunted_cobs',
              swLabel: 'Gunzi dogo lisilo na mbegu au lililonyauka mapema',
              enLabel: 'Barren, deformed, or prematurely dried cobs',
              associatedSymptoms: [
                'barren_cobs',
                'premature_drying',
                'severe_stunting',
              ],
            },
          ],
        },
      ];

    case 'coffee':
      return [
        {
          id: 'coffee_part',
          cropId: 'coffee',
          questionSw: 'Ni sehemu gani ya mti wa kahawa imeathirika zaidi?',
          questionEn: 'Which part of the coffee tree is most affected?',
          audioPromptId: 'prompt_affected_part',
          options: [
            {
              id: 'leaf',
              swLabel: 'Majani',
              enLabel: 'Leaves',
              associatedSymptoms: [],
              associatedPart: 'leaf',
              nextNodeId: 'coffee_leaf_symptoms',
            },
            {
              id: 'cob_fruit',
              swLabel: 'Beri za Kahawa au Maua',
              enLabel: 'Cherries or Flowers',
              associatedSymptoms: [],
              associatedPart: 'cob_fruit',
              nextNodeId: 'coffee_berry_symptoms',
            },
            {
              id: 'stem',
              swLabel: 'Shina au Matawi',
              enLabel: 'Stem or Branches',
              associatedSymptoms: [],
              associatedPart: 'stem',
              nextNodeId: 'coffee_stem_symptoms',
            },
          ],
        },
        {
          id: 'coffee_leaf_symptoms',
          cropId: 'coffee',
          questionSw: 'Uharibifu kwenye majani ya kahawa unaonekanaje?',
          questionEn: 'What do the coffee leaf symptoms look like?',
          audioPromptId: 'prompt_symptom_detail',
          options: [
            {
              id: 'orange_powdery_pustules',
              swLabel: 'Unga wa rangi ya machungwa chini ya jani na majani kupukutika',
              enLabel: 'Orange powdery pustules under leaves and heavy defoliation',
              associatedSymptoms: [
                'orange_rust_powder',
                'leaf_drop',
                'yellow_leaf_spots',
                'defoliation',
              ],
            },
            {
              id: 'black_spots_drop',
              swLabel: 'Madoa meusi yanayozungukwa na kifo cha ncha za matawi',
              enLabel: 'Dark necrotic spots with twig dieback',
              associatedSymptoms: ['sunken_anthracnose_lesions', 'dieback'],
            },
          ],
        },
        {
          id: 'coffee_berry_symptoms',
          cropId: 'coffee',
          questionSw: 'Beri za kahawa zimeathirika vipi?',
          questionEn: 'How are the coffee berries affected?',
          audioPromptId: 'prompt_symptom_detail',
          options: [
            {
              id: 'pinhole_bore_in_berry',
              swLabel: 'Tundu dogo kwenye ncha ya beri na beri kuanguka chini',
              enLabel: 'Round bore hole at the calyx end with premature fruit drop',
              associatedSymptoms: [
                'berry_hole',
                'tunneling',
                'premature_drop',
                'blackened_beans',
              ],
            },
            {
              id: 'dark_sunken_scabs',
              swLabel: 'Madoa meusi yaliyodidimia kwenye beri changa (CBD)',
              enLabel: 'Dark sunken anthracnose scabs and mummified black berries',
              associatedSymptoms: [
                'sunken_anthracnose_lesions',
                'mummified_berries',
                'dark_berry_scabs',
              ],
            },
            {
              id: 'biting_flower_drop',
              swLabel: 'Beri zilizobonyea na maua meusi yaliyopukutika',
              enLabel: 'Bitten deformed cherries and blackened dropped flowers',
              associatedSymptoms: [
                'biting_damage',
                'bean_blackening',
                'flower_drop',
              ],
            },
          ],
        },
        {
          id: 'coffee_stem_symptoms',
          cropId: 'coffee',
          questionSw: 'Ni dalili gani ziko kwenye shina la kahawa?',
          questionEn: 'What symptoms are seen on the coffee stem or wood?',
          audioPromptId: 'prompt_symptom_detail',
          options: [
            {
              id: 'vascular_blue_stain_wilt',
              swLabel: 'Mti wote kunyauka ghafla na ukikuna gome kuna doa la bluu/nyeusi',
              enLabel: 'Sudden total wilting with blue-black internal wood staining',
              associatedSymptoms: [
                'vascular_staining',
                'sudden_wilting',
                'dieback',
                'blue_black_wood_stain',
              ],
            },
          ],
        },
      ];

    case 'cassava':
      return [
        {
          id: 'cassava_part',
          cropId: 'cassava',
          questionSw: 'Ni sehemu gani ya mmea wa muhogo imeathirika?',
          questionEn: 'Which part of the cassava plant is affected?',
          audioPromptId: 'prompt_affected_part',
          options: [
            {
              id: 'leaf',
              swLabel: 'Majani na Ncha',
              enLabel: 'Leaves and Shoots',
              associatedSymptoms: [],
              associatedPart: 'leaf',
              nextNodeId: 'cassava_leaf_symptoms',
            },
            {
              id: 'root',
              swLabel: 'Mizizi (Mihogo chini ya ardhi)',
              enLabel: 'Storage Roots',
              associatedSymptoms: [],
              associatedPart: 'root',
              nextNodeId: 'cassava_root_symptoms',
            },
            {
              id: 'stem',
              swLabel: 'Shina na Matawi',
              enLabel: 'Stem and Branches',
              associatedSymptoms: [],
              associatedPart: 'stem',
              nextNodeId: 'cassava_stem_symptoms',
            },
          ],
        },
        {
          id: 'cassava_leaf_symptoms',
          cropId: 'cassava',
          questionSw: 'Uharibifu kwenye majani ya muhogo unaonekanaje?',
          questionEn: 'What do the cassava leaf symptoms look like?',
          audioPromptId: 'prompt_symptom_detail',
          options: [
            {
              id: 'mosaic_curling',
              swLabel: 'Madoa ya njano na kijani yaliyochanganyika, majani kujikunja',
              enLabel: 'Mosaic yellow/green mottling and severe leaf distortion',
              associatedSymptoms: [
                'mosaic_pattern',
                'leaf_distortion',
                'curling',
                'stunting',
              ],
            },
            {
              id: 'green_mite_specks',
              swLabel: 'Vidoti vya njano kama mchanga, jani kufanana na shaba (bronze)',
              enLabel: 'Yellow speckling, leathery texture, and candlestick shoots',
              associatedSymptoms: [
                'green_mite_specks',
                'bronzing',
                'candle_stick',
              ],
            },
            {
              id: 'water_soaked_spots_gum',
              swLabel: 'Madoa yenye unyevu yanayotoa utomvu kama gundi',
              enLabel: 'Angular water-soaked spots with bacterial gum exudate',
              associatedSymptoms: [
                'water_soaked_spots',
                'leaf_blight',
                'gum_exudate',
                'dieback',
              ],
            },
            {
              id: 'white_wax_bunchy',
              swLabel: 'Unga mweupe wa nta na ncha za matawi kusinyaa kama rundo',
              enLabel: 'White waxy clusters causing bunchy distorted terminal shoots',
              associatedSymptoms: [
                'white_wax_clusters',
                'bunchy_top',
                'stunting',
              ],
            },
          ],
        },
        {
          id: 'cassava_root_symptoms',
          cropId: 'cassava',
          questionSw: 'Mihogo ndani ya ardhi inaonekanaje?',
          questionEn: 'What do the cassava tubers look like inside?',
          audioPromptId: 'prompt_symptom_detail',
          options: [
            {
              id: 'corky_brown_rot',
              swLabel: 'Madoa magumu ya kahawia ndani ya muhogo na harufu mbaya (CBSD)',
              enLabel: 'Hard, dry, corky brown necrotic rot patches inside roots',
              associatedSymptoms: [
                'root_corky_necrosis',
                'brown_stripes_radial',
                'constriction',
              ],
            },
          ],
        },
        {
          id: 'cassava_stem_symptoms',
          cropId: 'cassava',
          questionSw: 'Ni dalili gani unaziona kwenye shina la muhogo?',
          questionEn: 'What symptoms are seen on the cassava stem?',
          audioPromptId: 'prompt_symptom_detail',
          options: [
            {
              id: 'brown_stem_streaks',
              swLabel: 'Michirizi ya kahawia na kufa kwa ncha (dieback)',
              enLabel: 'Brownish-purple stem lesions with dieback',
              associatedSymptoms: ['stem_streaks', 'dieback'],
            },
          ],
        },
      ];

    case 'tomato':
      return [
        {
          id: 'tomato_part',
          cropId: 'tomato',
          questionSw: 'Ni sehemu gani ya mmea wa nyanya imeathirika?',
          questionEn: 'Which part of the tomato plant is affected?',
          audioPromptId: 'prompt_affected_part',
          options: [
            {
              id: 'leaf',
              swLabel: 'Majani',
              enLabel: 'Leaves',
              associatedSymptoms: [],
              associatedPart: 'leaf',
              nextNodeId: 'tomato_leaf_symptoms',
            },
            {
              id: 'cob_fruit',
              swLabel: 'Matunda (Nyanya)',
              enLabel: 'Fruit',
              associatedSymptoms: [],
              associatedPart: 'cob_fruit',
              nextNodeId: 'tomato_fruit_symptoms',
            },
            {
              id: 'stem',
              swLabel: 'Shina',
              enLabel: 'Stem / Whole Plant',
              associatedSymptoms: [],
              associatedPart: 'stem',
              nextNodeId: 'tomato_stem_symptoms',
            },
          ],
        },
        {
          id: 'tomato_leaf_symptoms',
          cropId: 'tomato',
          questionSw: 'Uharibifu kwenye majani ya nyanya unaonekanaje?',
          questionEn: 'What do the tomato leaf symptoms look like?',
          audioPromptId: 'prompt_symptom_detail',
          options: [
            {
              id: 'water_soaked_mold',
              swLabel: 'Madoa makubwa yenye majimaji na ukungu mweupe chini ya jani',
              enLabel: 'Water-soaked rapidly expanding lesions with white downy mold',
              associatedSymptoms: [
                'water_soaked_blight',
                'white_fuzzy_mold',
                'rapid_rot',
              ],
            },
            {
              id: 'leaf_mines_frass',
              swLabel: 'Mitaro myembamba meupe ndani ya jani na kinyesi (Tuta)',
              enLabel: 'Transparent blotch mines with dark frass grains inside',
              associatedSymptoms: [
                'transparent_leaf_mines',
                'frass_in_mines',
                'blotches',
              ],
            },
            {
              id: 'upward_curl_yellow',
              swLabel: 'Majani kujikunja kama kikombe kuelekea juu na kingo kuwa za manjano',
              enLabel: 'Upward leaf cupping with yellow chlorotic margins',
              associatedSymptoms: [
                'yellow_leaf_curl',
                'upward_cupping',
                'bushy_growth',
              ],
            },
            {
              id: 'concentric_target_rings',
              swLabel: 'Madoa ya mviringo yenye pete za duara ndani yake (target spots)',
              enLabel: 'Concentric dark target rings with yellow chlorotic halo',
              associatedSymptoms: [
                'target_rings',
                'concentric_circles',
                'yellow_halo',
              ],
            },
          ],
        },
        {
          id: 'tomato_fruit_symptoms',
          cropId: 'tomato',
          questionSw: 'Nyanya zenyewe zimeathirika vipi?',
          questionEn: 'How is the tomato fruit damaged?',
          audioPromptId: 'prompt_symptom_detail',
          options: [
            {
              id: 'greasy_firm_rot',
              swLabel: 'Madoa ya kahawia yaliyoshikana kama mafuta (greasy rot)',
              enLabel: 'Large brown greasy firm lesions on green/ripe fruit',
              associatedSymptoms: [
                'greasy_fruit_lesions',
                'brown_fruit_rot',
                'rapid_rot',
              ],
            },
            {
              id: 'pinhole_fruit_entry',
              swLabel: 'Matundu madogo ya kuingilia chini ya kikombe cha nyanya',
              enLabel: 'Pinhole bore holes beneath the calyx with internal rot',
              associatedSymptoms: ['fruit_entry_holes', 'internal_mining'],
            },
          ],
        },
        {
          id: 'tomato_stem_symptoms',
          cropId: 'tomato',
          questionSw: 'Ni dalili gani ziko kwenye shina la nyanya?',
          questionEn: 'What symptoms are seen on the tomato stem?',
          audioPromptId: 'prompt_symptom_detail',
          options: [
            {
              id: 'sudden_green_wilt',
              swLabel: 'Mmea wote kunyauka ukiwa bado wa kijani bila majani kubadilika rangi',
              enLabel: 'Rapid complete daytime wilting while foliage remains green',
              associatedSymptoms: [
                'sudden_wilting',
                'vascular_browning',
                'bacterial_streaming',
                'green_wilting',
              ],
            },
          ],
        },
      ];

    case 'banana':
      return [
        {
          id: 'banana_part',
          cropId: 'banana',
          questionSw: 'Ni sehemu gani ya mgomba imeathirika?',
          questionEn: 'Which part of the banana mat is affected?',
          audioPromptId: 'prompt_affected_part',
          options: [
            {
              id: 'leaf',
              swLabel: 'Majani',
              enLabel: 'Leaves',
              associatedSymptoms: [],
              associatedPart: 'leaf',
              nextNodeId: 'banana_leaf_symptoms',
            },
            {
              id: 'stem',
              swLabel: 'Shina au Kigogo (Pseudostem/Corm)',
              enLabel: 'Pseudostem / Corm Base',
              associatedSymptoms: [],
              associatedPart: 'stem',
              nextNodeId: 'banana_stem_symptoms',
            },
            {
              id: 'cob_fruit',
              swLabel: 'Ndizi (Mkungu) au Nundu',
              enLabel: 'Fruit Bunch / Male Bud',
              associatedSymptoms: [],
              associatedPart: 'cob_fruit',
              nextNodeId: 'banana_fruit_symptoms',
            },
          ],
        },
        {
          id: 'banana_leaf_symptoms',
          cropId: 'banana',
          questionSw: 'Majani ya mgomba yanaonekanaje?',
          questionEn: 'What do the banana leaves look like?',
          audioPromptId: 'prompt_symptom_detail',
          options: [
            {
              id: 'black_sigatoka_streaks',
              swLabel: 'Michirizi myeusi na kahawia inayokata majani na kukauka mapema',
              enLabel: 'Narrow dark brown/black streaks expanding into dead margins',
              associatedSymptoms: [
                'black_streaks',
                'leaf_necrosis',
                'premature_leaf_death',
              ],
            },
            {
              id: 'lower_leaf_skirt_yellowing',
              swLabel: 'Majani ya chini kugeuka njano na kuvunjika kwenye kikonyo kama sketi',
              enLabel: 'Progressive yellowing of older leaves with petiole buckling (skirt)',
              associatedSymptoms: [
                'yellowing_lower_leaves',
                'petiole_buckling',
                'leaf_skirt',
              ],
            },
            {
              id: 'bunched_crowded_leaves',
              swLabel: 'Majani kuwa madogo, kusimama wima na kurundikana pamoja kileleni',
              enLabel: 'Stunted, upright, crowded leaves clustered like a rosette',
              associatedSymptoms: [
                'bunched_upright_leaves',
                'chlorotic_margins',
                'morse_code_dots',
                'severe_stunting',
              ],
            },
          ],
        },
        {
          id: 'banana_stem_symptoms',
          cropId: 'banana',
          questionSw: 'Ni dalili gani ziko kwenye kigogo cha mgomba?',
          questionEn: 'What symptoms are inside or around the pseudostem/corm?',
          audioPromptId: 'prompt_symptom_detail',
          options: [
            {
              id: 'yellow_bacterial_ooze',
              swLabel: 'Ukimwaga maji au ukikata kigogo unatokwa na ute wa njano (BXW)',
              enLabel: 'Cutting pseudostem yields yellow bacterial ooze drops',
              associatedSymptoms: [
                'yellow_bacterial_ooze',
                'internal_browning',
                'wilting',
              ],
            },
            {
              id: 'corm_larval_tunnels',
              swLabel: 'Mitaro na mashimo meusi ndani ya corm chini ya ardhi',
              enLabel: 'Extensive larval tunneling and black decay inside the corm',
              associatedSymptoms: [
                'corm_tunneling',
                'weevil_larvae',
                'snapping_pseudostem',
              ],
            },
          ],
        },
        {
          id: 'banana_fruit_symptoms',
          cropId: 'banana',
          questionSw: 'Ndizi au mkungu unaonekanaje?',
          questionEn: 'How does the banana bunch appear?',
          audioPromptId: 'prompt_symptom_detail',
          options: [
            {
              id: 'premature_uneven_ripening',
              swLabel: 'Ndizi kuiva kabla ya wakati na zikikatwa zina uozo wa kahawia ndani',
              enLabel: 'Premature uneven fruit ripening with internal dark brown pulp rot',
              associatedSymptoms: [
                'premature_fruit_ripening',
                'brown_staining_pulp',
                'yellow_bacterial_ooze',
              ],
            },
          ],
        },
      ];

    // Generic fallback tree builder for remaining 5 crops (potato, rice, beans, tea, sorghum)
    default: {
      const targets = PEST_KNOWLEDGE_BASE[cropId];
      return [
        {
          id: `${cropId}_part`,
          cropId,
          questionSw: `Ni sehemu gani ya ${cropId} imeathirika zaidi?`,
          questionEn: `Which part of the ${cropId} is most affected?`,
          audioPromptId: 'prompt_affected_part',
          options: [
            {
              id: 'leaf',
              swLabel: 'Majani',
              enLabel: 'Leaves',
              associatedSymptoms: [],
              associatedPart: 'leaf',
              nextNodeId: `${cropId}_leaf_symptoms`,
            },
            {
              id: 'stem',
              swLabel: 'Shina au Matawi',
              enLabel: 'Stem or Shoots',
              associatedSymptoms: [],
              associatedPart: 'stem',
              nextNodeId: `${cropId}_stem_symptoms`,
            },
            {
              id: 'cob_fruit',
              swLabel: 'Tunda, Mbegu, au Mizizi',
              enLabel: 'Fruit, Grain, or Roots',
              associatedSymptoms: [],
              associatedPart: 'cob_fruit',
              nextNodeId: `${cropId}_fruit_symptoms`,
            },
          ],
        },
        {
          id: `${cropId}_leaf_symptoms`,
          cropId,
          questionSw: `Uharibifu kwenye majani ya ${cropId} unaonekanaje?`,
          questionEn: `What do the ${cropId} leaf symptoms look like?`,
          audioPromptId: 'prompt_symptom_detail',
          options: targets
            .filter((t) => t.affectedParts.includes('leaf'))
            .map((t) => ({
              id: `sym_${t.id}`,
              swLabel: t.nameSw,
              enLabel: t.nameEn,
              associatedSymptoms: t.primarySymptoms,
            })),
        },
        {
          id: `${cropId}_stem_symptoms`,
          cropId,
          questionSw: `Dalili kwenye shina au machipukizi ya ${cropId} ni zipi?`,
          questionEn: `What symptoms are on the stem or shoots of ${cropId}?`,
          audioPromptId: 'prompt_symptom_detail',
          options: targets
            .filter((t) => t.affectedParts.includes('stem'))
            .map((t) => ({
              id: `sym_stem_${t.id}`,
              swLabel: t.nameSw,
              enLabel: t.nameEn,
              associatedSymptoms: t.primarySymptoms,
            })),
        },
        {
          id: `${cropId}_fruit_symptoms`,
          cropId,
          questionSw: `Uharibifu kwenye sehemu ya mavuno ya ${cropId} unaonekanaje?`,
          questionEn: `What damage is on the harvested portion of ${cropId}?`,
          audioPromptId: 'prompt_symptom_detail',
          options: targets
            .filter(
              (t) =>
                t.affectedParts.includes('cob_fruit') ||
                t.affectedParts.includes('root')
            )
            .map((t) => ({
              id: `sym_fruit_${t.id}`,
              swLabel: t.nameSw,
              enLabel: t.nameEn,
              associatedSymptoms: t.primarySymptoms,
            })),
        },
      ];
    }
  }
}

// ============================================================================
// 5. INTERACTIVE DECISION TREE ENGINE & SESSION
// ============================================================================

export function evaluateDecisionTree(
  cropId: StapleCrop,
  answers: Record<string, string>
): EvaluationResult {
  const targets = PEST_KNOWLEDGE_BASE[cropId];
  if (!targets || targets.length === 0) {
    return {
      confidence: 0,
      fallbackRequired: true,
      reasonSw: 'Zao halikutambuliwa kwenye hifadhidata ya kilimo.',
      reasonEn: 'Crop not recognized in agronomic database.',
      matchedSymptoms: [],
    };
  }

  const nodes = buildDecisionTreeNodes(cropId);
  const collectedSymptoms: string[] = [];
  let selectedPart: PlantPart | undefined = undefined;

  for (const node of nodes) {
    const chosenOptionId = answers[node.id];
    if (chosenOptionId) {
      const option = node.options.find((o) => o.id === chosenOptionId);
      if (option) {
        if (option.associatedPart) {
          selectedPart = option.associatedPart;
        }
        collectedSymptoms.push(...option.associatedSymptoms);
      }
    }
  }

  // Also harvest direct symptom inputs if passed as answers
  for (const [key, value] of Object.entries(answers)) {
    if (
      key.includes('symptom') ||
      key.includes('option') ||
      key.includes('sym')
    ) {
      collectedSymptoms.push(value);
    }
  }

  if (collectedSymptoms.length === 0 && !selectedPart) {
    return {
      confidence: 0,
      fallbackRequired: true,
      reasonSw:
        'Tafadhali wasiliana na afisa ugani wa eneo lako kwa usaidizi zaidi.',
      reasonEn:
        'Please consult your local extension officer for further assistance.',
      matchedSymptoms: [],
    };
  }

  // Score candidate targets
  let bestTarget: PestTarget | undefined = undefined;
  let highestScore = 0;
  let bestMatchedSymptoms: string[] = [];

  for (const target of targets) {
    let score = 0;
    const matchedForTarget: string[] = [];

    // Part alignment
    if (selectedPart) {
      if (target.affectedParts.includes(selectedPart)) {
        score += 30;
      } else {
        score -= 20; // contradictory part
      }
    }

    // Symptom matches
    for (const sym of collectedSymptoms) {
      if (target.primarySymptoms.includes(sym)) {
        score += 40;
        if (!matchedForTarget.includes(sym)) {
          matchedForTarget.push(sym);
        }
      }
    }

    if (score > highestScore) {
      highestScore = score;
      bestTarget = target;
      bestMatchedSymptoms = matchedForTarget;
    }
  }

  // Baseline threshold for deterministic edge matching
  if (!bestTarget || highestScore < 50 || bestMatchedSymptoms.length === 0) {
    return {
      confidence: Math.max(0, Math.min(45, highestScore)),
      fallbackRequired: true,
      reasonSw:
        'Dalili hazikutosha kufanya utambuzi sahihi. Tafadhali wasiliana na afisa ugani wa eneo lako kwa usaidizi zaidi.',
      reasonEn:
        'Symptoms were inconclusive or insufficient for accurate diagnosis. Please consult your local extension officer for further assistance.',
      matchedSymptoms: bestMatchedSymptoms,
    };
  }

  // Calculate normalized confidence (50% to 98%)
  const confidence = Math.min(
    98,
    Math.round(50 + (highestScore / (30 + targetSymptomsWeight(bestTarget))) * 48)
  );

  return {
    match: bestTarget,
    confidence,
    fallbackRequired: false,
    reasonSw: `Utambuzi unalingana na ${bestTarget.nameSw} kwa uhakika wa asilimia ${confidence}%.`,
    reasonEn: `Diagnosis matches ${bestTarget.nameEn} with ${confidence}% confidence.`,
    matchedSymptoms: bestMatchedSymptoms,
  };
}

function targetSymptomsWeight(target: PestTarget): number {
  return Math.max(1, target.primarySymptoms.length * 40);
}

export class DecisionTreeSession {
  private cropId: StapleCrop;
  private nodes: DecisionNode[];
  private currentNodeIndex: number;
  private answers: Record<string, string>;
  private history: Array<{ nodeId: string; optionId: string }>;

  constructor(cropId: StapleCrop) {
    this.cropId = cropId;
    this.nodes = buildDecisionTreeNodes(cropId);
    this.currentNodeIndex = 0;
    this.answers = {};
    this.history = [];
  }

  public getCropId(): StapleCrop {
    return this.cropId;
  }

  public getCurrentNode(): DecisionNode | null {
    if (
      this.currentNodeIndex < 0 ||
      this.currentNodeIndex >= this.nodes.length
    ) {
      return null;
    }
    return this.nodes[this.currentNodeIndex];
  }

  public answerQuestion(
    nodeId: string,
    optionId: string
  ): DecisionNode | null {
    const currentNode = this.getCurrentNode();
    if (!currentNode || currentNode.id !== nodeId) {
      throw new Error(
        `Invalid step: expected node '${currentNode?.id}', received '${nodeId}'`
      );
    }

    const option = currentNode.options.find((opt) => opt.id === optionId);
    if (!option) {
      throw new Error(
        `Invalid option '${optionId}' for node '${currentNode.id}'`
      );
    }

    this.answers[nodeId] = optionId;
    this.history.push({ nodeId, optionId });

    if (option.nextNodeId) {
      const nextIndex = this.nodes.findIndex((n) => n.id === option.nextNodeId);
      if (nextIndex !== -1) {
        this.currentNodeIndex = nextIndex;
        return this.nodes[this.currentNodeIndex];
      }
    }

    this.currentNodeIndex = this.nodes.length; // Terminal
    return null;
  }

  public goBack(): boolean {
    if (this.history.length === 0) {
      return false;
    }

    const lastStep = this.history.pop();
    if (lastStep) {
      delete this.answers[lastStep.nodeId];
      const prevIndex = this.nodes.findIndex((n) => n.id === lastStep.nodeId);
      this.currentNodeIndex = prevIndex !== -1 ? prevIndex : 0;
      return true;
    }
    return false;
  }

  public reset(): void {
    this.currentNodeIndex = 0;
    this.answers = {};
    this.history = [];
  }

  public getAnswers(): Record<string, string> {
    return { ...this.answers };
  }

  public getHistory(): Array<{ nodeId: string; optionId: string }> {
    return [...this.history];
  }

  public evaluateCurrentState(): EvaluationResult {
    return evaluateDecisionTree(this.cropId, this.answers);
  }
}

export function createDecisionTreeSession(cropId: StapleCrop): DecisionTreeSession {
  return new DecisionTreeSession(cropId);
}

// ============================================================================
// 6. ADAPTIVE CONNECTIVITY ROUTER (resolveAgronomyInferenceMode)
// ============================================================================

export function resolveAgronomyInferenceMode(
  state: ConnectivityState,
  options?: { forceOffline?: boolean; batteryLow?: boolean }
): AgronomyInferenceRouting {
  if (options?.forceOffline || options?.batteryLow || state === 'offline') {
    return {
      strategy: 'LOCAL_DECISION_TREE',
      reason: options?.batteryLow
        ? 'Battery conservation mode: Local offline decision tree active'
        : 'Offline edge mode: Zero network roundtrips using local AAC prompts and decision tree',
      maxPayloadBytes: 0,
      expectedLatencyMs: 40,
      useLocalAudioPrompts: true,
      enableMultimodalStreaming: false,
    };
  }

  if (state === '2g_low_bandwidth') {
    return {
      strategy: 'LOCAL_DECISION_TREE',
      reason:
        '2G edge bandwidth constrained: Executing on-device decision tree with local audio synthesis',
      maxPayloadBytes: 2048,
      expectedLatencyMs: 150,
      useLocalAudioPrompts: true,
      enableMultimodalStreaming: false,
    };
  }

  if (state === '3g_cellular') {
    return {
      strategy: 'HYBRID_COMPRESSED',
      reason:
        '3G cellular detected: Hybrid mode streaming compressed audio snippets with local cache verification',
      maxPayloadBytes: 65536,
      expectedLatencyMs: 1200,
      useLocalAudioPrompts: true,
      enableMultimodalStreaming: false,
    };
  }

  // 4g_wifi
  return {
    strategy: 'CLOUD_MULTIMODAL',
    reason:
      'High speed 4G/WiFi: Full multimodal streaming with Gemini 1.5/2.0 vision and live audio reasoning',
    maxPayloadBytes: 10485760,
    expectedLatencyMs: 650,
    useLocalAudioPrompts: false,
    enableMultimodalStreaming: true,
  };
}

// ============================================================================
// 7. OFFLINE DECISION CARD GENERATOR (generateOfflineDecisionCard)
// ============================================================================

export function generateOfflineDecisionCard(
  evaluation: EvaluationResult | { match: PestTarget; confidence: number },
  sessionInfo?: { cropId: StapleCrop | string; language?: 'sw' | 'en' }
): OfflineDecisionCard {
  const timestamp = new Date().toISOString();
  const match = 'match' in evaluation ? evaluation.match : undefined;
  const confidence = evaluation.confidence || 0;

  if (!match) {
    return {
      cardId: `card_fallback_${Date.now()}`,
      timestamp,
      cropId: sessionInfo?.cropId || 'unknown',
      pestId: 'unknown_pathogen',
      pestNameSw: 'Ugonjwa Haujulikani (Haja ya Uchunguzi)',
      pestNameEn: 'Inconclusive Pathogen (Needs Inspection)',
      scientificName: 'Inconclusive Agricultural Sample',
      confidencePercentage: confidence,
      urgency: 'LOW',
      isEmergency: false,
      actionChecklistSw: [
        'Tenga mmea ulioathirika usiguse mimea mingine',
        'Piga picha safi ya majani na shina wakati wa jua la asubuhi',
        'Wasiliana na Afisa Ugani wa kata yako au kituo cha kilimo cha wilaya',
      ],
      actionChecklistEn: [
        'Isolate symptomatic plants from healthy rows',
        'Take clear photos of leaves and stems in morning daylight',
        'Consult your local ward agricultural extension officer or district bureau',
      ],
      organicRemedySw:
        'Epuka kutumia kemikali kiholela bila utambuzi thabiti. Weka usafi wa shamba.',
      organicRemedyEn:
        'Avoid indiscriminate chemical application without verified diagnosis. Maintain strict field sanitation.',
      chemicalRemedy: {
        activeIngredient: 'None recommended prior to expert diagnosis',
        tradeName: 'Pending Extension Recommendation',
        phiDays: 0,
        instructionsSw: 'Usitumie viuatilifu vya sumu bila uthibitisho wa kitaalamu.',
        instructionsEn: 'Do not spray synthetic pesticides without agronomist confirmation.',
        ppeRequired: false,
        toxicToPollinators: false,
        phiWarningBadgeSw: 'PHI: Siku 0 (Hakuna dawa iliyoidhinishwa)',
        phiWarningBadgeEn: 'PHI: 0 Days (No chemical authorized)',
      },
      audioPlayerPayload: {
        audioPromptId: 'prompt_fallback_extension',
        fileIdentifier: 'sys_fallback_extension.aac',
        durationSeconds: 5.5,
        autoPlayRecommended: true,
      },
      extensionSupportNoticeSw:
        'Tafadhali wasiliana na Afisa Ugani wa kata yako kwa uchunguzi wa maabara.',
      extensionSupportNoticeEn:
        'Please consult your local ward Agricultural Extension Officer for laboratory testing.',
    };
  }

  const isEmergency = match.urgency === 'EMERGENCY';
  const prompt = VOICE_PROMPT_CATALOG[match.audioPromptId];

  return {
    cardId: `card_${match.cropId}_${match.id}_${Date.now()}`,
    timestamp,
    cropId: match.cropId,
    pestId: match.id,
    pestNameSw: match.nameSw,
    pestNameEn: match.nameEn,
    scientificName: match.scientificName,
    confidencePercentage: confidence,
    urgency: match.urgency,
    isEmergency,
    emergencyBannerSw: isEmergency
      ? 'ONYO LA DHARURA: Ugonjwa huu unaweza kuangamiza shamba lote haraka. Zuia usafirishaji wa machipukizi au udongo mara moja!'
      : undefined,
    emergencyBannerEn: isEmergency
      ? 'EMERGENCY QUARANTINE: This pathogen can devastate whole farms rapidly. Halt movement of vegetative suckers or soil immediately!'
      : undefined,
    actionChecklistSw: [
      `Hatua 1: ${match.organicControlSw}`,
      `Hatua 2: Iwapo inabidi, tumia ${match.chemicalControl.tradeNameExample} (${match.chemicalControl.activeIngredient})`,
      `Hatua 3: Zingatia muda wa kusubiri mavuno (PHI) wa siku ${match.chemicalControl.phiDays}`,
    ],
    actionChecklistEn: [
      `Step 1: ${match.organicControlEn}`,
      `Step 2: If necessary, apply ${match.chemicalControl.tradeNameExample} (${match.chemicalControl.activeIngredient})`,
      `Step 3: Strictly observe Pre-Harvest Interval (PHI) of ${match.chemicalControl.phiDays} days`,
    ],
    organicRemedySw: match.organicControlSw,
    organicRemedyEn: match.organicControlEn,
    chemicalRemedy: {
      activeIngredient: match.chemicalControl.activeIngredient,
      tradeName: match.chemicalControl.tradeNameExample,
      phiDays: match.chemicalControl.phiDays,
      instructionsSw: match.chemicalControl.swText,
      instructionsEn: match.chemicalControl.enText,
      ppeRequired: match.chemicalControl.ppeRequired,
      toxicToPollinators: match.chemicalControl.toxicToPollinators,
      phiWarningBadgeSw: `Muda wa Usalama (PHI): Siku ${match.chemicalControl.phiDays} kabla ya kuvuna`,
      phiWarningBadgeEn: `Pre-Harvest Interval (PHI): ${match.chemicalControl.phiDays} Days before harvest`,
    },
    audioPlayerPayload: {
      audioPromptId: match.audioPromptId,
      fileIdentifier: prompt ? prompt.fileId : `${match.audioPromptId}.aac`,
      durationSeconds: prompt ? prompt.durationSec : 6.0,
      autoPlayRecommended: true,
    },
    extensionSupportNoticeSw:
      'Dalili zikiendelea au kutosimama baada ya siku 7, piga simu kwa Afisa Ugani wa kata yako.',
    extensionSupportNoticeEn:
      'If symptoms persist after 7 days, contact your local ward Agricultural Extension Officer.',
  };
}

// ============================================================================
// 8. HELPER CATALOG LOOKUPS
// ============================================================================

export function getVoicePrompt(promptId: string): AudioPrompt | undefined {
  return VOICE_PROMPT_CATALOG[promptId];
}

export function listPromptsByCrop(cropId: StapleCrop): AudioPrompt[] {
  const targets = PEST_KNOWLEDGE_BASE[cropId] || [];
  const promptIds = targets.map((t) => t.audioPromptId);
  return promptIds
    .map((id) => VOICE_PROMPT_CATALOG[id])
    .filter((p): p is AudioPrompt => Boolean(p));
}
