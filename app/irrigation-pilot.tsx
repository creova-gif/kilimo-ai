import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  BackHandler,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  BUNDLED_FIXTURE_ENVELOPE,
  buildPilotEvent,
  createDecisionRecord,
  evaluateObservation,
  projectReceipt,
  validateObservation,
  verifyFixtureEnvelope,
  type FixtureEnvelope,
  type FixtureVerification,
  type LeafCondition,
  type DecisionBranch,
  type DecisionRecord,
  type PilotEvent,
  type PilotLanguage,
  type PilotStage,
  type PolicyResult,
  type ReceiptProjection,
  type SoilCondition,
} from '../lib/irrigation-pilot/domain';
import { createPilotStoragePort } from '../lib/irrigation-pilot/storage';
import { COLORS, withAlpha } from '../constants/colors';

export type PilotStoragePort = {
  initialize(): Promise<PilotEvent[]>;
  append(event: PilotEvent): Promise<PilotEvent>;
  list(aggregateId: string): Promise<PilotEvent[]>;
};

type IrrigationPilotScreenProps = {
  fixtureEnvelope: FixtureEnvelope;
  storage: PilotStoragePort;
  now?: () => string;
  idFactory?: () => string;
};

const COPY = {
  en: {
    language: 'Kiswahili',
    languageToggle: 'Switch interface language to Kiswahili',
    pilotLabel: 'IRRIGATION PILOT · LOCAL DEMO',
    loading: 'Preparing local demo ledger…',
    title: 'Manual irrigation decision',
    subtitle: 'A synthetic, local-only demonstration of an accountable farm decision.',
    observeStage: 'Stage 1 of 3 · OBSERVE',
    decideStage: 'Stage 2 of 3 · DECIDE',
    receiptStage: 'Stage 3 of 3 · RECEIPT',
    soilPrompt: 'What did the operator observe in the soil?',
    dry: 'Dry soil',
    moist: 'Moist soil',
    wet: 'Wet soil',
    rainfall: 'Rainfall since last decision in millimeters',
    leafPrompt: 'What did the operator observe in the leaves?',
    normal: 'Leaves appear normal',
    mild: 'Mild midday leaf curl',
    severe: 'Severe visible stress',
    notes: 'Optional synthetic note',
    save: 'Save observation',
    saving: 'Saving to local ledger…',
    recommendation: 'Synthetic policy result',
    accept: 'Accept synthetic result',
    reject: 'Reject and close',
    confirmation: 'Accept this immutable synthetic result?',
    confirm: 'Confirm accept',
    cancel: 'Cancel',
    receipt: 'Immutable local receipt',
    trail: 'View event trail / Angalia mfuatano wa matukio',
    trailSummary: 'Two append-only events verified: observation and owner decision.',
    freshBlocked: 'FRESH EVALUATION BLOCKED',
    pendingFixture:
      'The signed bytes are intact, but independent Product Truth Reviewer approval is still pending.',
    invalidFixture: 'The fixture failed authenticity or approval checks and cannot be evaluated.',
    noNewResult: 'No new result can be generated.',
    verificationStatus: 'Verification status',
    openReplay: 'Open pre-recorded replay / Fungua rekodi ya mfano',
    replayEyebrow: 'PRE-RECORDED REPLAY',
    replayTitle: 'NOT A FRESH EVALUATION',
    replayObservation: 'A synthetic operator recorded dry soil and mild leaf curl.',
    replayResult: 'The deterministic test policy returned a review-only result.',
    replayDecision: 'A demo owner accepted a non-operational assignment.',
    ledgerBlocked: 'LOCAL LEDGER BLOCKED',
    ledgerFailure:
      'The durable trail could not be initialized or verified. Observation, evaluation, and decisions remain blocked; no fresh draft was created.',
    saveFailure: 'No stage change was recorded. Your draft remains on this device.',
    manualObservation: '01 · MANUAL OBSERVATION',
    durableObservation: '01 · DURABLE OBSERVATION',
    savedReadOnly: 'Saved observation · read-only',
    soil: 'Soil',
    leaves: 'Leaves',
    unavailable: 'unavailable',
    missing: 'missing',
    continueDecision: 'Continue to durable decision',
    ownerDecision: '02 · OWNER DECISION',
    resultCollectRainfall: 'Rainfall is missing. A human must collect it before review.',
    resultHumanReview: 'The synthetic observations require human review.',
    resultHoldRecheck: 'The synthetic observations call for a hold and recheck.',
    resultReviewIrrigation: 'The synthetic observations support a human irrigation review.',
    dispositionCollect: 'COLLECT DATA',
    dispositionReview: 'REVIEW',
    dispositionHold: 'HOLD',
    nonOperational: 'NON-OPERATIONAL · HUMAN DECISION REQUIRED',
    decisionRecorded: 'DECISION ALREADY RECORDED',
    branch: 'Branch',
    branchAccept: 'ACCEPT',
    branchOverride: 'OVERRIDE',
    branchReject: 'REJECT',
    returnReceipt: 'Return to receipt',
    override: 'Override with owner reason',
    proofBlocked: 'DURABLE DECISION · PROOF BLOCKED',
    receiptFailure:
      'The decision event was saved, but the complete checksum-verified trail could not be reconstructed. This is not a successful receipt.',
    localEvents: 'Locally visible events',
    rechecking: 'Rechecking local trail…',
    retryReceipt: 'Retry receipt reconstruction',
    receiptSection: '03 · RECEIPT',
    savedVerified: 'SAVED · CHECKSUM VERIFIED',
    assignmentCreated: 'NON-OPERATIONAL DEMO ASSIGNMENT',
    noAssignment: 'NO ASSIGNMENT CREATED',
    events: 'Events',
    acceptTitle: 'Accept this immutable synthetic result?',
    overrideTitle: 'Record an owner override?',
    rejectTitle: 'Reject this synthetic result?',
    modalBody: 'This writes a second append-only event. It does not operate equipment.',
    holdRecheck: 'Hold and recheck',
    requestReview: 'Request human review',
    collectRainfall: 'Collect missing rainfall',
    reasonLabel: 'Owner decision reason',
    reasonPlaceholder: 'Required owner reason',
    draftRetained: 'draft retained',
    confirmOverride: 'Confirm owner override',
    confirmReject: 'Confirm reject',
    fixtureAnnouncement:
      'Fixture not verified. Fresh evaluation is blocked. A pre-recorded replay is available.',
    observationAnnouncement: 'Observation saved. Decide stage.',
    observationFailureAnnouncement: 'Not saved. Review the observation and try again.',
    decisionAnnouncement: 'Decision saved. Immutable receipt ready.',
    receiptFailureAnnouncement: 'Decision saved, but the receipt could not be reconstructed.',
    decisionFailureAnnouncement: 'Decision not saved. No receipt was created.',
    receiptRecoveredAnnouncement: 'Receipt reconstruction succeeded.',
    receiptStillIncompleteAnnouncement: 'Receipt is still incomplete.',
    soilRequired: 'Select the observed soil condition before saving.',
    leafRequired: 'Select the observed leaf condition before saving.',
    rainfallInvalid: 'Enter rainfall from 0 to 500 millimeters, or leave it blank.',
  },
  sw: {
    language: 'English',
    languageToggle: 'Badilisha lugha ya kiolesura kuwa Kiingereza',
    pilotLabel: 'JARIBIO LA UMWAGILIAJI · ONYESHO LA NDANI',
    loading: 'Inaandaa daftari la ndani la majaribio…',
    title: 'Uamuzi wa umwagiliaji wa mkono',
    subtitle: 'Onyesho la majaribio, la ndani pekee, la uamuzi wa shamba wenye uwajibikaji.',
    observeStage: 'Hatua ya 1 kati ya 3 · ANGALIA',
    decideStage: 'Hatua ya 2 kati ya 3 · AMUA',
    receiptStage: 'Hatua ya 3 kati ya 3 · RISITI',
    soilPrompt: 'Mwendeshaji aliona hali gani ya udongo?',
    dry: 'Udongo mkavu',
    moist: 'Udongo wenye unyevu',
    wet: 'Udongo wenye maji mengi',
    rainfall: 'Mvua tangu uamuzi uliopita kwa milimita',
    leafPrompt: 'Mwendeshaji aliona hali gani ya majani?',
    normal: 'Majani yanaonekana kawaida',
    mild: 'Majani yamejikunja kidogo mchana',
    severe: 'Dalili kali zinazoonekana',
    notes: 'Maelezo ya hiari ya majaribio',
    save: 'Hifadhi uchunguzi',
    saving: 'Inahifadhi kwenye daftari la ndani…',
    recommendation: 'Matokeo ya sera ya majaribio',
    accept: 'Kubali matokeo ya majaribio',
    reject: 'Kataa na funga',
    confirmation: 'Kubali matokeo haya ya majaribio yasiyobadilika?',
    confirm: 'Thibitisha kukubali',
    cancel: 'Ghairi',
    receipt: 'Risiti ya ndani isiyobadilika',
    trail: 'View event trail / Angalia mfuatano wa matukio',
    trailSummary: 'Matukio mawili yasiyobadilika yamethibitishwa: uchunguzi na uamuzi wa mmiliki.',
    freshBlocked: 'TATHMINI MPYA IMEZUIWA',
    pendingFixture:
      'Baiti zilizosainiwa hazijabadilishwa, lakini idhini huru ya Mkaguzi wa Ukweli wa Bidhaa bado inasubiri.',
    invalidFixture: 'Kielelezo hakikufaulu ukaguzi wa uhalisi au idhini na hakiwezi kutathminiwa.',
    noNewResult: 'Hakuna matokeo mapya yanayoweza kutolewa.',
    verificationStatus: 'Hali ya uthibitishaji',
    openReplay: 'Open pre-recorded replay / Fungua rekodi ya mfano',
    replayEyebrow: 'REKODI YA MFANO ILIYOREKODIWA MAPEMA',
    replayTitle: 'SI TATHMINI MPYA',
    replayObservation:
      'Mwendeshaji wa majaribio alirekodi udongo mkavu na majani yaliyokunjamana kidogo.',
    replayResult: 'Sera ya majaribio yenye kanuni thabiti ilitoa matokeo ya kukaguliwa pekee.',
    replayDecision: 'Mmiliki wa mfano alikubali kazi ya majaribio isiyoendesha kifaa.',
    ledgerBlocked: 'DAFTARI LA NDANI LIMEZUIWA',
    ledgerFailure:
      'Mfuatano wa kudumu haukuweza kuanzishwa au kuthibitishwa. Uchunguzi, tathmini na maamuzi yamezuiwa; hakuna rasimu mpya iliyoundwa.',
    saveFailure:
      'Hakuna mabadiliko ya hatua yaliyorekodiwa. Rasimu yako imebaki kwenye kifaa hiki.',
    manualObservation: '01 · UCHUNGUZI WA MKONO',
    durableObservation: '01 · UCHUNGUZI ULIOHIFADHIWA',
    savedReadOnly: 'Uchunguzi uliohifadhiwa · wa kusoma pekee',
    soil: 'Udongo',
    leaves: 'Majani',
    unavailable: 'haipatikani',
    missing: 'haipo',
    continueDecision: 'Endelea kwenye uamuzi uliohifadhiwa',
    ownerDecision: '02 · UAMUZI WA MMILIKI',
    resultCollectRainfall: 'Taarifa ya mvua haipo. Mtu lazima aikusanye kabla ya ukaguzi.',
    resultHumanReview: 'Uchunguzi wa majaribio unahitaji ukaguzi wa binadamu.',
    resultHoldRecheck: 'Uchunguzi wa majaribio unahitaji kusubiri na kukagua tena.',
    resultReviewIrrigation:
      'Uchunguzi wa majaribio unaunga mkono ukaguzi wa umwagiliaji wa binadamu.',
    dispositionCollect: 'KUSANYA TAARIFA',
    dispositionReview: 'KAGUA',
    dispositionHold: 'SUBIRI',
    nonOperational: 'HAIENDESHI KIFAA · UAMUZI WA BINADAMU UNAHITAJIKA',
    decisionRecorded: 'UAMUZI TAYARI UMEREKODIWA',
    branch: 'Tawi',
    branchAccept: 'KUBALI',
    branchOverride: 'BADILISHA',
    branchReject: 'KATAA',
    returnReceipt: 'Rudi kwenye risiti',
    override: 'Badilisha kwa sababu ya mmiliki',
    proofBlocked: 'UAMUZI UMEHIFADHIWA · UTHIBITISHO UMEZUIWA',
    receiptFailure:
      'Tukio la uamuzi limehifadhiwa, lakini mfuatano kamili uliothibitishwa kwa checksum haukuweza kurejeshwa. Hii si risiti iliyokamilika.',
    localEvents: 'Matukio yanayoonekana ndani',
    rechecking: 'Inakagua tena mfuatano wa ndani…',
    retryReceipt: 'Jaribu kurejesha risiti tena',
    receiptSection: '03 · RISITI',
    savedVerified: 'IMEHIFADHIWA · CHECKSUM IMETHIBITISHWA',
    assignmentCreated: 'KAZI YA MAJARIBIO ISIYOENDESHA KIFAA',
    noAssignment: 'HAKUNA KAZI ILIYOUNDWA',
    events: 'Matukio',
    acceptTitle: 'Kubali matokeo haya ya majaribio yasiyobadilika?',
    overrideTitle: 'Rekodi mabadiliko ya mmiliki?',
    rejectTitle: 'Kataa matokeo haya ya majaribio?',
    modalBody: 'Hii inaandika tukio la pili lisilobadilika. Haiendeshi kifaa.',
    holdRecheck: 'Subiri na ukague tena',
    requestReview: 'Omba ukaguzi wa binadamu',
    collectRainfall: 'Kusanya taarifa ya mvua inayokosekana',
    reasonLabel: 'Sababu ya uamuzi wa mmiliki',
    reasonPlaceholder: 'Sababu ya mmiliki inahitajika',
    draftRetained: 'rasimu imehifadhiwa',
    confirmOverride: 'Thibitisha mabadiliko ya mmiliki',
    confirmReject: 'Thibitisha kukataa',
    fixtureAnnouncement:
      'Kielelezo hakijathibitishwa. Tathmini mpya imezuiwa. Rekodi ya mfano inapatikana.',
    observationAnnouncement: 'Uchunguzi umehifadhiwa. Hatua ya kuamua.',
    observationFailureAnnouncement: 'Haijahifadhiwa. Kagua uchunguzi na ujaribu tena.',
    decisionAnnouncement: 'Uamuzi umehifadhiwa. Risiti isiyobadilika iko tayari.',
    receiptFailureAnnouncement: 'Uamuzi umehifadhiwa, lakini risiti haikuweza kurejeshwa.',
    decisionFailureAnnouncement: 'Uamuzi haujahifadhiwa. Hakuna risiti iliyoundwa.',
    receiptRecoveredAnnouncement: 'Risiti imerejeshwa kwa mafanikio.',
    receiptStillIncompleteAnnouncement: 'Risiti bado haijakamilika.',
    soilRequired: 'Chagua hali ya udongo iliyoonekana kabla ya kuhifadhi.',
    leafRequired: 'Chagua hali ya majani iliyoonekana kabla ya kuhifadhi.',
    rainfallInvalid: 'Weka mvua ya milimita 0 hadi 500, au acha sehemu hiyo wazi.',
  },
} as const;

