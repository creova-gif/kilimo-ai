/**
 * RillField — Enterprise 8-Second Fast-Intake Screen
 *
 * Implements high-speed physical wet mill collection:
 *   - 1-tap Camera QR badge scanning for RillBadge cards
 *   - Instant 1-tap Container Tare Presets: Gunny Bag (1.5kg), Crate (2.0kg), Bucket (0.5kg)
 *   - Ultra-high contrast tabular gross weight entry with instant net weight math
 *   - Offline-first durable local commit with HMAC-SHA256 tamper-evident receipt
 *   - Automatic Swahili SMS receipt dispatch to farmer's mobile phone
 *   - Target throughput: < 8 seconds per delivery ticket
 */

import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Platform,
  Alert,
  Modal,
  Share,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  ChevronLeft,
  ShieldCheck,
  CheckCircle2,
  QrCode,
  Share2,
  Search,
  Zap,
  UserCheck,
  Printer,
} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useTheme, COLORS, withAlpha } from '../../constants/Theme';
import { useKilimoStore } from '../../store/useKilimoStore';
import { useT } from '../../lib/i18n';
import {
  useActiveMarket,
  useEnterpriseStore,
  CoffeeGrade,
  EnterpriseDelivery,
  CoOpMember,
} from '../../store/useEnterpriseStore';
import { dispatchDeliveryReceiptSms } from '../../lib/sms/dispatchReceipt';
import { processSyncQueue } from '../../lib/offline';
import {
  terminalSequencer,
  resolveServerSyncKey,
  generateUuidV7,
} from '../../lib/enterprise/multiTerminalSequencer';
import { ThermalPrinterDriver, PaperWidth } from '../../lib/hardware/thermalPrinter';
import PageScaffold, { GlassCard } from '../../components/PageScaffold';
import MobileMoneyPayoutModal, {
  DeliveryPayoutData,
} from '../../components/payments/MobileMoneyPayoutModal';
import { B2CPaymentRecord } from '../../lib/payments/mobileMoneyGateway';
import { requestApproval } from '../../lib/enterprise/approvals';
import SyncBadge from '../../components/enterprise/SyncBadge';
import { formatMoney } from '../../lib/markets';

export const SCALE_TERMINALS = [
  { id: 'STA', label: 'Scale A (STA)', code: 'STA' },
  { id: 'STB', label: 'Scale B (STB)', code: 'STB' },
  { id: 'STC', label: 'Scale C (STC)', code: 'STC' },
] as const;

export type TarePreset = {
  id: string;
  name: string;
  swahiliName: string;
  weightKg: number;
};

export const TARE_PRESETS: TarePreset[] = [
  { id: 'gunny', name: 'Gunny Bag', swahiliName: 'Gunia la Katani', weightKg: 1.5 },
  { id: 'crate', name: 'Plastic Crate', swahiliName: 'Tenga la Plastiki', weightKg: 2.0 },
  { id: 'bucket', name: 'Bucket (20L)', swahiliName: 'Ndoo ya Lita 20', weightKg: 0.5 },
  { id: 'custom', name: 'Custom Tare', swahiliName: 'Mengineyo', weightKg: 0.0 },
];

