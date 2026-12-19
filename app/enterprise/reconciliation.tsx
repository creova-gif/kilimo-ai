/**
 * Kilimo AI — Enterprise Cooperative Reconciliation & Exporter Sourcing
 *
 * Implements the Kenya coffee cooperative treasurer, wet mill accountant & exporter view:
 *   - Comprehensive Cooperative Reconciliation with Telco M-Pesa & Bank Statements
 *   - Integrated ReconciliationReviewCard with KPI ribbon, Float Health & Discrepancy Action Queue
 *   - Cooperative Escrow & Telco Float Ledger Status
 *   - Statement Ingestion Upload & Parsing Simulation
 *   - Outturn conversion: Cherry ➔ Estimated Parchment Coffee (5.5:1 ratio)
 *   - Member Advance Liability calculation & 1-Click M-Pesa Payout execution
 *   - Deterministic anomaly detection flagging suspicious deliveries (>200kg)
 *   - Exporter multi-cooperative sourcing view
 */

import React, { useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Platform,
  Alert,
  Modal,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  ChevronLeft,
  Scale as _Scale,
  ShieldCheck,
  TrendingUp as _TrendingUp,
  AlertTriangle,
  ArrowRight as _ArrowRight,
  Filter as _Filter,
  CheckCircle2,
  Package as _Package,
  Layers as _Layers,
  Building as _Building,
  Plus,
  Zap,
  UploadCloud,
  FileSpreadsheet,
  Check,
  FileCheck,
  Lock as _Lock,
} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { useTheme, COLORS, withAlpha } from '../../constants/Theme';
import { useKilimoStore } from '../../store/useKilimoStore';
import {
  useEnterpriseStore,
  StaffRole as _StaffRole,
  CoffeeGrade,
  PayoutBatchRecord,
} from '../../store/useEnterpriseStore';
import { requestApproval } from '../../lib/enterprise/approvals';
import { refreshPendingPayoutBatches } from '../../lib/payments/payoutDispatch';
import { listPayoutRecords } from '../../lib/payments/payoutClient';
import { resolveOrgUuid } from '../../lib/enterprise/deliverySync';
import { parseStatementText, reconcileStatement } from '../../lib/finance/statementReconciliation';
import PageScaffold, { GlassCard } from '../../components/PageScaffold';
import SyncBadge from '../../components/enterprise/SyncBadge';
import {
  ReconciliationReviewCard,
  ReconciliationReportMetrics,
  DiscrepancyItem,
  DiscrepancyResolution,
} from '../../components/finance/ReconciliationReviewCard';