type PilotCopy = { [Key in keyof (typeof COPY)['en']]: string };

const defaultStorage = createPilotStoragePort();

function defaultIdFactory(): string {
  return `pilot-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function Choice({
  label,
  selected,
  onPress,
  controlRef,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  controlRef?: React.Ref<React.ElementRef<typeof Pressable>>;
}) {
  return (
    <Pressable
      ref={controlRef}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.choice,
        selected && styles.choiceSelected,
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.radio, selected && styles.radioSelected]} />
      <Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>{label}</Text>
    </Pressable>
  );
}

function TrustRail() {
  return (
    <View accessibilityRole="alert" style={styles.trustRail}>
      <Text style={styles.trustPrimary}>SYNTHETIC DEMO / ONYESHO LA MAJARIBIO</Text>
      <Text style={styles.trustSecondary}>
        NOT FIELD-SPECIFIC GUIDANCE / SI MWONGOZO MAHUSUSI WA SHAMBA
      </Text>
    </View>
  );
}

function FixtureFailure({
  verification,
  onReplay,
  copy,
  failureRef,
}: {
  verification: FixtureVerification;
  onReplay: () => void;
  copy: PilotCopy;
  failureRef?: React.Ref<View>;
}) {
  const detail =
    verification.reason === 'approval_pending' ? copy.pendingFixture : copy.invalidFixture;
  return (
    <View ref={failureRef} accessible style={styles.failureCard} accessibilityRole="alert">
      <Text style={styles.failureEyebrow}>{copy.freshBlocked}</Text>
      <Text style={styles.failureTitle}>FIXTURE NOT VERIFIED / KIELELEZO HAKIJATHIBITISHWA</Text>
      <Text style={styles.body}>
        {detail} {copy.noNewResult}
      </Text>
      <Text style={styles.failureDetail}>
        {copy.verificationStatus}: {verification.reason}
      </Text>
      <Pressable accessibilityRole="button" onPress={onReplay} style={styles.secondaryButton}>
        <Text style={styles.secondaryButtonText}>{copy.openReplay}</Text>
      </Pressable>
    </View>
  );
}

function ReplayPanel({ copy }: { copy: PilotCopy }) {
  return (
    <View style={styles.card}>
      <Text style={styles.replayEyebrow}>{copy.replayEyebrow}</Text>
      <Text style={styles.replayTitle}>{copy.replayTitle}</Text>
      <View style={styles.timelineRow}>
        <Text style={styles.timelineIndex}>01</Text>
        <Text style={styles.timelineText}>{copy.replayObservation}</Text>
      </View>
      <View style={styles.timelineRow}>
        <Text style={styles.timelineIndex}>02</Text>
        <Text style={styles.timelineText}>{copy.replayResult}</Text>
      </View>
      <View style={styles.timelineRow}>
        <Text style={styles.timelineIndex}>03</Text>
        <Text style={styles.timelineText}>{copy.replayDecision}</Text>
      </View>
    </View>
  );
}

function localizedBranch(branch: DecisionBranch | undefined, copy: PilotCopy): string {
  if (branch === 'accept') return copy.branchAccept;
  if (branch === 'override') return copy.branchOverride;
  if (branch === 'reject') return copy.branchReject;
  return copy.unavailable;
}

function localizedResult(result: PolicyResult, copy: PilotCopy): string {
  if (result.actionCode === 'demo_collect_rainfall') return copy.resultCollectRainfall;
  if (result.actionCode === 'demo_request_human_review') return copy.resultHumanReview;
  if (result.actionCode === 'demo_hold_and_recheck') return copy.resultHoldRecheck;
  return copy.resultReviewIrrigation;
}

function localizedDisposition(result: PolicyResult, copy: PilotCopy): string {
  if (result.actionCode === 'demo_collect_rainfall') return copy.dispositionCollect;
  if (result.actionCode === 'demo_hold_and_recheck') return copy.dispositionHold;
  return copy.dispositionReview;
}

export function IrrigationPilotScreen({
  fixtureEnvelope,
  storage,
  now = () => new Date().toISOString(),
  idFactory = defaultIdFactory,
}: IrrigationPilotScreenProps) {
  const { width } = useWindowDimensions();
  const verification = useMemo(() => verifyFixtureEnvelope(fixtureEnvelope), [fixtureEnvelope]);
  const [language, setLanguage] = useState<PilotLanguage>('en');
  const [ready, setReady] = useState(false);
  const [replayOpen, setReplayOpen] = useState(false);
  const [stage, setStage] = useState<PilotStage>('observe');
  const [durableStage, setDurableStage] = useState<PilotStage>('observe');
  const [soilCondition, setSoilCondition] = useState<SoilCondition | null>(null);
  const [rainfall, setRainfall] = useState('');
  const [leafCondition, setLeafCondition] = useState<LeafCondition | null>(null);
  const [notes, setNotes] = useState('');
  const [recommendation, setRecommendation] = useState<PolicyResult | null>(null);
  const [receipt, setReceipt] = useState<ReceiptProjection | null>(null);
  const [durableEvents, setDurableEvents] = useState<PilotEvent[]>([]);
  const [receiptIncomplete, setReceiptIncomplete] = useState(false);
  const [bootstrapError, setBootstrapError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [pendingBranch, setPendingBranch] = useState<DecisionBranch | null>(null);
  const [decisionReason, setDecisionReason] = useState('');
  const [overrideCode, setOverrideCode] =
    useState<PolicyResult['actionCode']>('demo_hold_and_recheck');
  const [trailOpen, setTrailOpen] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const headingRef = useRef<View>(null);
  const modalHeadingRef = useRef<View>(null);
  const blockingFailureRef = useRef<View>(null);
  const mainErrorRef = useRef<View>(null);
  const modalErrorRef = useRef<View>(null);
  const soilChoiceRef = useRef<React.ElementRef<typeof Pressable>>(null);
  const rainfallRef = useRef<TextInput>(null);
  const leafChoiceRef = useRef<React.ElementRef<typeof Pressable>>(null);
  const acceptButtonRef = useRef<React.ElementRef<typeof Pressable>>(null);
  const overrideButtonRef = useRef<React.ElementRef<typeof Pressable>>(null);
  const rejectButtonRef = useRef<React.ElementRef<typeof Pressable>>(null);
  const aggregateIdRef = useRef<string | null>(null);
  if (!aggregateIdRef.current) aggregateIdRef.current = idFactory();
  const copy = COPY[language];
  const horizontalGutter = width < 360 ? 16 : 24;
  const durableObservation = durableEvents.find((event) => event.type === 'observation_recorded')
    ?.payload as ReturnType<typeof validateObservation> | undefined;
  const durableDecision = durableEvents.find((event) => event.type === 'decision_recorded')
    ?.payload as DecisionRecord | undefined;

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active) setReduceMotion(enabled);
      })
      .catch(() => false);
    const reduceMotionSubscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReduceMotion
    );

    if (!verification.eligible) {
      setReady(true);
      AccessibilityInfo.announceForAccessibility(COPY.en.fixtureAnnouncement);
      return () => {
        active = false;
        reduceMotionSubscription.remove();
      };
    }

    storage
      .initialize()
      .then((events) => {
        if (!active) return;
        if (events.some((event) => event.fixtureHash !== fixtureEnvelope.expectedSha256Hex)) {
          throw new Error('The restored trail belongs to a different fixture.');
        }
        setDurableEvents(events);
        const observationEvent = events.find((event) => event.type === 'observation_recorded');
        const decisionEvent = events.find((event) => event.type === 'decision_recorded');
        if (observationEvent) {
          aggregateIdRef.current = observationEvent.aggregateId;
          const restoredObservation = validateObservation(
            observationEvent.payload as ReturnType<typeof validateObservation>
          );
          setSoilCondition(restoredObservation.soilCondition);
          setRainfall(
            restoredObservation.rainfallMm === null ? '' : String(restoredObservation.rainfallMm)
          );
          setLeafCondition(restoredObservation.leafCondition);
          setNotes(restoredObservation.notes ?? '');
          setRecommendation(evaluateObservation(restoredObservation));
          setLanguage(observationEvent.language);
          setStage('decide');
          setDurableStage('decide');
        }
        if (decisionEvent) {
          setLanguage(decisionEvent.language);
          setStage('receipt');
          setDurableStage('receipt');
          try {
            setReceipt(projectReceipt(events));
          } catch {
            setReceiptIncomplete(true);
          }
        }
        setReady(true);
      })
      .catch(() => {
        if (active) {
          setBootstrapError(true);
          setReady(true);
        }
      });
    return () => {
      active = false;
      reduceMotionSubscription.remove();
    };
  }, [fixtureEnvelope.expectedSha256Hex, storage, verification.eligible]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stage === 'receipt') {
        setStage('decide');
        return true;
      }
      if (stage === 'decide') {
        setStage('observe');
        return true;
      }
      BackHandler.exitApp();
      return true;
    });
    return () => subscription.remove();
  }, [stage]);

  useEffect(() => {
    const host = headingRef.current;
    if (host && ready) focusControl(host);
  }, [ready, stage]);

  useEffect(() => {
    const host = modalHeadingRef.current;
    if (host && pendingBranch) focusControl(host);
  }, [pendingBranch]);

  useEffect(() => {
    const host = blockingFailureRef.current;
    if (host && ready && (!verification.eligible || bootstrapError)) {
      focusControl(host);
    }
  }, [bootstrapError, ready, verification.eligible]);

  useEffect(() => {
    if (!saveError) return;
    const host = pendingBranch ? modalErrorRef.current : mainErrorRef.current;
    if (host) focusControl(host);
  }, [pendingBranch, saveError]);

  function focusControl(control: React.ElementRef<typeof Pressable> | TextInput | View | null) {
    if (control && typeof AccessibilityInfo.sendAccessibilityEvent === 'function') {
      AccessibilityInfo.sendAccessibilityEvent(control, 'focus');
    }
  }

  function openDecisionModal(branch: DecisionBranch) {
    setSaveError(null);
    setValidationError(null);
    setPendingBranch(branch);
  }

  function closeDecisionModal() {
    const branch = pendingBranch;
    setPendingBranch(null);
    setDecisionReason('');
    setSaveError(null);
    setValidationError(null);
    requestAnimationFrame(() => {
      const control =
        branch === 'accept'
          ? acceptButtonRef.current
          : branch === 'override'
            ? overrideButtonRef.current
            : rejectButtonRef.current;
      focusControl(control);
    });
  }

  async function saveObservation() {
    setSaveError(null);
    setValidationError(null);
    const rainfallMm = rainfall.trim() === '' ? null : Number(rainfall);
    if (!soilCondition) {
      setSaveError('NOT SAVED / HAIJAHIFADHIWA');
      setValidationError(copy.soilRequired);
      AccessibilityInfo.announceForAccessibility(copy.soilRequired);
      requestAnimationFrame(() => focusControl(soilChoiceRef.current));
      return;
    }
    if (
      rainfallMm !== null &&
      (!Number.isFinite(rainfallMm) || rainfallMm < 0 || rainfallMm > 500)
    ) {
      setSaveError('NOT SAVED / HAIJAHIFADHIWA');
      setValidationError(copy.rainfallInvalid);
      AccessibilityInfo.announceForAccessibility(copy.rainfallInvalid);
      requestAnimationFrame(() => rainfallRef.current?.focus());
      return;
    }
    if (!leafCondition) {
      setSaveError('NOT SAVED / HAIJAHIFADHIWA');
      setValidationError(copy.leafRequired);
      AccessibilityInfo.announceForAccessibility(copy.leafRequired);
      requestAnimationFrame(() => focusControl(leafChoiceRef.current));
      return;
    }
    try {
      const observation = validateObservation({
        aggregateId: aggregateIdRef.current!,
        observer: 'Demo operator',
        observedAt: now(),
        soilCondition: soilCondition as SoilCondition,
        rainfallMm,
        leafCondition: leafCondition as LeafCondition,
        notes,
      });
      const result = evaluateObservation(observation);
      const event = buildPilotEvent({
        id: idFactory(),
        aggregateId: observation.aggregateId,
        sequence: 1,
        idempotencyKey: `observation-${observation.aggregateId}`,
        type: 'observation_recorded',
        priorState: 'observe',
        nextState: 'decide',
        payload: observation,
        fixtureHash: fixtureEnvelope.expectedSha256Hex,
        occurredAt: observation.observedAt,
        language,
      });
      setSaving(true);
      const durableEvent = await storage.append(event);
      setDurableEvents([durableEvent]);
      setRecommendation(result);
      setDurableStage('decide');
      setStage('decide');
      AccessibilityInfo.announceForAccessibility(copy.observationAnnouncement);
    } catch {
      setSaveError('NOT SAVED / HAIJAHIFADHIWA');
      setValidationError(null);
      AccessibilityInfo.announceForAccessibility(copy.observationFailureAnnouncement);
    } finally {
      setSaving(false);
    }
  }

  async function confirmDecision() {
    if (!recommendation || !pendingBranch) return;
    setSaveError(null);
    let decisionCommitted = false;
    try {
      const decision = createDecisionRecord({
        aggregateId: aggregateIdRef.current!,
        recommendation,
        branch: pendingBranch,
        actor: 'Demo owner',
        reason: decisionReason,
        decidedAt: now(),
        overrideCode: pendingBranch === 'override' ? overrideCode : undefined,
      });
      const event = buildPilotEvent({
        id: idFactory(),
        aggregateId: decision.aggregateId,
        sequence: 2,
        idempotencyKey: `decision-${decision.aggregateId}`,
        type: 'decision_recorded',
        priorState: 'decide',
        nextState: 'receipt',
        payload: decision,
        fixtureHash: fixtureEnvelope.expectedSha256Hex,
        occurredAt: decision.decidedAt,
        language,
      });
      setSaving(true);
      const durableEvent = await storage.append(event);
      decisionCommitted = true;
      const events = await storage.list(decision.aggregateId);
      setDurableEvents(events.length > 0 ? events : [...durableEvents, durableEvent]);
      setReceipt(projectReceipt(events));
      setReceiptIncomplete(false);
      setPendingBranch(null);
      setDecisionReason('');
      setDurableStage('receipt');
      setStage('receipt');
      AccessibilityInfo.announceForAccessibility(copy.decisionAnnouncement);
    } catch {
      if (decisionCommitted) {
        setPendingBranch(null);
        setDurableStage('receipt');
        setStage('receipt');
        setReceiptIncomplete(true);
        AccessibilityInfo.announceForAccessibility(copy.receiptFailureAnnouncement);
      } else {
        setSaveError('NOT SAVED / HAIJAHIFADHIWA');
        AccessibilityInfo.announceForAccessibility(copy.decisionFailureAnnouncement);
      }
    } finally {
      setSaving(false);
    }
  }

  async function retryReceipt() {
    try {
      setSaving(true);
      const events = await storage.list(aggregateIdRef.current!);
      setDurableEvents(events);
      setReceipt(projectReceipt(events));
      setReceiptIncomplete(false);
      AccessibilityInfo.announceForAccessibility(copy.receiptRecoveredAnnouncement);
    } catch {
      setReceiptIncomplete(true);
      AccessibilityInfo.announceForAccessibility(copy.receiptStillIncompleteAnnouncement);
    } finally {
      setSaving(false);
    }
  }

  if (!ready) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.loading}>
          <ActivityIndicator color={COLORS.brandPrimaryDim} />
          <Text style={styles.loadingText}>{copy.loading}</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <SafeAreaView style={styles.safeArea}>
        <ScrollView
          contentContainerStyle={[styles.container, { paddingHorizontal: horizontalGutter }]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.topRow}>
            <View style={styles.brandBlock}>
              <Text style={styles.brand}>KILIMO</Text>
              <Text style={styles.pilotLabel}>{copy.pilotLabel}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy.languageToggle}
              onPress={() => setLanguage((current) => (current === 'en' ? 'sw' : 'en'))}
              style={styles.languageButton}
            >
              <Text style={styles.languageButtonText}>{copy.language}</Text>
            </Pressable>
          </View>

          <TrustRail />

          {!verification.eligible ? (
            replayOpen ? (
              <ReplayPanel copy={copy} />
            ) : (
              <FixtureFailure
                verification={verification}
                onReplay={() => setReplayOpen(true)}
                copy={copy}
                failureRef={blockingFailureRef}
              />
            )
          ) : bootstrapError ? (
            <View
              ref={blockingFailureRef}
              accessible
              accessibilityRole="alert"
              style={styles.failureCard}
            >
              <Text style={styles.failureEyebrow}>{copy.ledgerBlocked}</Text>
              <Text style={styles.failureTitle}>
                LOCAL RECORD NOT RESTORED / REKODI HAIJAREJESHWA
              </Text>
              <Text style={styles.body}>{copy.ledgerFailure}</Text>
            </View>
          ) : (
            <>
              <View
                ref={headingRef}
                accessible
                accessibilityRole="header"
                style={styles.headingBlock}
              >
                <Text style={styles.stageLabel}>
                  {stage === 'observe'
                    ? copy.observeStage
                    : stage === 'decide'
                      ? copy.decideStage
                      : copy.receiptStage}
                </Text>
                <Text style={styles.title}>{copy.title}</Text>
                <Text style={styles.subtitle}>{copy.subtitle}</Text>
              </View>

              {saveError ? (
                <View
                  ref={mainErrorRef}
                  accessible
                  accessibilityRole="alert"
                  style={styles.saveError}
                >
                  <Text style={styles.saveErrorTitle}>NOT SAVED / HAIJAHIFADHIWA</Text>
                  <Text style={styles.saveErrorText}>{validationError ?? copy.saveFailure}</Text>
                </View>
              ) : null}

              {stage === 'observe' && durableStage === 'observe' ? (
                <View style={styles.card}>
                  <Text style={styles.sectionNumber}>{copy.manualObservation}</Text>
                  <Text style={styles.question}>{copy.soilPrompt}</Text>
                  <View
                    accessibilityRole="radiogroup"
                    accessibilityLabel={copy.soilPrompt}
                    accessibilityHint={copy.soilRequired}
                    style={styles.choiceGroup}
                  >
                    <Choice
                      controlRef={soilChoiceRef}
                      label={copy.dry}
                      selected={soilCondition === 'dry'}
                      onPress={() => setSoilCondition('dry')}
                    />
                    <Choice
                      label={copy.moist}
                      selected={soilCondition === 'moist'}
                      onPress={() => setSoilCondition('moist')}
                    />
                    <Choice
                      label={copy.wet}
                      selected={soilCondition === 'wet'}
                      onPress={() => setSoilCondition('wet')}
                    />
                  </View>

                  <Text style={styles.fieldLabel}>{copy.rainfall}</Text>
                  <TextInput
                    ref={rainfallRef}
                    accessibilityLabel={copy.rainfall}
                    accessibilityHint={copy.rainfallInvalid}
                    value={rainfall}
                    onChangeText={setRainfall}
                    keyboardType="decimal-pad"
                    placeholder="0"
                    placeholderTextColor={COLORS.slate[500]}
                    style={styles.input}
                  />

                  <Text style={styles.question}>{copy.leafPrompt}</Text>
                  <View
                    accessibilityRole="radiogroup"
                    accessibilityLabel={copy.leafPrompt}
                    accessibilityHint={copy.leafRequired}
                    style={styles.choiceGroup}
                  >
                    <Choice
                      controlRef={leafChoiceRef}
                      label={copy.normal}
                      selected={leafCondition === 'normal'}
                      onPress={() => setLeafCondition('normal')}
                    />
                    <Choice
                      label={copy.mild}
                      selected={leafCondition === 'mild_curl'}
                      onPress={() => setLeafCondition('mild_curl')}
                    />
                    <Choice
                      label={copy.severe}
                      selected={leafCondition === 'severe_stress'}
                      onPress={() => setLeafCondition('severe_stress')}
                    />
                  </View>

                  <Text style={styles.fieldLabel}>{copy.notes}</Text>
                  <TextInput
                    accessibilityLabel={copy.notes}
                    value={notes}
                    onChangeText={setNotes}
                    multiline
                    style={[styles.input, styles.notesInput]}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ disabled: saving }}
                    disabled={saving}
                    onPress={saveObservation}
                    style={({ pressed }) => [
                      styles.primaryButton,
                      pressed && styles.pressed,
                      saving && styles.disabled,
                    ]}
                  >
                    <Text style={styles.primaryButtonText}>{saving ? copy.saving : copy.save}</Text>
                  </Pressable>
                </View>
              ) : null}

              {stage === 'observe' && durableStage !== 'observe' ? (
                <View style={styles.card}>
                  <Text style={styles.sectionNumber}>{copy.durableObservation}</Text>
                  <Text style={styles.question}>{copy.savedReadOnly}</Text>
                  <Text style={styles.body}>
                    {copy.soil}: {durableObservation?.soilCondition ?? copy.unavailable} ·{' '}
                    {copy.rainfall}: {durableObservation?.rainfallMm ?? copy.missing} mm ·{' '}
                    {copy.leaves}: {durableObservation?.leafCondition ?? copy.unavailable}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setStage('decide')}
                    style={styles.primaryButton}
                  >
                    <Text style={styles.primaryButtonText}>{copy.continueDecision}</Text>
                  </Pressable>
                </View>
              ) : null}

              {stage === 'decide' && recommendation ? (
                <View style={styles.card}>
                  <Text style={styles.sectionNumber}>{copy.ownerDecision}</Text>
                  <Text style={styles.question}>{copy.recommendation}</Text>
                  <View style={styles.resultPanel}>
                    <Text style={styles.resultDisposition}>
                      {localizedDisposition(recommendation, copy)}
                    </Text>
                    <Text style={styles.body}>{localizedResult(recommendation, copy)}</Text>
                    <Text style={styles.nonOperational}>{copy.nonOperational}</Text>
                  </View>
                  {durableStage === 'receipt' ? (
                    <>
                      <View style={styles.readOnlyDecision}>
                        <Text style={styles.receiptStatus}>{copy.decisionRecorded}</Text>
                        <Text style={styles.body}>
                          {copy.branch}: {localizedBranch(durableDecision?.branch, copy)}
                        </Text>
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => setStage('receipt')}
                        style={styles.primaryButton}
                      >
                        <Text style={styles.primaryButtonText}>{copy.returnReceipt}</Text>
                      </Pressable>
                    </>
                  ) : (
                    <>
                      <Pressable
                        ref={acceptButtonRef}
                        accessibilityRole="button"
                        accessibilityState={{ disabled: saving }}
                        disabled={saving}
                        onPress={() => openDecisionModal('accept')}
                        style={styles.primaryButton}
                      >
                        <Text style={styles.primaryButtonText}>{copy.accept}</Text>
                      </Pressable>
                      <Pressable
                        ref={overrideButtonRef}
                        accessibilityRole="button"
                        accessibilityState={{ disabled: saving }}
                        disabled={saving}
                        onPress={() => openDecisionModal('override')}
                        style={styles.secondaryButton}
                      >
                        <Text style={styles.secondaryButtonText}>{copy.override}</Text>
                      </Pressable>
                      <Pressable
                        ref={rejectButtonRef}
                        accessibilityRole="button"
                        accessibilityState={{ disabled: saving }}
                        disabled={saving}
                        onPress={() => openDecisionModal('reject')}
                        style={styles.secondaryButton}
                      >
                        <Text style={styles.secondaryButtonText}>{copy.reject}</Text>
                      </Pressable>
                    </>
                  )}
                </View>
              ) : null}

              {stage === 'receipt' && receiptIncomplete ? (
                <View accessibilityRole="alert" style={styles.failureCard}>
                  <Text style={styles.failureEyebrow}>{copy.proofBlocked}</Text>
                  <Text style={styles.failureTitle}>RECEIPT INCOMPLETE / RISITI HAIJAKAMILIKA</Text>
                  <Text style={styles.body}>{copy.receiptFailure}</Text>
                  <Text style={styles.failureDetail}>
                    {copy.localEvents}: {durableEvents.length}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ disabled: saving }}
                    disabled={saving}
                    onPress={retryReceipt}
                    style={styles.secondaryButton}
                  >
                    <Text style={styles.secondaryButtonText}>
                      {saving ? copy.rechecking : copy.retryReceipt}
                    </Text>
                  </Pressable>
                </View>
              ) : null}

              {stage === 'receipt' && !receiptIncomplete && receipt ? (
                <View style={styles.card}>
                  <Text style={styles.sectionNumber}>{copy.receiptSection}</Text>
                  <Text style={styles.question}>{copy.receipt}</Text>
                  <View style={styles.receiptPanel}>
                    <Text style={styles.receiptStatus}>{copy.savedVerified}</Text>
                    <Text style={styles.assignmentLabel}>
                      {receipt.assignmentCreated ? copy.assignmentCreated : copy.noAssignment}
                    </Text>
                    <Text style={styles.receiptMeta}>
                      {copy.branch}: {localizedBranch(receipt.branch, copy)}
                    </Text>
                    <Text style={styles.receiptMeta}>
                      {copy.events}: {receipt.eventCount}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setTrailOpen((current) => !current)}
                    style={styles.secondaryButton}
                  >
                    <Text style={styles.secondaryButtonText}>{copy.trail}</Text>
                  </Pressable>
                  {trailOpen ? <Text style={styles.trailText}>{copy.trailSummary}</Text> : null}
                </View>
              ) : null}
            </>
          )}
        </ScrollView>

        <Modal
          transparent
          animationType={reduceMotion ? 'none' : 'fade'}
          visible={pendingBranch !== null}
          onRequestClose={() => {
            if (!saving) closeDecisionModal();
          }}
        >
          <View style={styles.modalBackdrop}>
            <ScrollView
              style={styles.modalScroll}
              contentContainerStyle={styles.modalScrollContent}
              keyboardShouldPersistTaps="handled"
            >
              <View
                accessibilityViewIsModal
                style={[styles.modalSheet, { paddingHorizontal: horizontalGutter }]}
              >
                <View ref={modalHeadingRef} accessible accessibilityRole="header">
                  <Text style={styles.modalTitle}>
                    {pendingBranch === 'accept'
                      ? copy.acceptTitle
                      : pendingBranch === 'override'
                        ? copy.overrideTitle
                        : copy.rejectTitle}
                  </Text>
                </View>
                <Text style={styles.body}>{copy.modalBody}</Text>
                {pendingBranch === 'override' ? (
                  <View accessibilityRole="radiogroup" style={styles.choiceGroup}>
                    <Choice
                      label={copy.holdRecheck}
                      selected={overrideCode === 'demo_hold_and_recheck'}
                      onPress={() => setOverrideCode('demo_hold_and_recheck')}
                    />
                    <Choice
                      label={copy.requestReview}
                      selected={overrideCode === 'demo_request_human_review'}
                      onPress={() => setOverrideCode('demo_request_human_review')}
                    />
                    <Choice
                      label={copy.collectRainfall}
                      selected={overrideCode === 'demo_collect_rainfall'}
                      onPress={() => setOverrideCode('demo_collect_rainfall')}
                    />
                  </View>
                ) : null}
                {pendingBranch === 'override' || pendingBranch === 'reject' ? (
                  <TextInput
                    accessibilityLabel={copy.reasonLabel}
                    accessibilityHint={copy.reasonPlaceholder}
                    value={decisionReason}
                    onChangeText={setDecisionReason}
                    placeholder={copy.reasonPlaceholder}
                    placeholderTextColor={COLORS.slate[500]}
                    multiline
                    style={[styles.input, styles.notesInput]}
                  />
                ) : null}
                {saveError ? (
                  <View ref={modalErrorRef} accessible accessibilityRole="alert">
                    <Text style={styles.saveErrorTitle}>
                      NOT SAVED / HAIJAHIFADHIWA — {copy.draftRetained}
                    </Text>
                  </View>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{
                    disabled:
                      saving ||
                      ((pendingBranch === 'override' || pendingBranch === 'reject') &&
                        decisionReason.trim().length === 0),
                  }}
                  disabled={
                    saving ||
                    ((pendingBranch === 'override' || pendingBranch === 'reject') &&
                      decisionReason.trim().length === 0)
                  }
                  onPress={confirmDecision}
                  style={[
                    styles.primaryButton,
                    (saving ||
                      ((pendingBranch === 'override' || pendingBranch === 'reject') &&
                        decisionReason.trim().length === 0)) &&
                      styles.disabled,
                  ]}
                >
                  <Text style={styles.primaryButtonText}>
                    {saving
                      ? copy.saving
                      : pendingBranch === 'accept'
                        ? copy.confirm
                        : pendingBranch === 'override'
                          ? copy.confirmOverride
                          : copy.confirmReject}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ disabled: saving }}
                  disabled={saving}
                  onPress={closeDecisionModal}
                  style={styles.secondaryButton}
                >
                  <Text style={styles.secondaryButtonText}>{copy.cancel}</Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </Modal>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

export default function IrrigationPilotRoute() {
  return (
    <IrrigationPilotScreen fixtureEnvelope={BUNDLED_FIXTURE_ENVELOPE} storage={defaultStorage} />
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.cream[100] },
  container: {
    width: '100%',
    maxWidth: 648,
    alignSelf: 'center',
    paddingTop: 12,
    paddingBottom: 48,
    gap: 20,
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: COLORS.cream[100],
  },
  loadingText: { color: COLORS.slate[700], fontFamily: 'InstrumentSans_500Medium', fontSize: 16 },
  topRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
  },
  brandBlock: { flexGrow: 1, flexShrink: 1, minWidth: 180 },
  brand: {
    color: COLORS.green[700],
    fontFamily: 'InstrumentSans_700Bold',
    fontSize: 20,
    letterSpacing: 2,
  },
  pilotLabel: {
    color: COLORS.slate[600],
    fontFamily: 'InstrumentSans_600SemiBold',
    fontSize: 12,
    letterSpacing: 1.2,
    marginTop: 3,
  },
  languageButton: {
    minHeight: 44,
    minWidth: 88,
    flexShrink: 0,
    borderWidth: 1,
    borderColor: COLORS.slate[400],
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  languageButtonText: {
    color: COLORS.green[700],
    fontFamily: 'InstrumentSans_600SemiBold',
    fontSize: 16,
  },
  trustRail: {
    backgroundColor: COLORS.green[700],
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderLeftWidth: 5,
    borderLeftColor: COLORS.accentGold,
  },
  trustPrimary: {
    color: COLORS.cardLight,
    fontFamily: 'InstrumentSans_700Bold',
    fontSize: 13,
    letterSpacing: 0.5,
  },
  trustSecondary: {
    color: COLORS.slate[200],
    fontFamily: 'InstrumentSans_600SemiBold',
    fontSize: 12,
    marginTop: 5,
  },
  headingBlock: { gap: 8 },
  stageLabel: {
    color: COLORS.amber[800],
    fontFamily: 'InstrumentSans_700Bold',
    fontSize: 12,
    letterSpacing: 1,
  },
  title: {
    color: COLORS.ink[700],
    fontFamily: 'InstrumentSerif_400Regular',
    fontSize: 39,
    lineHeight: 43,
  },
  subtitle: {
    color: COLORS.slate[600],
    fontFamily: 'InstrumentSans_400Regular',
    fontSize: 16,
    lineHeight: 24,
    maxWidth: 580,
  },
  card: {
    backgroundColor: COLORS.cream[50],
    borderWidth: 1,
    borderColor: COLORS.slate[300],
    padding: 20,
    gap: 16,
  },
  failureCard: {
    backgroundColor: COLORS.cream[50],
    borderWidth: 2,
    borderColor: COLORS.amber[800],
    padding: 20,
    gap: 16,
  },
  failureEyebrow: {
    color: COLORS.amber[800],
    fontFamily: 'InstrumentSans_700Bold',
    fontSize: 12,
    letterSpacing: 1,
  },
  failureTitle: {
    color: COLORS.red[900],
    fontFamily: 'InstrumentSans_700Bold',
    fontSize: 23,
    lineHeight: 30,
  },
  failureDetail: {
    color: COLORS.slate[600],
    fontFamily: 'InstrumentSans_600SemiBold',
    fontSize: 16,
    lineHeight: 24,
  },
  replayEyebrow: {
    color: COLORS.amber[800],
    fontFamily: 'InstrumentSans_700Bold',
    fontSize: 12,
    letterSpacing: 1,
  },
  replayTitle: { color: COLORS.ink[700], fontFamily: 'InstrumentSerif_400Regular', fontSize: 30 },
  timelineRow: {
    flexDirection: 'row',
    gap: 14,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.cream[200],
  },
  timelineIndex: { color: COLORS.amber[800], fontFamily: 'InstrumentSans_700Bold', fontSize: 13 },
  timelineText: {
    flex: 1,
    color: COLORS.slate[700],
    fontFamily: 'InstrumentSans_400Regular',
    fontSize: 16,
    lineHeight: 24,
  },
  saveError: {
    borderWidth: 2,
    borderColor: COLORS.amber[800],
    backgroundColor: COLORS.red[50],
    padding: 16,
    gap: 6,
  },
  saveErrorTitle: { color: COLORS.red[800], fontFamily: 'InstrumentSans_700Bold', fontSize: 16 },
  saveErrorText: {
    color: COLORS.red[900],
    fontFamily: 'InstrumentSans_400Regular',
    fontSize: 16,
    lineHeight: 24,
  },
  sectionNumber: {
    color: COLORS.slate[500],
    fontFamily: 'InstrumentSans_700Bold',
    fontSize: 11,
    letterSpacing: 1.1,
  },
  question: {
    color: COLORS.ink[700],
    fontFamily: 'InstrumentSans_600SemiBold',
    fontSize: 18,
    lineHeight: 25,
  },
  body: {
    color: COLORS.slate[700],
    fontFamily: 'InstrumentSans_400Regular',
    fontSize: 16,
    lineHeight: 24,
  },
  choiceGroup: { gap: 8 },
  choice: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: COLORS.green[200],
    backgroundColor: COLORS.cardLight,
    paddingHorizontal: 14,
  },
  choiceSelected: { borderColor: COLORS.brandPrimaryDim, backgroundColor: COLORS.green[50] },
  choiceText: {
    flex: 1,
    color: COLORS.slate[700],
    fontFamily: 'InstrumentSans_500Medium',
    fontSize: 16,
    lineHeight: 23,
  },
  choiceTextSelected: { color: COLORS.green[700], fontFamily: 'InstrumentSans_700Bold' },
  radio: {
    width: 18,
    height: 18,
    flexShrink: 0,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: COLORS.green[300],
  },
  radioSelected: {
    borderWidth: 5,
    borderColor: COLORS.brandPrimaryDim,
    backgroundColor: COLORS.cardLight,
  },
  fieldLabel: {
    color: COLORS.slate[700],
    fontFamily: 'InstrumentSans_600SemiBold',
    fontSize: 16,
    marginTop: 2,
  },
  input: {
    minHeight: 50,
    borderWidth: 1,
    borderColor: COLORS.slate[400],
    backgroundColor: COLORS.cardLight,
    color: COLORS.ink[700],
    paddingHorizontal: 14,
    fontFamily: 'InstrumentSans_500Medium',
    fontSize: 16,
  },
  notesInput: { minHeight: 88, paddingTop: 13, textAlignVertical: 'top' },
  primaryButton: {
    minHeight: 52,
    backgroundColor: COLORS.brandPrimaryDim,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    marginTop: 4,
  },
  primaryButtonText: {
    color: COLORS.cardLight,
    fontFamily: 'InstrumentSans_700Bold',
    fontSize: 16,
    lineHeight: 23,
    textAlign: 'center',
  },
  secondaryButton: {
    minHeight: 50,
    borderWidth: 1,
    borderColor: COLORS.brandPrimaryDim,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  secondaryButtonText: {
    color: COLORS.brandPrimaryDim,
    fontFamily: 'InstrumentSans_700Bold',
    fontSize: 16,
    lineHeight: 23,
    textAlign: 'center',
  },
  pressed: { opacity: 0.72 },
  disabled: { opacity: 0.55 },
  resultPanel: {
    borderLeftWidth: 4,
    borderLeftColor: COLORS.accentGold,
    backgroundColor: COLORS.cream[100],
    padding: 16,
    gap: 8,
  },
  resultDisposition: {
    color: COLORS.amber[800],
    fontFamily: 'InstrumentSans_700Bold',
    fontSize: 14,
    letterSpacing: 0.8,
  },
  nonOperational: {
    color: COLORS.red[800],
    fontFamily: 'InstrumentSans_700Bold',
    fontSize: 11,
    letterSpacing: 0.5,
  },
  receiptPanel: {
    borderWidth: 1,
    borderColor: COLORS.green[300],
    backgroundColor: COLORS.green[50],
    padding: 18,
    gap: 8,
  },
  readOnlyDecision: {
    borderWidth: 1,
    borderColor: COLORS.green[300],
    backgroundColor: COLORS.green[50],
    padding: 16,
    gap: 8,
  },
  receiptStatus: {
    color: COLORS.brandPrimaryDim,
    fontFamily: 'InstrumentSans_700Bold',
    fontSize: 12,
    letterSpacing: 0.8,
  },
  assignmentLabel: {
    color: COLORS.green[700],
    fontFamily: 'InstrumentSans_700Bold',
    fontSize: 18,
    lineHeight: 24,
  },
  receiptMeta: { color: COLORS.slate[600], fontFamily: 'InstrumentSans_500Medium', fontSize: 16 },
  trailText: {
    color: COLORS.slate[700],
    fontFamily: 'InstrumentSans_400Regular',
    fontSize: 16,
    lineHeight: 24,
    borderTopWidth: 1,
    borderTopColor: COLORS.slate[300],
    paddingTop: 14,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: withAlpha(COLORS.cardDark, 0.62),
    justifyContent: 'flex-end',
  },
  modalScroll: { width: '100%', maxHeight: '100%' },
  modalScrollContent: { flexGrow: 1, justifyContent: 'flex-end' },
  modalSheet: {
    width: '100%',
    maxWidth: 648,
    alignSelf: 'center',
    backgroundColor: COLORS.cream[50],
    paddingTop: 26,
    paddingBottom: 34,
    gap: 16,
    borderTopWidth: 4,
    borderTopColor: COLORS.accentGold,
  },
  modalTitle: {
    color: COLORS.ink[700],
    fontFamily: 'InstrumentSerif_400Regular',
    fontSize: 29,
    lineHeight: 34,
  },
});
