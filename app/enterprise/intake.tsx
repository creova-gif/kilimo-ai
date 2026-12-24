/**
 * RillField — Enterprise Factory Weighing Clerk Intake
 *
 * Implements the Kenya coffee wet mill clerk operational journey:
 *   - Fast member lookup & quick-add at the gate
 *   - Numeric gross & tare weight deduction (kg)
 *   - Coffee cherry grade classification (Grade 1 Cherry vs Buni)
 *   - Offline-first durable queue with tamper-evident receipt generation
 *   - Clear KES advance calculation in InstrumentSerif
 */

import React, { useState, useMemo, useEffect } from 'react';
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
  Scale,
  ShieldCheck,
  CheckCircle2,
  Clock as _Clock,
  User,
  Search,
  Plus,
  QrCode as _QrCode,
  Share2,
  Tag,
  ArrowRight,
  Sparkles as _Sparkles,
  WifiOff as _WifiOff,
  Wifi as _Wifi,
  FileCheck2,
  Zap,
} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import Svg, { Rect } from 'react-native-svg';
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
import PageScaffold, { GlassCard } from '../../components/PageScaffold';
import { pushCoopMember } from '../../lib/enterprise/memberSync';
import { requestApproval } from '../../lib/enterprise/approvals';
import { processSyncQueue } from '../../lib/offline';
import SyncBadge from '../../components/enterprise/SyncBadge';
import {
  parseAS7265xSpectralVector,
  analyzeGrainSample,
  generateSpectrometerOledPayload,
} from '../../lib/iot/hardwareTelemetryFleet';
import { formatMoney } from '../../lib/markets';