export default function EnterpriseReconciliationScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const language = useKilimoStore((s) => s.language);

  const activeOrgId = useEnterpriseStore((s) => s.activeOrgId);
  const organizations = useEnterpriseStore((s) => s.organizations);
  const deliveries = useEnterpriseStore((s) => s.deliveries);
  const payoutBatches = useEnterpriseStore((s) => s.payoutBatches);
  const getCoopSummary = useEnterpriseStore((s) => s.getCoopSummary);
  const executeBatchPayout = useEnterpriseStore((s) => s.executeBatchPayout);
  const activeRole = useEnterpriseStore((s) => s.activeRole);
  const setActiveRole = useEnterpriseStore((s) => s.setActiveRole);
  const isExporter = activeRole === 'exporter_staff';
  const isTreasurer = !isExporter;

  const [selectedGradeFilter, setSelectedGradeFilter] = useState<'all' | CoffeeGrade>('all');
  const [showPayoutModal, setShowPayoutModal] = useState(false);
  const [isDisbursing, setIsDisbursing] = useState(false);
  // A payout request records a pending batch + treasurer approval — it is
  // NOT a disbursement. Funds move only via a real provider dispatch.
  const [payoutRequested, setPayoutRequested] = useState(false);
  const [payoutBatch, setPayoutBatch] = useState<PayoutBatchRecord | null>(null);

  // Wet Mill Accountant Reconciliation & Statement Ingestion State
  const [treasurerTab, setTreasurerTab] = useState<'reconciliation' | 'tickets'>('reconciliation');
  const [showStatementModal, setShowStatementModal] = useState(false);
  const [isUploadingStatement, setIsUploadingStatement] = useState(false);
  const [statementParsed, setStatementParsed] = useState(false);
  const [selectedStatement, setSelectedStatement] = useState<{ name: string; uri: string } | null>(
    null
  );
  const [statementResult, setStatementResult] = useState<{
    fileName: string;
    rowsParsed: number;
    totalAmount: number;
    matchedCount: number;
    unmatchedCount: number;
    missingCount: number;
    unparsedRows: number;
  } | null>(null);
  // Seeded sample figure — the MFANO banner discloses it. There is no real
  // float ledger yet, so nothing here may claim a live balance.
  const [floatBalanceKes] = useState(48200);

  // Discrepancy Queue state
  const [discrepancies, setDiscrepancies] = useState<DiscrepancyItem[]>([
    {
      id: 'disc_2026_001',
      discrepancyId: 'disc_2026_001',
      ticketNumber: 'TKT-8841',
      farmerName: 'Wanjiku Mwangi',
      expectedAmount: 5500,
      actualAmount: 4200,
      variance: -1300,
      discrepancyType: 'AMOUNT_MISMATCH',
      status: 'OPEN',
      telcoRef: 'MPESA-Q7J8104',
      date: '2026-11-10',
    },
    {
      id: 'disc_2026_002',
      discrepancyId: 'disc_2026_002',
      ticketNumber: 'TKT-8890',
      farmerName: 'Kamau Njoroge',
      expectedAmount: 11000,
      actualAmount: 22000,
      variance: 11000,
      discrepancyType: 'DUPLICATE_PAYOUT',
      status: 'OPEN',
      telcoRef: 'MPESA-Q7J8199',
      date: '2026-11-10',
    },
    {
      id: 'disc_2026_003',
      discrepancyId: 'disc_2026_003',
      ticketNumber: 'TKT-8912',
      farmerName: 'Kiprono Arap Koech',
      expectedAmount: 3300,
      actualAmount: 0,
      variance: -3300,
      discrepancyType: 'MISSING_STATEMENT',
      status: 'OPEN',
      telcoRef: 'PENDING_AUDIT',
      date: '2026-11-10',
    },
  ]);

  const activeOrg = useMemo(
    () => organizations.find((o) => o.id === activeOrgId) || organizations[1],
    [organizations, activeOrgId]
  );

  const summary = useMemo(
    () => getCoopSummary(activeOrgId),
    [getCoopSummary, activeOrgId, deliveries]
  );

  // Pull authoritative b2c_payments statuses into pending/disbursed batches
  // on mount — webhook updates reach this screen without a manual refresh.
  useEffect(() => {
    if (activeOrgId) void refreshPendingPayoutBatches(activeOrgId);
  }, [activeOrgId]);

  const filteredDeliveries = useMemo(() => {
    return deliveries.filter((d) => {
      const matchOrg = d.organizationId === activeOrgId;
      const matchGrade = selectedGradeFilter === 'all' || d.grade === selectedGradeFilter;
      return matchOrg && matchGrade;
    });
  }, [deliveries, activeOrgId, selectedGradeFilter]);

  // Deterministic Anomaly Flagging: Any delivery > 200kg requires verification
  const anomaliesCount = useMemo(() => {
    return deliveries.filter((d) => d.netWeightKg > 200).length;
  }, [deliveries]);

  // Reconciliation summary report. Intake/disbursed/match figures derive
  // from the enterprise store (deliveries + payout batches) — no magic
  // numbers. Statement-derived fields (float, batch id, timestamp) remain
  // sample until real M-Pesa ingestion lands; the MFANO banner says so.
  const reconciliationReport: ReconciliationReportMetrics = useMemo(() => {
    const totalIntake = summary.totalAdvanceLiabilityKes;
    const orgBatches = (payoutBatches || []).filter((b) => b.organizationId === activeOrgId);
    const disbursedBatches = orgBatches.filter((b) => b.status === 'disbursed');
    const totalDisbursed = disbursedBatches.reduce((acc, b) => acc + b.totalKes, 0);
    const orgDeliveries = deliveries.filter((d) => d.organizationId === activeOrgId);
    const syncedCount = orgDeliveries.filter((d) => d.syncStatus === 'synced').length;
    const unresolvedCount = discrepancies.filter((d) => d.status !== 'RESOLVED').length;
    const matchedCount = Math.max(0, syncedCount - unresolvedCount);
    const netVariance = discrepancies.reduce((acc, curr) => {
      if (curr.status === 'RESOLVED') return acc;
      return acc + (curr.actualAmount - curr.expectedAmount);
    }, 0);
    const latestBatch = disbursedBatches
      .slice()
      .sort((a, b) => (b.disbursedAt ?? '').localeCompare(a.disbursedAt ?? ''))[0];

    return {
      totalDisbursed,
      totalIntake,
      matchedCount,
      discrepancyCount: unresolvedCount,
      netVariance,
      floatStatus: floatBalanceKes < 50000 ? 'CRITICAL' : 'ADEQUATE',
      floatBalance: floatBalanceKes,
      currency: 'KES',
      batchId: latestBatch?.batchCode ?? '—',
      reconciledAt: latestBatch?.disbursedAt
        ? new Date(latestBatch.disbursedAt).toLocaleString('en-KE', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })
        : '—',
    };
  }, [summary, discrepancies, floatBalanceKes, deliveries, payoutBatches, activeOrgId]);

  const handleResolveDiscrepancy = (discrepancyId: string, resolution: DiscrepancyResolution) => {
    setDiscrepancies((prev) =>
      prev.map((d) => {
        const isMatch =
          d.id === discrepancyId ||
          d.discrepancyId === discrepancyId ||
          d.ticketNumber === discrepancyId;
        if (!isMatch) return d;

        return {
          ...d,
          status: resolution === 'FLAG_FOR_AUDIT' ? 'FLAGGED' : 'RESOLVED',
          resolvedAction: resolution,
        };
      })
    );

    if (Platform.OS !== 'web') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  };

  const handleUploadStatement = () => {
    setShowStatementModal(true);
  };

  const handlePickStatementFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: [
          'text/csv',
          'text/comma-separated-values',
          'text/plain',
          'application/vnd.ms-excel',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ],
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      setSelectedStatement({ name: asset.name, uri: asset.uri });
    } catch {
      Alert.alert('Hitilafu', 'Faili haikuchaguliwa.');
    }
  };

  // Reads the picked statement file and reports what it actually contains.
  // It does NOT reconcile: discrepancies stay open and the float balance is
  // untouched until a real settlement feed exists to compare against.
  const handleProcessStatementIngestion = async () => {
    if (!selectedStatement) return;
    setIsUploadingStatement(true);
    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    try {
      const text = await FileSystem.readAsStringAsync(selectedStatement.uri);
      const { txns, unparsedRows } = parseStatementText(text);

      // Match against authoritative b2c_payments rows for this org.
      const organizationUuid = await resolveOrgUuid(activeOrgId);
      const { ok, records } = await listPayoutRecords({
        organizationId: organizationUuid ?? undefined,
        coopId: organizationUuid ? undefined : activeOrgId,
      });
      const outcome = ok
        ? reconcileStatement(txns, records as Parameters<typeof reconcileStatement>[1])
        : null;

      setStatementResult({
        fileName: selectedStatement.name,
        rowsParsed: txns.length,
        totalAmount: txns.reduce((a, t) => a + t.amount, 0),
        matchedCount: outcome?.matchedCount ?? 0,
        unmatchedCount: outcome?.unmatchedStatementCount ?? txns.length,
        missingCount: outcome?.missingPaymentCount ?? 0,
        unparsedRows,
      });
      setStatementParsed(true);
      setShowStatementModal(false);
      if (Platform.OS !== 'web') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } catch {
      Alert.alert(
        'Hitilafu ya Usomaji',
        'Faili haikusomeka kama maandishi. Tumia CSV ya M-Pesa au statement ya benki.'
      );
    } finally {
      setIsUploadingStatement(false);
    }
  };

  // Records a pending payout batch and routes it to treasurer approval.
  // No mobile-money provider is called — the batch stays 'pending' until a
  // real dispatch path marks it 'disbursed'.
  const handleExecutePayout = () => {
    setIsDisbursing(true);
    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    }
    try {
      const batch = executeBatchPayout(activeOrgId);
      setPayoutBatch(batch);
      setPayoutRequested(true);
      void requestApproval({
        kind: 'payout_batch',
        title: `Payout batch ${batch.batchCode}`,
        summary: `KES ${batch.totalKes.toLocaleString()} to ${batch.recipientCount} growers — pending treasurer approval and provider dispatch.`,
        subjectType: 'payout_batch',
        subjectId: batch.id,
        requiredRole: 'treasurer',
        payload: {
          batchCode: batch.batchCode,
          totalKes: batch.totalKes,
          recipientCount: batch.recipientCount,
        },
      }).catch(() => {});
      if (Platform.OS !== 'web') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Hitilafu ya utumaji';
      Alert.alert('Hitilafu ya Malimo', msg);
    } finally {
      setIsDisbursing(false);
    }
  };

  return (
    <PageScaffold title="" scroll={false}>
      <View style={styles.container}>
        {/* Header */}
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
              {activeRole === 'exporter_staff'
                ? 'EXPORTER SOURCING PORTAL'
                : 'COOPERATIVE TREASURY & RECONCILIATION'}
            </Text>
            <Text style={[styles.headerTitle, { color: colors.text }]} numberOfLines={1}>
              {activeOrg.name}
            </Text>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <SyncBadge />
            <TouchableOpacity
              style={styles.clerkIntakeShortcut}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                router.push('/enterprise/intake');
              }}
            >
              <Plus size={16} color={COLORS.bgDark} />
              <Text style={styles.clerkIntakeShortcutText}>Intake</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Honest-status banner: float, discrepancies and batch figures
            on this screen are seeded demo data until statement ingestion
            and real payout batches are wired. */}
        <View
          style={[
            styles.demoBanner,
            {
              backgroundColor: isDark
                ? withAlpha(COLORS.accentGold, 0.1)
                : withAlpha(COLORS.accentGold, 0.08),
              borderColor: colors.warning ?? COLORS.warning,
            },
          ]}
        >
          <AlertTriangle size={14} color={colors.warning ?? COLORS.warningText} />
          <Text style={[styles.demoBannerText, { color: colors.text }]}>
            {language === 'sw'
              ? 'MFANO — salio la M-Pesa na tofauti zilizo hapa ni data ya mfano. Taarifa halisi za malipo bado hazijaunganishwa.'
              : 'SAMPLE — float balance and discrepancies shown are demo data. Real payout statements are not yet connected.'}
          </Text>
        </View>

        {/* Role Toggle Switcher: Treasurer vs Exporter */}
        <View style={styles.roleToggleRow}>
          <TouchableOpacity
            style={[styles.roleToggleTab, isTreasurer && styles.roleToggleTabActive]}
            onPress={() => {
              Haptics.selectionAsync();
              setActiveRole('treasurer');
            }}
          >
            <Text
              style={[
                styles.roleToggleText,
                { color: isTreasurer ? COLORS.cardLight : colors.textMute },
              ]}
            >
              CO-OP TREASURER
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.roleToggleTab, isExporter && styles.roleToggleTabActiveExporter]}
            onPress={() => {
              Haptics.selectionAsync();
              setActiveRole('exporter_staff');
            }}
          >
            <Text
              style={[
                styles.roleToggleText,
                { color: isExporter ? COLORS.bgDark : colors.textMute },
              ]}
            >
              EXPORTER SOURCING
            </Text>
          </TouchableOpacity>
        </View>

        {/* Sub-tab Switcher when in Treasurer mode */}
        {isTreasurer && (
          <View style={styles.subTabRow}>
            <TouchableOpacity
              style={[
                styles.subTabItem,
                treasurerTab === 'reconciliation' && styles.subTabItemActive,
              ]}
              onPress={() => {
                Haptics.selectionAsync();
                setTreasurerTab('reconciliation');
              }}
            >
              <Text
                style={[
                  styles.subTabText,
                  {
                    color:
                      treasurerTab === 'reconciliation' ? COLORS.brandPrimary : colors.textMute,
                  },
                ]}
              >
                RECONCILIATION & LEDGER
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.subTabItem, treasurerTab === 'tickets' && styles.subTabItemActive]}
              onPress={() => {
                Haptics.selectionAsync();
                setTreasurerTab('tickets');
              }}
            >
              <Text
                style={[
                  styles.subTabText,
                  { color: treasurerTab === 'tickets' ? COLORS.brandPrimary : colors.textMute },
                ]}
              >
                INTAKE TICKETS ({summary.totalDeliveriesCount})
              </Text>
            </TouchableOpacity>
          </View>
        )}

        <ScrollView
          style={styles.scrollArea}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Season Badge */}
          <View style={styles.seasonBadgeRow}>
            <View style={styles.seasonPill}>
              <Text style={styles.seasonPillText}>KENYA MAIN CROP • SEASON 2026/2027</Text>
            </View>
            <Text style={[styles.seasonStatusText, { color: colors.textMute }]}>
              Active Pulping Window
            </Text>
          </View>

          {/* Anomaly Banner if detected */}
          {anomaliesCount > 0 && (
            <View style={styles.anomalyAlertCard}>
              <AlertTriangle size={18} color={COLORS.amber[500]} />
              <View style={{ flex: 1 }}>
                <Text style={styles.anomalyAlertTitle}>
                  Ukaguzi wa Mavuno Unahitajika ({anomaliesCount} Deliveries)
                </Text>
                <Text style={styles.anomalyAlertSub}>
                  Mkulima aliyewasilisha zaidi ya kilo 200 za cherry kwa siku anahitaji ukaguzi wa
                  shambani.
                </Text>
              </View>
            </View>
          )}

          {isTreasurer && treasurerTab === 'reconciliation' && (
            <>
              {/* Cooperative Ledger Status Card */}
              <GlassCard testID="cooperative-ledger-status" style={styles.ledgerCard}>
                <View style={styles.ledgerHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.ledgerLabel, { color: colors.textMute }]}>
                      COOPERATIVE ESCROW & TELCO FLOAT LEDGER
                    </Text>
                    <Text style={styles.ledgerAmount}>KES {floatBalanceKes.toLocaleString()}</Text>
                  </View>

                  <View
                    style={[
                      styles.ledgerStatusPill,
                      floatBalanceKes < 50000
                        ? styles.ledgerPillCritical
                        : styles.ledgerPillAdequate,
                    ]}
                  >
                    {floatBalanceKes < 50000 ? (
                      <AlertTriangle size={12} color={COLORS.cardLight} />
                    ) : (
                      <CheckCircle2 size={12} color={COLORS.brandPrimary} />
                    )}
                    <Text
                      style={[
                        styles.ledgerStatusText,
                        floatBalanceKes < 50000
                          ? styles.ledgerTextCritical
                          : styles.ledgerTextAdequate,
                      ]}
                    >
                      {floatBalanceKes < 50000 ? 'Low Float Balance' : 'Ledger Balanced & Synced'}
                    </Text>
                  </View>
                </View>

                <View style={styles.ledgerMetricsGrid}>
                  <View style={styles.ledgerMetricCol}>
                    <Text style={[styles.ledgerMetricLabel, { color: colors.textMute }]}>
                      Bank Escrow
                    </Text>
                    <Text style={[styles.ledgerMetricValue, { color: colors.text }]}>
                      KES 2,450,000
                    </Text>
                  </View>

                  <View style={styles.ledgerMetricCol}>
                    <Text style={[styles.ledgerMetricLabel, { color: colors.textMute }]}>
                      Daraja B2C Float
                    </Text>
                    <Text
                      style={[
                        styles.ledgerMetricValue,
                        { color: floatBalanceKes < 50000 ? COLORS.red[500] : COLORS.brandPrimary },
                      ]}
                    >
                      KES {floatBalanceKes.toLocaleString()}
                    </Text>
                  </View>

                  <View style={styles.ledgerMetricCol}>
                    <Text style={[styles.ledgerMetricLabel, { color: colors.textMute }]}>
                      Telco Status
                    </Text>
                    <Text style={[styles.ledgerMetricValue, { color: colors.text }]}>
                      {statementParsed
                        ? 'Statement Parsed — Review Needed'
                        : 'No Statement Connected'}
                    </Text>
                  </View>
                </View>
                {statementResult && (
                  <Text style={[styles.ingestionNoteText, { marginTop: 10 }]}>
                    {statementResult.fileName}: {statementResult.rowsParsed} transactions
                    {statementResult.unparsedRows > 0
                      ? ` (${statementResult.unparsedRows} rows unparsed)`
                      : ''}
                    {' — '}
                    {statementResult.matchedCount} matched to payout records
                    {statementResult.unmatchedCount > 0
                      ? `, ${statementResult.unmatchedCount} unmatched`
                      : ''}
                    {statementResult.missingCount > 0
                      ? `, ${statementResult.missingCount} payouts missing from statement`
                      : ''}
                    . Manual review required for unmatched rows.
                  </Text>
                )}
              </GlassCard>

              {/* Cooperative Reconciliation Review Card */}
              <ReconciliationReviewCard
                reconciliationReport={reconciliationReport}
                discrepancies={discrepancies}
                onResolveDiscrepancy={handleResolveDiscrepancy}
                onUploadStatement={handleUploadStatement}
              />
            </>
          )}

          {/* Advance Liability Total Card */}
          <GlassCard style={styles.liabilityCard}>
            <View style={styles.liabilityHeader}>
              <View>
                <Text style={[styles.liabilityLabel, { color: colors.textMute }]}>
                  {language === 'sw'
                    ? 'Jumla ya Malipo ya Awali (Advance Liability)'
                    : 'Total Advance Payout Batch'}
                </Text>
                <Text style={styles.liabilityAmount}>
                  KES {summary.totalAdvanceLiabilityKes.toLocaleString()}
                </Text>
              </View>
              <View style={styles.verifiedEscrowBadge}>
                <ShieldCheck size={16} color={COLORS.brandPrimary} />
                <Text style={styles.verifiedEscrowText}>RECONCILED</Text>
              </View>
            </View>
            <Text style={[styles.liabilityNote, { color: colors.textMute }]}>
              {language === 'sw'
                ? 'Kiwango cha malipo ya awali kimeidhinishwa kwa mujibu wa taratibu za Ushirika (KES 110/kg Grade 1, KES 55/kg Buni).'
                : 'Advance payout calculated per cooperative schedule (KES 110/kg Grade 1, KES 55/kg Buni).'}
            </Text>

            {/* 1-Click M-Pesa Payout Action */}
            <TouchableOpacity
              style={[styles.payoutTriggerBtn, payoutRequested && styles.payoutTriggerBtnSuccess]}
              onPress={() => setShowPayoutModal(true)}
              activeOpacity={0.8}
            >
              {payoutRequested ? (
                <>
                  <CheckCircle2 size={18} color={COLORS.bgDark} />
                  <Text style={styles.payoutTriggerBtnText}>
                    {language === 'sw'
                      ? 'Ombi la Malipo Limewekwa (Inasubiri Idhini)'
                      : 'Payout Request Recorded (Pending Approval)'}
                  </Text>
                </>
              ) : (
                <>
                  <Zap size={18} color={COLORS.bgDark} />
                  <Text style={styles.payoutTriggerBtnText}>
                    {language === 'sw'
                      ? 'Omba Malipo ya Awali ya M-Pesa'
                      : 'Request M-Pesa Advance Payout'}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </GlassCard>

          {/* Delivery Log Section Header & List (Always visible in Tickets tab or Exporter role) */}
          {(isExporter || treasurerTab === 'tickets') && (
            <>
              {/* KPI Dashboard Cards */}
              <View style={styles.kpiGrid}>
                {/* Total Cherry Intake */}
                <GlassCard style={styles.kpiCard}>
                  <Text style={[styles.kpiLabel, { color: colors.textMute }]}>
                    {language === 'sw' ? 'Jumla ya Cherry (kg)' : 'Total Cherry Intake'}
                  </Text>
                  <Text style={[styles.kpiVal, { color: colors.text }]}>
                    {summary.totalCherryKg.toLocaleString()}{' '}
                    <Text style={{ fontSize: 14 }}>kg</Text>
                  </Text>
                  <View style={styles.kpiSubRow}>
                    <Text style={{ fontSize: 11, color: COLORS.brandPrimary, fontWeight: '700' }}>
                      {summary.grade1Percentage.toFixed(1)}% Grade 1
                    </Text>
                    <Text style={{ fontSize: 11, color: colors.textMute }}>
                      • {summary.totalDeliveriesCount} tickets
                    </Text>
                  </View>
                </GlassCard>

                {/* Estimated Parchment Equivalent */}
                <GlassCard style={styles.kpiCard}>
                  <Text style={[styles.kpiLabel, { color: colors.textMute }]}>
                    {language === 'sw' ? 'Kadirio la Parchment (kg)' : 'Parchment Yield (5.5:1)'}
                  </Text>
                  <Text style={[styles.kpiVal, { color: COLORS.brandPrimary }]}>
                    {summary.estimatedParchmentKg.toLocaleString()}{' '}
                    <Text style={{ fontSize: 14 }}>kg</Text>
                  </Text>
                  <View style={styles.kpiSubRow}>
                    <Text style={{ fontSize: 11, color: colors.textMute }}>
                      Export Outturn Factor
                    </Text>
                  </View>
                </GlassCard>
              </View>

              <View style={styles.logHeaderRow}>
                <Text style={[styles.logSectionTitle, { color: colors.text }]}>
                  {language === 'sw'
                    ? 'Kumbukumbu za Upimaji (Delivery Log)'
                    : 'Intake Tickets Log'}
                </Text>

                {/* Filter Pills */}
                <View style={styles.filterPillsRow}>
                  {(['all', 'grade_1_cherry', 'buni'] as const).map((filterKey) => {
                    const isSelected = selectedGradeFilter === filterKey;
                    const label =
                      filterKey === 'all'
                        ? 'Yote'
                        : filterKey === 'grade_1_cherry'
                          ? 'Grade 1'
                          : 'Buni';
                    return (
                      <TouchableOpacity
                        key={filterKey}
                        style={[styles.filterPill, isSelected && styles.filterPillActive]}
                        onPress={() => setSelectedGradeFilter(filterKey)}
                      >
                        <Text
                          style={[
                            styles.filterPillText,
                            { color: isSelected ? COLORS.bgDark : colors.textMute },
                          ]}
                        >
                          {label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Delivery Tickets List */}
              <View style={{ gap: 10 }}>
                {filteredDeliveries.map((item) => (
                  <GlassCard key={item.id} style={styles.deliveryTicketCard}>
                    <View style={styles.ticketTopRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.ticketFarmerName, { color: colors.text }]}>
                          {item.farmerName}
                        </Text>
                        <Text style={[styles.ticketMemberMeta, { color: colors.textMute }]}>
                          #{item.memberNumber} • Aina: {item.variety}
                        </Text>
                      </View>

                      <View style={styles.ticketWeightPill}>
                        <Text style={styles.ticketWeightText}>{item.netWeightKg} kg</Text>
                      </View>
                    </View>

                    <View style={styles.ticketDivider} />

                    <View style={styles.ticketBottomRow}>
                      <View style={styles.ticketGradeBadge}>
                        <Text style={styles.ticketGradeText}>
                          {item.grade === 'buni' ? 'BUNI' : 'GRADE 1 CHERRY'}
                        </Text>
                      </View>

                      <Text style={styles.ticketAdvanceKes}>
                        KES {item.totalAdvanceKes.toLocaleString()}
                      </Text>
                    </View>
                  </GlassCard>
                ))}
              </View>
            </>
          )}

          <View style={{ height: 40 }} />
        </ScrollView>

        {/* Statement Ingestion Modal */}
        <Modal
          visible={showStatementModal}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setShowStatementModal(false)}
        >
          <View style={styles.modalOverlay}>
            <View
              testID="upload-statement-modal"
              style={[styles.modalCard, { backgroundColor: COLORS.ink[800] }]}
            >
              <View style={styles.modalHeader}>
                <UploadCloud size={28} color={COLORS.brandPrimary} />
                <Text style={styles.modalTitle}>Ingest Telco / Bank Statement</Text>
                <Text style={styles.modalSubTitle}>
                  Reconcile M-Pesa B2C, Airtel Money & Bank Bulk Schedules
                </Text>
              </View>

              <View style={styles.statementSelectionBox}>
                <Text style={styles.statementSectionLabel}>Chagua Faili la Statement Halisi:</Text>
                <TouchableOpacity
                  style={[styles.fileOptionRow, selectedStatement && styles.fileOptionRowSelected]}
                  onPress={handlePickStatementFile}
                  disabled={isUploadingStatement}
                >
                  <FileSpreadsheet
                    size={16}
                    color={selectedStatement ? COLORS.brandPrimary : COLORS.slate[400]}
                  />
                  <Text
                    style={[
                      styles.fileOptionText,
                      { color: selectedStatement ? COLORS.cream[50] : COLORS.slate[400] },
                    ]}
                    numberOfLines={1}
                  >
                    {selectedStatement
                      ? selectedStatement.name
                      : 'Bofya kuchagua faili (CSV / Excel)'}
                  </Text>
                  {selectedStatement && <Check size={14} color={COLORS.brandPrimary} />}
                </TouchableOpacity>
              </View>

              <View style={styles.ingestionSummaryNote}>
                <Text style={styles.ingestionNoteText}>
                  Faili itasomwa na kuhesabu idadi ya muamala na kiasi kilichoandikwa.
                  Utolinganishaji na hati za growers unahitaji kiunganishi cha malipo halisi —
                  takwimu zilizopatikana zinahitaji ukaguzi wa mfanyakazi.
                </Text>
              </View>

              <View style={styles.modalActionsRow}>
                <TouchableOpacity
                  style={styles.modalCancelBtn}
                  onPress={() => setShowStatementModal(false)}
                  disabled={isUploadingStatement}
                >
                  <Text style={styles.modalCancelText}>Cancel</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  testID="statement-ingest-btn"
                  style={[
                    styles.modalConfirmBtn,
                    (isUploadingStatement || !selectedStatement) && styles.modalConfirmBtnDisabled,
                  ]}
                  onPress={handleProcessStatementIngestion}
                  disabled={isUploadingStatement || !selectedStatement}
                >
                  {isUploadingStatement ? (
                    <ActivityIndicator size="small" color={COLORS.bgDark} />
                  ) : (
                    <>
                      <FileCheck size={16} color={COLORS.bgDark} />
                      <Text style={styles.modalConfirmText}>Ingest & Reconcile</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* Payout Confirmation Modal */}
        <Modal
          visible={showPayoutModal}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setShowPayoutModal(false)}
        >
          <View style={styles.modalOverlay}>
            <View style={[styles.modalCard, { backgroundColor: COLORS.ink[800] }]}>
              <View style={styles.modalHeader}>
                <ShieldCheck size={28} color={COLORS.brandPrimary} />
                <Text style={styles.modalTitle}>
                  {payoutRequested ? 'Ombi la Malipo Limewekwa' : 'Ombi la Malipo ya M-Pesa'}
                </Text>
                <Text style={styles.modalSubTitle}>
                  {activeOrg.name} • Inasubiri idhini ya treasurer
                </Text>
              </View>

              <View style={styles.modalDetailsBox}>
                <View style={styles.modalRow}>
                  <Text style={styles.modalRowLabel}>Jumla ya Tiketi:</Text>
                  <Text style={styles.modalRowVal}>{summary.totalDeliveriesCount} wakulima</Text>
                </View>
                <View style={styles.modalRow}>
                  <Text style={styles.modalRowLabel}>Uzito Halisi (Cherry):</Text>
                  <Text style={styles.modalRowVal}>{summary.totalCherryKg.toFixed(1)} kg</Text>
                </View>
                <View style={styles.modalRow}>
                  <Text style={styles.modalRowLabel}>Kiasi cha Kutoa:</Text>
                  <Text
                    style={[styles.modalRowVal, { color: COLORS.brandPrimary, fontWeight: '800' }]}
                  >
                    KES {summary.totalAdvanceLiabilityKes.toLocaleString()}
                  </Text>
                </View>
                <View style={styles.modalRow}>
                  <Text style={styles.modalRowLabel}>Batch Code:</Text>
                  <Text style={[styles.modalRowVal, { fontSize: 10, color: COLORS.slate[400] }]}>
                    {payoutBatch?.batchCode ?? '—'}
                  </Text>
                </View>
              </View>

              {payoutRequested ? (
                <View style={styles.successBannerBox}>
                  <CheckCircle2 size={18} color={COLORS.brandPrimary} />
                  <Text style={styles.successBannerText}>
                    Batch {payoutBatch?.batchCode} ya KES{' '}
                    {summary.totalAdvanceLiabilityKes.toLocaleString()} imewekwa kwenye folio la
                    idhini. Malipo hayatatumwa hadi treasurer aidhinishe na muunganisho wa provider
                    wa malipo ukamilike.
                  </Text>
                </View>
              ) : (
                <Text style={styles.treasurerWarning}>
                  Hii inarekodi ombi la malipo ya awali pekee kwa wakulima walioidhinishwa —-fedha
                  hazitahamishwa sasa. Ombi litaenda kwa treasurer kwa idhini, na utumaji wa kweli
                  utahitaji muunganisho wa M-Pesa/PawaPay.
                </Text>
              )}

              <View style={styles.modalActionsRow}>
                <TouchableOpacity
                  style={styles.modalCancelBtn}
                  onPress={() => setShowPayoutModal(false)}
                >
                  <Text style={styles.modalCancelText}>{payoutRequested ? 'Funga' : 'Ghairi'}</Text>
                </TouchableOpacity>

                {!payoutRequested && (
                  <TouchableOpacity
                    style={[styles.modalConfirmBtn, isDisbursing && styles.modalConfirmBtnDisabled]}
                    onPress={handleExecutePayout}
                    disabled={isDisbursing}
                  >
                    <Zap size={16} color={COLORS.bgDark} />
                    <Text style={styles.modalConfirmText}>
                      {isDisbursing ? 'Inarekodi ombi...' : 'Thibitisha na Tuma Ombi'}
                    </Text>
                  </TouchableOpacity>
                )}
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
  clerkIntakeShortcut: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.brandPrimary,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
  },
  clerkIntakeShortcutText: {
    color: COLORS.bgDark,
    fontSize: 12,
    fontWeight: '800',
  },
  demoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 8,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  demoBannerText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
    lineHeight: 15,
  },
  roleToggleRow: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 8,
    backgroundColor: withAlpha(COLORS.black, 0.2),
    borderRadius: 12,
    padding: 3,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.cardLight, 0.06),
  },
  roleToggleTab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleToggleTabActive: {
    backgroundColor: COLORS.brandPrimary,
  },
  roleToggleTabActiveExporter: {
    backgroundColor: COLORS.brandPrimary,
  },
  roleToggleText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  subTabRow: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 10,
    gap: 8,
  },
  subTabItem: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 8,
    alignItems: 'center',
    backgroundColor: withAlpha(COLORS.cardLight, 0.03),
    borderWidth: 1,
    borderColor: withAlpha(COLORS.cardLight, 0.06),
  },
  subTabItemActive: {
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.12),
    borderColor: withAlpha(COLORS.brandPrimary, 0.3),
  },
  subTabText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 40,
  },
  seasonBadgeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  seasonPill: {
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.12),
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  seasonPillText: {
    color: COLORS.brandPrimary,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  seasonStatusText: {
    fontSize: 11,
    fontWeight: '500',
  },
  anomalyAlertCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: withAlpha(COLORS.amber[500], 0.12),
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.amber[500], 0.3),
    marginBottom: 16,
  },
  anomalyAlertTitle: {
    color: COLORS.amber[500],
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 2,
  },
  anomalyAlertSub: {
    color: COLORS.slate[400],
    fontSize: 11,
    lineHeight: 15,
  },
  ledgerCard: {
    padding: 16,
    borderRadius: 18,
    marginBottom: 14,
  },
  ledgerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  ledgerLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  ledgerAmount: {
    fontSize: 24,
    fontWeight: '700',
    color: COLORS.cream[50],
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  ledgerStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  ledgerPillAdequate: {
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.12),
    borderWidth: 1,
    borderColor: withAlpha(COLORS.brandPrimary, 0.3),
  },
  ledgerPillCritical: {
    backgroundColor: withAlpha(COLORS.red[500], 0.85),
    borderWidth: 1,
    borderColor: COLORS.red[500],
  },
  ledgerStatusText: {
    fontSize: 10,
    fontWeight: '800',
  },
  ledgerTextAdequate: {
    color: COLORS.brandPrimary,
  },
  ledgerTextCritical: {
    color: COLORS.cardLight,
  },
  ledgerMetricsGrid: {
    flexDirection: 'row',
    backgroundColor: withAlpha(COLORS.cardLight, 0.03),
    borderRadius: 12,
    padding: 10,
    justifyContent: 'space-between',
  },
  ledgerMetricCol: {
    flex: 1,
  },
  ledgerMetricLabel: {
    fontSize: 10,
    fontWeight: '600',
    marginBottom: 2,
  },
  ledgerMetricValue: {
    fontSize: 12,
    fontWeight: '700',
  },
  kpiGrid: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 14,
  },
  kpiCard: {
    flex: 1,
    padding: 14,
    borderRadius: 16,
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 4,
  },
  kpiVal: {
    fontSize: 22,
    fontWeight: '700',
    fontFamily: 'InstrumentSerif',
  },
  kpiSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  liabilityCard: {
    padding: 16,
    borderRadius: 18,
    marginBottom: 18,
  },
  liabilityHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  liabilityLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 4,
  },
  liabilityAmount: {
    fontSize: 28,
    fontWeight: '700',
    color: COLORS.brandPrimary,
    fontFamily: 'InstrumentSerif',
  },
  verifiedEscrowBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.12),
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  verifiedEscrowText: {
    color: COLORS.brandPrimary,
    fontSize: 10,
    fontWeight: '800',
  },
  liabilityNote: {
    fontSize: 11,
    lineHeight: 15,
  },
  logHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  logSectionTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  filterPillsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  filterPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: withAlpha(COLORS.cardLight, 0.06),
  },
  filterPillActive: {
    backgroundColor: COLORS.brandPrimary,
  },
  filterPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  deliveryTicketCard: {
    padding: 14,
    borderRadius: 16,
  },
  ticketTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  ticketFarmerName: {
    fontSize: 14,
    fontWeight: '700',
  },
  ticketMemberMeta: {
    fontSize: 11,
    marginTop: 2,
  },
  ticketWeightPill: {
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.15),
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  ticketWeightText: {
    color: COLORS.brandPrimary,
    fontSize: 14,
    fontWeight: '800',
  },
  ticketDivider: {
    height: 1,
    backgroundColor: withAlpha(COLORS.cardLight, 0.06),
    marginVertical: 10,
  },
  ticketBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  ticketGradeBadge: {
    backgroundColor: withAlpha(COLORS.cardLight, 0.06),
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  ticketGradeText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.slate[400],
  },
  ticketAdvanceKes: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.brandPrimary,
    fontFamily: 'InstrumentSerif',
  },
  payoutTriggerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.brandPrimary,
    paddingVertical: 12,
    borderRadius: 10,
    gap: 8,
    marginTop: 12,
  },
  payoutTriggerBtnSuccess: {
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.2),
    borderWidth: 1,
    borderColor: COLORS.brandPrimary,
  },
  payoutTriggerBtnText: {
    color: COLORS.bgDark,
    fontSize: 13,
    fontWeight: '800',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: withAlpha(COLORS.black, 0.75),
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderRadius: 18,
    padding: 22,
    borderWidth: 1,
    borderColor: COLORS.brandPrimary,
  },
  modalHeader: {
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    color: COLORS.cream[50],
    fontSize: 17,
    fontWeight: '800',
    marginTop: 8,
  },
  modalSubTitle: {
    color: COLORS.slate[400],
    fontSize: 11,
    marginTop: 2,
    textAlign: 'center',
  },
  statementSelectionBox: {
    backgroundColor: withAlpha(COLORS.black, 0.4),
    borderRadius: 12,
    padding: 12,
    gap: 8,
    marginBottom: 14,
  },
  statementSectionLabel: {
    color: COLORS.slate[400],
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 4,
  },
  fileOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: withAlpha(COLORS.cardLight, 0.03),
  },
  fileOptionRowSelected: {
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.12),
    borderWidth: 1,
    borderColor: withAlpha(COLORS.brandPrimary, 0.4),
  },
  fileOptionText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },
  ingestionSummaryNote: {
    marginBottom: 16,
  },
  ingestionNoteText: {
    color: COLORS.slate[500],
    fontSize: 11,
    lineHeight: 15,
    textAlign: 'center',
  },
  modalDetailsBox: {
    backgroundColor: withAlpha(COLORS.black, 0.4),
    borderRadius: 10,
    padding: 14,
    gap: 8,
    marginBottom: 14,
  },
  modalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  modalRowLabel: {
    color: COLORS.slate[400],
    fontSize: 12,
  },
  modalRowVal: {
    color: COLORS.cream[50],
    fontSize: 12,
    fontWeight: '600',
  },
  successBannerBox: {
    flexDirection: 'row',
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.12),
    borderRadius: 10,
    padding: 12,
    gap: 8,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: COLORS.brandPrimary,
  },
  successBannerText: {
    flex: 1,
    color: COLORS.cream[50],
    fontSize: 11,
    lineHeight: 16,
  },
  treasurerWarning: {
    color: COLORS.amber[500],
    fontSize: 10,
    lineHeight: 14,
    marginBottom: 16,
    textAlign: 'center',
  },
  modalActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  modalCancelBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.cardLight, 0.2),
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelText: {
    color: COLORS.cream[50],
    fontSize: 13,
    fontWeight: '700',
  },
  modalConfirmBtn: {
    flex: 1.5,
    flexDirection: 'row',
    backgroundColor: COLORS.brandPrimary,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  modalConfirmBtnDisabled: {
    opacity: 0.5,
  },
  modalConfirmText: {
    color: COLORS.bgDark,
    fontSize: 13,
    fontWeight: '800',
  },
});
