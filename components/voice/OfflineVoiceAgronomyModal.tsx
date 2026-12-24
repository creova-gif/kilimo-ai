/**
 * RillField — Offline Voice Agronomy Decision Modal
 *
 * Implements deterministic offline crop pest & pathogen diagnosis for East African smallholders:
 * - 10 staple crops (Mahindi, Kahawa, Muhogo, Nyanya, Ndizi, Viazi, Mpunga, Maharage, Chai, Mtama)
 * - Step-by-step decision tree powered by DecisionTreeSession
 * - Audio prompt playback simulation for illiterate farmers with haptic feedback
 * - Comprehensive offline decision card (urgency level, organic remedy, chemical control with PHI, pollinator alerts)
 * - Safe extension officer ("afisa ugani") fallback for ambiguous symptoms
 * - CREOVA design tokens and bilingual Swahili / English localization
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  ScrollView,
  Platform as _Platform,
  ActivityIndicator as _ActivityIndicator,
} from 'react-native';
import {
  Bug,
  Volume2,
  VolumeX,
  RotateCcw,
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  AlertOctagon,
  ShieldAlert as _ShieldAlert,
  ShieldCheck,
  Leaf,
  FlaskConical,
  Clock,
  UserCheck,
  X,
  ChevronRight,
  Info as _Info,
  Sparkles as _Sparkles,
} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useTheme, COLORS, withAlpha } from '../../constants/Theme';
import { useKilimoStore } from '../../store/useKilimoStore';
import {
  StapleCrop,
  PlantPart as _PlantPart,
  DecisionNode,
  DecisionOption,
  EvaluationResult,
  OfflineDecisionCard,
  DecisionTreeSession,
  generateOfflineDecisionCard,
  getVoicePrompt,
  VOICE_PROMPT_CATALOG as _VOICE_PROMPT_CATALOG,
} from '../../lib/agro/voiceDecisionTree';

export interface OfflineVoiceAgronomyModalProps {
  visible: boolean;
  onClose: () => void;
  initialCropId?: string;
  testID?: string;
}

interface StapleCropMeta {
  id: StapleCrop;
  nameSw: string;
  nameEn: string;
  icon: string;
}

const STAPLE_CROPS: StapleCropMeta[] = [
  { id: 'maize', nameSw: 'Mahindi', nameEn: 'Maize', icon: '🌽' },
  { id: 'coffee', nameSw: 'Kahawa', nameEn: 'Coffee', icon: '☕' },
  { id: 'cassava', nameSw: 'Muhogo', nameEn: 'Cassava', icon: '🌿' },
  { id: 'tomato', nameSw: 'Nyanya', nameEn: 'Tomato', icon: '🍅' },
  { id: 'banana', nameSw: 'Ndizi', nameEn: 'Banana', icon: '🍌' },
  { id: 'potato', nameSw: 'Viazi', nameEn: 'Potato', icon: '🥔' },
  { id: 'rice', nameSw: 'Mpunga', nameEn: 'Rice', icon: '🌾' },
  { id: 'beans', nameSw: 'Maharage', nameEn: 'Beans', icon: '🫘' },
  { id: 'tea', nameSw: 'Chai', nameEn: 'Tea', icon: '🍃' },
  { id: 'sorghum', nameSw: 'Mtama', nameEn: 'Sorghum', icon: '🌾' },
];

export function OfflineVoiceAgronomyModal({
  visible,
  onClose,
  initialCropId,
  testID = 'offline-voice-modal',
}: OfflineVoiceAgronomyModalProps) {
  const { colors, isDark, spacing: _spacing, radius: _radius, shadows: _shadows } = useTheme();
  const language = useKilimoStore((s) => s.language);
  const sw = language === 'sw';

  // Normalize initial crop ID
  const defaultCrop: StapleCrop = useMemo(() => {
    if (initialCropId && STAPLE_CROPS.some((c) => c.id === initialCropId)) {
      return initialCropId as StapleCrop;
    }
    return 'maize';
  }, [initialCropId]);

  const [selectedCrop, setSelectedCrop] = useState<StapleCrop>(defaultCrop);
  const [session, setSession] = useState<DecisionTreeSession>(
    () => new DecisionTreeSession(defaultCrop)
  );
  const [currentNode, setCurrentNode] = useState<DecisionNode | null>(() =>
    session.getCurrentNode()
  );
  const [decisionCard, setDecisionCard] = useState<OfflineDecisionCard | null>(null);
  const [activeAudioPromptId, setActiveAudioPromptId] = useState<string | null>(null);
  const audioTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Re-sync crop and session when modal becomes visible or initialCropId changes
  useEffect(() => {
    if (visible) {
      const crop = defaultCrop;
      setSelectedCrop(crop);
      const newSession = new DecisionTreeSession(crop);
      setSession(newSession);
      setCurrentNode(newSession.getCurrentNode());
      setDecisionCard(null);
      setActiveAudioPromptId(null);
    }
    return () => {
      if (audioTimerRef.current) {
        clearTimeout(audioTimerRef.current);
      }
    };
  }, [visible, defaultCrop]);

  // Handle switching crops
  const handleSelectCrop = (cropId: StapleCrop) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedCrop(cropId);
    const newSession = new DecisionTreeSession(cropId);
    setSession(newSession);
    setCurrentNode(newSession.getCurrentNode());
    setDecisionCard(null);
    if (audioTimerRef.current) clearTimeout(audioTimerRef.current);
    setActiveAudioPromptId(null);
  };

  // Audio simulation trigger
  const handleToggleAudio = (promptId: string, durationSec = 4) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (activeAudioPromptId === promptId) {
      if (audioTimerRef.current) clearTimeout(audioTimerRef.current);
      setActiveAudioPromptId(null);
      return;
    }

    if (audioTimerRef.current) clearTimeout(audioTimerRef.current);
    setActiveAudioPromptId(promptId);
    audioTimerRef.current = setTimeout(
      () => {
        setActiveAudioPromptId(null);
      },
      Math.min(durationSec * 1000, 4500)
    );
  };

  // Handle answering option
  const handleSelectOption = (option: DecisionOption) => {
    if (!currentNode) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    try {
      const nextNode = session.answerQuestion(currentNode.id, option.id);
      setCurrentNode(nextNode);

      // If nextNode is null, we reached a terminal node; calculate diagnosis
      if (!nextNode) {
        const evalResult: EvaluationResult = session.evaluateCurrentState();
        const card = generateOfflineDecisionCard(evalResult, {
          cropId: selectedCrop,
          language: sw ? 'sw' : 'en',
        });
        setDecisionCard(card);
      }
    } catch {
      // In case of unexpected state error, evaluate current state
      const evalResult = session.evaluateCurrentState();
      const card = generateOfflineDecisionCard(evalResult, {
        cropId: selectedCrop,
        language: sw ? 'sw' : 'en',
      });
      setDecisionCard(card);
      setCurrentNode(null);
    }
  };

  // Rewind history
  const handleGoBack = () => {
    Haptics.selectionAsync();
    if (decisionCard) {
      // Return from result to last node
      setDecisionCard(null);
      setCurrentNode(session.getCurrentNode());
      return;
    }
    const didGoBack = session.goBack();
    if (didGoBack) {
      setCurrentNode(session.getCurrentNode());
    }
  };

  // Reset tree
  const handleReset = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    session.reset();
    setCurrentNode(session.getCurrentNode());
    setDecisionCard(null);
    if (audioTimerRef.current) clearTimeout(audioTimerRef.current);
    setActiveAudioPromptId(null);
  };

  // Current prompt metadata
  const currentPrompt = useMemo(() => {
    if (currentNode?.audioPromptId) {
      return getVoicePrompt(currentNode.audioPromptId);
    }
    return undefined;
  }, [currentNode]);

  const historyLength = session.getHistory().length;
  const canGoBack = historyLength > 0 || decisionCard !== null;

  // Urgency colors & iconography helper
  const getUrgencyDetails = (urgency: string) => {
    switch (urgency) {
      case 'EMERGENCY':
        return {
          bg: isDark ? withAlpha(COLORS.red[500], 0.22) : COLORS.red[100],
          border: COLORS.red[500],
          text: isDark ? COLORS.red[300] : COLORS.red[800],
          icon: <AlertOctagon size={18} color={COLORS.red[500]} />,
          labelSw: 'DHARURA YA SHAMBA (EMERGENCY)',
          labelEn: 'REGIONAL EMERGENCY ALERT',
        };
      case 'HIGH':
        return {
          bg: isDark ? withAlpha(COLORS.orange[500], 0.22) : COLORS.orange[100],
          border: COLORS.orange[500],
          text: isDark ? COLORS.orange[300] : COLORS.amber[800],
          icon: <AlertTriangle size={18} color={COLORS.orange[500]} />,
          labelSw: 'HATARI KUBWA (HIGH URGENCY)',
          labelEn: 'HIGH SPREAD RISK',
        };
      case 'MEDIUM':
        return {
          bg: isDark ? withAlpha(COLORS.amber[500], 0.22) : COLORS.amber[100],
          border: COLORS.amber[500],
          text: isDark ? COLORS.amber[300] : COLORS.amber[800],
          icon: <AlertTriangle size={18} color={COLORS.amber[500]} />,
          labelSw: 'TAHADHARI YA WASTANI (MEDIUM)',
          labelEn: 'MODERATE URGENCY',
        };
      case 'LOW':
      default:
        return {
          bg: isDark ? withAlpha(COLORS.success, 0.18) : COLORS.green[50],
          border: COLORS.success,
          text: isDark ? COLORS.green[200] : COLORS.brandPrimaryDim,
          icon: <CheckCircle2 size={18} color={COLORS.success} />,
          labelSw: 'UDHIBITI WA KAWAIDA (LOW)',
          labelEn: 'STANDARD MANAGEMENT',
        };
    }
  };

  return (
    <Modal
      testID={testID}
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={S.backdrop}>
        <View
          style={[
            S.modalCard,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
            },
          ]}
        >
          {/* ── Top Header ── */}
          <View style={[S.headerRow, { borderBottomColor: colors.border }]}>
            <View style={{ flex: 1 }}>
              <View style={S.badgeRow}>
                <View style={[S.badge, { backgroundColor: `${colors.primary}18` }]}>
                  <Bug size={12} color={colors.primary} />
                  <Text style={[S.badgeText, { color: colors.primary }]}>
                    {sw ? 'SAUTI AI · WADUDU NJE YA MTANDAO' : 'SAUTI AI · OFFLINE AGRONOMY'}
                  </Text>
                </View>
                <View
                  style={[
                    S.offlinePill,
                    { backgroundColor: isDark ? COLORS.slate[800] : COLORS.slate[100] },
                  ]}
                >
                  <Text style={[S.offlinePillText, { color: colors.textMute }]}>
                    {sw ? '100% Nje ya Mtandao' : '100% Offline'}
                  </Text>
                </View>
              </View>
              <Text style={[S.headerTitle, { color: colors.text }]}>
                {sw ? 'Utambuzi wa Wadudu Nje ya Mtandao' : 'Offline Voice Agronomy Decision Tree'}
              </Text>
            </View>

            <TouchableOpacity
              testID="close-offline-modal-btn"
              onPress={onClose}
              style={[
                S.closeBtn,
                {
                  backgroundColor: isDark
                    ? withAlpha(COLORS.cardLight, 0.06)
                    : withAlpha(COLORS.black, 0.05),
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel={sw ? 'Funga Dirisha' : 'Close Modal'}
            >
              <X size={20} color={colors.text} />
            </TouchableOpacity>
          </View>

          {/* ── Crop Selector Horizontal Bar ── */}
          <View style={[S.cropSelectorSection, { borderBottomColor: colors.border }]}>
            <Text style={[S.sectionSubhead, { color: colors.textMute }]}>
              {sw ? 'CHAGUA ZAO LAKO:' : 'SELECT CROP TO INSPECT:'}
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={S.cropScrollRow}
            >
              {STAPLE_CROPS.map((c) => {
                const isSelected = selectedCrop === c.id;
                return (
                  <TouchableOpacity
                    key={c.id}
                    testID={`crop-selector-${c.id}`}
                    onPress={() => handleSelectCrop(c.id)}
                    activeOpacity={0.75}
                    style={[
                      S.cropPill,
                      {
                        backgroundColor: isSelected
                          ? colors.primary
                          : isDark
                            ? withAlpha(COLORS.cardLight, 0.06)
                            : COLORS.slate[100],
                        borderColor: isSelected ? colors.primary : colors.border,
                      },
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    accessibilityLabel={sw ? c.nameSw : c.nameEn}
                  >
                    <Text style={S.cropIcon}>{c.icon}</Text>
                    <Text
                      style={[
                        S.cropPillText,
                        { color: isSelected ? COLORS.cardLight : colors.text },
                      ]}
                    >
                      {sw ? c.nameSw : c.nameEn}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          {/* ── Main Interactive Content ── */}
          <ScrollView
            style={S.scrollBody}
            contentContainerStyle={S.scrollBodyContent}
            showsVerticalScrollIndicator={false}
          >
            {decisionCard ? (
              /* ── DIAGNOSTIC RESULT CARD ── */
              <View testID="diagnosis-result-card" style={S.resultCardWrap}>
                {/* Urgency Alert Banner */}
                {(() => {
                  const urg = getUrgencyDetails(decisionCard.urgency);
                  return (
                    <View
                      testID="urgency-banner"
                      style={[
                        S.urgencyBanner,
                        { backgroundColor: urg.bg, borderColor: urg.border },
                      ]}
                    >
                      {urg.icon}
                      <View style={{ flex: 1 }}>
                        <Text style={[S.urgencyBannerTitle, { color: urg.text }]}>
                          {sw ? urg.labelSw : urg.labelEn}
                        </Text>
                        {decisionCard.isEmergency && decisionCard.emergencyBannerSw && (
                          <Text style={[S.urgencyBannerDetail, { color: urg.text }]}>
                            {sw
                              ? decisionCard.emergencyBannerSw
                              : decisionCard.emergencyBannerEn || decisionCard.emergencyBannerSw}
                          </Text>
                        )}
                      </View>
                    </View>
                  );
                })()}

                {/* Pest / Disease Identification Header */}
                <View
                  style={[
                    S.cardSection,
                    {
                      backgroundColor: isDark
                        ? withAlpha(COLORS.cardLight, 0.04)
                        : withAlpha(COLORS.brandPrimary, 0.04),
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <View style={S.resultTitleRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={[S.pestTitleText, { color: colors.text }]}>
                        {sw ? decisionCard.pestNameSw : decisionCard.pestNameEn}
                      </Text>
                      <Text style={[S.scientificNameText, { color: colors.textMute }]}>
                        {decisionCard.scientificName}
                      </Text>
                    </View>
                    <View
                      testID="confidence-badge"
                      style={[
                        S.confidenceBadge,
                        {
                          backgroundColor:
                            decisionCard.confidencePercentage >= 80
                              ? `${COLORS.success}22`
                              : `${COLORS.warning}22`,
                          borderColor:
                            decisionCard.confidencePercentage >= 80
                              ? COLORS.success
                              : COLORS.warning,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          S.confidenceBadgeText,
                          {
                            color:
                              decisionCard.confidencePercentage >= 80
                                ? COLORS.success
                                : COLORS.warning,
                          },
                        ]}
                      >
                        {`${decisionCard.confidencePercentage}% ${sw ? 'Uhakika' : 'Match'}`}
                      </Text>
                    </View>
                  </View>

                  {/* Audio Remedy Voice Button */}
                  {decisionCard.audioPlayerPayload && (
                    <TouchableOpacity
                      testID="result-audio-btn"
                      onPress={() =>
                        handleToggleAudio(
                          decisionCard.audioPlayerPayload.audioPromptId,
                          decisionCard.audioPlayerPayload.durationSeconds
                        )
                      }
                      style={[
                        S.audioPlayCardBtn,
                        {
                          backgroundColor:
                            activeAudioPromptId === decisionCard.audioPlayerPayload.audioPromptId
                              ? colors.primary
                              : `${colors.primary}15`,
                          borderColor: colors.primary,
                        },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel="Sikiliza Maelekezo ya Sauti"
                    >
                      {activeAudioPromptId === decisionCard.audioPlayerPayload.audioPromptId ? (
                        <VolumeX size={18} color={COLORS.cardLight} />
                      ) : (
                        <Volume2 size={18} color={colors.primary} />
                      )}
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            S.audioPlayTitle,
                            {
                              color:
                                activeAudioPromptId ===
                                decisionCard.audioPlayerPayload.audioPromptId
                                  ? COLORS.cardLight
                                  : colors.primary,
                            },
                          ]}
                        >
                          {activeAudioPromptId === decisionCard.audioPlayerPayload.audioPromptId
                            ? sw
                              ? 'Inacheza Maelekezo ya Sauti...'
                              : 'Playing Voice Instructions...'
                            : sw
                              ? 'Sikiliza Ushauri wa Sauti (Audio Guide)'
                              : 'Listen to Voice Guidance (AAC)'}
                        </Text>
                        <Text
                          style={[
                            S.audioPlaySub,
                            {
                              color:
                                activeAudioPromptId ===
                                decisionCard.audioPlayerPayload.audioPromptId
                                  ? withAlpha(COLORS.cardLight, 0.85)
                                  : colors.textMute,
                            },
                          ]}
                        >
                          {`${decisionCard.audioPlayerPayload.fileIdentifier} (${decisionCard.audioPlayerPayload.durationSeconds}s)`}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  )}
                </View>

                {/* Immediate Action Checklist */}
                {decisionCard.actionChecklistSw.length > 0 && (
                  <View style={[S.cardSection, { borderColor: colors.border }]}>
                    <View style={S.sectionHeadingRow}>
                      <CheckCircle2 size={16} color={colors.primary} />
                      <Text style={[S.sectionHeadingTitle, { color: colors.text }]}>
                        {sw ? 'Hatua za Haraka Kwenye Shamba' : 'Immediate Field Action Checklist'}
                      </Text>
                    </View>
                    {(sw ? decisionCard.actionChecklistSw : decisionCard.actionChecklistEn).map(
                      (action, idx) => (
                        <View key={idx} style={S.actionRow}>
                          <View style={[S.actionDot, { backgroundColor: colors.primary }]} />
                          <Text style={[S.actionText, { color: colors.text }]}>{action}</Text>
                        </View>
                      )
                    )}
                  </View>
                )}

                {/* Organic Control Section */}
                <View
                  testID="organic-remedy-section"
                  style={[
                    S.cardSection,
                    {
                      backgroundColor: isDark
                        ? withAlpha(COLORS.success, 0.08)
                        : withAlpha(COLORS.success, 0.07),
                      borderColor: `${COLORS.success}50`,
                    },
                  ]}
                >
                  <View style={S.sectionHeadingRow}>
                    <Leaf size={16} color={COLORS.success} />
                    <Text style={[S.sectionHeadingTitle, { color: COLORS.success }]}>
                      {sw
                        ? 'Tiba ya Asili / Isiyo na Sumu (Organic Control)'
                        : 'Organic & Biological Remedies'}
                    </Text>
                  </View>
                  <Text style={[S.remedyBodyText, { color: colors.text }]}>
                    {sw ? decisionCard.organicRemedySw : decisionCard.organicRemedyEn}
                  </Text>
                </View>

                {/* Chemical Treatment & PHI Safety Badges */}
                <View
                  testID="chemical-treatment-section"
                  style={[
                    S.cardSection,
                    {
                      backgroundColor: isDark
                        ? withAlpha(COLORS.red[500], 0.05)
                        : withAlpha(COLORS.red[500], 0.03),
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <View style={S.sectionHeadingRow}>
                    <FlaskConical size={16} color={colors.text} />
                    <Text style={[S.sectionHeadingTitle, { color: colors.text }]}>
                      {sw ? 'Tiba ya Kemikali (Chemical Protocol)' : 'Chemical Management Protocol'}
                    </Text>
                  </View>

                  <Text style={[S.chemicalNameText, { color: colors.text }]}>
                    {`${decisionCard.chemicalRemedy.tradeName} (${decisionCard.chemicalRemedy.activeIngredient})`}
                  </Text>

                  {/* PHI & Safety Badges Row */}
                  <View style={S.safetyBadgesRow}>
                    {/* Pre-Harvest Interval (PHI in days) */}
                    <View
                      testID="phi-days-badge"
                      style={[
                        S.safetyBadge,
                        {
                          backgroundColor:
                            decisionCard.chemicalRemedy.phiDays > 7
                              ? `${COLORS.warning}22`
                              : `${COLORS.info}22`,
                          borderColor:
                            decisionCard.chemicalRemedy.phiDays > 7 ? COLORS.warning : COLORS.info,
                        },
                      ]}
                    >
                      <Clock
                        size={13}
                        color={
                          decisionCard.chemicalRemedy.phiDays > 7 ? COLORS.warning : COLORS.info
                        }
                      />
                      <Text
                        style={[
                          S.safetyBadgeText,
                          {
                            color:
                              decisionCard.chemicalRemedy.phiDays > 7
                                ? COLORS.warning
                                : COLORS.info,
                          },
                        ]}
                      >
                        {sw
                          ? decisionCard.chemicalRemedy.phiWarningBadgeSw
                          : decisionCard.chemicalRemedy.phiWarningBadgeEn}
                      </Text>
                    </View>

                    {/* Pollinator Warning */}
                    {decisionCard.chemicalRemedy.toxicToPollinators && (
                      <View
                        testID="pollinator-warning-badge"
                        style={[
                          S.safetyBadge,
                          {
                            backgroundColor: `${COLORS.error}22`,
                            borderColor: COLORS.error,
                          },
                        ]}
                      >
                        <AlertTriangle size={13} color={COLORS.error} />
                        <Text style={[S.safetyBadgeText, { color: COLORS.error }]}>
                          {sw ? 'Inadhuru Nyuki (Piga jioni)' : 'Toxic to Pollinators'}
                        </Text>
                      </View>
                    )}

                    {/* PPE Required */}
                    {decisionCard.chemicalRemedy.ppeRequired && (
                      <View
                        style={[
                          S.safetyBadge,
                          {
                            backgroundColor: isDark ? COLORS.slate[800] : COLORS.slate[100],
                            borderColor: colors.border,
                          },
                        ]}
                      >
                        <ShieldCheck size={13} color={colors.textMute} />
                        <Text style={[S.safetyBadgeText, { color: colors.textMute }]}>
                          {sw ? 'Vaa Kinga (PPE)' : 'PPE Mandatory'}
                        </Text>
                      </View>
                    )}
                  </View>

                  <Text style={[S.chemicalInstructionsText, { color: colors.textMute }]}>
                    {sw
                      ? decisionCard.chemicalRemedy.instructionsSw
                      : decisionCard.chemicalRemedy.instructionsEn}
                  </Text>
                </View>

                {/* Extension Officer Fallback Notice */}
                <View
                  testID="extension-support-notice"
                  style={[
                    S.cardSection,
                    {
                      backgroundColor: isDark
                        ? withAlpha(COLORS.info, 0.08)
                        : withAlpha(COLORS.info, 0.06),
                      borderColor: `${COLORS.info}40`,
                    },
                  ]}
                >
                  <View style={S.sectionHeadingRow}>
                    <UserCheck size={16} color={COLORS.info} />
                    <Text style={[S.sectionHeadingTitle, { color: COLORS.info }]}>
                      {sw ? 'Msaada wa Afisa Ugani' : 'Ward Agronomist Support'}
                    </Text>
                  </View>
                  <Text style={[S.remedyBodyText, { color: colors.text }]}>
                    {sw
                      ? decisionCard.extensionSupportNoticeSw
                      : decisionCard.extensionSupportNoticeEn}
                  </Text>
                </View>
              </View>
            ) : currentNode ? (
              /* ── STEP-BY-STEP DECISION TREE QUERY ── */
              <View style={S.stepContainer}>
                {/* Step indicator */}
                <View style={S.stepIndicatorRow}>
                  <Text style={[S.stepCounterText, { color: colors.primary }]}>
                    {historyLength === 0
                      ? sw
                        ? 'Hatua ya 1: Sehemu ya Mmea'
                        : 'Step 1: Plant Part Affected'
                      : sw
                        ? 'Hatua ya 2: Dalili Unazoziona'
                        : 'Step 2: Observable Symptoms'}
                  </Text>
                  <Text style={[S.stepSubcounter, { color: colors.textMute }]}>
                    {selectedCrop.toUpperCase()}
                  </Text>
                </View>

                {/* Question banner */}
                <View
                  style={[
                    S.questionCard,
                    {
                      backgroundColor: isDark
                        ? withAlpha(COLORS.cardLight, 0.04)
                        : withAlpha(COLORS.brandPrimary, 0.04),
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text style={[S.questionPrimaryText, { color: colors.text }]}>
                    {sw ? currentNode.questionSw : currentNode.questionEn}
                  </Text>
                  <Text style={[S.questionSecondaryText, { color: colors.textMute }]}>
                    {sw ? currentNode.questionEn : currentNode.questionSw}
                  </Text>

                  {/* Audio Prompt button for Question */}
                  {currentNode.audioPromptId && (
                    <TouchableOpacity
                      testID="audio-prompt-btn"
                      onPress={() =>
                        handleToggleAudio(
                          currentNode.audioPromptId,
                          currentPrompt?.durationSec ?? 4
                        )
                      }
                      style={[
                        S.audioQueryBtn,
                        {
                          backgroundColor:
                            activeAudioPromptId === currentNode.audioPromptId
                              ? colors.primary
                              : `${colors.primary}15`,
                          borderColor: colors.primary,
                        },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel="Sikiliza Swali kwa Sauti"
                    >
                      {activeAudioPromptId === currentNode.audioPromptId ? (
                        <VolumeX size={16} color={COLORS.cardLight} />
                      ) : (
                        <Volume2 size={16} color={colors.primary} />
                      )}
                      <Text
                        style={[
                          S.audioQueryBtnText,
                          {
                            color:
                              activeAudioPromptId === currentNode.audioPromptId
                                ? COLORS.cardLight
                                : colors.primary,
                          },
                        ]}
                      >
                        {activeAudioPromptId === currentNode.audioPromptId
                          ? sw
                            ? 'Inacheza Sauti...'
                            : 'Playing Voice Query...'
                          : sw
                            ? 'Sikiliza Swali kwa Sauti'
                            : 'Listen to Voice Query'}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>

                {/* Symptom / Option Choices */}
                <View style={S.optionsList}>
                  {currentNode.options.map((option) => (
                    <TouchableOpacity
                      key={option.id}
                      testID={`option-button-${option.id}`}
                      onPress={() => handleSelectOption(option)}
                      activeOpacity={0.8}
                      style={[
                        S.optionCard,
                        {
                          backgroundColor: colors.card,
                          borderColor: colors.border,
                        },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={sw ? option.swLabel : option.enLabel}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={[S.optionPrimaryText, { color: colors.text }]}>
                          {sw ? option.swLabel : option.enLabel}
                        </Text>
                        <Text style={[S.optionSecondaryText, { color: colors.textMute }]}>
                          {sw ? option.enLabel : option.swLabel}
                        </Text>
                      </View>
                      <View style={[S.optionArrow, { backgroundColor: `${colors.primary}15` }]}>
                        <ChevronRight size={16} color={colors.primary} />
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ) : null}
          </ScrollView>

          {/* ── Footer Navigation Controls ── */}
          <View style={[S.footerRow, { borderTopColor: colors.border }]}>
            {decisionCard ? (
              <TouchableOpacity
                testID="diagnose-again-btn"
                onPress={handleReset}
                style={[S.primaryFooterBtn, { backgroundColor: colors.primary }]}
                accessibilityRole="button"
                accessibilityLabel="Chunguza Tena"
              >
                <RotateCcw size={16} color={COLORS.cardLight} />
                <Text style={S.primaryFooterBtnText}>
                  {sw ? 'Chunguza Tatizo Jingine' : 'Diagnose Another Problem'}
                </Text>
              </TouchableOpacity>
            ) : (
              <View style={S.footerNavGroup}>
                <TouchableOpacity
                  testID="go-back-btn"
                  onPress={handleGoBack}
                  disabled={!canGoBack}
                  style={[
                    S.secondaryFooterBtn,
                    {
                      borderColor: colors.border,
                      opacity: canGoBack ? 1 : 0.4,
                    },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Rudi Nyuma"
                >
                  <ArrowLeft size={16} color={colors.text} />
                  <Text style={[S.secondaryFooterBtnText, { color: colors.text }]}>
                    {sw ? 'Rudi Nyuma' : 'Go Back'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  testID="reset-tree-btn"
                  onPress={handleReset}
                  style={[S.secondaryFooterBtn, { borderColor: colors.border }]}
                  accessibilityRole="button"
                  accessibilityLabel="Anza Upya"
                >
                  <RotateCcw size={16} color={colors.textMute} />
                  <Text style={[S.secondaryFooterBtnText, { color: colors.textMute }]}>
                    {sw ? 'Anza Upya' : 'Reset'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const S = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: withAlpha(COLORS.black, 0.65),
    justifyContent: 'flex-end',
  },
  modalCard: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    maxHeight: '92%',
    minHeight: '65%',
    flexDirection: 'column',
  },

  // Header
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    gap: 12,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 9.5,
    letterSpacing: 0.8,
  },
  offlinePill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  offlinePillText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 9.5,
  },
  headerTitle: {
    fontFamily: 'InstrumentSerif_400Regular',
    fontSize: 20,
    lineHeight: 24,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Crop Selector Bar
  cropSelectorSection: {
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  sectionSubhead: {
    fontFamily: 'Inter_700Bold',
    fontSize: 10,
    letterSpacing: 1,
    paddingHorizontal: 18,
    marginBottom: 6,
  },
  cropScrollRow: {
    paddingHorizontal: 16,
    gap: 8,
  },
  cropPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  cropIcon: {
    fontSize: 14,
  },
  cropPillText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
  },

  // Main Scrollable Body
  scrollBody: {
    flex: 1,
  },
  scrollBodyContent: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    paddingBottom: 24,
  },

  // Step-by-Step Question Styles
  stepContainer: {
    gap: 12,
  },
  stepIndicatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepCounterText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 12,
    letterSpacing: 0.5,
  },
  stepSubcounter: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
    letterSpacing: 0.8,
  },
  questionCard: {
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    gap: 6,
  },
  questionPrimaryText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 15,
    lineHeight: 22,
  },
  questionSecondaryText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12.5,
    lineHeight: 18,
  },
  audioQueryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    marginTop: 6,
  },
  audioQueryBtnText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
  },

  // Options List
  optionsList: {
    gap: 10,
    marginTop: 4,
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    gap: 12,
  },
  optionPrimaryText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13.5,
    lineHeight: 19,
  },
  optionSecondaryText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11.5,
    lineHeight: 16,
    marginTop: 2,
  },
  optionArrow: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Result Card Styles
  resultCardWrap: {
    gap: 12,
  },
  urgencyBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    gap: 10,
  },
  urgencyBannerTitle: {
    fontFamily: 'Inter_800ExtraBold',
    fontSize: 12,
    letterSpacing: 0.6,
  },
  urgencyBannerDetail: {
    fontFamily: 'Inter_500Medium',
    fontSize: 11.5,
    lineHeight: 16,
    marginTop: 3,
  },
  cardSection: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    gap: 8,
  },
  resultTitleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  pestTitleText: {
    fontFamily: 'InstrumentSerif_400Regular',
    fontSize: 22,
    lineHeight: 26,
  },
  scientificNameText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    fontStyle: 'italic',
    marginTop: 2,
  },
  confidenceBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  confidenceBadgeText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
  },
  audioPlayCardBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    marginTop: 6,
  },
  audioPlayTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 12.5,
  },
  audioPlaySub: {
    fontFamily: 'Inter_400Regular',
    fontSize: 10.5,
    marginTop: 2,
  },
  sectionHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  sectionHeadingTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 12.5,
    letterSpacing: 0.3,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 4,
  },
  actionDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 6,
  },
  actionText: {
    flex: 1,
    fontFamily: 'Inter_400Regular',
    fontSize: 12.5,
    lineHeight: 18,
  },
  remedyBodyText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12.5,
    lineHeight: 19,
  },
  chemicalNameText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
  },
  safetyBadgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginVertical: 4,
  },
  safetyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  safetyBadgeText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 10.5,
  },
  chemicalInstructionsText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    lineHeight: 17,
  },

  // Footer Navigation
  footerRow: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  primaryFooterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    borderRadius: 12,
    gap: 8,
  },
  primaryFooterBtnText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 13.5,
    color: COLORS.cardLight,
  },
  footerNavGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  secondaryFooterBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    gap: 6,
  },
  secondaryFooterBtnText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12.5,
  },
});