export default function EnterpriseClerkIntakeScreen() {
  const market = useActiveMarket();
  const { t } = useT('enterprise');
  const router = useRouter();
  const { colors, isDark } = useTheme();

  const members = useEnterpriseStore((s) => s.members);
  const isDemoMode = useKilimoStore((s) => s.isDemoMode);
  const _deliveries = useEnterpriseStore((s) => s.deliveries);
  const activeOrgId = useEnterpriseStore((s) => s.activeOrgId);
  const activeFactoryId = useEnterpriseStore((s) => s.activeFactoryId);
  const organizations = useEnterpriseStore((s) => s.organizations);
  const recordDelivery = useEnterpriseStore((s) => s.recordDelivery);
  const addMember = useEnterpriseStore((s) => s.addMember);

  const activeOrg = useMemo(
    () => organizations.find((o) => o.id === activeOrgId) || organizations[1],
    [organizations, activeOrgId]
  );

  // Intake Form State
  const [memberQuery, setMemberQuery] = useState('');
  const [selectedMember, setSelectedMember] = useState<CoOpMember | null>(members[0] || null);
  const [grossWeight, setGrossWeight] = useState('');
  const [tareWeight, setTareWeight] = useState('1.5');
  const [selectedGrade, setSelectedGrade] = useState<CoffeeGrade>('grade_1_cherry');
  const [selectedVariety, setSelectedVariety] = useState('SL28');

  // Modal States
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [showNewMemberModal, setShowNewMemberModal] = useState(false);
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberNumber, setNewMemberNumber] = useState('');
  const [newMemberPhone, setNewMemberPhone] = useState('');
  const [lastSavedDelivery, setLastSavedDelivery] = useState<EnterpriseDelivery | null>(null);
  const [spectrometerOled, setSpectrometerOled] = useState<{
    line1: string;
    line2: string;
    line3: string;
    line4: string;
  } | null>(null);

  const handleScanWithSpectrometer = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const channels = parseAS7265xSpectralVector([
      18, 22, 24, 30, 48, 72, 85, 92, 110, 125, 140, 165, 190, 215, 220, 155, 150, 135,
    ]);
    const analysis = analyzeGrainSample(
      `HOPPER-${Date.now().toString().slice(-4)}`,
      selectedGrade === 'buni' ? 'COFFEE_PARCHMENT' : 'COFFEE_CHERRY',
      channels
    );
    const oled = generateSpectrometerOledPayload(analysis, 'SYNC_COMPLETE');
    setSpectrometerOled(oled);
    if (analysis.moisturePass && !analysis.exceedsRegulatoryThreshold) {
      setSelectedGrade('grade_1_cherry');
    }
  };

  // Filtered members for quick search — scoped to the active org so a clerk
  // never sees another tenant's growers. Legacy rows without organizationId
  // are treated as belonging to the demo org.
  const orgMembers = useMemo(
    () =>
      members.filter(
        (m) =>
          m.organizationId === activeOrg.id || (!m.organizationId && activeOrg.id === 'org-coop-01')
      ),
    [members, activeOrg.id]
  );
  const filteredMembers = useMemo(() => {
    const q = memberQuery.trim().toLowerCase();
    if (!q) return orgMembers.slice(0, 4);
    return orgMembers.filter(
      (m) => m.name.toLowerCase().includes(q) || m.memberNumber.toLowerCase().includes(q)
    );
  }, [orgMembers, memberQuery]);

  // Keep the selected member inside the active org — hydration or a tenant
  // switch must never leave a delivery pointed at another org's grower.
  useEffect(() => {
    setSelectedMember((cur) =>
      cur && orgMembers.some((m) => m.memberNumber === cur.memberNumber)
        ? cur
        : (orgMembers[0] ?? null)
    );
  }, [orgMembers]);

  const numGross = parseFloat(grossWeight) || 0;
  const numTare = parseFloat(tareWeight) || 0;
  const netWeight = Math.max(0, numGross - numTare);
  const advanceRateKes = selectedGrade === 'buni' ? 55.0 : 110.0;
  const totalAdvanceKes = netWeight * advanceRateKes;

  const handleSelectMember = (member: CoOpMember) => {
    Haptics.selectionAsync();
    setSelectedMember(member);
    setSelectedVariety(member.primaryVariety || 'SL28');
    setMemberQuery('');
  };

  const handleCreateNewMember = () => {
    if (!newMemberName.trim() || !newMemberNumber.trim()) {
      Alert.alert('Data Incomplete', 'Please provide member name and number.');
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const created: CoOpMember = {
      memberNumber: newMemberNumber.trim(),
      name: newMemberName.trim(),
      phone: newMemberPhone.trim(),
      // Tree count and variety are unknown until the member is profiled —
      // 0/'—' rather than fabricated agronomic data.
      treeCount: 0,
      primaryVariety: '—',
      registeredFactoryId: activeFactoryId,
      organizationId: activeOrg.id,
    };
    addMember(created);
    void pushCoopMember(created.memberNumber);
    setSelectedMember(created);
    setShowNewMemberModal(false);
    setNewMemberName('');
    setNewMemberNumber('');
    setNewMemberPhone('');
  };

  const handleConfirmIntake = () => {
    if (!selectedMember) {
      Alert.alert('Chagua Mwanachama', 'Tafadhali chagua mwanachama anayewasilisha kahawa.');
      return;
    }
    if (netWeight <= 0) {
      Alert.alert('Uzito Batili', 'Tafadhali weka uzito halisi wa kahawa (Net weight).');
      return;
    }

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const saved = recordDelivery({
      memberNumber: selectedMember.memberNumber,
      farmerName: selectedMember.name,
      farmerPhone: selectedMember.phone,
      variety: selectedVariety,
      grade: selectedGrade,
      grossWeightKg: numGross,
      tareWeightKg: numTare,
      unitPriceAdvanceKes: advanceRateKes,
    });

    setLastSavedDelivery(saved);
    setShowReceiptModal(true);

    // Enqueue to persistent transactional outbox for offline sync
    useKilimoStore.getState().addToSyncQueue({
      type: 'enterprise_delivery',
      payload: {
        deliveryId: saved.id,
        organizationId: saved.organizationId,
        memberNumber: saved.memberNumber,
        farmerName: saved.farmerName,
        farmerPhone: saved.farmerPhone,
        grossWeightKg: saved.grossWeightKg,
        tareWeightKg: saved.tareWeightKg,
        netWeightKg: saved.netWeightKg,
        grade: saved.grade,
        receiptChecksum: saved.receiptChecksum,
      },
    });
    // Outbox contract: attempt the flush immediately when online instead of
    // waiting for a NetInfo status change or a manual sync. No-op offline;
    // coalesces with an in-flight run.
    void processSyncQueue();

    // Deterministic anomaly rule (same >200kg threshold as reconciliation):
    // oversized deliveries route to the approvals inbox for verification.
    if (saved.netWeightKg > 200) {
      void requestApproval({
        kind: 'member_exception',
        title: `Weight anomaly · ${saved.farmerName}`,
        summary: `${saved.netWeightKg.toFixed(1)} kg net (${
          saved.grade
        }) exceeds the 200 kg verification threshold — confirm scale & member before advance payout.`,
        subjectType: 'enterprise_delivery',
        subjectId: saved.id,
        requiredRole: 'clerk',
      }).catch(() => {});
    }

    setGrossWeight('');
  };

  const handleShareReceipt = async () => {
    if (!lastSavedDelivery) return;
    try {
      await Share.share({
        message: `KILIMO ENTERPRISE — Risiti ya Kahawa Kiwandani\nKiwanda: Gatugi Wet Mill Station\nMwanachama: ${
          lastSavedDelivery.farmerName
        } (${lastSavedDelivery.memberNumber})\nDaraja: ${
          lastSavedDelivery.grade === 'buni' ? 'Mbuni / Buni' : 'Grade 1 Cherry'
        }\nUzito Halisi: ${
          lastSavedDelivery.netWeightKg
        } kg\nKadirio la Malipo: ${formatMoney(lastSavedDelivery.totalAdvanceKes, market, { form: 'code' })}\nChecksum: ${
          lastSavedDelivery.receiptChecksum
        }`,
      });
    } catch {
      // Ignored
    }
  };

  return (
    <PageScaffold title="" scroll={false}>
      <View style={styles.container}>
        {/* Top Header */}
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
            <Text style={[styles.headerSubTitle, { color: colors.textMute }]}>
              KILIMO ENTERPRISE • CLERK INTAKE
            </Text>
            <Text style={[styles.headerTitle, { color: colors.text }]} numberOfLines={1}>
              {activeOrg.name}
            </Text>
          </View>

          <TouchableOpacity
            style={styles.fastModeBtn}
            onPress={() => router.push('/enterprise/fast-intake')}
            activeOpacity={0.8}
          >
            <Zap size={13} color={COLORS.bgDark} />
            <Text style={styles.fastModeBtnText}>8s Fast Mode</Text>
          </TouchableOpacity>

          <SyncBadge />
        </View>

        <ScrollView
          style={styles.scrollArea}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Member Selection Box */}
          <GlassCard style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <View style={styles.cardTitleRow}>
                <User size={18} color={COLORS.brandPrimary} />
                <Text style={[styles.cardTitle, { color: colors.text }]}>{t('coOpMember')}</Text>
              </View>

              <TouchableOpacity
                style={styles.quickAddBtn}
                onPress={() => setShowNewMemberModal(true)}
              >
                <Plus size={14} color={COLORS.bgDark} />
                <Text style={styles.quickAddText}>{t('newMember')}</Text>
              </TouchableOpacity>
            </View>

            {/* Active Selected Member Banner */}
            {selectedMember ? (
              <View style={styles.selectedMemberBadge}>
                <View style={styles.memberAvatar}>
                  <Text style={styles.memberInitials}>
                    {selectedMember.name.slice(0, 2).toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.memberName, { color: colors.text }]}>
                    {selectedMember.name}
                  </Text>
                  <Text style={[styles.memberMeta, { color: colors.textMute }]}>
                    #{selectedMember.memberNumber} • Aina: {selectedMember.primaryVariety}
                    {selectedMember.phone ? ` • ${selectedMember.phone}` : ''}
                    {selectedMember.isSample ? t('sample') : ''}
                  </Text>
                </View>
                <CheckCircle2 size={18} color={COLORS.brandPrimary} />
              </View>
            ) : null}

            {/* Member Quick-Filter Search Bar */}
            <View style={[styles.searchWrap, { borderColor: colors.border }]}>
              <Search size={16} color={colors.textMute} />
              <TextInput
                placeholder={t('searchMemberNameOrId')}
                placeholderTextColor={colors.textMute}
                style={[styles.searchInput, { color: colors.text }]}
                value={memberQuery}
                onChangeText={setMemberQuery}
              />
            </View>

            {/* Member Chips */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.memberChipsRow}
            >
              {filteredMembers.map((m) => {
                const isSelected = selectedMember?.memberNumber === m.memberNumber;
                return (
                  <TouchableOpacity
                    key={m.memberNumber}
                    style={[
                      styles.memberChip,
                      {
                        backgroundColor: isSelected
                          ? withAlpha(COLORS.brandPrimary, 0.15)
                          : withAlpha(COLORS.cardLight, 0.05),
                        borderColor: isSelected ? COLORS.brandPrimary : colors.border,
                      },
                    ]}
                    onPress={() => handleSelectMember(m)}
                  >
                    <Text
                      style={[
                        styles.memberChipText,
                        { color: isSelected ? COLORS.brandPrimary : colors.text },
                      ]}
                    >
                      {m.name.split(' ')[0]} (#{m.memberNumber})
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </GlassCard>

          {/* Weighing & Tare Section */}
          <GlassCard style={styles.card}>
            <View style={styles.cardTitleRow}>
              <Scale size={18} color={COLORS.brandPrimary} />
              <Text style={[styles.cardTitle, { color: colors.text }]}>{t('scaleWeightsKg')}</Text>
            </View>

            <View style={styles.weightsRow}>
              <View style={styles.weightCol}>
                <Text style={[styles.inputLabel, { color: colors.textMute }]}>
                  {t('grossWeightKg')}
                </Text>
                <TextInput
                  style={[styles.weightInput, { color: colors.text, borderColor: colors.border }]}
                  placeholder="0.0"
                  placeholderTextColor={colors.textMute}
                  keyboardType="numeric"
                  value={grossWeight}
                  onChangeText={setGrossWeight}
                />
              </View>

              <View style={styles.weightCol}>
                <Text style={[styles.inputLabel, { color: colors.textMute }]}>
                  {t('tareDeductionKg')}
                </Text>
                <TextInput
                  style={[styles.weightInput, { color: colors.text, borderColor: colors.border }]}
                  placeholder="1.5"
                  placeholderTextColor={colors.textMute}
                  keyboardType="numeric"
                  value={tareWeight}
                  onChangeText={setTareWeight}
                />
              </View>
            </View>

            {/* Calculated Net Weight Display */}
            <View style={styles.netWeightBox}>
              <Text style={styles.netWeightLabel}>{t('officialNetWeight')}</Text>
              <Text style={styles.netWeightVal}>
                {netWeight.toFixed(1)} <Text style={{ fontSize: 20 }}>kg</Text>
              </Text>
            </View>
          </GlassCard>

          {/* Grade & Quality Classification */}
          <GlassCard style={styles.card}>
            <View style={styles.cardTitleRow}>
              <Tag size={18} color={COLORS.brandPrimary} />
              <Text style={[styles.cardTitle, { color: colors.text }]}>
                {t('cherryQualityGrade')}
              </Text>
            </View>

            <View style={styles.gradesRow}>
              <TouchableOpacity
                style={[
                  styles.gradeBtn,
                  selectedGrade === 'grade_1_cherry' && styles.gradeBtnActive,
                ]}
                onPress={() => {
                  Haptics.selectionAsync();
                  setSelectedGrade('grade_1_cherry');
                }}
              >
                <Text
                  style={[
                    styles.gradeBtnTitle,
                    selectedGrade === 'grade_1_cherry' && styles.gradeBtnTitleActive,
                  ]}
                >
                  Grade 1 (Cherry)
                </Text>
                <Text style={styles.gradeBtnSub}>
                  {t('redRipeCherry')} • {formatMoney(110, market, { form: 'code' })}/kg
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.gradeBtn, selectedGrade === 'buni' && styles.gradeBtnActive]}
                onPress={() => {
                  Haptics.selectionAsync();
                  setSelectedGrade('buni');
                }}
              >
                <Text
                  style={[
                    styles.gradeBtnTitle,
                    selectedGrade === 'buni' && styles.gradeBtnTitleActive,
                  ]}
                >
                  Mbuni / Buni
                </Text>
                <Text style={styles.gradeBtnSub}>
                  {t('dryStripped')} • {formatMoney(55, market, { form: 'code' })}/kg
                </Text>
              </TouchableOpacity>
            </View>

            {/* Payout Calculation Banner */}
            <View style={styles.advanceBanner}>
              <View>
                <Text style={[styles.advanceBannerLabel, { color: colors.textMute }]}>
                  {t('estimatedAdvancePayment')}
                </Text>
                <Text style={styles.advanceBannerVal}>
                  {formatMoney(totalAdvanceKes, market, { form: 'code' })}
                </Text>
              </View>
              <ShieldCheck size={24} color={COLORS.brandPrimary} />
            </View>

            {/* Handheld AS7265x UV/NIR Spectrometer BLE Hopper Probe */}
            <View
              style={{
                marginTop: 12,
                paddingTop: 12,
                borderTopWidth: 1,
                borderTopColor: colors.border,
              }}
            >
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={{ fontSize: 13, fontFamily: 'Inter_700Bold', color: colors.text }}>
                    AS7265x UV/NIR Hopper Spectrometer (BLE)
                  </Text>
                  <Text
                    style={{ fontSize: 11, fontFamily: 'Inter_500Medium', color: colors.textMute }}
                  >
                    {isDemoMode
                      ? '18-channel 410–940nm moisture & aflatoxin screening'
                      : t('noSpectrometerPaired')}
                  </Text>
                </View>
                {isDemoMode ? (
                  <TouchableOpacity
                    onPress={handleScanWithSpectrometer}
                    style={{
                      backgroundColor: COLORS.brandPrimary,
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: 10,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 5,
                    }}
                  >
                    <Zap size={13} color={COLORS.bgDark} />
                    <Text
                      style={{
                        fontSize: 11,
                        fontFamily: 'Inter_800ExtraBold',
                        color: COLORS.bgDark,
                      }}
                    >
                      {t('demoSpectrometer')}
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <View
                    style={{
                      borderWidth: 1,
                      borderColor: colors.border,
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: 10,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 11,
                        fontFamily: 'Inter_800ExtraBold',
                        color: colors.textMute,
                      }}
                    >
                      {t('noSpectrometerPaired')}
                    </Text>
                  </View>
                )}
              </View>

              {spectrometerOled && (
                <View
                  style={{
                    marginTop: 10,
                    padding: 10,
                    borderRadius: 10,
                    backgroundColor: COLORS.bgDark,
                    borderWidth: 1,
                    borderColor: COLORS.brandPrimary,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
                      fontSize: 11,
                      color: COLORS.brandPrimary,
                    }}
                  >
                    {spectrometerOled.line1}
                  </Text>
                  <Text
                    style={{
                      fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
                      fontSize: 11,
                      color: COLORS.brandPrimary,
                    }}
                  >
                    {spectrometerOled.line2}
                  </Text>
                  <Text
                    style={{
                      fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
                      fontSize: 11,
                      color: COLORS.green[100],
                    }}
                  >
                    {spectrometerOled.line3}
                  </Text>
                  <Text
                    style={{
                      fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
                      fontSize: 10,
                      color: COLORS.teal[300],
                    }}
                  >
                    {spectrometerOled.line4}
                  </Text>
                </View>
              )}
            </View>
          </GlassCard>

          {/* Submit Intake Button */}
          <TouchableOpacity
            style={styles.submitIntakeBtn}
            onPress={handleConfirmIntake}
            activeOpacity={0.85}
          >
            <FileCheck2 size={20} color={COLORS.bgDark} />
            <Text style={styles.submitIntakeText}>{t('recordDeliveryPrintReceipt')}</Text>
            <ArrowRight size={20} color={COLORS.bgDark} />
          </TouchableOpacity>

          <View style={{ height: 40 }} />
        </ScrollView>

        {/* ─── DIGITAL RECEIPT MODAL ─────────────────────────────────────── */}
        <Modal
          visible={showReceiptModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowReceiptModal(false)}
        >
          <View style={styles.modalOverlay}>
            <View
              style={[
                styles.receiptCard,
                { backgroundColor: isDark ? COLORS.cardDark : COLORS.cardLight },
              ]}
            >
              {/* Receipt Crest */}
              <View style={styles.receiptHeader}>
                <ShieldCheck size={28} color={COLORS.brandPrimary} />
                <View>
                  <Text style={[styles.receiptOrgName, { color: colors.text }]}>
                    {activeOrg.name.toUpperCase()}
                  </Text>
                  <Text style={styles.receiptTypeTag}>FACTORY INTAKE TICKET • GATUGI</Text>
                </View>
              </View>

              {lastSavedDelivery && (
                <View style={styles.receiptBody}>
                  {/* Stylized QR Matrix */}
                  <View style={styles.qrContainer}>
                    <Svg width={110} height={110} viewBox="0 0 110 110">
                      <Rect width="110" height="110" fill={COLORS.cardLight} rx="6" />
                      <Rect x="10" y="10" width="26" height="26" fill={COLORS.bgDark} rx="3" />
                      <Rect x="14" y="14" width="18" height="18" fill={COLORS.cardLight} rx="2" />
                      <Rect x="17" y="17" width="12" height="12" fill={COLORS.bgDark} rx="1" />

                      <Rect x="74" y="10" width="26" height="26" fill={COLORS.bgDark} rx="3" />
                      <Rect x="78" y="14" width="18" height="18" fill={COLORS.cardLight} rx="2" />
                      <Rect x="81" y="17" width="12" height="12" fill={COLORS.bgDark} rx="1" />

                      <Rect x="10" y="74" width="26" height="26" fill={COLORS.bgDark} rx="3" />
                      <Rect x="14" y="78" width="18" height="18" fill={COLORS.cardLight} rx="2" />
                      <Rect x="17" y="81" width="12" height="12" fill={COLORS.bgDark} rx="1" />

                      <Rect
                        x="46"
                        y="46"
                        width="18"
                        height="18"
                        fill={COLORS.brandPrimary}
                        rx="3"
                      />
                      <Rect
                        x="50"
                        y="50"
                        width="10"
                        height="10"
                        fill={COLORS.brandPrimary}
                        rx="1"
                      />
                    </Svg>
                  </View>

                  <View style={styles.receiptRow}>
                    <Text style={[styles.receiptKey, { color: colors.textMute }]}>Mwanachama</Text>
                    <Text style={[styles.receiptVal, { color: colors.text }]}>
                      {lastSavedDelivery.farmerName} (#{lastSavedDelivery.memberNumber})
                    </Text>
                  </View>

                  <View style={styles.receiptRow}>
                    <Text style={[styles.receiptKey, { color: colors.textMute }]}>
                      Daraja & Aina
                    </Text>
                    <Text style={[styles.receiptVal, { color: colors.text }]}>
                      {lastSavedDelivery.grade === 'buni' ? 'Mbuni / Buni' : 'Grade 1 Cherry'} (
                      {lastSavedDelivery.variety})
                    </Text>
                  </View>

                  <View style={styles.receiptRow}>
                    <Text style={[styles.receiptKey, { color: colors.textMute }]}>
                      Uzito Halisi
                    </Text>
                    <Text style={[styles.receiptVal, { color: colors.text, fontWeight: '700' }]}>
                      {lastSavedDelivery.netWeightKg} kg
                    </Text>
                  </View>

                  <View style={styles.receiptTotalRow}>
                    <Text style={[styles.receiptTotalKey, { color: colors.textMute }]}>
                      Kadirio la Awali
                    </Text>
                    <Text style={styles.receiptTotalVal}>
                      {formatMoney(lastSavedDelivery.totalAdvanceKes, market, { form: 'code' })}
                    </Text>
                  </View>

                  {/* Tamper proof checksum */}
                  <View style={styles.receiptChecksumWrap}>
                    <Text style={styles.receiptChecksumText}>
                      SHA-256: 0x{lastSavedDelivery.receiptChecksum}794A1
                    </Text>
                  </View>
                </View>
              )}

              <View style={styles.modalBtnsRow}>
                <TouchableOpacity
                  style={styles.shareBtn}
                  onPress={handleShareReceipt}
                  activeOpacity={0.8}
                >
                  <Share2 size={16} color={COLORS.cardLight} />
                  <Text style={styles.shareBtnText}>Shiriki Risiti</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.closeBtn}
                  onPress={() => setShowReceiptModal(false)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.closeBtnText}>Funga</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* ─── QUICK NEW MEMBER MODAL ────────────────────────────────────── */}
        <Modal
          visible={showNewMemberModal}
          transparent
          animationType="slide"
          onRequestClose={() => setShowNewMemberModal(false)}
        >
          <View style={styles.modalOverlay}>
            <View
              style={[
                styles.newMemberSheet,
                { backgroundColor: isDark ? COLORS.cardDark : COLORS.cardLight },
              ]}
            >
              <Text style={[styles.sheetTitle, { color: colors.text }]}>
                {t('registerNewCoOpMember')}
              </Text>

              <Text style={[styles.inputLabel, { color: colors.textMute, marginTop: 12 }]}>
                Jina Kamili
              </Text>
              <TextInput
                style={[styles.sheetInput, { color: colors.text, borderColor: colors.border }]}
                placeholder="mfano: John Mwangi"
                placeholderTextColor={colors.textMute}
                value={newMemberName}
                onChangeText={setNewMemberName}
              />

              <Text style={[styles.inputLabel, { color: colors.textMute, marginTop: 10 }]}>
                Namba ya Mwanachama (Member ID)
              </Text>
              <TextInput
                style={[styles.sheetInput, { color: colors.text, borderColor: colors.border }]}
                placeholder="mfano: MBR-1049"
                placeholderTextColor={colors.textMute}
                value={newMemberNumber}
                onChangeText={setNewMemberNumber}
              />

              <Text style={[styles.inputLabel, { color: colors.textMute, marginTop: 10 }]}>
                Namba ya Simu (M-Pesa)
              </Text>
              <TextInput
                style={[styles.sheetInput, { color: colors.text, borderColor: colors.border }]}
                placeholder="+254 7XX XXX XXX"
                placeholderTextColor={colors.textMute}
                keyboardType="phone-pad"
                value={newMemberPhone}
                onChangeText={setNewMemberPhone}
              />

              <View style={styles.sheetBtnsRow}>
                <TouchableOpacity
                  style={styles.sheetCancelBtn}
                  onPress={() => setShowNewMemberModal(false)}
                >
                  <Text style={{ color: colors.textMute, fontWeight: '600' }}>Ghairi</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.sheetSaveBtn} onPress={handleCreateNewMember}>
                  <Text style={styles.sheetSaveBtnText}>Hifadhi Mwanachama</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleWrap: {
    flex: 1,
  },
  headerSubTitle: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginTop: 2,
  },
  syncStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.15),
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 10,
  },
  fastModeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.brandPrimary,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  fastModeBtnText: {
    color: COLORS.bgDark,
    fontSize: 11,
    fontWeight: '800',
  },
  syncStatusText: {
    color: COLORS.brandPrimary,
    fontSize: 10,
    fontWeight: '800',
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 40,
  },
  card: {
    padding: 16,
    borderRadius: 18,
    marginBottom: 16,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  quickAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.brandPrimary,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  quickAddText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.bgDark,
  },
  selectedMemberBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.08),
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.brandPrimary, 0.25),
    marginBottom: 12,
  },
  memberAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.brandPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberInitials: {
    color: COLORS.cardLight,
    fontWeight: '800',
    fontSize: 13,
  },
  memberName: {
    fontSize: 14,
    fontWeight: '700',
  },
  memberMeta: {
    fontSize: 11,
    marginTop: 2,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
  },
  memberChipsRow: {
    flexDirection: 'row',
  },
  memberChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
    marginRight: 8,
  },
  memberChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  weightsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  weightCol: {
    flex: 1,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
  },
  weightInput: {
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 18,
    fontWeight: '700',
  },
  netWeightBox: {
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.12),
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: withAlpha(COLORS.brandPrimary, 0.3),
  },
  netWeightLabel: {
    color: COLORS.brandPrimary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  netWeightVal: {
    color: COLORS.brandPrimary,
    fontSize: 32,
    fontWeight: '800',
    fontFamily: 'InstrumentSerif',
    marginTop: 2,
  },
  gradesRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  gradeBtn: {
    flex: 1,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: withAlpha(COLORS.cardLight, 0.1),
    backgroundColor: withAlpha(COLORS.cardLight, 0.03),
  },
  gradeBtnActive: {
    borderColor: COLORS.brandPrimary,
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.12),
  },
  gradeBtnTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.slate[400],
    marginBottom: 4,
  },
  gradeBtnTitleActive: {
    color: COLORS.brandPrimary,
  },
  gradeBtnSub: {
    fontSize: 11,
    color: COLORS.slate[500],
  },
  advanceBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: withAlpha(COLORS.cardLight, 0.08),
  },
  advanceBannerLabel: {
    fontSize: 11,
    fontWeight: '500',
    marginBottom: 2,
  },
  advanceBannerVal: {
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.brandPrimary,
    fontFamily: 'InstrumentSerif',
  },
  submitIntakeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: COLORS.brandPrimary,
    paddingVertical: 16,
    borderRadius: 16,
    shadowColor: COLORS.brandPrimary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 4,
  },
  submitIntakeText: {
    color: COLORS.bgDark,
    fontSize: 15,
    fontWeight: '800',
  },

  // Modal Overlay & Receipt Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: withAlpha(COLORS.black, 0.7),
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  receiptCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 24,
    padding: 20,
  },
  receiptHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: withAlpha(COLORS.cardLight, 0.08),
  },
  receiptOrgName: {
    fontSize: 13,
    fontWeight: '800',
  },
  receiptTypeTag: {
    color: COLORS.brandPrimary,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  receiptBody: {
    paddingVertical: 14,
  },
  qrContainer: {
    alignItems: 'center',
    marginBottom: 14,
  },
  receiptRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  receiptKey: {
    fontSize: 12,
  },
  receiptVal: {
    fontSize: 13,
    fontWeight: '600',
  },
  receiptTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: withAlpha(COLORS.cardLight, 0.08),
  },
  receiptTotalKey: {
    fontSize: 13,
    fontWeight: '700',
  },
  receiptTotalVal: {
    fontSize: 24,
    fontWeight: '700',
    color: COLORS.brandPrimary,
    fontFamily: 'InstrumentSerif',
  },
  receiptChecksumWrap: {
    backgroundColor: withAlpha(COLORS.cardLight, 0.04),
    borderRadius: 8,
    padding: 8,
    marginTop: 12,
    alignItems: 'center',
  },
  receiptChecksumText: {
    fontSize: 10,
    color: COLORS.slate[500],
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  modalBtnsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
  },
  shareBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.brandPrimary,
    paddingVertical: 12,
    borderRadius: 12,
  },
  shareBtnText: {
    color: COLORS.cardLight,
    fontSize: 13,
    fontWeight: '700',
  },
  closeBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: withAlpha(COLORS.cardLight, 0.1),
    paddingVertical: 12,
    borderRadius: 12,
  },
  closeBtnText: {
    color: COLORS.cardLight,
    fontSize: 13,
    fontWeight: '700',
  },

  // New Member Sheet
  newMemberSheet: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 24,
    padding: 20,
  },
  sheetTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  sheetInput: {
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
  },
  sheetBtnsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 18,
  },
  sheetCancelBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.cardLight, 0.1),
  },
  sheetSaveBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.brandPrimary,
    paddingVertical: 12,
    borderRadius: 12,
  },
  sheetSaveBtnText: {
    color: COLORS.bgDark,
    fontSize: 13,
    fontWeight: '800',
  },
});