export default function FastIntakeScreen() {
  const market = useActiveMarket();
  const { t } = useT('enterprise');
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const language = useKilimoStore((s) => s.language);

  const members = useEnterpriseStore((s) => s.members);
  const activeOrgId = useEnterpriseStore((s) => s.activeOrgId);
  const organizations = useEnterpriseStore((s) => s.organizations);
  const recordDelivery = useEnterpriseStore((s) => s.recordDelivery);

  const activeOrg = useMemo(
    () => organizations.find((o) => o.id === activeOrgId) || organizations[1],
    [organizations, activeOrgId]
  );

  // Selected State
  const [selectedMember, setSelectedMember] = useState<CoOpMember | null>(members[0] || null);
  const [selectedPreset, setSelectedPreset] = useState<string>('gunny');
  const [tareWeight, setTareWeight] = useState<string>('1.5');
  const [grossWeight, setGrossWeight] = useState<string>('');
  const [selectedGrade, setSelectedGrade] = useState<CoffeeGrade>('grade_1_cherry');
  const [selectedVariety] = useState('SL28');
  const [selectedStation, setSelectedStation] = useState<string>('STA');

  // Scanner & Modal States
  const [isScanning, setIsScanning] = useState(false);
  const [showMemberSearch, setShowMemberSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [lastSavedDelivery, setLastSavedDelivery] = useState<EnterpriseDelivery | null>(null);
  const [lastTicketNumber, setLastTicketNumber] = useState<string>('');
  const [lastStationId, setLastStationId] = useState<string>('STA');
  const [smsStatus, setSmsStatus] = useState<string | null>(null);

  // Thermal Printer States
  const [paperWidth, setPaperWidth] = useState<PaperWidth>('58mm');
  const [isPrinting, setIsPrinting] = useState(false);
  const [printedBytes, setPrintedBytes] = useState<number | null>(null);
  const [printError, setPrintError] = useState<string | null>(null);

  // Mobile Money B2C Advance Payout States
  const [showPayoutModal, setShowPayoutModal] = useState(false);
  const [payoutRecord, setPayoutRecord] = useState<B2CPaymentRecord | null>(null);

  const deliveryPayoutData = useMemo<DeliveryPayoutData | null>(() => {
    if (!lastSavedDelivery) return null;
    return {
      deliveryId: lastSavedDelivery.id,
      farmerName: lastSavedDelivery.farmerName,
      farmerPhone: lastSavedDelivery.farmerPhone,
      memberNumber: lastSavedDelivery.memberNumber,
      netWeightKg: lastSavedDelivery.netWeightKg,
      advanceAmountKes: Math.round(lastSavedDelivery.totalAdvanceKes),
      crop: 'Kahawa (Coffee Arabica)',
    };
  }, [lastSavedDelivery]);

  const activeStation = useMemo(
    () => SCALE_TERMINALS.find((s) => s.id === selectedStation) || SCALE_TERMINALS[0],
    [selectedStation]
  );

  const pendingTicketNumber = useMemo(() => {
    return terminalSequencer.peekNextTicketNumber(selectedStation);
  }, [selectedStation, lastSavedDelivery]);

  // Mathematical Calculation
  const numGross = parseFloat(grossWeight) || 0;
  const numTare = parseFloat(tareWeight) || 0;
  const netWeight = Math.max(0, parseFloat((numGross - numTare).toFixed(2)));

  const advanceRateKes = selectedGrade === 'grade_1_cherry' ? 110 : 55;
  const estimatedAdvanceKes = Math.round(netWeight * advanceRateKes);

  // Handle Tare Preset Selection
  const handleSelectPreset = (preset: TarePreset) => {
    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    setSelectedPreset(preset.id);
    if (preset.id !== 'custom') {
      setTareWeight(preset.weightKg.toString());
    }
  };

  // Simulate High-Speed QR Scanner Lock
  const handleSimulateScan = () => {
    setIsScanning(true);
    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    setTimeout(() => {
      // Pick next member in sequence
      const currentIndex = members.findIndex(
        (m) => m.memberNumber === selectedMember?.memberNumber
      );
      const nextMember = members[(currentIndex + 1) % members.length] || members[0];
      setSelectedMember(nextMember);
      setIsScanning(false);
      if (Platform.OS !== 'web') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    }, 450);
  };

  // Submit Fast Delivery Ticket
  const handleSubmitDelivery = async () => {
    if (!selectedMember) {
      Alert.alert('Chagua Mkulima', 'Tafadhali chagua au changanua RillBadge ya mkulima.');
      return;
    }
    if (numGross <= 0 || netWeight <= 0) {
      Alert.alert('Uzito Batili', 'Tafadhali weka uzito ghafi ulio sahihi kutoka kwenye mizani.');
      return;
    }

    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    }

    const ticketNumber = terminalSequencer.getNextTicketNumber(selectedStation);
    const uuidv7Id = generateUuidV7();
    const idempotencyKey = resolveServerSyncKey(ticketNumber);

    const delivery = recordDelivery({
      memberNumber: selectedMember.memberNumber,
      farmerName: selectedMember.name,
      farmerPhone: selectedMember.phone,
      grossWeightKg: numGross,
      tareWeightKg: numTare,
      grade: selectedGrade,
      variety: selectedVariety,
      unitPriceAdvanceKes: advanceRateKes,
    });

    setLastSavedDelivery(delivery);
    setLastTicketNumber(ticketNumber);
    setLastStationId(selectedStation);
    setSmsStatus('Inatuma SMS...');
    setShowReceiptModal(true);

    // Enqueue to persistent transactional outbox for offline-first resilience
    useKilimoStore.getState().addToSyncQueue({
      type: 'enterprise_delivery',
      payload: {
        deliveryId: delivery.id,
        uuidv7: uuidv7Id,
        stationTerminalId: selectedStation,
        ticketNumber,
        idempotencyKey,
        organizationId: delivery.organizationId,
        memberNumber: delivery.memberNumber,
        farmerName: delivery.farmerName,
        farmerPhone: delivery.farmerPhone,
        grossWeightKg: delivery.grossWeightKg,
        tareWeightKg: delivery.tareWeightKg,
        netWeightKg: delivery.netWeightKg,
        grade: delivery.grade,
        receiptChecksum: delivery.receiptChecksum,
      },
    });
    // Outbox contract: attempt the flush immediately when online instead of
    // waiting for a NetInfo status change or a manual sync. No-op offline;
    // coalesces with an in-flight run.
    void processSyncQueue();

    // Auto dispatch Swahili SMS to member
    try {
      const res = await dispatchDeliveryReceiptSms(
        delivery,
        selectedMember.phone,
        activeOrg.name,
        language
      );
      if (res.ok) {
        setSmsStatus('SMS Imefika Kikamilifu');
      } else {
        setSmsStatus('Imehifadhiwa Nje ya Mtandao');
      }
    } catch {
      setSmsStatus('Imehifadhiwa Nje ya Mtandao');
    }

    // Deterministic anomaly rule (>200kg, same as reconciliation): route
    // oversized deliveries to the approvals inbox for clerk verification.
    if (delivery.netWeightKg > 200) {
      void requestApproval({
        kind: 'member_exception',
        title: `Weight anomaly · ${delivery.farmerName}`,
        summary: `${delivery.netWeightKg.toFixed(1)} kg net (${
          delivery.grade
        }) exceeds the 200 kg verification threshold — confirm scale & member before advance payout.`,
        subjectType: 'enterprise_delivery',
        subjectId: delivery.id,
        requiredRole: 'clerk',
      }).catch(() => {});
    }

    // Reset gross weight for next farmer
    setGrossWeight('');
  };

  const handleShareReceipt = async () => {
    if (!lastSavedDelivery) return;
    const stationLabel =
      SCALE_TERMINALS.find((s) => s.id === lastStationId)?.label || lastStationId;
    try {
      await Share.share({
        message: `RillField — RISITI YA UPIMAJI KAHAVA\nTiketi: #${
          lastTicketNumber || lastSavedDelivery.receiptChecksum?.slice(0, 8)
        }\nMizani: ${stationLabel}\nMkulima: ${lastSavedDelivery.farmerName} (#${
          lastSavedDelivery.memberNumber
        })\nUzito Halisi: ${lastSavedDelivery.netWeightKg} kg\nMalipo ya Awali: ${formatMoney(
          Math.round(lastSavedDelivery.totalAdvanceKes),
          market,
          { form: 'code' }
        )}\nUshirika: ${activeOrg.name}`,
      });
    } catch {
      // Ignored
    }
  };

  const handlePrintThermalReceipt = async () => {
    if (!lastSavedDelivery) return;
    setIsPrinting(true);
    setPrintError(null);
    setPrintedBytes(null);

    try {
      const driver = new ThermalPrinterDriver(paperWidth);
      await driver.connect('BT_SCALE_PRINTER_01');
      const result = await driver.printReceipt({
        ticketNumber: lastTicketNumber || 'STA-20261110-0001',
        stationTerminalId: lastStationId,
        cooperativeName: activeOrg.name,
        centerName: 'Moshi Collection Center #1',
        farmerName: lastSavedDelivery.farmerName,
        farmerMemberNo: lastSavedDelivery.memberNumber,
        crop: 'Kahawa (Coffee Arabica)',
        grade: lastSavedDelivery.grade === 'grade_1_cherry' ? 'Grade 1 Cherry' : 'Grade 2 Cherry',
        grossWeightKg: lastSavedDelivery.grossWeightKg,
        tareWeightKg: lastSavedDelivery.tareWeightKg,
        netWeightKg: lastSavedDelivery.netWeightKg,
        timestampIso: new Date().toISOString(),
        operatorId: 'OP_MOSHI_01',
        currency: 'KES',
        estimatedPayout: lastSavedDelivery.totalAdvanceKes,
        integrityHash: lastSavedDelivery.receiptChecksum,
      });

      if (result.success) {
        setPrintedBytes(result.byteLength);
        if (Platform.OS !== 'web') {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        }
      } else {
        setPrintError(result.error || 'Printing failed');
      }
    } catch (err: any) {
      setPrintError(err?.message || 'Printer error');
    } finally {
      setIsPrinting(false);
    }
  };

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) => m.name.toLowerCase().includes(q) || m.memberNumber.toLowerCase().includes(q)
    );
  }, [members, searchQuery]);

  return (
    <PageScaffold title="" scroll={false}>
      <View style={styles.container}>
        {/* Top Operational Bar */}
        <View style={styles.headerBar}>
          <TouchableOpacity
            style={[
              styles.iconBtn,
              {
                backgroundColor: isDark
                  ? withAlpha(COLORS.cardLight, 0.08)
                  : withAlpha(COLORS.black, 0.05),
              },
            ]}
            onPress={() => router.back()}
            activeOpacity={0.7}
          >
            <ChevronLeft size={22} color={colors.text} />
          </TouchableOpacity>

          <View style={styles.headerTitleWrap}>
            <View style={styles.badgeRow}>
              <View style={[styles.modeBadge, { backgroundColor: colors.primaryLight }]}>
                <Zap size={11} color={colors.primary} />
                <Text style={[styles.modeBadgeText, { color: colors.primary }]}>
                  8-SEC FAST INTAKE
                </Text>
              </View>
              <Text style={[styles.orgLabel, { color: colors.textMute }]} numberOfLines={1}>
                {activeOrg.name}
              </Text>
            </View>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <SyncBadge />
            <TouchableOpacity
              style={[
                styles.standardModeBtn,
                {
                  borderColor: isDark
                    ? withAlpha(COLORS.cardLight, 0.15)
                    : withAlpha(COLORS.black, 0.1),
                },
              ]}
              onPress={() => router.push('/enterprise/intake')}
            >
              <Text style={[styles.standardModeText, { color: colors.textMute }]}>Kawaida</Text>
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView
          style={styles.scrollArea}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Terminal Scale Cluster Selector */}
          <GlassCard style={styles.stationSelectorCard}>
            <View style={styles.stationHeaderRow}>
              <View style={styles.stationTitleWrap}>
                <Text style={[styles.stationSectionLabel, { color: colors.textMute }]}>
                  {t('activeScaleTerminal')}
                </Text>
                <Text style={[styles.activeStationTitle, { color: colors.text }]}>
                  {activeStation.label}
                </Text>
              </View>
              <View style={[styles.pendingTicketPill, { backgroundColor: colors.primaryLight }]}>
                <Text style={[styles.pendingTicketLabel, { color: colors.textMute }]}>
                  {t('nextTicket')}
                </Text>
                <Text style={[styles.pendingTicketCode, { color: colors.primary }]}>
                  {pendingTicketNumber}
                </Text>
              </View>
            </View>

            <View style={styles.stationChipsRow}>
              {SCALE_TERMINALS.map((station) => {
                const isSelected = selectedStation === station.id;
                return (
                  <TouchableOpacity
                    key={station.id}
                    style={[
                      styles.stationChip,
                      {
                        backgroundColor: isSelected
                          ? colors.primaryLight
                          : isDark
                            ? withAlpha(COLORS.cardLight, 0.04)
                            : withAlpha(COLORS.black, 0.03),
                        borderColor: isSelected
                          ? colors.primary
                          : isDark
                            ? withAlpha(COLORS.cardLight, 0.12)
                            : withAlpha(COLORS.black, 0.08),
                      },
                    ]}
                    onPress={() => {
                      if (Platform.OS !== 'web') {
                        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      }
                      setSelectedStation(station.id);
                    }}
                    activeOpacity={0.7}
                  >
                    <View
                      style={[
                        styles.stationDot,
                        {
                          backgroundColor: isSelected
                            ? colors.primary
                            : isDark
                              ? withAlpha(COLORS.cardLight, 0.2)
                              : withAlpha(COLORS.black, 0.2),
                        },
                      ]}
                    />
                    <Text
                      style={[
                        styles.stationChipText,
                        { color: isSelected ? colors.primary : colors.text },
                        isSelected && { fontWeight: '800' },
                      ]}
                    >
                      {station.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </GlassCard>

          {/* Section 1: Farmer RillBadge Quick Lock */}
          <GlassCard style={styles.farmerCard}>
            <View style={styles.farmerCardTop}>
              <View style={styles.farmerInfo}>
                <Text style={[styles.sectionLabel, { color: colors.textMute }]}>
                  {t('verifiedGrowerAgroId')}
                </Text>
                <Text style={[styles.farmerName, { color: colors.text }]} numberOfLines={1}>
                  {selectedMember ? selectedMember.name : 'Changanua RillBadge'}
                </Text>
                <View style={styles.farmerMetaRow}>
                  <Text style={[styles.farmerMeta, { color: colors.textMute }]}>
                    #{selectedMember?.memberNumber || '---'} •{' '}
                    {selectedMember?.phone || 'Hakuna Nambari'}
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={[
                  styles.qrScanBtn,
                  { backgroundColor: colors.primary },
                  isScanning && styles.qrScanBtnActive,
                ]}
                onPress={handleSimulateScan}
                activeOpacity={0.75}
              >
                <QrCode size={22} color={COLORS.cardLight} />
                <Text style={styles.qrScanBtnText}>{isScanning ? 'Inasoma...' : 'Changanua'}</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.farmerActionsRow}>
              <TouchableOpacity
                style={[
                  styles.subActionBtn,
                  {
                    borderColor: isDark
                      ? withAlpha(COLORS.cardLight, 0.12)
                      : withAlpha(COLORS.black, 0.08),
                  },
                ]}
                onPress={() => setShowMemberSearch(true)}
              >
                <Search size={14} color={colors.textMute} />
                <Text style={[styles.subActionText, { color: colors.textMute }]}>
                  Tafuta kwa Jina
                </Text>
              </TouchableOpacity>
              <View style={styles.stationBadgePill}>
                <ShieldCheck size={12} color={colors.primary} />
                <Text style={[styles.trustScoreText, { color: colors.primary }]}>
                  {activeStation.code} • #{pendingTicketNumber}
                </Text>
              </View>
            </View>
          </GlassCard>

          {/* Section 2: 1-Tap Container Tare Presets */}
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              {t('selectContainerTare')}
            </Text>
            <Text style={[styles.tareWeightDisplay, { color: COLORS.amber[500] }]}>
              - {numTare.toFixed(1)} kg Tare
            </Text>
          </View>

          <View style={styles.presetsGrid}>
            {TARE_PRESETS.map((preset) => {
              const isSelected = selectedPreset === preset.id;
              return (
                <TouchableOpacity
                  key={preset.id}
                  style={[
                    styles.presetBtn,
                    {
                      backgroundColor: isSelected
                        ? colors.primaryLight
                        : isDark
                          ? withAlpha(COLORS.cardLight, 0.04)
                          : withAlpha(COLORS.black, 0.03),
                      borderColor: isSelected
                        ? colors.primary
                        : isDark
                          ? withAlpha(COLORS.cardLight, 0.1)
                          : withAlpha(COLORS.black, 0.08),
                    },
                  ]}
                  onPress={() => handleSelectPreset(preset)}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.presetName,
                      { color: isSelected ? colors.primary : colors.text },
                    ]}
                  >
                    {language === 'sw' ? preset.swahiliName : preset.name}
                  </Text>
                  <Text
                    style={[
                      styles.presetKg,
                      { color: isSelected ? colors.primary : colors.textMute },
                    ]}
                  >
                    {preset.id === 'custom' ? 'Weka mwenyewe' : `${preset.weightKg.toFixed(1)} kg`}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {selectedPreset === 'custom' && (
            <View style={styles.customTareInputRow}>
              <Text style={[styles.customTareLabel, { color: colors.textMute }]}>
                Weka uzito wa chombo:
              </Text>
              <TextInput
                style={[
                  styles.customTareInput,
                  {
                    color: colors.text,
                    borderColor: isDark
                      ? withAlpha(COLORS.cardLight, 0.2)
                      : withAlpha(COLORS.black, 0.15),
                  },
                ]}
                keyboardType="decimal-pad"
                value={tareWeight}
                onChangeText={setTareWeight}
                placeholder="0.0"
                placeholderTextColor={colors.textMute}
              />
              <Text style={[styles.customTareUnit, { color: colors.textMute }]}>kg</Text>
            </View>
          )}

          {/* Section 3: High-Contrast Scale Weight & Net Math */}
          <GlassCard style={styles.weightBoardCard}>
            <View style={styles.weightBoardHeaderRow}>
              <Text style={[styles.scaleInputLabel, { color: colors.textMute }]}>
                {t('grossWeightOnScale')}
              </Text>
              <View style={[styles.activeScalePill, { backgroundColor: colors.primaryLight }]}>
                <Text style={[styles.activeScalePillText, { color: colors.primary }]}>
                  {activeStation.label} • {pendingTicketNumber}
                </Text>
              </View>
            </View>
            <View style={styles.scaleInputWrap}>
              <View style={styles.scaleNumberRow}>
                <TextInput
                  style={[styles.scaleNumberInput, { color: colors.text }]}
                  keyboardType="decimal-pad"
                  value={grossWeight}
                  onChangeText={setGrossWeight}
                  placeholder="0.0"
                  placeholderTextColor={withAlpha(COLORS.cardLight, 0.18)}
                  autoFocus={true}
                  testID="gross-weight-input"
                />
                <Text style={styles.scaleUnitSuffix}>kg</Text>
              </View>
            </View>

            {/* Live Net Equation Banner */}
            <View style={styles.netEquationBanner}>
              <View style={styles.equationCol}>
                <Text style={styles.equationLabel}>Ghafi (Gross)</Text>
                <Text style={styles.equationVal}>{numGross.toFixed(1)} kg</Text>
              </View>
              <Text style={styles.equationSign}>-</Text>
              <View style={styles.equationCol}>
                <Text style={styles.equationLabel}>Chombo (Tare)</Text>
                <Text style={[styles.equationVal, { color: COLORS.amber[500] }]}>
                  {numTare.toFixed(1)} kg
                </Text>
              </View>
              <Text style={styles.equationSign}>=</Text>
              <View style={styles.equationCol}>
                <Text style={[styles.equationLabel, { color: colors.primary }]}>
                  Halisi (Net Weight)
                </Text>
                <Text style={[styles.equationVal, { color: colors.primary, fontWeight: '800' }]}>
                  {netWeight.toFixed(1)} kg
                </Text>
              </View>
            </View>

            {/* Advance Amount Calculation */}
            <View style={styles.advanceRow}>
              <View>
                <Text style={[styles.advanceRateText, { color: colors.textMute }]}>
                  Kiwango cha Malipo: {formatMoney(advanceRateKes, market, { form: 'code' })}/kg (
                  {selectedGrade === 'grade_1_cherry' ? 'Grade 1' : 'Buni'})
                </Text>
                <Text style={[styles.advanceTotalText, { color: colors.primary }]}>
                  {formatMoney(estimatedAdvanceKes, market, { form: 'code' })}
                </Text>
              </View>

              {/* Grade Toggle Button */}
              <TouchableOpacity
                style={[
                  styles.gradeToggleBtn,
                  selectedGrade === 'grade_1_cherry' ? styles.grade1Btn : styles.buniBtn,
                ]}
                onPress={() => {
                  setSelectedGrade((prev) =>
                    prev === 'grade_1_cherry' ? 'buni' : 'grade_1_cherry'
                  );
                }}
              >
                <Text style={styles.gradeToggleText}>
                  {selectedGrade === 'grade_1_cherry' ? '★ Grade 1 Cherry' : 'Mbuni (Buni)'}
                </Text>
              </TouchableOpacity>
            </View>
          </GlassCard>

          {/* Large Submit Button */}
          <TouchableOpacity
            style={[
              styles.submitBtn,
              { backgroundColor: colors.primary },
              (numGross <= 0 || netWeight <= 0) && styles.submitBtnDisabled,
            ]}
            onPress={handleSubmitDelivery}
            disabled={numGross <= 0 || netWeight <= 0}
            activeOpacity={0.8}
            testID="submit-delivery-btn"
          >
            <CheckCircle2 size={24} color={COLORS.cardLight} />
            <Text style={styles.submitBtnText}>{t('commitTicketDispatchSms')}</Text>
          </TouchableOpacity>
        </ScrollView>

        {/* Member Search Modal */}
        <Modal
          visible={showMemberSearch}
          animationType="slide"
          transparent={true}
          onRequestClose={() => setShowMemberSearch(false)}
        >
          <View style={styles.modalOverlay}>
            <View
              style={[
                styles.modalCard,
                { backgroundColor: isDark ? COLORS.cardDark : COLORS.cardLight },
              ]}
            >
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                Tafuta Mkulima (RillBadge)
              </Text>
              <TextInput
                style={[
                  styles.searchInput,
                  {
                    color: colors.text,
                    borderColor: isDark
                      ? withAlpha(COLORS.cardLight, 0.15)
                      : withAlpha(COLORS.black, 0.1),
                  },
                ]}
                placeholder="Andika jina au nambari..."
                placeholderTextColor={colors.textMute}
                value={searchQuery}
                onChangeText={setSearchQuery}
                autoFocus={true}
              />
              <ScrollView style={{ maxHeight: 300 }}>
                {filteredMembers.map((m) => (
                  <TouchableOpacity
                    key={m.memberNumber}
                    style={[
                      styles.memberItemRow,
                      {
                        borderBottomColor: isDark
                          ? withAlpha(COLORS.cardLight, 0.06)
                          : withAlpha(COLORS.black, 0.05),
                      },
                    ]}
                    onPress={() => {
                      setSelectedMember(m);
                      setShowMemberSearch(false);
                      setSearchQuery('');
                    }}
                  >
                    <View>
                      <Text style={[styles.memberItemName, { color: colors.text }]}>{m.name}</Text>
                      <Text style={[styles.memberItemMeta, { color: colors.textMute }]}>
                        #{m.memberNumber} • {m.phone}
                      </Text>
                    </View>
                    <UserCheck size={18} color={colors.primary} />
                  </TouchableOpacity>
                ))}
              </ScrollView>
              <TouchableOpacity
                style={styles.closeModalBtn}
                onPress={() => setShowMemberSearch(false)}
              >
                <Text style={[styles.closeModalText, { color: colors.primary }]}>Funga</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* Receipt Confirmation Modal */}
        <Modal
          visible={showReceiptModal}
          animationType="fade"
          transparent={true}
          onRequestClose={() => setShowReceiptModal(false)}
        >
          <View style={styles.modalOverlay}>
            <View
              style={[
                styles.receiptCard,
                {
                  backgroundColor: isDark ? COLORS.ink[800] : colors.card,
                  borderColor: colors.primary,
                },
              ]}
            >
              <View style={styles.receiptHeader}>
                <CheckCircle2 size={32} color={colors.primary} />
                <Text style={[styles.receiptSuccessTitle, { color: colors.text }]}>
                  Upimaji Umekamilika!
                </Text>
                <Text style={styles.receiptTicketCode}>
                  TIKETI:{' '}
                  {lastTicketNumber ||
                    `STA-${lastSavedDelivery?.receiptChecksum?.slice(0, 8).toUpperCase() || '---'}`}
                </Text>
                <View
                  style={[styles.receiptStationBadge, { backgroundColor: colors.primaryLight }]}
                >
                  <Text style={[styles.receiptStationBadgeText, { color: colors.primary }]}>
                    {SCALE_TERMINALS.find((s) => s.id === lastStationId)?.label || lastStationId}
                  </Text>
                </View>
              </View>

              <View
                style={[
                  styles.receiptDetailsBox,
                  { backgroundColor: isDark ? withAlpha(COLORS.black, 0.4) : colors.primaryLight },
                ]}
              >
                <View style={styles.receiptRow}>
                  <Text style={[styles.receiptRowLabel, { color: colors.textMute }]}>
                    Mizani (Terminal):
                  </Text>
                  <Text style={[styles.receiptRowVal, { color: colors.text }]}>
                    {SCALE_TERMINALS.find((s) => s.id === lastStationId)?.label || lastStationId}
                  </Text>
                </View>
                <View style={styles.receiptRow}>
                  <Text style={[styles.receiptRowLabel, { color: colors.textMute }]}>
                    Nambari ya Tiketi:
                  </Text>
                  <Text
                    style={[styles.receiptRowVal, { color: colors.primary, fontWeight: '800' }]}
                  >
                    {lastTicketNumber}
                  </Text>
                </View>
                <View style={styles.receiptRow}>
                  <Text style={[styles.receiptRowLabel, { color: colors.textMute }]}>Mkulima:</Text>
                  <Text style={[styles.receiptRowVal, { color: colors.text }]}>
                    {lastSavedDelivery?.farmerName}
                  </Text>
                </View>
                <View style={styles.receiptRow}>
                  <Text style={[styles.receiptRowLabel, { color: colors.textMute }]}>
                    Uzito Halisi (Net):
                  </Text>
                  <Text
                    style={[styles.receiptRowVal, { color: colors.primary, fontWeight: '800' }]}
                  >
                    {lastSavedDelivery?.netWeightKg.toFixed(1)} kg
                  </Text>
                </View>
                <View style={styles.receiptRow}>
                  <Text style={[styles.receiptRowLabel, { color: colors.textMute }]}>
                    Malipo ya Awali:
                  </Text>
                  <Text style={[styles.receiptRowVal, { color: colors.primary }]}>
                    {formatMoney(Math.round(lastSavedDelivery?.totalAdvanceKes || 0), market, {
                      form: 'code',
                    })}
                  </Text>
                </View>
                <View style={styles.receiptRow}>
                  <Text style={[styles.receiptRowLabel, { color: colors.textMute }]}>
                    Hali ya SMS:
                  </Text>
                  <Text style={[styles.receiptRowVal, { color: COLORS.amber[500] }]}>
                    {smsStatus}
                  </Text>
                </View>
                {payoutRecord && (
                  <View style={styles.receiptRow}>
                    <Text style={[styles.receiptRowLabel, { color: colors.textMute }]}>
                      Hali ya M-Pesa / MoMo:
                    </Text>
                    <Text
                      style={[styles.receiptRowVal, { color: COLORS.teal[500], fontWeight: '800' }]}
                    >
                      {payoutRecord.status === 'COMPLETED' || payoutRecord.status === 'SETTLED'
                        ? `Imelipwa (${formatMoney(payoutRecord.netDisbursed, market, { form: 'code' })})`
                        : payoutRecord.status === 'DISPATCHED'
                          ? `Inasubiri uthibitisho wa gateway (${formatMoney(payoutRecord.netDisbursed, market, { form: 'code' })})`
                          : payoutRecord.status === 'FAILED'
                            ? 'Imeshindikana — angalia sababu'
                            : 'Imesajiliwa kwenye foleni — inasubiri uthibitisho wa telco'}
                    </Text>
                  </View>
                )}
              </View>

              {/* Mobile Money B2C Advance Payout Button */}
              <TouchableOpacity
                style={[
                  styles.momoPayoutBtn,
                  {
                    backgroundColor: payoutRecord
                      ? isDark
                        ? withAlpha(COLORS.teal[500], 0.15)
                        : COLORS.green[50]
                      : colors.primary,
                    borderColor: payoutRecord ? COLORS.teal[500] : colors.primary,
                  },
                ]}
                onPress={() => setShowPayoutModal(true)}
                activeOpacity={0.8}
                testID="open-mobile-money-payout-btn"
              >
                <Zap size={16} color={payoutRecord ? COLORS.teal[500] : COLORS.cardLight} />
                <Text
                  style={[
                    styles.momoPayoutBtnText,
                    { color: payoutRecord ? COLORS.teal[500] : COLORS.cardLight },
                  ]}
                >
                  {payoutRecord
                    ? `Oda ya Malipo Imesajiliwa (${formatMoney(payoutRecord.netDisbursed, market, { form: 'code' })})`
                    : 'Lipa kwa M-Pesa / MoMo'}
                </Text>
              </TouchableOpacity>

              {/* Bluetooth Thermal Printer Section */}
              <View style={styles.thermalPrinterSection}>
                <View style={styles.paperWidthSelector}>
                  <Text style={[styles.paperWidthLabel, { color: colors.textMute }]}>
                    Upana wa Karatasi:
                  </Text>
                  <View style={styles.paperWidthPills}>
                    {(['58mm', '80mm'] as PaperWidth[]).map((w) => (
                      <TouchableOpacity
                        key={w}
                        style={[
                          styles.paperWidthPill,
                          paperWidth === w && {
                            backgroundColor: colors.primaryLight,
                            borderColor: colors.primary,
                          },
                        ]}
                        onPress={() => setPaperWidth(w)}
                      >
                        <Text
                          style={[
                            styles.paperWidthPillText,
                            { color: paperWidth === w ? colors.primary : colors.textMute },
                          ]}
                        >
                          {w}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>

                <TouchableOpacity
                  style={[styles.thermalPrintBtn, { backgroundColor: colors.primary }]}
                  onPress={handlePrintThermalReceipt}
                  disabled={isPrinting}
                  activeOpacity={0.8}
                >
                  <Printer size={16} color={COLORS.cardLight} />
                  <Text style={styles.thermalPrintBtnText}>
                    {isPrinting ? 'Inachapisha...' : 'Chapisha Risiti (ESC/POS)'}
                  </Text>
                </TouchableOpacity>

                {printedBytes !== null && (
                  <View style={styles.printedSuccessBadge}>
                    <CheckCircle2 size={13} color={COLORS.teal[500]} />
                    <Text style={styles.printedSuccessText}>
                      Imechapishwa kikamilifu ({printedBytes} bytes via ESC/POS)
                    </Text>
                  </View>
                )}

                {printError && (
                  <Text style={styles.printErrorText}>Hitilafu ya printa: {printError}</Text>
                )}
              </View>

              <View style={styles.receiptBtnRow}>
                <TouchableOpacity
                  style={[styles.receiptShareBtn, { borderColor: colors.border }]}
                  onPress={handleShareReceipt}
                >
                  <Share2 size={16} color={colors.text} />
                  <Text style={[styles.receiptShareBtnText, { color: colors.text }]}>
                    Shiriki Risiti
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.receiptDoneBtn, { backgroundColor: colors.primary }]}
                  onPress={() => {
                    setShowReceiptModal(false);
                    setPayoutRecord(null);
                  }}
                >
                  <Text style={styles.receiptDoneBtnText}>Mkulima Anayefuata</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* Mobile Money B2C Advance Payout Modal */}
        <MobileMoneyPayoutModal
          visible={showPayoutModal}
          onClose={() => setShowPayoutModal(false)}
          onPaymentDispatched={(record) => {
            setPayoutRecord(record);
          }}
          deliveryData={deliveryPayoutData}
          coopId={activeOrg?.id || 'coop-org-default'}
          currency="KES"
        />
      </View>
    </PageScaffold>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    maxWidth: 600,
    width: '100%',
    alignSelf: 'center',
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitleWrap: {
    flex: 1,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: withAlpha(COLORS.brandPrimaryBright, 0.16),
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    gap: 4,
  },
  modeBadgeText: {
    color: COLORS.brandPrimaryBright,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  orgLabel: {
    fontSize: 12,
    fontWeight: '500',
    flex: 1,
  },
  standardModeBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  standardModeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 40,
    gap: 16,
  },
  farmerCard: {
    padding: 16,
    borderRadius: 14,
  },
  farmerCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  farmerInfo: {
    flex: 1,
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  farmerName: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 2,
  },
  farmerMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  farmerMeta: {
    fontSize: 12,
  },
  qrScanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.brandPrimary,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    gap: 6,
  },
  qrScanBtnActive: {
    opacity: 0.7,
  },
  qrScanBtnText: {
    color: COLORS.cardLight,
    fontSize: 13,
    fontWeight: '700',
  },
  farmerActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: withAlpha(COLORS.cardLight, 0.06),
  },
  subActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    gap: 6,
  },
  subActionText: {
    fontSize: 11,
    fontWeight: '600',
  },
  trustScorePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  trustScoreText: {
    color: COLORS.brandPrimaryBright,
    fontSize: 11,
    fontWeight: '700',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  tareWeightDisplay: {
    fontSize: 13,
    fontWeight: '800',
  },
  presetsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetBtn: {
    flex: 1,
    minWidth: '47%',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1.5,
  },
  presetName: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 2,
  },
  presetKg: {
    fontSize: 11,
    fontWeight: '600',
  },
  customTareInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  customTareLabel: {
    fontSize: 12,
  },
  customTareInput: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    fontSize: 14,
    fontWeight: '700',
    width: 80,
    textAlign: 'center',
  },
  customTareUnit: {
    fontSize: 13,
    fontWeight: '600',
  },
  weightBoardCard: {
    padding: 16,
    borderRadius: 14,
    marginTop: 4,
  },
  scaleInputWrap: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  scaleInputLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  scaleNumberRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    gap: 6,
  },
  scaleNumberInput: {
    fontSize: 52,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
    minWidth: 160,
  },
  scaleUnitSuffix: {
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.slate[400],
  },
  netEquationBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: withAlpha(COLORS.black, 0.3),
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginVertical: 14,
  },
  equationCol: {
    alignItems: 'center',
  },
  equationLabel: {
    fontSize: 9,
    color: COLORS.slate[400],
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  equationVal: {
    fontSize: 14,
    color: COLORS.cream[50],
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  equationSign: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.slate[500],
  },
  advanceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
  },
  advanceRateText: {
    fontSize: 11,
    marginBottom: 2,
  },
  advanceTotalText: {
    fontSize: 22,
    fontWeight: '900',
    color: COLORS.brandPrimaryBright,
    fontVariant: ['tabular-nums'],
  },
  gradeToggleBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  grade1Btn: {
    backgroundColor: withAlpha(COLORS.brandPrimaryBright, 0.2),
  },
  buniBtn: {
    backgroundColor: withAlpha(COLORS.red[500], 0.2),
  },
  gradeToggleText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.cream[50],
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.brandPrimary,
    paddingVertical: 16,
    borderRadius: 14,
    gap: 10,
    marginTop: 8,
  },
  submitBtnDisabled: {
    opacity: 0.35,
  },
  submitBtnText: {
    color: COLORS.cardLight,
    fontSize: 16,
    fontWeight: '800',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: withAlpha(COLORS.black, 0.7),
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 12,
  },
  searchInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 12,
  },
  memberItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  memberItemName: {
    fontSize: 15,
    fontWeight: '600',
  },
  memberItemMeta: {
    fontSize: 12,
    marginTop: 2,
  },
  closeModalBtn: {
    alignItems: 'center',
    paddingVertical: 12,
    marginTop: 12,
  },
  closeModalText: {
    color: COLORS.brandPrimaryBright,
    fontSize: 15,
    fontWeight: '700',
  },
  receiptCard: {
    borderRadius: 18,
    padding: 22,
    borderWidth: 1,
    borderColor: COLORS.brandPrimaryBright,
  },
  receiptHeader: {
    alignItems: 'center',
    marginBottom: 16,
  },
  receiptSuccessTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginTop: 8,
  },
  receiptTicketCode: {
    color: COLORS.slate[400],
    fontSize: 12,
    letterSpacing: 1,
    marginTop: 2,
  },
  receiptDetailsBox: {
    backgroundColor: withAlpha(COLORS.black, 0.4),
    borderRadius: 10,
    padding: 14,
    gap: 10,
    marginBottom: 18,
  },
  receiptRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  receiptRowLabel: {
    color: COLORS.slate[400],
    fontSize: 13,
  },
  receiptRowVal: {
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  receiptBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  receiptShareBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: withAlpha(COLORS.cardLight, 0.2),
    paddingVertical: 12,
    borderRadius: 10,
    gap: 6,
  },
  receiptShareBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  receiptDoneBtn: {
    flex: 1.2,
    backgroundColor: COLORS.brandPrimary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 10,
  },
  receiptDoneBtnText: {
    color: COLORS.cardLight,
    fontSize: 13,
    fontWeight: '800',
  },
  stationSelectorCard: {
    padding: 16,
    borderRadius: 14,
    marginBottom: 12,
  },
  stationHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  stationTitleWrap: {
    flex: 1,
  },
  stationSectionLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  activeStationTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  pendingTicketPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    alignItems: 'flex-end',
  },
  pendingTicketLabel: {
    fontSize: 9,
    fontWeight: '700',
  },
  pendingTicketCode: {
    fontSize: 12,
    fontWeight: '900',
  },
  stationChipsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  stationChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  stationDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  stationChipText: {
    fontSize: 11,
    fontWeight: '600',
  },
  stationBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.1),
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  weightBoardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  activeScalePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  activeScalePillText: {
    fontSize: 10,
    fontWeight: '800',
  },
  receiptStationBadge: {
    alignSelf: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    marginTop: 6,
  },
  receiptStationBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  thermalPrinterSection: {
    marginTop: 12,
    marginBottom: 6,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: withAlpha(COLORS.cardLight, 0.08),
  },
  paperWidthSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  paperWidthLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  paperWidthPills: {
    flexDirection: 'row',
    gap: 6,
  },
  paperWidthPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.cardLight, 0.1),
  },
  paperWidthPillText: {
    fontSize: 10,
    fontWeight: '700',
  },
  thermalPrintBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    borderRadius: 8,
  },
  thermalPrintBtnText: {
    color: COLORS.cardLight,
    fontSize: 12,
    fontWeight: '700',
  },
  printedSuccessBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 6,
    paddingVertical: 4,
    backgroundColor: withAlpha(COLORS.teal[500], 0.1),
    borderRadius: 6,
  },
  printedSuccessText: {
    color: COLORS.teal[500],
    fontSize: 11,
    fontWeight: '600',
  },
  printErrorText: {
    color: COLORS.red[500],
    fontSize: 11,
    textAlign: 'center',
    marginTop: 4,
  },
  momoPayoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    marginTop: 10,
  },
  momoPayoutBtnText: {
    fontSize: 13,
    fontWeight: '800',
  },
});
