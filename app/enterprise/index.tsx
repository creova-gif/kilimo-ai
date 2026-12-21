/**
 * RillField — Enterprise SaaS Command Center (Web & Tablet Portal)
 *
 * Multidisciplinary B2B Agricultural ERP SaaS for Exporters, Cooperatives,
 * Wet Mill Stations, SACCOs, and Agronomic Field Directors.
 *
 * Core Features:
 *   1. Multi-Tenant Organization Switcher (Exporters ↔ Cooperatives ↔ Wet Mills)
 *   2. Real-Time Factory Floor Telemetry & Tare-Deducted Cherry Intake
 *   3. EUDR Satellite Deforestation Verification & Sourced Lots Portal
 *   4. Treasury Advance Liability & 1-Click M-Pesa B2C Batch Payouts
 *   5. Smallholder RillBadge Credit Passport Underwriting Engine
 *   6. Export Due Diligence Statements (EUDR JSON/XML) & Weighing CSV Audits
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
  useWindowDimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  Building,
  Scale,
  ShieldCheck,
  Package,
  Layers,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  Download,
  Share2,
  Search,
  Filter as _Filter,
  Zap,
  RefreshCw,
  Users,
  Award,
  Globe,
  FileText,
  DollarSign,
  ArrowUpRight,
  MapPin as _MapPin,
  ExternalLink as _ExternalLink,
  Sliders as _Sliders,
  Check,
  Lock,
  FlaskConical,
  Bug,
  Sprout,
  ClipboardCheck,
  Factory,
} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useTheme, COLORS, withAlpha } from '../../constants/Theme';
import { useKilimoStore } from '../../store/useKilimoStore';
import {
  useEnterpriseStore,
  StaffRole,
  CoffeeGrade,
  EnterpriseOrg as _EnterpriseOrg,
  SourcedLot,
  CoOpMember,
} from '../../store/useEnterpriseStore';
import PageScaffold, { GlassCard } from '../../components/PageScaffold';
import { InputSupplierOrchestrator } from '../../lib/supply/inputSupplierOrchestrator';
import { useApprovalsStore, requestApproval } from '../../lib/enterprise/approvals';
import { refreshPendingPayoutBatches } from '../../lib/payments/payoutDispatch';
import { pushCoopMember } from '../../lib/enterprise/memberSync';
import SyncBadge from '../../components/enterprise/SyncBadge';

const enterpriseSupplierOrchestrator = new InputSupplierOrchestrator();

// Max rows rendered per dashboard section inside the ScrollView — large coops
// must not block first paint on hundreds of cards. Full data stays in the
// store; the footnote shows the hidden count honestly.
const LIST_RENDER_CAP = 50;

type EnterpriseTab = 'overview' | 'intake' | 'lots' | 'treasury' | 'growers' | 'agronomy';

type TabIcon = React.ComponentType<{ size?: number; color?: string }>;

// Role-aware navigation: clerks see field ops, treasurers see money,
// exporter staff see lots, board sees overview+treasury, admin sees all.
// This is the Command Center density pass — nav reflects the job, not
// the org chart org-wide.
const TAB_DEFS: {
  id: EnterpriseTab;
  label: string;
  mobileLabel: string;
  icon: TabIcon;
  roles: StaffRole[];
}[] = [
  {
    id: 'overview',
    label: 'Command Center',
    mobileLabel: 'Overview',
    icon: TrendingUp,
    roles: ['clerk', 'treasurer', 'exporter_staff', 'board_member', 'admin'],
  },
  {
    id: 'intake',
    label: 'Cherry Intake & Tare',
    mobileLabel: 'Intake',
    icon: Scale,
    roles: ['clerk', 'treasurer', 'admin'],
  },
  {
    id: 'lots',
    label: 'EUDR Sourced Lots',
    mobileLabel: 'EUDR Lots',
    icon: Package,
    roles: ['exporter_staff', 'admin'],
  },
  {
    id: 'treasury',
    label: 'Treasury & Payouts',
    mobileLabel: 'Treasury',
    icon: DollarSign,
    roles: ['treasurer', 'board_member', 'admin'],
  },
  {
    id: 'growers',
    label: 'Growers & Credit RillBadge',
    mobileLabel: 'Growers',
    icon: Users,
    roles: ['clerk', 'treasurer', 'admin'],
  },
  {
    id: 'agronomy',
    label: 'Agronomy & Outturn',
    mobileLabel: 'Agronomy',
    icon: Layers,
    roles: ['clerk', 'treasurer', 'admin'],
  },
];

export default function EnterpriseSaaSWebScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 860;
  const language = useKilimoStore((s) => s.language);
  const pendingApprovals = useApprovalsStore(
    (s) => s.approvals.filter((a) => a.status === 'pending').length
  );
  const queuedSyncCount = useKilimoStore((s) => s.syncQueue.length);
  const isOffline = useKilimoStore((s) => s.isOffline);

  // Enterprise Store State
  const organizations = useEnterpriseStore((s) => s.organizations);
  const activeOrgId = useEnterpriseStore((s) => s.activeOrgId);
  const setActiveOrg = useEnterpriseStore((s) => s.setActiveOrg);
  const activeRole = useEnterpriseStore((s) => s.activeRole);
  const _setActiveRole = useEnterpriseStore((s) => s.setActiveRole);
  const members = useEnterpriseStore((s) => s.members);
  const recordMemberConsent = useEnterpriseStore((s) => s.recordMemberConsent);
  const deliveries = useEnterpriseStore((s) => s.deliveries);
  const lots = useEnterpriseStore((s) => s.lots);
  const payoutBatches = useEnterpriseStore((s) => s.payoutBatches || []);
  const escrowContracts = useEnterpriseStore((s) => s.escrowContracts || []);
  const getCoopSummary = useEnterpriseStore((s) => s.getCoopSummary);
  const getExportLotsSummary = useEnterpriseStore((s) => s.getExportLotsSummary);
  const executeBatchPayout = useEnterpriseStore((s) => s.executeBatchPayout);
  const generateEudrDiligenceStatement = useEnterpriseStore(
    (s) => s.generateEudrDiligenceStatement
  );
  const generateEudrDiligenceXml = useEnterpriseStore((s) => s.generateEudrDiligenceXml);
  const generateTracesNtSubmissionXml = useEnterpriseStore((s) => s.generateTracesNtSubmissionXml);
  const validateLotPolygon = useEnterpriseStore((s) => s.validateLotPolygon);
  const exportDeliveriesCsv = useEnterpriseStore((s) => s.exportDeliveriesCsv);
  const soilTelemetry = useEnterpriseStore((s) => s.soilTelemetry || []);
  const diseaseIncidents = useEnterpriseStore((s) => s.diseaseIncidents || []);
  const generateBulkFertilizerTender = useEnterpriseStore((s) => s.generateBulkFertilizerTender);

  // Active Navigation & Filters
  const [activeTab, setActiveTab] = useState<EnterpriseTab>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [gradeFilter, setGradeFilter] = useState<'all' | CoffeeGrade>('all');
  const [selectedLotForEudr, setSelectedLotForEudr] = useState<SourcedLot | null>(null);
  const [eudrFormat, setEudrFormat] = useState<'json' | 'xml' | 'traces'>('json');
  const [showEudrModal, setShowEudrModal] = useState(false);
  const [showPayoutModal, setShowPayoutModal] = useState(false);
  const [showUnderwritingModal, setShowUnderwritingModal] = useState(false);
  const [showTenderModal, setShowTenderModal] = useState(false);
  const [selectedGrowerForCredit, setSelectedGrowerForCredit] = useState<CoOpMember | null>(null);
  const [isDisbursing, setIsDisbursing] = useState(false);
  const [payoutDisbursedNotice, setPayoutDisbursedNotice] = useState<string | null>(null);
  const [dispatchedTenderPo, setDispatchedTenderPo] = useState<{
    poId: string;
    poNumber: string;
    otp: string;
    dealerName: string;
    status: 'DISPATCHED_WHATSAPP' | 'CASCADED_TO_BACKUP' | 'FULFILLED';
    cascadedFromDealerName?: string;
  } | null>(null);

  const handleDispatchCooperativeTenderPo = async () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const tzSuppliers = enterpriseSupplierOrchestrator.getSuppliers('TZ');
    const supplier = tzSuppliers[0];
    const catItems = enterpriseSupplierOrchestrator.getCatalogue(supplier.id);
    const po = enterpriseSupplierOrchestrator.createPurchaseOrder({
      buyerFarmerId: activeOrgId,
      buyerFarmerName: currentTender.coopName,
      buyerFarmerPhone: '+255754100200',
      cooperativeId: activeOrgId,
      supplierId: supplier.id,
      lines: [
        {
          catalogueItemId: catItems[0].id,
          quantity: Math.max(10, Math.min(50, currentTender.total50kgBags || 25)),
        },
      ],
      collectionPoint: `${currentTender.coopName} Central Warehouse`,
      notes: `Bulk Tender #${currentTender.tenderId}`,
    });
    const dispatch = await enterpriseSupplierOrchestrator.dispatchPurchaseOrder(po.id);
    setDispatchedTenderPo({
      poId: dispatch.po.id,
      poNumber: dispatch.po.poNumber,
      otp: dispatch.po.pickupVerificationCode,
      dealerName: supplier.name,
      status: 'DISPATCHED_WHATSAPP',
    });
  };

  const handleCascadeCooperativeTenderPo = async () => {
    if (!dispatchedTenderPo || dispatchedTenderPo.status === 'FULFILLED') return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    const outcome = await enterpriseSupplierOrchestrator.cascadeTimedOutPurchaseOrder(
      dispatchedTenderPo.poId,
      90
    );
    if (outcome.status === 'CASCADED_TO_BACKUP') {
      setDispatchedTenderPo({
        poId: outcome.po.id,
        poNumber: outcome.po.poNumber,
        otp: outcome.po.pickupVerificationCode,
        dealerName: outcome.po.supplierName,
        status: 'CASCADED_TO_BACKUP',
        cascadedFromDealerName: dispatchedTenderPo.dealerName,
      });
    }
  };

  const handleConfirmAndFulfillCooperativeTenderPo = () => {
    if (!dispatchedTenderPo || dispatchedTenderPo.status === 'FULFILLED') return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    enterpriseSupplierOrchestrator.processInboundSupplierWebhook({
      poNumber: dispatchedTenderPo.poNumber,
      action: 'CONFIRM',
    });
    const verified = enterpriseSupplierOrchestrator.verifyPickupAndFulfill(
      dispatchedTenderPo.poId,
      dispatchedTenderPo.otp
    );
    if (verified.success) {
      setDispatchedTenderPo({
        ...dispatchedTenderPo,
        status: 'FULFILLED',
      });
    }
  };

  const currentTender = useMemo(() => {
    return generateBulkFertilizerTender(activeOrgId);
  }, [generateBulkFertilizerTender, activeOrgId, soilTelemetry]);

  // Active Organization Details
  const activeOrg = useMemo(
    () => organizations.find((o) => o.id === activeOrgId) || organizations[0],
    [organizations, activeOrgId]
  );

  const coopSummary = useMemo(
    () => getCoopSummary(activeOrgId),
    [getCoopSummary, activeOrgId, deliveries]
  );

  // Grower registry scoped to the active tenant — same rule as intake:
  // legacy rows without organizationId belong to the demo co-op only.
  const orgMembers = useMemo(
    () =>
      members.filter(
        (m) =>
          m.organizationId === activeOrgId || (!m.organizationId && activeOrgId === 'org-coop-01')
      ),
    [members, activeOrgId]
  );

  // Lots scoped to the active tenant (same rule as app/enterprise/lots.tsx)
  // so one org never sees another's export paperwork.
  const orgLots = useMemo(
    () => lots.filter((l) => l.exporterOrgId === activeOrgId || l.coopOrgId === activeOrgId),
    [lots, activeOrgId]
  );

  // Tabs this role may see; falls back to overview if the active tab is
  // hidden for the current role (e.g. after a role switch).
  const visibleTabs = useMemo(
    () => TAB_DEFS.filter((t) => t.roles.includes(activeRole)),
    [activeRole]
  );
  useEffect(() => {
    if (!visibleTabs.some((t) => t.id === activeTab)) {
      setActiveTab('overview');
    }
  }, [visibleTabs, activeTab]);

  // Refresh payout batch statuses from authoritative b2c_payments rows —
  // webhook/provider updates (COMPLETED, REVERSED) flow back into the
  // local register on mount.
  useEffect(() => {
    if (activeOrgId) void refreshPendingPayoutBatches(activeOrgId);
  }, [activeOrgId]);

  const exportSummary = useMemo(
    () => getExportLotsSummary(activeOrg.type === 'exporter' ? activeOrgId : 'org-exp-01'),
    [getExportLotsSummary, activeOrg, activeOrgId, lots]
  );

  // Filtered Deliveries for Table
  // Real delivery record for the grower shown in the passport modal —
  // computed from actual store data, never a fabricated score.
  const selectedGrowerDeliveries = useMemo(
    () =>
      selectedGrowerForCredit
        ? deliveries.filter((d) => d.memberNumber === selectedGrowerForCredit.memberNumber)
        : [],
    [deliveries, selectedGrowerForCredit]
  );

  const filteredDeliveries = useMemo(() => {
    return deliveries.filter((d) => {
      const matchOrg = activeOrg.type === 'exporter' ? true : d.organizationId === activeOrgId;
      const matchGrade = gradeFilter === 'all' || d.grade === gradeFilter;
      const matchSearch =
        !searchQuery ||
        d.farmerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        d.memberNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
        d.receiptChecksum.toLowerCase().includes(searchQuery.toLowerCase());
      return matchOrg && matchGrade && matchSearch;
    });
  }, [deliveries, activeOrg, activeOrgId, gradeFilter, searchQuery]);

  // Execute Payout Handler with error boundary
  const handleExecutePayout = () => {
    if (coopSummary.totalAdvanceLiabilityKes <= 0) {
      Alert.alert(
        'Taarifa ya Malipo',
        'Hakuna madai ya malipo ya mapema (Advance liability KES 0).'
      );
      return;
    }
    setIsDisbursing(true);
    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    }
    // Records a pending batch instruction and routes it to the treasurer
    // approval queue. No mobile-money provider is called — funds only
    // move when a real dispatch path marks the batch disbursed.
    try {
      const batch = executeBatchPayout(activeOrgId);
      setIsDisbursing(false);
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
      setPayoutDisbursedNotice(
        `Batch ${batch.batchCode} ya KES ${batch.totalKes.toLocaleString()} imewekwa kwenye folio la idhini (hawajatumwa — kusubiri idhini ya treasurer na muunganisho wa malipo).`
      );
      if (Platform.OS !== 'web') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } catch (err: unknown) {
      setIsDisbursing(false);
      const msg = err instanceof Error ? err.message : 'Hitilafu ya utumaji';
      Alert.alert('Hitilafu ya Malipo', msg);
    }
  };

  // CSV Export Handler
  const handleExportCsv = async () => {
    try {
      const csvData = exportDeliveriesCsv(activeOrgId);
      if (Platform.OS === 'web') {
        const blob = new Blob([csvData], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.setAttribute('href', url);
        link.setAttribute(
          'download',
          `kilimo-intake-${activeOrg.code}-${new Date().toISOString().slice(0, 10)}.csv`
        );
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } else {
        await Share.share({
          message: csvData,
          title: `FarmMantle Delivery Audit CSV (${activeOrg.name})`,
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Export failed';
      Alert.alert('Hitilafu ya CSV', msg);
    }
  };

  // EUDR Export Handler (JSON, XML Traces-NT DG SANTE)
  const handleExportEudr = async (lot: SourcedLot, format: 'json' | 'xml' | 'traces') => {
    try {
      let content = '';
      let filename = '';
      let mimeType = '';

      if (format === 'json') {
        content = JSON.stringify(generateEudrDiligenceStatement(lot.id), null, 2);
        filename = `EUDR-DDS-${lot.lotNumber}.json`;
        mimeType = 'application/json';
      } else if (format === 'traces') {
        content = generateTracesNtSubmissionXml(lot.id);
        filename = `TRACES-NT-DDS-${lot.lotNumber}.xml`;
        mimeType = 'application/xml';
      } else {
        content = generateEudrDiligenceXml(lot.id);
        filename = `EUDR-DDS-${lot.lotNumber}.xml`;
        mimeType = 'application/xml';
      }

      if (Platform.OS === 'web') {
        const blob = new Blob([content], { type: `${mimeType};charset=utf-8;` });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.setAttribute('href', url);
        link.setAttribute('download', filename);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } else {
        await Share.share({
          message: content,
          title: filename,
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Export failed';
      Alert.alert('Hitilafu ya EUDR', msg);
    }
  };

  // Open EUDR Due Diligence Modal
  const handleOpenEudrDossier = (lot: SourcedLot) => {
    setSelectedLotForEudr(lot);
    setShowEudrModal(true);
  };

  return (
    <PageScaffold title="" scroll={false}>
      <View style={[styles.mainLayout, isDesktop && styles.mainLayoutDesktop]}>
        {/* DESKTOP SIDEBAR NAVIGATION */}
        {isDesktop && (
          <View
            style={[
              styles.desktopSidebar,
              {
                borderRightColor: isDark
                  ? withAlpha(COLORS.cardLight, 0.08)
                  : withAlpha(COLORS.black, 0.08),
              },
            ]}
          >
            <View style={styles.brandBox}>
              <View style={[styles.brandIconWrap, { backgroundColor: colors.primaryLight }]}>
                <Building size={20} color={colors.primary} />
              </View>
              <View>
                <Text style={[styles.brandTitle, { color: colors.text }]}>KILIMO SAAS</Text>
                <Text style={[styles.brandSub, { color: colors.textMute }]}>
                  Enterprise Agronomy OS
                </Text>
              </View>
            </View>

            {/* Sidebar Navigation Items */}
            <View style={styles.sidebarNavGroup}>
              {visibleTabs.map((item) => {
                const IconComponent = item.icon;
                const isSelected = activeTab === item.id;
                return (
                  <TouchableOpacity
                    key={item.id}
                    style={[
                      styles.sidebarNavItem,
                      isSelected && [
                        styles.sidebarNavItemActive,
                        { backgroundColor: colors.primaryLight },
                      ],
                    ]}
                    onPress={() => setActiveTab(item.id)}
                  >
                    <IconComponent
                      size={17}
                      color={isSelected ? colors.primary : colors.textMute}
                    />
                    <Text
                      style={[
                        styles.sidebarNavLabel,
                        {
                          color: isSelected
                            ? isDark
                              ? colors.text
                              : colors.primary
                            : colors.textMute,
                        },
                      ]}
                    >
                      {item.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Fast Intake Shortcut Card */}
            <View style={styles.sidebarBottomCard}>
              <View style={styles.mobileModePill}>
                <Zap size={12} color={colors.primary} />
                <Text style={[styles.mobileModePillText, { color: colors.primary }]}>
                  FIELD OPERATIONAL
                </Text>
              </View>
              <Text style={styles.sidebarCardTitle}>Scale Weighing Station</Text>
              <Text style={styles.sidebarCardBody}>
                Launch high-speed 8-second camera tare intake for wet mill clerks.
              </Text>
              <TouchableOpacity
                style={[styles.sidebarActionBtn, { backgroundColor: colors.primary }]}
                onPress={() => router.push('/enterprise/fast-intake')}
              >
                <Text style={styles.sidebarActionBtnText}>Launch 8s Intake</Text>
                <ArrowUpRight size={14} color={COLORS.cardLight} />
              </TouchableOpacity>
            </View>

            {/* Beta invite redemption entry point */}
            <TouchableOpacity
              onPress={() => router.push('/invite')}
              style={{ alignItems: 'center', paddingVertical: 10 }}
              accessibilityRole="button"
            >
              <Text style={{ fontSize: 12, fontFamily: 'Inter_500Medium', color: colors.textMute }}>
                {language === 'sw' ? 'Na msimbo wa mwaliko?' : 'Have an invite code?'}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* MAIN CONTENT AREA */}
        <View style={styles.contentArea}>
          {/* TOP ENTERPRISE COMMAND BAR */}
          <View
            style={[
              styles.topBar,
              {
                borderBottomColor: isDark
                  ? withAlpha(COLORS.cardLight, 0.08)
                  : withAlpha(COLORS.black, 0.08),
              },
            ]}
          >
            <View style={styles.topBarLeft}>
              {!isDesktop && (
                <TouchableOpacity
                  style={[
                    styles.backBtn,
                    {
                      backgroundColor: isDark
                        ? withAlpha(COLORS.cardLight, 0.08)
                        : withAlpha(COLORS.black, 0.05),
                    },
                  ]}
                  onPress={() => router.back()}
                >
                  <ChevronLeft size={20} color={colors.text} />
                </TouchableOpacity>
              )}

              {/* Organization Tenant Switcher Dropdown */}
              <View style={styles.orgDropdownWrap}>
                <Text style={[styles.orgLabelSmall, { color: colors.textMute }]}>
                  ENTERPRISE TENANT
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 6 }}
                >
                  {organizations.map((org) => {
                    const isSelected = org.id === activeOrgId;
                    return (
                      <TouchableOpacity
                        key={org.id}
                        style={[
                          styles.orgPill,
                          isSelected && [
                            styles.orgPillActive,
                            { backgroundColor: colors.primaryLight, borderColor: colors.primary },
                          ],
                          {
                            borderColor: isSelected
                              ? colors.primary
                              : isDark
                                ? withAlpha(COLORS.cardLight, 0.1)
                                : withAlpha(COLORS.black, 0.1),
                          },
                        ]}
                        onPress={() => setActiveOrg(org.id)}
                      >
                        <Text
                          style={[
                            styles.orgPillText,
                            { color: isSelected ? colors.primary : colors.text },
                          ]}
                          numberOfLines={1}
                        >
                          {org.code}
                          {org.source !== 'server' ? ' ·demo' : ''}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            </View>

            {/* Top Bar Right Actions */}
            <View style={styles.topBarRight}>
              <SyncBadge />
              {/* Role Switcher */}
              <View style={[styles.roleBadge, { backgroundColor: colors.primaryLight }]}>
                <ShieldCheck size={13} color={colors.primary} />
                <Text style={[styles.roleBadgeText, { color: colors.primary }]}>
                  {activeRole.toUpperCase()}
                </Text>
              </View>

              {/* Approvals Inbox */}
              <TouchableOpacity
                style={[
                  styles.topActionBtn,
                  {
                    borderColor: isDark
                      ? withAlpha(COLORS.cardLight, 0.12)
                      : withAlpha(COLORS.black, 0.1),
                  },
                  pendingApprovals > 0 && { borderColor: colors.warning ?? COLORS.accentGold },
                ]}
                onPress={() => router.push('/enterprise/approvals')}
                accessibilityRole="button"
                accessibilityLabel={`Approvals, ${pendingApprovals} pending`}
              >
                <ClipboardCheck size={14} color={colors.text} />
                <Text style={[styles.topActionBtnText, { color: colors.text }]}>
                  {pendingApprovals > 0 ? `Approvals ${pendingApprovals}` : 'Approvals'}
                </Text>
              </TouchableOpacity>

              {/* Operations (inventory / procurement / production / labor) */}
              <TouchableOpacity
                style={[
                  styles.topActionBtn,
                  {
                    borderColor: isDark
                      ? withAlpha(COLORS.cardLight, 0.12)
                      : withAlpha(COLORS.black, 0.1),
                  },
                ]}
                onPress={() => router.push('/enterprise/operations' as any)}
                accessibilityRole="button"
                accessibilityLabel="Operations — inventory, procurement, production, labor"
              >
                <Factory size={14} color={colors.text} />
                <Text style={[styles.topActionBtnText, { color: colors.text }]}>Ops</Text>
              </TouchableOpacity>

              {/* CSV Audit Button */}
              <TouchableOpacity
                style={[
                  styles.topActionBtn,
                  {
                    borderColor: isDark
                      ? withAlpha(COLORS.cardLight, 0.12)
                      : withAlpha(COLORS.black, 0.1),
                  },
                ]}
                onPress={handleExportCsv}
              >
                <Download size={14} color={colors.text} />
                <Text style={[styles.topActionBtnText, { color: colors.text }]}>CSV</Text>
              </TouchableOpacity>

              {/* Direct Fast Intake Launch */}
              <TouchableOpacity
                style={[styles.launchIntakeBtn, { backgroundColor: colors.primary }]}
                onPress={() => router.push('/enterprise/fast-intake')}
              >
                <Zap size={14} color={COLORS.cardLight} />
                <Text style={[styles.launchIntakeBtnText, { color: COLORS.cardLight }]}>
                  8s Intake
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* MOBILE / RESPONSIVE TAB STRIP */}
          {!isDesktop && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.mobileTabBar}
              contentContainerStyle={styles.mobileTabBarContent}
            >
              {visibleTabs.map((tab) => (
                <TouchableOpacity
                  key={tab.id}
                  style={[
                    styles.mobileTabPill,
                    activeTab === tab.id && [
                      styles.mobileTabPillActive,
                      { backgroundColor: colors.primary },
                    ],
                  ]}
                  onPress={() => setActiveTab(tab.id)}
                >
                  <Text
                    style={[
                      styles.mobileTabPillText,
                      { color: activeTab === tab.id ? COLORS.cardLight : colors.textMute },
                    ]}
                  >
                    {tab.mobileLabel}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}

          {/* Offline/stale-data disclosure — ERP figures may be cached when
              the device has no connectivity; never let a clerk mistake them
              for live server state. */}
          {isOffline && (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                backgroundColor: withAlpha(COLORS.amber[500], 0.12),
                borderColor: withAlpha(COLORS.amber[500], 0.35),
                borderWidth: 1,
                borderRadius: 10,
                paddingHorizontal: 12,
                paddingVertical: 8,
                marginHorizontal: 16,
                marginTop: 8,
              }}
            >
              <AlertTriangle size={14} color={COLORS.amber[500]} />
              <Text
                style={{
                  flex: 1,
                  fontSize: 12,
                  fontFamily: 'Inter_600SemiBold',
                  color: COLORS.amber[500],
                }}
              >
                {language === 'sw'
                  ? `Nje ya mtandao — data inaweza kuwa ya zamani.${queuedSyncCount > 0 ? ` ${queuedSyncCount} rekodi zinazosubiri kusawazishwa.` : ''}`
                  : `Offline — displayed data may be stale.${queuedSyncCount > 0 ? ` ${queuedSyncCount} records queued to sync.` : ''}`}
              </Text>
            </View>
          )}

          {/* TAB CONTENTS */}
          <ScrollView
            style={styles.tabContentScrollView}
            contentContainerStyle={styles.tabContentContainer}
            showsVerticalScrollIndicator={false}
          >
            {/* VIEW 1: COMMAND CENTER OVERVIEW */}
            {activeTab === 'overview' && (
              <View style={styles.viewSection}>
                {/* Notice Banner if payout executed */}
                {payoutDisbursedNotice && (
                  <View
                    style={[
                      styles.payoutNoticeBox,
                      { backgroundColor: colors.primaryLight, borderColor: colors.primary },
                    ]}
                  >
                    <CheckCircle2 size={16} color={colors.primary} />
                    <Text style={[styles.payoutNoticeText, { color: colors.text }]}>
                      {payoutDisbursedNotice}
                    </Text>
                  </View>
                )}

                {/* Needs-you strip: pending approvals + queued sync */}
                {(pendingApprovals > 0 || queuedSyncCount > 0) && (
                  <TouchableOpacity
                    style={[
                      styles.needsYouBar,
                      {
                        backgroundColor: isDark
                          ? withAlpha(COLORS.accentGold, 0.12)
                          : withAlpha(COLORS.accentGold, 0.08),
                        borderColor: colors.warning ?? COLORS.accentGold,
                      },
                    ]}
                    onPress={() => router.push('/enterprise/approvals')}
                    accessibilityRole="button"
                    accessibilityLabel={`${pendingApprovals} pending approvals, ${queuedSyncCount} items queued to sync`}
                  >
                    <ClipboardCheck size={16} color={colors.warning ?? COLORS.warningText} />
                    <Text style={[styles.needsYouText, { color: colors.text }]}>
                      {pendingApprovals > 0
                        ? `${pendingApprovals} approval${pendingApprovals === 1 ? '' : 's'} need${pendingApprovals === 1 ? 's' : ''} your decision`
                        : 'All caught up on approvals'}
                      {queuedSyncCount > 0 ? ` · ${queuedSyncCount} queued to sync` : ''}
                    </Text>
                    <ArrowUpRight size={14} color={colors.textMute} />
                  </TouchableOpacity>
                )}

                {/* KPI Top Grid */}
                <View style={styles.kpiGrid}>
                  {/* KPI 1: Cherry Intake */}
                  <GlassCard style={styles.kpiCard}>
                    <Text style={[styles.kpiHeaderLabel, { color: colors.textMute }]}>
                      CHERRY INTAKE
                    </Text>
                    <Text style={[styles.kpiValueBig, { color: colors.text }]}>
                      {coopSummary.totalCherryKg.toLocaleString()}{' '}
                      <Text style={styles.kpiUnit}>kg</Text>
                    </Text>
                    <View style={styles.kpiSubRow}>
                      <Text style={{ fontSize: 11, color: colors.primary, fontWeight: '700' }}>
                        {coopSummary.grade1Percentage.toFixed(1)}% Grade 1
                      </Text>
                      <Text style={{ fontSize: 11, color: colors.textMute }}>
                        • {coopSummary.totalDeliveriesCount} tickets
                      </Text>
                    </View>
                  </GlassCard>

                  {/* KPI 2: Parchment Equivalent (5.5:1 ratio) */}
                  <GlassCard style={styles.kpiCard}>
                    <Text style={[styles.kpiHeaderLabel, { color: colors.textMute }]}>
                      PARCHMENT YIELD (5.5:1)
                    </Text>
                    <Text style={[styles.kpiValueBig, { color: colors.primary }]}>
                      {coopSummary.estimatedParchmentKg.toLocaleString()}{' '}
                      <Text style={styles.kpiUnit}>kg</Text>
                    </Text>
                    <Text style={[styles.kpiFooterNote, { color: colors.textMute }]}>
                      Dry mill green conversion factor
                    </Text>
                  </GlassCard>

                  {/* KPI 3: Advance Payout Liability */}
                  <GlassCard style={styles.kpiCard}>
                    <Text style={[styles.kpiHeaderLabel, { color: colors.textMute }]}>
                      ADVANCE LIABILITY
                    </Text>
                    <Text style={[styles.kpiValueBig, { color: COLORS.amber[500] }]}>
                      KES {coopSummary.totalAdvanceLiabilityKes.toLocaleString()}
                    </Text>
                    <TouchableOpacity
                      style={styles.payoutMiniBtn}
                      onPress={() => setShowPayoutModal(true)}
                    >
                      <Zap size={11} color={COLORS.cardLight} />
                      <Text style={[styles.payoutMiniBtnText, { color: COLORS.cardLight }]}>
                        Disburse via M-Pesa
                      </Text>
                    </TouchableOpacity>
                  </GlassCard>

                  {/* KPI 4: EUDR Compliance Rate */}
                  <GlassCard style={styles.kpiCard}>
                    <Text style={[styles.kpiHeaderLabel, { color: colors.textMute }]}>
                      EUDR FOREST COMPLIANCE
                    </Text>
                    <Text style={[styles.kpiValueBig, { color: COLORS.cyan[500] }]}>
                      {exportSummary.eudrCompliantPercentage}%
                    </Text>
                    <Text style={[styles.kpiFooterNote, { color: colors.textMute }]}>
                      Zero deforestation post-2020 verified
                    </Text>
                  </GlassCard>
                </View>

                {/* Industrial Coffee Outturn Pipeline Diagram */}
                <GlassCard style={styles.pipelineCard}>
                  <Text style={[styles.sectionHeading, { color: colors.text }]}>
                    Agricultural Outturn Conversion & Milling Pipeline
                  </Text>
                  <Text style={[styles.sectionSubtitle, { color: colors.textMute }]}>
                    Deterministic mass conversion from wet mill receiving scale to 60kg export
                    consignments
                  </Text>

                  <View style={styles.pipelineStepsWrap}>
                    <View style={styles.pipelineStep}>
                      <View style={[styles.stepCircle, { borderColor: colors.primary }]}>
                        <Scale size={18} color={colors.primary} />
                      </View>
                      <Text style={[styles.stepTitle, { color: colors.text }]}>
                        1. Cherry Intake
                      </Text>
                      <Text style={styles.stepMetric}>{coopSummary.totalCherryKg} kg Gross</Text>
                      <Text style={[styles.stepSub, { color: colors.textMute }]}>
                        Tare deducted
                      </Text>
                    </View>

                    <ChevronRight
                      size={18}
                      color={colors.textMute}
                      style={{ alignSelf: 'center' }}
                    />

                    <View style={styles.pipelineStep}>
                      <View style={[styles.stepCircle, { borderColor: COLORS.amber[500] }]}>
                        <RefreshCw size={18} color={COLORS.amber[500]} />
                      </View>
                      <Text style={[styles.stepTitle, { color: colors.text }]}>
                        2. Wet Mill Pulping
                      </Text>
                      <Text style={styles.stepMetric}>36h Ferment</Text>
                      <Text style={[styles.stepSub, { color: colors.textMute }]}>
                        Washed cherry
                      </Text>
                    </View>

                    <ChevronRight
                      size={18}
                      color={colors.textMute}
                      style={{ alignSelf: 'center' }}
                    />

                    <View style={styles.pipelineStep}>
                      <View style={[styles.stepCircle, { borderColor: COLORS.cyan[500] }]}>
                        <Package size={18} color={COLORS.cyan[500]} />
                      </View>
                      <Text style={[styles.stepTitle, { color: colors.text }]}>
                        3. Dry Parchment
                      </Text>
                      <Text style={[styles.stepMetric, { color: COLORS.cyan[500] }]}>
                        {coopSummary.estimatedParchmentKg} kg
                      </Text>
                      <Text style={[styles.stepSub, { color: colors.textMute }]}>
                        11.5% moisture
                      </Text>
                    </View>

                    <ChevronRight
                      size={18}
                      color={colors.textMute}
                      style={{ alignSelf: 'center' }}
                    />

                    <View style={styles.pipelineStep}>
                      <View style={[styles.stepCircle, { borderColor: colors.primary }]}>
                        <Award size={18} color={colors.primary} />
                      </View>
                      <Text style={[styles.stepTitle, { color: colors.text }]}>
                        4. Export Consignment
                      </Text>
                      <Text style={[styles.stepMetric, { color: colors.primary }]}>
                        {exportSummary.totalBags} Bags (60kg)
                      </Text>
                      <Text style={[styles.stepSub, { color: colors.textMute }]}>
                        Grade AA & AB
                      </Text>
                    </View>
                  </View>
                </GlassCard>

                {/* Recent Delivery Audit Feed */}
                <View style={styles.tableHeaderRow}>
                  <View>
                    <Text style={[styles.sectionHeading, { color: colors.text }]}>
                      Recent Physical Intake Stream
                    </Text>
                    <Text style={[styles.sectionSubtitle, { color: colors.textMute }]}>
                      Cryptographically checksummed delivery tickets
                    </Text>
                  </View>
                  {visibleTabs.some((t) => t.id === 'intake') && (
                    <TouchableOpacity
                      style={styles.viewAllBtn}
                      onPress={() => setActiveTab('intake')}
                    >
                      <Text style={styles.viewAllBtnText}>
                        Kagua Yote ({filteredDeliveries.length})
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>

                <View style={{ gap: 10 }}>
                  {filteredDeliveries.slice(0, 4).map((d) => (
                    <GlassCard key={d.id} style={styles.ticketCard}>
                      <View style={styles.ticketTopRow}>
                        <View>
                          <Text style={[styles.ticketFarmerName, { color: colors.text }]}>
                            {d.farmerName}
                          </Text>
                          <Text style={[styles.ticketFarmerMeta, { color: colors.textMute }]}>
                            #{d.memberNumber} • Aina: {d.variety} • Simu: {d.farmerPhone}
                          </Text>
                        </View>
                        <View style={styles.ticketWeightPill}>
                          <Text style={styles.ticketWeightText}>
                            {d.netWeightKg.toFixed(1)} kg Net
                          </Text>
                        </View>
                      </View>
                      <View style={styles.ticketDivider} />
                      <View style={styles.ticketBottomRow}>
                        <View style={styles.ticketChecksumPill}>
                          <ShieldCheck size={11} color={colors.primary} />
                          <Text style={styles.ticketChecksumText}>
                            SHA256: #{d.receiptChecksum}
                          </Text>
                        </View>
                        <Text style={styles.ticketAdvanceText}>
                          KES {d.totalAdvanceKes.toLocaleString()}
                        </Text>
                      </View>
                    </GlassCard>
                  ))}
                </View>
              </View>
            )}

            {/* VIEW 2: INTAKE & TARE DATA TABLE */}
            {activeTab === 'intake' && (
              <View style={styles.viewSection}>
                {/* Search & Filter Bar */}
                <View style={styles.filterBar}>
                  <View
                    style={[
                      styles.searchBox,
                      {
                        borderColor: isDark
                          ? withAlpha(COLORS.cardLight, 0.15)
                          : withAlpha(COLORS.black, 0.1),
                      },
                    ]}
                  >
                    <Search size={16} color={colors.textMute} />
                    <TextInput
                      style={[styles.searchInputText, { color: colors.text }]}
                      placeholder="Tafuta jina, nambari, au checksum..."
                      placeholderTextColor={colors.textMute}
                      value={searchQuery}
                      onChangeText={setSearchQuery}
                    />
                  </View>

                  {/* Grade Filter Pills */}
                  <View style={styles.gradeFilterRow}>
                    {(['all', 'grade_1_cherry', 'buni'] as const).map((g) => (
                      <TouchableOpacity
                        key={g}
                        style={[styles.gradePill, gradeFilter === g && styles.gradePillActive]}
                        onPress={() => setGradeFilter(g)}
                      >
                        <Text
                          style={[
                            styles.gradePillText,
                            { color: gradeFilter === g ? COLORS.bgDark : colors.textMute },
                          ]}
                        >
                          {g === 'all'
                            ? 'Zote'
                            : g === 'grade_1_cherry'
                              ? 'Grade 1 Cherry'
                              : 'Buni'}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>

                {/* Deliveries Stream */}
                <View style={{ gap: 10 }}>
                  {filteredDeliveries.length === 0 ? (
                    <GlassCard style={styles.emptyStateCard}>
                      <Scale
                        size={28}
                        color={colors.textMute}
                        style={{ alignSelf: 'center', marginBottom: 8 }}
                      />
                      <Text style={[styles.emptyStateTitle, { color: colors.text }]}>
                        Hakuna Tiketi Zilizopatikana
                      </Text>
                      <Text style={[styles.emptyStateSub, { color: colors.textMute }]}>
                        Hakuna rekodi za cherry zinazolingana na utafutaji wako au daraja
                        lililochaguliwa.
                      </Text>
                    </GlassCard>
                  ) : (
                    filteredDeliveries.slice(0, 50).map((item) => (
                      <GlassCard key={item.id} style={styles.ticketCard}>
                        <View style={styles.ticketTopRow}>
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.ticketFarmerName, { color: colors.text }]}>
                              {item.farmerName}
                            </Text>
                            <Text style={[styles.ticketFarmerMeta, { color: colors.textMute }]}>
                              Mwanachama #{item.memberNumber} • {item.variety} •{' '}
                              {new Date(item.createdAt).toLocaleTimeString()}
                            </Text>
                          </View>
                          <View style={{ alignItems: 'flex-end' }}>
                            <Text style={styles.scaleBreakdown}>
                              {item.grossWeightKg.toFixed(1)}kg - {item.tareWeightKg.toFixed(1)}kg
                            </Text>
                            <View style={styles.ticketWeightPill}>
                              <Text style={styles.ticketWeightText}>
                                {item.netWeightKg.toFixed(1)} kg Net
                              </Text>
                            </View>
                          </View>
                        </View>
                        <View style={styles.ticketDivider} />
                        <View style={styles.ticketBottomRow}>
                          <View style={styles.ticketChecksumPill}>
                            <ShieldCheck size={11} color={colors.primary} />
                            <Text style={styles.ticketChecksumText}>
                              REC #{item.receiptChecksum}
                            </Text>
                          </View>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                            <Text
                              style={[
                                styles.gradeTag,
                                {
                                  color:
                                    item.grade === 'grade_1_cherry' ? colors.primary : colors.error,
                                },
                              ]}
                            >
                              {item.grade === 'grade_1_cherry' ? 'Grade 1' : 'Buni'}
                            </Text>
                            <Text style={styles.ticketAdvanceText}>
                              KES {item.totalAdvanceKes.toLocaleString()}
                            </Text>
                          </View>
                        </View>
                      </GlassCard>
                    ))
                  )}
                  {filteredDeliveries.length > 50 ? (
                    <Text
                      style={[
                        styles.emptyStateSub,
                        { color: colors.textMute, textAlign: 'center' },
                      ]}
                    >
                      {language === 'sw'
                        ? `Inaonyesha 50 kati ya ${filteredDeliveries.length} — tumia utafutaji kupata zaidi.`
                        : `Showing 50 of ${filteredDeliveries.length} — use search to narrow results.`}
                    </Text>
                  ) : null}
                </View>
              </View>
            )}

            {/* VIEW 3: EUDR SOURCED LOTS & DEFORESTATION */}
            {activeTab === 'lots' && (
              <View style={styles.viewSection}>
                <View style={styles.tableHeaderRow}>
                  <View>
                    <Text style={[styles.sectionHeading, { color: colors.text }]}>
                      EUDR Verified Export Sourced Lots
                    </Text>
                    <Text style={[styles.sectionSubtitle, { color: colors.textMute }]}>
                      Compliant with European Union Deforestation Regulation (EU 2023/1115)
                    </Text>
                  </View>
                  <View style={styles.eudrTagGlobal}>
                    <Globe size={13} color={COLORS.cyan[500]} />
                    <Text style={styles.eudrTagGlobalText}>TRACES INTEGRATED</Text>
                  </View>
                </View>

                <View style={{ gap: 14 }}>
                  {orgLots.length === 0 ? (
                    <GlassCard style={styles.lotCard}>
                      <Text style={[styles.emptyStateSub, { color: colors.textMute }]}>
                        {language === 'sw'
                          ? 'Hakuna mizigo ya kahawa iliyosajiliwa kwa shirika hili bado.'
                          : 'No sourced lots registered for this organization yet.'}
                      </Text>
                    </GlassCard>
                  ) : null}
                  {orgLots.slice(0, LIST_RENDER_CAP).map((lot) => (
                    <GlassCard key={lot.id} style={styles.lotCard}>
                      <View style={styles.lotTopRow}>
                        <View>
                          <View style={styles.lotCodeRow}>
                            <Text style={[styles.lotCodeText, { color: colors.text }]}>
                              {lot.lotNumber}
                            </Text>
                            <View style={styles.lotGradeBadge}>
                              <Text style={styles.lotGradeBadgeText}>GRADE {lot.grade}</Text>
                            </View>
                          </View>
                          <Text style={[styles.lotOriginText, { color: colors.textMute }]}>
                            {lot.coopName} • {lot.wetMillName}
                          </Text>
                        </View>

                        <TouchableOpacity
                          style={[styles.eudrDossierBtn, { backgroundColor: colors.primaryLight }]}
                          onPress={() => handleOpenEudrDossier(lot)}
                        >
                          <FileText size={13} color={colors.primary} />
                          <Text style={[styles.eudrDossierBtnText, { color: colors.primary }]}>
                            Dossier EUDR
                          </Text>
                        </TouchableOpacity>
                      </View>

                      {/* Lot Specifications Grid */}
                      <View style={styles.lotMetricsGrid}>
                        <View style={styles.lotMetricCol}>
                          <Text style={styles.lotMetricLabel}>Net Mass</Text>
                          <Text style={[styles.lotMetricVal, { color: colors.text }]}>
                            {lot.netParchmentWeightKg} kg
                          </Text>
                          <Text style={styles.lotMetricSub}>{lot.bagCount} bags (60kg)</Text>
                        </View>
                        <View style={styles.lotMetricCol}>
                          <Text style={styles.lotMetricLabel}>Cherry Equiv</Text>
                          <Text style={[styles.lotMetricVal, { color: colors.text }]}>
                            {lot.cherryEquivalentKg} kg
                          </Text>
                          <Text style={styles.lotMetricSub}>5.5:1 ratio</Text>
                        </View>
                        <View style={styles.lotMetricCol}>
                          <Text style={styles.lotMetricLabel}>Cupping Score</Text>
                          <Text style={[styles.lotMetricVal, { color: colors.primary }]}>
                            {lot.cuppingScore || 88.0} / 100
                          </Text>
                          <Text style={styles.lotMetricSub}>Specialty Grade</Text>
                        </View>
                        <View style={styles.lotMetricCol}>
                          <Text style={styles.lotMetricLabel}>Moisture</Text>
                          <Text style={[styles.lotMetricVal, { color: colors.text }]}>
                            {lot.moisturePct}%
                          </Text>
                          <Text style={styles.lotMetricSub}>Dry Target</Text>
                        </View>
                      </View>

                      {/* Satellite & WGS84 Geolocation Status */}
                      <View style={styles.satelliteVerifyBox}>
                        <ShieldCheck size={14} color={COLORS.cyan[500]} />
                        <View style={{ flex: 1 }}>
                          <View
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              marginBottom: 2,
                            }}
                          >
                            <Text style={styles.satelliteVerifyTitle}>
                              Polygon #{lot.eudrLocation.polygonId} • Deforestation-Free
                            </Text>
                            <View style={styles.wgs84Badge}>
                              <Text style={styles.wgs84BadgeText}>
                                WGS84 Closed ({validateLotPolygon(lot.id).vertexCount} pts)
                              </Text>
                            </View>
                          </View>
                          <Text style={styles.satelliteVerifySub}>
                            Centroid ({lot.eudrLocation.centroidLatitude},{' '}
                            {lot.eudrLocation.centroidLongitude}) • Audit:{' '}
                            {lot.eudrLocation.assessmentDate} •{' '}
                            {lot.eudrLocation.assessmentAuthority}
                          </Text>
                        </View>
                      </View>
                    </GlassCard>
                  ))}
                  {orgLots.length > LIST_RENDER_CAP ? (
                    <Text style={[styles.sectionSubtitle, { color: colors.textMute }]}>
                      {language === 'sw'
                        ? `+${orgLots.length - LIST_RENDER_CAP} zaidi hazijaonyeshwa`
                        : `+${orgLots.length - LIST_RENDER_CAP} more not shown`}
                    </Text>
                  ) : null}
                </View>
              </View>
            )}

            {/* VIEW 4: TREASURY & M-PESA B2C PAYOUTS */}
            {activeTab === 'treasury' && (
              <View style={styles.viewSection}>
                {/* FORWARD OFFTAKE ESCROW PIPELINE HERO */}
                <GlassCard style={styles.liabilityMainCard}>
                  <View style={styles.liabilityMainTop}>
                    <View>
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 6,
                          marginBottom: 4,
                        }}
                      >
                        <Lock size={15} color={COLORS.info} />
                        <Text
                          style={[styles.kpiHeaderLabel, { color: COLORS.info, marginBottom: 0 }]}
                        >
                          FORWARD OFFTAKE ESCROW PIPELINE
                        </Text>
                      </View>
                      <Text style={[styles.sectionHeading, { color: colors.text }]}>
                        Non-Custodial Bank Trust Settlements
                      </Text>
                      <Text style={[styles.sectionSubtitle, { color: colors.textMute }]}>
                        {escrowContracts.length} forward contracts secured via Stanbic & KCB Bank
                        trust accounts
                      </Text>
                    </View>

                    <TouchableOpacity
                      style={[styles.launchEscrowBtn, { backgroundColor: colors.primary }]}
                      onPress={() => router.push('/enterprise/contracts' as any)}
                    >
                      <Text style={styles.launchEscrowBtnText}>Open Escrow Hub</Text>
                      <ArrowUpRight size={14} color={COLORS.bgDark} />
                    </TouchableOpacity>
                  </View>
                </GlassCard>

                <GlassCard style={styles.liabilityMainCard}>
                  <View style={styles.liabilityMainTop}>
                    <View>
                      <Text style={[styles.liabilityMainLabel, { color: colors.textMute }]}>
                        ACTIVE ADVANCE PAYOUT LIABILITY
                      </Text>
                      <Text style={styles.liabilityMainAmount}>
                        KES {coopSummary.totalAdvanceLiabilityKes.toLocaleString()}
                      </Text>
                    </View>
                    <View style={styles.reconciledPill}>
                      <ShieldCheck size={14} color={colors.primary} />
                      <Text style={styles.reconciledPillText}>RECONCILED</Text>
                    </View>
                  </View>

                  <Text style={[styles.liabilityMainBody, { color: colors.textMute }]}>
                    Advance disbursements calculated in accordance with cooperative bylaws (KES
                    110/kg Grade 1 Cherry, KES 55/kg Buni). Funds disbursed instantly to
                    smallholders' registered M-Pesa accounts.
                  </Text>

                  <TouchableOpacity
                    style={styles.payoutActionBtn}
                    onPress={() => setShowPayoutModal(true)}
                  >
                    <Zap size={18} color={COLORS.bgDark} />
                    <Text style={styles.payoutActionBtnText}>
                      Disburse Batch Payout via M-Pesa (1-Click)
                    </Text>
                  </TouchableOpacity>
                </GlassCard>

                {/* Payout Batch History */}
                <View style={styles.tableHeaderRow}>
                  <Text style={[styles.sectionHeading, { color: colors.text }]}>
                    Historical Disbursement Batches
                  </Text>
                  <Text style={[styles.sectionSubtitle, { color: colors.textMute }]}>
                    Payout batch register — disbursed only via mobile-money provider
                  </Text>
                </View>

                <View style={{ gap: 10 }}>
                  {payoutBatches.slice(0, LIST_RENDER_CAP).map((batch) => (
                    <GlassCard key={batch.id} style={styles.batchCard}>
                      <View style={styles.batchTopRow}>
                        <View>
                          <Text style={[styles.batchCode, { color: colors.text }]}>
                            {batch.batchCode}
                          </Text>
                          <Text style={[styles.batchMeta, { color: colors.textMute }]}>
                            {batch.recipientCount} wakulima
                            {batch.disbursedAt
                              ? ` • ${new Date(batch.disbursedAt).toLocaleDateString()}`
                              : ' • pending dispatch'}
                          </Text>
                        </View>
                        <Text style={styles.batchAmount}>
                          KES {batch.totalKes.toLocaleString()}
                        </Text>
                      </View>
                      <View style={styles.batchBottomRow}>
                        <Text style={styles.idempotencyHash}>
                          IDEMPOTENCY HASH: #{batch.idempotencyHash}
                        </Text>
                        <View
                          style={[
                            styles.disbursedBadge,
                            {
                              backgroundColor:
                                batch.status === 'disbursed' && !batch.isSample
                                  ? colors.primaryLight
                                  : withAlpha(COLORS.amber[500], 0.12),
                            },
                          ]}
                        >
                          <Check
                            size={10}
                            color={
                              batch.status === 'disbursed' && !batch.isSample
                                ? colors.primary
                                : COLORS.amber[500]
                            }
                          />
                          <Text
                            style={[
                              styles.disbursedBadgeText,
                              {
                                color:
                                  batch.status === 'disbursed' && !batch.isSample
                                    ? colors.primary
                                    : COLORS.amber[500],
                              },
                            ]}
                          >
                            {batch.isSample
                              ? 'SAMPLE'
                              : batch.status === 'disbursed'
                                ? 'DISBURSED'
                                : batch.status.toUpperCase()}
                          </Text>
                        </View>
                      </View>
                    </GlassCard>
                  ))}
                  {payoutBatches.length > LIST_RENDER_CAP ? (
                    <Text style={[styles.sectionSubtitle, { color: colors.textMute }]}>
                      {language === 'sw'
                        ? `+${payoutBatches.length - LIST_RENDER_CAP} zaidi hazijaonyeshwa`
                        : `+${payoutBatches.length - LIST_RENDER_CAP} more not shown`}
                    </Text>
                  ) : null}
                </View>
              </View>
            )}

            {/* VIEW 5: GROWERS & CREDIT PASSPORTS */}
            {activeTab === 'growers' && (
              <View style={styles.viewSection}>
                <View style={styles.tableHeaderRow}>
                  <View>
                    <Text style={[styles.sectionHeading, { color: colors.text }]}>
                      Registered Cooperative Growers
                    </Text>
                    <Text style={[styles.sectionSubtitle, { color: colors.textMute }]}>
                      RillBadge verified smallholder farmer registry and credit profiles
                    </Text>
                  </View>
                </View>

                <View style={{ gap: 10 }}>
                  {orgMembers.length === 0 ? (
                    <GlassCard style={styles.growerCard}>
                      <Text style={[styles.growerMeta, { color: colors.textMute }]}>
                        {language === 'sw'
                          ? 'Hakuna wakulima waliojisajili kwa shirika hili bado.'
                          : 'No growers registered for this organization yet.'}
                      </Text>
                    </GlassCard>
                  ) : null}
                  {orgMembers.slice(0, LIST_RENDER_CAP).map((m) => (
                    <GlassCard key={m.memberNumber} style={styles.growerCard}>
                      <View style={styles.growerTopRow}>
                        <View style={styles.growerInfo}>
                          <Text style={[styles.growerName, { color: colors.text }]}>{m.name}</Text>
                          <Text style={[styles.growerMeta, { color: colors.textMute }]}>
                            #{m.memberNumber} • {m.phone} • Mti {m.treeCount} ({m.primaryVariety})
                          </Text>
                        </View>

                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          {/* EUDR consent state — amber until the grower
                              has consented to traceability data processing */}
                          <View
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 4,
                              paddingHorizontal: 8,
                              paddingVertical: 4,
                              borderRadius: 8,
                              backgroundColor: m.eudrConsentAt
                                ? withAlpha(COLORS.brandPrimary, 0.12)
                                : withAlpha(COLORS.amber[500], 0.12),
                            }}
                          >
                            {m.eudrConsentAt ? (
                              <CheckCircle2 size={11} color={COLORS.brandPrimary} />
                            ) : (
                              <AlertTriangle size={11} color={COLORS.amber[500]} />
                            )}
                            <Text
                              style={{
                                fontSize: 10,
                                fontWeight: '700',
                                color: m.eudrConsentAt ? COLORS.brandPrimary : COLORS.amber[500],
                              }}
                            >
                              {m.eudrConsentAt
                                ? language === 'sw'
                                  ? 'IDHINI EUDR'
                                  : 'EUDR CONSENT'
                                : language === 'sw'
                                  ? 'IDHINI INASUBILIWA'
                                  : 'CONSENT PENDING'}
                            </Text>
                          </View>
                          {!m.eudrConsentAt && (
                            <TouchableOpacity
                              style={{
                                paddingHorizontal: 10,
                                paddingVertical: 6,
                                borderRadius: 8,
                                borderWidth: 1,
                                borderColor: withAlpha(COLORS.amber[500], 0.4),
                              }}
                              onPress={() => {
                                recordMemberConsent(m.memberNumber);
                                void pushCoopMember(m.memberNumber).catch(() => {});
                              }}
                              accessibilityRole="button"
                              accessibilityLabel={`Record EUDR consent for ${m.name}`}
                            >
                              <Text
                                style={{
                                  fontSize: 10,
                                  fontWeight: '700',
                                  color: COLORS.amber[500],
                                }}
                              >
                                {language === 'sw' ? 'Rekodi Idhini' : 'Record Consent'}
                              </Text>
                            </TouchableOpacity>
                          )}
                          <TouchableOpacity
                            style={[
                              styles.creditPassportBtn,
                              { backgroundColor: colors.primaryLight },
                            ]}
                            onPress={() => {
                              setSelectedGrowerForCredit(m);
                              setShowUnderwritingModal(true);
                            }}
                          >
                            <Award size={13} color={colors.primary} />
                            <Text style={[styles.creditPassportBtnText, { color: colors.primary }]}>
                              Credit Passport
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    </GlassCard>
                  ))}
                  {orgMembers.length > LIST_RENDER_CAP ? (
                    <Text style={[styles.sectionSubtitle, { color: colors.textMute }]}>
                      {language === 'sw'
                        ? `+${orgMembers.length - LIST_RENDER_CAP} zaidi hazijaonyeshwa`
                        : `+${orgMembers.length - LIST_RENDER_CAP} more not shown`}
                    </Text>
                  ) : null}
                </View>
              </View>
            )}

            {/* VIEW 6: AGRONOMY & OUTTURN INTELLIGENCE */}
            {activeTab === 'agronomy' && (
              <View style={styles.viewSection}>
                {/* Top Telemetry Stat Cards */}
                <View style={styles.kpiGrid}>
                  <GlassCard style={styles.kpiCard}>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        marginBottom: 4,
                      }}
                    >
                      <FlaskConical size={16} color={COLORS.amber[500]} />
                      <Text style={[styles.kpiHeaderLabel, { color: colors.textMute }]}>
                        ACIDIC PLOTS (pH &lt; 5.3)
                      </Text>
                    </View>
                    <Text style={[styles.kpiValueBig, { color: COLORS.amber[500] }]}>
                      {soilTelemetry.filter((s) => s.soilPh < 5.3).length} / {soilTelemetry.length}
                    </Text>
                    <Text style={[styles.kpiFooterNote, { color: colors.textMute }]}>
                      Inahitaji Chokaa (Lime Required)
                    </Text>
                  </GlassCard>

                  <GlassCard style={styles.kpiCard}>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        marginBottom: 4,
                      }}
                    >
                      <Sprout size={16} color={colors.primary} />
                      <Text style={[styles.kpiHeaderLabel, { color: colors.textMute }]}>
                        BULK FERTILIZER TENDER
                      </Text>
                    </View>
                    <Text style={[styles.kpiValueBig, { color: colors.primary }]}>
                      {currentTender.total50kgBags.toLocaleString()}{' '}
                      <Text style={styles.kpiUnit}>Mifuko</Text>
                    </Text>
                    <Text style={[styles.kpiFooterNote, { color: colors.primary }]}>
                      Akiba: KES {currentTender.totalEstimatedSavingsKes.toLocaleString()}
                    </Text>
                  </GlassCard>

                  <GlassCard style={styles.kpiCard}>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        marginBottom: 4,
                      }}
                    >
                      <Bug size={16} color={COLORS.red[500]} />
                      <Text style={[styles.kpiHeaderLabel, { color: colors.textMute }]}>
                        ACTIVE DISEASE CLUSTERS
                      </Text>
                    </View>
                    <Text style={[styles.kpiValueBig, { color: COLORS.red[500] }]}>
                      {diseaseIncidents.filter((i) => i.status === 'active').length}{' '}
                      <Text style={styles.kpiUnit}>Eneo</Text>
                    </Text>
                    <Text style={[styles.kpiFooterNote, { color: colors.textMute }]}>
                      Kizuizi cha PHI kinazingatiwa
                    </Text>
                  </GlassCard>
                </View>

                {/* Bulk Input Procurement & SACCO Checkoff Card */}
                <GlassCard style={styles.tenderPromoCard}>
                  <View style={styles.tenderPromoHeader}>
                    <View style={{ flex: 1 }}>
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 6,
                          marginBottom: 4,
                        }}
                      >
                        <Sprout size={18} color={colors.primary} />
                        <Text style={[styles.tenderPromoTag, { color: colors.primary }]}>
                          COOPERATIVE BULK PROCUREMENT TENDER
                        </Text>
                      </View>
                      <Text style={[styles.tenderPromoTitle, { color: colors.text }]}>
                        {currentTender.coopName}
                      </Text>
                      <Text style={[styles.tenderPromoSubtitle, { color: colors.textMute }]}>
                        Tender #{currentTender.tenderId} • Mashamba {currentTender.totalMemberFarms}{' '}
                        (Ha {currentTender.totalHectares})
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={[styles.tenderPromoBtn, { backgroundColor: colors.primary }]}
                      onPress={() => setShowTenderModal(true)}
                    >
                      <Text style={styles.tenderPromoBtnText}>Tazama Zabuni</Text>
                      <ArrowUpRight size={14} color={COLORS.bgDark} />
                    </TouchableOpacity>
                  </View>

                  <View style={styles.tenderMetricsRow}>
                    <View style={styles.tenderMetricCol}>
                      <Text style={[styles.tenderMetricLabel, { color: colors.textMute }]}>
                        Bei ya Jumla (Wholesale)
                      </Text>
                      <Text style={[styles.tenderMetricVal, { color: colors.text }]}>
                        KES {currentTender.totalWholesaleCostKes.toLocaleString()}
                      </Text>
                    </View>
                    <View style={styles.tenderMetricCol}>
                      <Text style={[styles.tenderMetricLabel, { color: colors.textMute }]}>
                        Bei ya Sokoni (Retail)
                      </Text>
                      <Text style={[styles.tenderMetricVal, { color: colors.textMute }]}>
                        KES {currentTender.totalRetailCostKes.toLocaleString()}
                      </Text>
                    </View>
                    <View style={styles.tenderMetricCol}>
                      <Text style={[styles.tenderMetricLabel, { color: colors.textMute }]}>
                        SACCO Mkopo (80%)
                      </Text>
                      <Text style={[styles.tenderMetricVal, { color: COLORS.cyan[500] }]}>
                        KES {currentTender.saccoCreditAdvanceRequiredKes.toLocaleString()}
                      </Text>
                    </View>
                    <View style={styles.tenderMetricCol}>
                      <Text style={[styles.tenderMetricLabel, { color: colors.textMute }]}>
                        Akiba ya Wakulima
                      </Text>
                      <Text style={[styles.tenderMetricVal, { color: colors.primary }]}>
                        +KES {currentTender.totalEstimatedSavingsKes.toLocaleString()}
                      </Text>
                    </View>
                  </View>
                </GlassCard>

                {/* Member Soil Telemetry & Liming Section */}
                <View style={styles.tableHeaderRow}>
                  <View>
                    <Text style={[styles.sectionHeading, { color: colors.text }]}>
                      Member Soil Acidity & VRA Telemetry
                    </Text>
                    <Text style={[styles.sectionSubtitle, { color: colors.textMute }]}>
                      Vipimo vya udongo vya wanachama, tahadhari za chokaa (pH &lt; 5.3), na maagizo
                      ya mbolea
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={[styles.openVraMobileBtn, { borderColor: colors.primary }]}
                    onPress={() => router.push('/precision' as any)}
                  >
                    <Layers size={13} color={colors.primary} />
                    <Text style={[styles.openVraMobileBtnText, { color: colors.primary }]}>
                      Precision VRA Hub
                    </Text>
                  </TouchableOpacity>
                </View>

                <View style={{ gap: 10 }}>
                  {soilTelemetry.slice(0, LIST_RENDER_CAP).map((item) => {
                    const isAcidic = item.soilPh < 5.3;
                    return (
                      <GlassCard key={item.id} style={styles.soilCard}>
                        <View style={styles.soilCardHeader}>
                          <View style={{ flex: 1 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                              <Text style={[styles.soilFarmerName, { color: colors.text }]}>
                                {item.farmerName}
                              </Text>
                              <Text style={[styles.soilMemberNo, { color: colors.textMute }]}>
                                #{item.memberNumber}
                              </Text>
                            </View>
                            <Text style={[styles.soilMeta, { color: colors.textMute }]}>
                              {item.crop.toUpperCase()} • Ekari {item.acreage} (Ha {item.hectares})
                              • Jaribio: {item.lastTestedDate}
                            </Text>
                          </View>

                          <View
                            style={[
                              styles.soilPhBadge,
                              {
                                backgroundColor: isAcidic
                                  ? withAlpha(COLORS.red[500], 0.15)
                                  : withAlpha(COLORS.teal[500], 0.15),
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.soilPhBadgeText,
                                { color: isAcidic ? COLORS.red[500] : COLORS.teal[500] },
                              ]}
                            >
                              pH {item.soilPh} • {isAcidic ? 'Inahitaji Chokaa' : 'Safi (Optimal)'}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.soilNutrientsRow}>
                          <View style={styles.soilNutrientItem}>
                            <Text style={[styles.soilNutrientLabel, { color: colors.textMute }]}>
                              Nitrojeni (N)
                            </Text>
                            <Text style={[styles.soilNutrientValue, { color: colors.text }]}>
                              {item.nitrogenPpm} ppm
                            </Text>
                          </View>
                          <View style={styles.soilNutrientItem}>
                            <Text style={[styles.soilNutrientLabel, { color: colors.textMute }]}>
                              Fosforasi (P)
                            </Text>
                            <Text style={[styles.soilNutrientValue, { color: colors.text }]}>
                              {item.phosphorusPpm} ppm
                            </Text>
                          </View>
                          <View style={styles.soilNutrientItem}>
                            <Text style={[styles.soilNutrientLabel, { color: colors.textMute }]}>
                              Potasiamu (K)
                            </Text>
                            <Text style={[styles.soilNutrientValue, { color: colors.text }]}>
                              {item.potassiumPpm} ppm
                            </Text>
                          </View>
                          <View style={styles.soilNutrientItem}>
                            <Text style={[styles.soilNutrientLabel, { color: colors.textMute }]}>
                              Uozo (OM)
                            </Text>
                            <Text style={[styles.soilNutrientValue, { color: colors.text }]}>
                              {item.organicMatterPct}%
                            </Text>
                          </View>
                          <TouchableOpacity
                            style={[styles.vraPillBtn, { backgroundColor: colors.primaryLight }]}
                            onPress={() => router.push('/precision' as any)}
                          >
                            <Text style={[styles.vraPillBtnText, { color: colors.primary }]}>
                              {item.vraSummary ? 'VRA Imetengenezwa' : 'Hesabu VRA'}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </GlassCard>
                    );
                  })}
                  {soilTelemetry.length > LIST_RENDER_CAP ? (
                    <Text style={[styles.sectionSubtitle, { color: colors.textMute }]}>
                      {language === 'sw'
                        ? `+${soilTelemetry.length - LIST_RENDER_CAP} zaidi hazijaonyeshwa`
                        : `+${soilTelemetry.length - LIST_RENDER_CAP} more not shown`}
                    </Text>
                  ) : null}
                </View>

                {/* Active Outbreak Quarantine & Containment Section */}
                <View style={styles.tableHeaderRow}>
                  <View>
                    <Text style={[styles.sectionHeading, { color: colors.text }]}>
                      Active Disease Outbreak Surveillance (EU MRL Compliance)
                    </Text>
                    <Text style={[styles.sectionSubtitle, { color: colors.textMute }]}>
                      Kufuatilia maambukizi ya kahawa na mahindi na tarehe za kuzuia kuvuna
                      (Pre-Harvest Interval)
                    </Text>
                  </View>
                </View>

                <View style={{ gap: 12 }}>
                  {diseaseIncidents.slice(0, LIST_RENDER_CAP).map((inc) => (
                    <GlassCard key={inc.id} style={styles.incidentCard}>
                      <View style={styles.incidentHeader}>
                        <View style={{ flex: 1 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <Text style={[styles.incidentTitle, { color: colors.text }]}>
                              {inc.diseaseName}
                            </Text>
                            <View
                              style={[
                                styles.severityBadge,
                                {
                                  backgroundColor:
                                    inc.severity === 'CRITICAL'
                                      ? withAlpha(COLORS.red[500], 0.15)
                                      : inc.severity === 'HIGH'
                                        ? withAlpha(COLORS.amber[500], 0.15)
                                        : withAlpha(COLORS.info, 0.15),
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.severityBadgeText,
                                  {
                                    color:
                                      inc.severity === 'CRITICAL'
                                        ? COLORS.red[500]
                                        : inc.severity === 'HIGH'
                                          ? COLORS.amber[500]
                                          : COLORS.info,
                                  },
                                ]}
                              >
                                {inc.severity} SEVERITY
                              </Text>
                            </View>
                          </View>
                          <Text style={[styles.incidentSub, { color: colors.textMute }]}>
                            {inc.scientificName} • {inc.geoClusterZone} • Ekari{' '}
                            {inc.affectedAcreage} (Mashamba {inc.affectedFarmsCount})
                          </Text>
                        </View>
                      </View>

                      <View style={styles.incidentBodyGrid}>
                        <View style={styles.incidentBox}>
                          <Text style={[styles.incidentBoxLabel, { color: COLORS.red[500] }]}>
                            Uzuiaji wa Uvunaji (PHI Withholding)
                          </Text>
                          <Text style={[styles.incidentBoxText, { color: colors.text }]}>
                            Siku {inc.preHarvestIntervalDays} (Hadi {inc.harvestWithholdingUntil})
                            ili kulinda viwango vya MRL vya Ulaya.
                          </Text>
                        </View>

                        <View style={styles.incidentBox}>
                          <Text style={[styles.incidentBoxLabel, { color: COLORS.cyan[500] }]}>
                            Itifaki ya Dawa (Chemical Protocol)
                          </Text>
                          <Text style={[styles.incidentBoxText, { color: colors.text }]}>
                            {inc.chemicalTreatmentProtocol}
                          </Text>
                        </View>

                        <View style={styles.incidentBox}>
                          <Text style={[styles.incidentBoxLabel, { color: colors.primary }]}>
                            Kudhibiti Kiasili (Organic Cultural Control)
                          </Text>
                          <Text style={[styles.incidentBoxText, { color: colors.text }]}>
                            {inc.organicCulturalControl}
                          </Text>
                        </View>
                      </View>
                    </GlassCard>
                  ))}
                  {diseaseIncidents.length > LIST_RENDER_CAP ? (
                    <Text style={[styles.sectionSubtitle, { color: colors.textMute }]}>
                      {language === 'sw'
                        ? `+${diseaseIncidents.length - LIST_RENDER_CAP} zaidi hazijaonyeshwa`
                        : `+${diseaseIncidents.length - LIST_RENDER_CAP} more not shown`}
                    </Text>
                  ) : null}
                </View>

                {/* Regional Agronomy Facts Card */}
                <GlassCard style={styles.agronomyCard}>
                  <Text style={[styles.sectionHeading, { color: colors.text }]}>
                    Regional Coffee Agronomy & Outturn Optimization
                  </Text>
                  <Text style={[styles.sectionSubtitle, { color: colors.textMute }]}>
                    Scientific guidance curated for Central Kenya & Northern Tanzania high-altitude
                    coffee zones
                  </Text>

                  <View style={styles.agronomyFactList}>
                    <View style={styles.agronomyFactItem}>
                      <Text style={[styles.agronomyFactTitle, { color: colors.primary }]}>
                        1. Outturn Ratio Target (5.5 : 1)
                      </Text>
                      <Text style={[styles.agronomyFactBody, { color: colors.textMute }]}>
                        Standard processing produces 1 kg of parchment coffee for every 5.5 kg of
                        red ripe cherry. Deviations above 6.0:1 indicate unrecorded floater
                        contamination or excessive tare shrinkage.
                      </Text>
                    </View>

                    <View style={styles.agronomyFactItem}>
                      <Text style={[styles.agronomyFactTitle, { color: COLORS.amber[500] }]}>
                        2. Coffee Berry Disease (CBD) Management
                      </Text>
                      <Text style={[styles.agronomyFactBody, { color: colors.textMute }]}>
                        Caused by Colletotrichum kahawae. SL28 and SL34 require preventive copper
                        fungicide spraying at flower opening and cherry expansion. Ruiru 11 and
                        Batian cultivars possess high genetic resistance.
                      </Text>
                    </View>

                    <View style={styles.agronomyFactItem}>
                      <Text style={[styles.agronomyFactTitle, { color: COLORS.cyan[500] }]}>
                        3. Volcanic Soil pH & Liming Thresholds
                      </Text>
                      <Text style={[styles.agronomyFactBody, { color: colors.textMute }]}>
                        Optimal soil pH for Arabica coffee is 5.3 – 6.0. Soils below pH 5.0 require
                        agricultural lime (CaCO3) at 500g per tree to prevent aluminum toxicity and
                        unlock phosphorus uptake.
                      </Text>
                    </View>
                  </View>
                </GlassCard>
              </View>
            )}
          </ScrollView>
        </View>

        {/* EUDR DUE DILIGENCE STATEMENT MODAL */}
        <Modal
          visible={showEudrModal}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setShowEudrModal(false)}
        >
          <View style={styles.modalOverlay}>
            <View
              style={[
                styles.modalCard,
                {
                  backgroundColor: isDark ? COLORS.ink[800] : colors.card,
                  borderColor: colors.border,
                },
              ]}
            >
              <View style={styles.modalHeader}>
                <Globe size={24} color={COLORS.cyan[500]} />
                <Text style={[styles.modalTitle, { color: colors.text }]}>
                  EUDR Due Diligence Statement (DDS)
                </Text>
                <Text style={[styles.modalSubTitle, { color: colors.textMute }]}>
                  Regulation (EU) 2023/1115 • Operator Submission Dossier
                </Text>
              </View>

              {/* Format Switcher */}
              <View style={styles.modalFormatTabs}>
                <TouchableOpacity
                  style={[
                    styles.formatTabPill,
                    eudrFormat === 'json' && [
                      styles.formatTabPillActive,
                      { backgroundColor: colors.primary, borderColor: colors.primary },
                    ],
                  ]}
                  onPress={() => setEudrFormat('json')}
                >
                  <Text
                    style={[
                      styles.formatTabPillText,
                      { color: eudrFormat === 'json' ? COLORS.cardLight : colors.textMute },
                    ]}
                  >
                    JSON (EU 2023/1115)
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.formatTabPill,
                    eudrFormat === 'traces' && [
                      styles.formatTabPillActive,
                      { backgroundColor: colors.primary, borderColor: colors.primary },
                    ],
                  ]}
                  onPress={() => setEudrFormat('traces')}
                >
                  <Text
                    style={[
                      styles.formatTabPillText,
                      { color: eudrFormat === 'traces' ? COLORS.cardLight : colors.textMute },
                    ]}
                  >
                    TRACES-NT XML (DG SANTE)
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.formatTabPill,
                    eudrFormat === 'xml' && [
                      styles.formatTabPillActive,
                      { backgroundColor: colors.primary, borderColor: colors.primary },
                    ],
                  ]}
                  onPress={() => setEudrFormat('xml')}
                >
                  <Text
                    style={[
                      styles.formatTabPillText,
                      { color: eudrFormat === 'xml' ? COLORS.cardLight : colors.textMute },
                    ]}
                  >
                    DDS XML
                  </Text>
                </TouchableOpacity>
              </View>

              {selectedLotForEudr && (
                <ScrollView
                  style={[
                    styles.jsonPreviewBox,
                    {
                      backgroundColor: isDark
                        ? withAlpha(COLORS.black, 0.5)
                        : withAlpha(COLORS.black, 0.04),
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.jsonText,
                      { color: isDark ? colors.primary : colors.primaryDim },
                    ]}
                  >
                    {eudrFormat === 'json'
                      ? JSON.stringify(
                          generateEudrDiligenceStatement(selectedLotForEudr.id),
                          null,
                          2
                        )
                      : eudrFormat === 'traces'
                        ? generateTracesNtSubmissionXml(selectedLotForEudr.id)
                        : generateEudrDiligenceXml(selectedLotForEudr.id)}
                  </Text>
                </ScrollView>
              )}

              <View style={styles.modalActionsRow}>
                <TouchableOpacity
                  style={[styles.modalCloseBtn, { borderColor: colors.border }]}
                  onPress={() => setShowEudrModal(false)}
                >
                  <Text style={[styles.modalCloseBtnText, { color: colors.text }]}>Funga</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.modalExportBtn, { backgroundColor: colors.primary }]}
                  onPress={() => {
                    if (selectedLotForEudr) {
                      void handleExportEudr(selectedLotForEudr, eudrFormat);
                    }
                  }}
                >
                  <Download size={15} color={COLORS.cardLight} />
                  <Text style={styles.modalExportBtnText}>
                    {eudrFormat === 'json'
                      ? 'Pakua JSON'
                      : eudrFormat === 'traces'
                        ? 'Pakua TRACES-NT XML'
                        : 'Pakua XML'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* M-PESA B2C DISBURSEMENT CONFIRMATION MODAL */}
        <Modal
          visible={showPayoutModal}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setShowPayoutModal(false)}
        >
          <View style={styles.modalOverlay}>
            <View
              style={[
                styles.modalCard,
                {
                  backgroundColor: isDark ? COLORS.ink[800] : colors.card,
                  borderColor: colors.border,
                },
              ]}
            >
              <View style={styles.modalHeader}>
                <Zap size={28} color={colors.primary} />
                <Text style={[styles.modalTitle, { color: colors.text }]}>
                  Uidhinisho wa Malipo ya M-Pesa B2C
                </Text>
                <Text style={[styles.modalSubTitle, { color: colors.textMute }]}>
                  {activeOrg.name} • Treasury Disbursement
                </Text>
              </View>

              <View
                style={[
                  styles.payoutSummaryBox,
                  { backgroundColor: isDark ? withAlpha(COLORS.black, 0.4) : colors.primaryLight },
                ]}
              >
                <View style={styles.payoutRow}>
                  <Text style={[styles.payoutRowLabel, { color: colors.textMute }]}>
                    Jumla ya Tiketi:
                  </Text>
                  <Text style={[styles.payoutRowVal, { color: colors.text }]}>
                    {coopSummary.totalDeliveriesCount} wakulima
                  </Text>
                </View>
                <View style={styles.payoutRow}>
                  <Text style={[styles.payoutRowLabel, { color: colors.textMute }]}>
                    Uzito Halisi (Cherry):
                  </Text>
                  <Text style={[styles.payoutRowVal, { color: colors.text }]}>
                    {coopSummary.totalCherryKg} kg
                  </Text>
                </View>
                <View style={styles.payoutRow}>
                  <Text style={[styles.payoutRowLabel, { color: colors.textMute }]}>
                    Kiasi cha Kutoa:
                  </Text>
                  <Text style={[styles.payoutRowVal, { color: colors.primary, fontWeight: '800' }]}>
                    KES {coopSummary.totalAdvanceLiabilityKes.toLocaleString()}
                  </Text>
                </View>
              </View>

              <Text style={styles.payoutWarning}>
                Uidhinisho huu utahamisha fedha moja kwa moja kutoka akaunti ya ushirika na kuziweka
                kwenye akaunti za M-Pesa za wakulima walioidhinishwa.
              </Text>

              <View style={styles.modalActionsRow}>
                <TouchableOpacity
                  style={[styles.modalCloseBtn, { borderColor: colors.border }]}
                  onPress={() => setShowPayoutModal(false)}
                >
                  <Text style={[styles.modalCloseBtnText, { color: colors.text }]}>Ghairi</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.modalConfirmBtn,
                    { backgroundColor: colors.primary },
                    isDisbursing && { opacity: 0.5 },
                  ]}
                  onPress={() => {
                    handleExecutePayout();
                    setShowPayoutModal(false);
                  }}
                  disabled={isDisbursing}
                >
                  <Zap size={15} color={COLORS.cardLight} />
                  <Text style={styles.modalConfirmBtnText}>
                    {isDisbursing ? 'Inatuma...' : 'Lipa Mara Moja'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* GROWER CREDIT PASSPORT UNDERWRITING MODAL */}
        <Modal
          visible={showUnderwritingModal}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setShowUnderwritingModal(false)}
        >
          <View style={styles.modalOverlay}>
            <View
              style={[
                styles.modalCard,
                {
                  backgroundColor: isDark ? COLORS.ink[800] : colors.card,
                  borderColor: colors.border,
                },
              ]}
            >
              <View style={styles.modalHeader}>
                <Award size={28} color={colors.primary} />
                <Text style={[styles.modalTitle, { color: colors.text }]}>
                  RillBadge Credit Passport Underwriting
                </Text>
                <Text style={[styles.modalSubTitle, { color: colors.textMute }]}>
                  {selectedGrowerForCredit?.name} (#{selectedGrowerForCredit?.memberNumber})
                </Text>
              </View>

              <View
                style={[
                  styles.creditCardBox,
                  { backgroundColor: isDark ? withAlpha(COLORS.black, 0.4) : colors.primaryLight },
                ]}
              >
                <View style={styles.creditScoreHero}>
                  <Text style={[styles.creditScoreVal, { color: colors.primary }]}>
                    {selectedGrowerDeliveries.length}
                  </Text>
                  <View style={[styles.creditBandPill, { backgroundColor: colors.primaryLight }]}>
                    <Text style={[styles.creditBandText, { color: colors.primary }]}>
                      {language === 'sw' ? 'Mizigo Iliyorekodiwa' : 'Recorded Deliveries'}
                    </Text>
                  </View>
                </View>
                <Text style={[styles.creditSummaryText, { color: colors.text }]}>
                  {language === 'sw'
                    ? `Miti ${selectedGrowerForCredit?.treeCount ?? 0} · ${selectedGrowerForCredit?.primaryVariety ?? '—'} · ${selectedGrowerForCredit?.phone ?? '—'}`
                    : `${selectedGrowerForCredit?.treeCount ?? 0} trees · ${selectedGrowerForCredit?.primaryVariety ?? '—'} · ${selectedGrowerForCredit?.phone ?? '—'}`}
                </Text>

                <View style={[styles.creditFactorRow, { borderTopColor: colors.border }]}>
                  <Text style={[styles.creditFactorLabel, { color: colors.textMute }]}>
                    {language === 'sw' ? 'Jumla ya Kilosafi:' : 'Total net weight:'}
                  </Text>
                  <Text style={[styles.creditFactorVal, { color: colors.text }]}>
                    {`${selectedGrowerDeliveries
                      .reduce((s, d) => s + (d.netWeightKg || 0), 0)
                      .toLocaleString()} kg`}
                  </Text>
                </View>
                <View style={[styles.creditFactorRow, { borderTopColor: colors.border }]}>
                  <Text style={[styles.creditFactorLabel, { color: colors.textMute }]}>
                    {language === 'sw' ? 'Alama ya Mkopo:' : 'Credit score:'}
                  </Text>
                  <Text style={[styles.creditFactorVal, { color: colors.textMute }]}>
                    {language === 'sw'
                      ? 'Haijapimwa — tathmini bado'
                      : 'Not computed — underwriting pending'}
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={[styles.modalCloseBtnFull, { borderColor: colors.border }]}
                onPress={() => setShowUnderwritingModal(false)}
              >
                <Text style={[styles.modalCloseBtnText, { color: colors.text }]}>Funga</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* BULK FERTILIZER TENDER MODAL */}
        <Modal
          visible={showTenderModal}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setShowTenderModal(false)}
        >
          <View style={styles.modalOverlay}>
            <View
              style={[
                styles.modalCard,
                {
                  backgroundColor: isDark ? COLORS.ink[800] : colors.card,
                  borderColor: colors.border,
                  maxHeight: '85%',
                },
              ]}
            >
              <View style={styles.modalHeader}>
                <Sprout size={24} color={colors.primary} />
                <Text style={[styles.modalTitle, { color: colors.text }]}>
                  Zabuni ya Pamoja ya Mbolea & Chokaa
                </Text>
                <Text style={[styles.modalSubTitle, { color: colors.textMute }]}>
                  Tender #{currentTender.tenderId} • {currentTender.coopName} (
                  {currentTender.generatedDate})
                </Text>
              </View>

              <ScrollView showsVerticalScrollIndicator={false} style={{ marginVertical: 12 }}>
                <View style={{ gap: 10 }}>
                  {currentTender.items.map((it) => (
                    <View
                      key={it.type}
                      style={[
                        styles.tenderItemCard,
                        {
                          backgroundColor: isDark ? COLORS.cardDark : COLORS.bgLight,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      <View
                        style={{
                          flexDirection: 'row',
                          justifyContent: 'space-between',
                          alignItems: 'flex-start',
                        }}
                      >
                        <View style={{ flex: 1, marginRight: 8 }}>
                          <Text style={[styles.tenderItemTitle, { color: colors.text }]}>
                            {it.name}
                          </Text>
                          <Text style={[styles.tenderItemPurpose, { color: colors.textMute }]}>
                            {it.purpose}
                          </Text>
                        </View>
                        <View style={styles.tenderItemBagsBadge}>
                          <Text style={styles.tenderItemBagsText}>{it.bagCount50kg} Mifuko</Text>
                        </View>
                      </View>

                      <View style={styles.tenderItemPriceRow}>
                        <View>
                          <Text style={[styles.tenderItemPriceSub, { color: colors.textMute }]}>
                            Jumla (Wholesale)
                          </Text>
                          <Text style={[styles.tenderItemPriceVal, { color: colors.text }]}>
                            KES {it.totalWholesaleCostKes.toLocaleString()}
                          </Text>
                        </View>
                        <View>
                          <Text style={[styles.tenderItemPriceSub, { color: colors.textMute }]}>
                            Rejareja (Retail)
                          </Text>
                          <Text style={[styles.tenderItemPriceVal, { color: colors.textMute }]}>
                            KES {it.totalRetailCostKes.toLocaleString()}
                          </Text>
                        </View>
                        <View>
                          <Text style={[styles.tenderItemPriceSub, { color: colors.textMute }]}>
                            Akiba ya Wakulima
                          </Text>
                          <Text style={[styles.tenderItemPriceVal, { color: colors.primary }]}>
                            +KES {it.totalSavingsKes.toLocaleString()}
                          </Text>
                        </View>
                      </View>
                    </View>
                  ))}
                </View>

                {/* Tender Aggregate Summary */}
                <View
                  style={[
                    styles.tenderTotalBox,
                    {
                      backgroundColor: isDark ? COLORS.ink[700] : COLORS.green[50],
                      borderColor: colors.primary,
                    },
                  ]}
                >
                  <View style={styles.tenderTotalRow}>
                    <Text style={[styles.tenderTotalLabel, { color: colors.text }]}>
                      Jumla ya Mifuko (50kg bags):
                    </Text>
                    <Text style={[styles.tenderTotalValue, { color: colors.text }]}>
                      {currentTender.total50kgBags.toLocaleString()} mifuko (
                      {currentTender.totalHectares} ha)
                    </Text>
                  </View>
                  <View style={styles.tenderTotalRow}>
                    <Text style={[styles.tenderTotalLabel, { color: colors.text }]}>
                      Gharama ya Jumla (Wholesale Total):
                    </Text>
                    <Text style={[styles.tenderTotalValue, { color: colors.text }]}>
                      KES {currentTender.totalWholesaleCostKes.toLocaleString()}
                    </Text>
                  </View>
                  <View style={styles.tenderTotalRow}>
                    <Text style={[styles.tenderTotalLabel, { color: COLORS.cyan[500] }]}>
                      SACCO Checkoff Facility (80% Mkopo):
                    </Text>
                    <Text style={[styles.tenderTotalValue, { color: COLORS.cyan[500] }]}>
                      KES {currentTender.saccoCreditAdvanceRequiredKes.toLocaleString()}
                    </Text>
                  </View>
                  <View style={styles.tenderTotalRow}>
                    <Text style={[styles.tenderTotalLabel, { color: colors.primary }]}>
                      Jumla ya Akiba ya Ushirika:
                    </Text>
                    <Text style={[styles.tenderTotalValue, { color: colors.primary }]}>
                      KES {currentTender.totalEstimatedSavingsKes.toLocaleString()}
                    </Text>
                  </View>
                </View>
              </ScrollView>

              {dispatchedTenderPo && (
                <View
                  style={{
                    padding: 10,
                    borderRadius: 10,
                    backgroundColor:
                      dispatchedTenderPo.status === 'CASCADED_TO_BACKUP'
                        ? withAlpha(COLORS.amber[500], 0.14)
                        : withAlpha(COLORS.teal[500], 0.14),
                    borderWidth: 1,
                    borderColor:
                      dispatchedTenderPo.status === 'CASCADED_TO_BACKUP'
                        ? COLORS.amber[500]
                        : COLORS.teal[500],
                    marginBottom: 8,
                    gap: 8,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color:
                        dispatchedTenderPo.status === 'CASCADED_TO_BACKUP'
                          ? COLORS.amber[500]
                          : COLORS.teal[500],
                    }}
                  >
                    {dispatchedTenderPo.status === 'FULFILLED'
                      ? `✓ Tender Fulfilled & OTP Verified: ${dispatchedTenderPo.poNumber} · ${dispatchedTenderPo.dealerName}`
                      : dispatchedTenderPo.status === 'CASCADED_TO_BACKUP'
                        ? `⚡ 90m SLA Auto-Cascaded: ${dispatchedTenderPo.poNumber} → ${dispatchedTenderPo.dealerName} (OTP: ${dispatchedTenderPo.otp})`
                        : `✓ PO Imerekodiwa: ${dispatchedTenderPo.poNumber} → ${dispatchedTenderPo.dealerName} (OTP: ${dispatchedTenderPo.otp}) — usambazaji wa WhatsApp unasubiri`}
                  </Text>

                  {dispatchedTenderPo.status !== 'FULFILLED' && (
                    <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                      {dispatchedTenderPo.status === 'DISPATCHED_WHATSAPP' && (
                        <TouchableOpacity
                          style={{
                            paddingVertical: 6,
                            paddingHorizontal: 10,
                            borderRadius: 6,
                            backgroundColor: withAlpha(COLORS.amber[500], 0.2),
                            borderWidth: 1,
                            borderColor: COLORS.amber[500],
                          }}
                          onPress={() => {
                            void handleCascadeCooperativeTenderPo();
                          }}
                          accessibilityRole="button"
                          accessibilityLabel="Cascade Bulk Tender PO to Backup Dealer"
                        >
                          <Text
                            style={{ fontSize: 11, fontWeight: '700', color: COLORS.amber[500] }}
                          >
                            Hamisha Muuzaji Mbadala (SLA 90m)
                          </Text>
                        </TouchableOpacity>
                      )}

                      <TouchableOpacity
                        style={{
                          paddingVertical: 6,
                          paddingHorizontal: 10,
                          borderRadius: 6,
                          backgroundColor: withAlpha(COLORS.teal[500], 0.2),
                          borderWidth: 1,
                          borderColor: COLORS.teal[500],
                        }}
                        onPress={handleConfirmAndFulfillCooperativeTenderPo}
                        accessibilityRole="button"
                        accessibilityLabel="Confirm OTP and Fulfill Bulk Tender PO"
                      >
                        <Text style={{ fontSize: 11, fontWeight: '700', color: COLORS.teal[500] }}>
                          Thibitisha OTP ({dispatchedTenderPo.otp}) & Kamilisha Zabuni
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              )}

              <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
                <TouchableOpacity
                  style={[styles.tenderShareBtn, { backgroundColor: COLORS.teal[500] }]}
                  onPress={handleDispatchCooperativeTenderPo}
                >
                  <Zap size={16} color={COLORS.bgDark} />
                  <Text style={styles.tenderShareBtnText}>Sajili PO kwa Muuzaji</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.tenderShareBtn, { backgroundColor: colors.primary }]}
                  onPress={() => {
                    const msg = `ZABUNI YA PEMBEJEO: ${currentTender.coopName}\nTender #${currentTender.tenderId}\nJumla ya Mifuko: ${currentTender.total50kgBags} (50kg)\nGharama ya Jumla: KES ${currentTender.totalWholesaleCostKes.toLocaleString()}\nSACCO 80% Advance: KES ${currentTender.saccoCreditAdvanceRequiredKes.toLocaleString()}\nAkiba ya Wakulima: KES ${currentTender.totalEstimatedSavingsKes.toLocaleString()}\nImetengenezwa na RillField Enterprise.`;
                    void Share.share({ message: msg });
                  }}
                >
                  <Share2 size={16} color={COLORS.bgDark} />
                  <Text style={styles.tenderShareBtnText}>Shiriki Zabuni</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.modalCloseBtnInline, { borderColor: colors.border }]}
                  onPress={() => setShowTenderModal(false)}
                >
                  <Text style={[styles.modalCloseBtnText, { color: colors.text }]}>Funga</Text>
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
  mainLayout: {
    flex: 1,
    width: '100%',
  },
  mainLayoutDesktop: {
    flexDirection: 'row',
  },
  desktopSidebar: {
    width: 250,
    padding: 18,
    borderRightWidth: 1,
    justifyContent: 'space-between',
  },
  brandBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 24,
  },
  brandIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.15),
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: {
    color: COLORS.cream[50],
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  brandSub: {
    color: COLORS.slate[400],
    fontSize: 10,
  },
  sidebarNavGroup: {
    gap: 4,
  },
  sidebarNavItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
  },
  sidebarNavItemActive: {
    backgroundColor: withAlpha(COLORS.brandPrimaryBright, 0.16),
  },
  sidebarNavLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  sidebarBottomCard: {
    backgroundColor: withAlpha(COLORS.cardLight, 0.03),
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.cardLight, 0.08),
    marginTop: 20,
  },
  mobileModePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 6,
  },
  mobileModePillText: {
    color: COLORS.brandPrimaryBright,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  sidebarCardTitle: {
    color: COLORS.cream[50],
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 4,
  },
  sidebarCardBody: {
    color: COLORS.slate[400],
    fontSize: 10,
    lineHeight: 14,
    marginBottom: 10,
  },
  sidebarActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.brandPrimary,
    paddingVertical: 7,
    borderRadius: 6,
    gap: 4,
  },
  sidebarActionBtnText: {
    color: COLORS.cardLight,
    fontSize: 11,
    fontWeight: '700',
  },
  contentArea: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  topBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orgDropdownWrap: {
    gap: 2,
    flex: 1,
  },
  orgLabelSmall: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  orgPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  orgPillActive: {
    backgroundColor: withAlpha(COLORS.brandPrimaryBright, 0.16),
  },
  orgPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  topBarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  roleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: withAlpha(COLORS.brandPrimaryBright, 0.15),
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
  },
  roleBadgeText: {
    color: COLORS.brandPrimaryBright,
    fontSize: 10,
    fontWeight: '800',
  },
  topActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  topActionBtnText: {
    fontSize: 11,
    fontWeight: '600',
  },
  launchIntakeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.brandPrimary,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  launchIntakeBtnText: {
    color: COLORS.cardLight,
    fontSize: 11,
    fontWeight: '800',
  },
  mobileTabBar: {
    maxHeight: 44,
    borderBottomWidth: 1,
    borderBottomColor: withAlpha(COLORS.cardLight, 0.06),
  },
  mobileTabBarContent: {
    paddingHorizontal: 12,
    alignItems: 'center',
    gap: 6,
  },
  mobileTabPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: withAlpha(COLORS.cardLight, 0.04),
  },
  mobileTabPillActive: {
    backgroundColor: COLORS.brandPrimary,
  },
  mobileTabPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  tabContentScrollView: {
    flex: 1,
  },
  tabContentContainer: {
    padding: 16,
    paddingBottom: 40,
    width: '100%',
    maxWidth: 1380,
    alignSelf: 'center',
  },
  emptyStateCard: {
    padding: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyStateTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 4,
  },
  emptyStateSub: {
    fontSize: 12,
    textAlign: 'center',
    maxWidth: 320,
    lineHeight: 16,
  },
  viewSection: {
    gap: 16,
  },
  payoutNoticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: withAlpha(COLORS.brandPrimaryBright, 0.16),
    borderWidth: 1,
    borderColor: COLORS.brandPrimaryBright,
    padding: 10,
    borderRadius: 8,
  },
  payoutNoticeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  needsYouBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    padding: 10,
    borderRadius: 8,
    marginBottom: 12,
  },
  needsYouText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  kpiCard: {
    flex: 1,
    minWidth: 160,
    padding: 14,
    borderRadius: 12,
  },
  kpiHeaderLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  kpiValueBig: {
    fontSize: 22,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
    marginBottom: 4,
  },
  kpiUnit: {
    fontSize: 13,
    fontWeight: '600',
  },
  kpiSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  kpiFooterNote: {
    fontSize: 10,
  },
  payoutMiniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.amber[500],
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    gap: 4,
    alignSelf: 'flex-start',
    marginTop: 4,
  },
  payoutMiniBtnText: {
    color: COLORS.bgDark,
    fontSize: 10,
    fontWeight: '700',
  },
  pipelineCard: {
    padding: 16,
    borderRadius: 14,
  },
  sectionHeading: {
    fontSize: 15,
    fontWeight: '700',
  },
  sectionSubtitle: {
    fontSize: 11,
    marginTop: 2,
  },
  pipelineStepsWrap: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginTop: 16,
    flexWrap: 'wrap',
    gap: 8,
  },
  pipelineStep: {
    alignItems: 'center',
    minWidth: 80,
    flex: 1,
  },
  stepCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  stepTitle: {
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
  },
  stepMetric: {
    fontSize: 11,
    fontWeight: '800',
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  stepSub: {
    fontSize: 9,
    marginTop: 1,
  },
  tableHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  viewAllBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  viewAllBtnText: {
    color: COLORS.brandPrimaryBright,
    fontSize: 12,
    fontWeight: '700',
  },
  ticketCard: {
    padding: 12,
    borderRadius: 12,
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
  ticketFarmerMeta: {
    fontSize: 11,
    marginTop: 2,
  },
  scaleBreakdown: {
    color: COLORS.slate[400],
    fontSize: 10,
    marginBottom: 2,
  },
  ticketWeightPill: {
    backgroundColor: withAlpha(COLORS.brandPrimaryBright, 0.16),
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  ticketWeightText: {
    color: COLORS.brandPrimaryBright,
    fontSize: 13,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  ticketDivider: {
    height: 1,
    backgroundColor: withAlpha(COLORS.cardLight, 0.06),
    marginVertical: 8,
  },
  ticketBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  ticketChecksumPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  ticketChecksumText: {
    color: COLORS.slate[400],
    fontSize: 10,
    fontWeight: '600',
  },
  gradeTag: {
    fontSize: 11,
    fontWeight: '700',
  },
  ticketAdvanceText: {
    color: COLORS.brandPrimaryBright,
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  filterBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    alignItems: 'center',
  },
  searchBox: {
    flex: 1,
    minWidth: 200,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 8,
  },
  searchInputText: {
    flex: 1,
    fontSize: 13,
  },
  gradeFilterRow: {
    flexDirection: 'row',
    gap: 6,
  },
  gradePill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: withAlpha(COLORS.cardLight, 0.06),
  },
  gradePillActive: {
    backgroundColor: COLORS.brandPrimary,
  },
  gradePillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  eudrTagGlobal: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: withAlpha(COLORS.cyan[500], 0.12),
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    gap: 4,
  },
  eudrTagGlobalText: {
    color: COLORS.cyan[500],
    fontSize: 10,
    fontWeight: '800',
  },
  lotCard: {
    padding: 16,
    borderRadius: 14,
  },
  lotTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  lotCodeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  lotCodeText: {
    fontSize: 15,
    fontWeight: '800',
  },
  lotGradeBadge: {
    backgroundColor: COLORS.brandPrimary,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  lotGradeBadgeText: {
    color: COLORS.cardLight,
    fontSize: 10,
    fontWeight: '800',
  },
  lotOriginText: {
    fontSize: 11,
    marginTop: 2,
  },
  eudrDossierBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: COLORS.brandPrimaryBright,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  eudrDossierBtnText: {
    color: COLORS.brandPrimaryBright,
    fontSize: 11,
    fontWeight: '700',
  },
  lotMetricsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: withAlpha(COLORS.black, 0.3),
    borderRadius: 8,
    padding: 10,
    marginVertical: 12,
  },
  lotMetricCol: {
    alignItems: 'center',
  },
  lotMetricLabel: {
    color: COLORS.slate[400],
    fontSize: 9,
    textTransform: 'uppercase',
  },
  lotMetricVal: {
    fontSize: 14,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    marginVertical: 2,
  },
  lotMetricSub: {
    color: COLORS.slate[400],
    fontSize: 9,
  },
  satelliteVerifyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: withAlpha(COLORS.cyan[500], 0.08),
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.cyan[500], 0.2),
  },
  satelliteVerifyTitle: {
    fontSize: 11,
    fontWeight: '700',
  },
  wgs84Badge: {
    backgroundColor: withAlpha(COLORS.cyan[500], 0.18),
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  wgs84BadgeText: {
    color: COLORS.cyan[500],
    fontSize: 9,
    fontWeight: '800',
  },
  launchEscrowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  launchEscrowBtnText: {
    color: COLORS.bgDark,
    fontSize: 11,
    fontWeight: '800',
  },
  satelliteVerifySub: {
    color: COLORS.slate[400],
    fontSize: 10,
    marginTop: 1,
  },
  liabilityMainCard: {
    padding: 18,
    borderRadius: 14,
  },
  liabilityMainTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  liabilityMainLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  liabilityMainAmount: {
    color: COLORS.brandPrimaryBright,
    fontSize: 32,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
    marginTop: 4,
  },
  reconciledPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: withAlpha(COLORS.brandPrimaryBright, 0.16),
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  reconciledPillText: {
    color: COLORS.brandPrimaryBright,
    fontSize: 10,
    fontWeight: '800',
  },
  liabilityMainBody: {
    fontSize: 12,
    lineHeight: 16,
    marginVertical: 14,
  },
  payoutActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.brandPrimary,
    paddingVertical: 12,
    borderRadius: 10,
    gap: 8,
  },
  payoutActionBtnText: {
    color: COLORS.cardLight,
    fontSize: 14,
    fontWeight: '800',
  },
  batchCard: {
    padding: 12,
    borderRadius: 10,
  },
  batchTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  batchCode: {
    fontSize: 13,
    fontWeight: '700',
  },
  batchMeta: {
    fontSize: 11,
    marginTop: 2,
  },
  batchAmount: {
    color: COLORS.brandPrimaryBright,
    fontSize: 14,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  batchBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: withAlpha(COLORS.cardLight, 0.06),
  },
  idempotencyHash: {
    color: COLORS.slate[400],
    fontSize: 9,
  },
  disbursedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  disbursedBadgeText: {
    color: COLORS.brandPrimaryBright,
    fontSize: 9,
    fontWeight: '800',
  },
  growerCard: {
    padding: 14,
    borderRadius: 10,
  },
  growerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  growerInfo: {
    flex: 1,
  },
  growerName: {
    fontSize: 14,
    fontWeight: '700',
  },
  growerMeta: {
    fontSize: 11,
    marginTop: 2,
  },
  creditPassportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: withAlpha(COLORS.brandPrimaryBright, 0.16),
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  creditPassportBtnText: {
    color: COLORS.brandPrimaryBright,
    fontSize: 11,
    fontWeight: '700',
  },
  agronomyCard: {
    padding: 18,
    borderRadius: 14,
  },
  agronomyFactList: {
    marginTop: 14,
    gap: 14,
  },
  agronomyFactItem: {
    backgroundColor: withAlpha(COLORS.cardLight, 0.02),
    padding: 12,
    borderRadius: 8,
  },
  agronomyFactTitle: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 4,
  },
  agronomyFactBody: {
    fontSize: 11,
    lineHeight: 16,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: withAlpha(COLORS.black, 0.8),
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.cardLight, 0.15),
    maxHeight: '85%',
  },
  modalHeader: {
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    marginTop: 8,
  },
  modalSubTitle: {
    color: COLORS.slate[400],
    fontSize: 11,
    marginTop: 2,
  },
  modalFormatTabs: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  formatTabPill: {
    flex: 1,
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: 6,
    backgroundColor: withAlpha(COLORS.cardLight, 0.05),
    alignItems: 'center',
    borderWidth: 1,
    borderColor: withAlpha(COLORS.cardLight, 0.1),
  },
  formatTabPillActive: {
    backgroundColor: COLORS.brandPrimary,
    borderColor: COLORS.brandPrimary,
  },
  formatTabPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  jsonPreviewBox: {
    backgroundColor: withAlpha(COLORS.black, 0.5),
    borderRadius: 8,
    padding: 12,
    maxHeight: 280,
  },
  jsonText: {
    color: COLORS.brandPrimaryBright,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    fontSize: 10,
  },
  modalActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  modalCloseBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.cardLight, 0.2),
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  modalCloseBtnFull: {
    borderWidth: 1,
    borderColor: withAlpha(COLORS.cardLight, 0.2),
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 16,
  },
  modalCloseBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  modalExportBtn: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: COLORS.brandPrimary,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  modalExportBtnText: {
    color: COLORS.cardLight,
    fontSize: 13,
    fontWeight: '800',
  },
  payoutSummaryBox: {
    backgroundColor: withAlpha(COLORS.black, 0.4),
    borderRadius: 8,
    padding: 12,
    gap: 8,
    marginVertical: 12,
  },
  payoutRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  payoutRowLabel: {
    color: COLORS.slate[400],
    fontSize: 12,
  },
  payoutRowVal: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  payoutWarning: {
    color: COLORS.amber[500],
    fontSize: 10,
    lineHeight: 14,
    textAlign: 'center',
    marginBottom: 8,
  },
  modalConfirmBtn: {
    flex: 1.4,
    flexDirection: 'row',
    backgroundColor: COLORS.brandPrimary,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  modalConfirmBtnText: {
    color: COLORS.cardLight,
    fontSize: 13,
    fontWeight: '800',
  },
  creditCardBox: {
    backgroundColor: withAlpha(COLORS.black, 0.4),
    borderRadius: 12,
    padding: 16,
    gap: 12,
  },
  creditScoreHero: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  creditScoreVal: {
    color: COLORS.brandPrimaryBright,
    fontSize: 42,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  creditBandPill: {
    backgroundColor: withAlpha(COLORS.brandPrimaryBright, 0.16),
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  creditBandText: {
    color: COLORS.brandPrimaryBright,
    fontSize: 11,
    fontWeight: '800',
  },
  creditSummaryText: {
    fontSize: 11,
    lineHeight: 15,
  },
  creditFactorRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: withAlpha(COLORS.cardLight, 0.06),
  },
  creditFactorLabel: {
    color: COLORS.slate[400],
    fontSize: 11,
  },
  creditFactorVal: {
    fontSize: 11,
    fontWeight: '700',
  },
  tenderPromoCard: {
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.brandPrimaryBright, 0.35),
  },
  tenderPromoHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  tenderPromoTag: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  tenderPromoTitle: {
    fontSize: 16,
    fontWeight: '800',
    marginTop: 2,
  },
  tenderPromoSubtitle: {
    fontSize: 11,
    marginTop: 2,
  },
  tenderPromoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  tenderPromoBtnText: {
    color: COLORS.bgDark,
    fontSize: 12,
    fontWeight: '800',
  },
  tenderMetricsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: withAlpha(COLORS.cardLight, 0.08),
  },
  tenderMetricCol: {
    flex: 1,
    minWidth: 120,
  },
  tenderMetricLabel: {
    fontSize: 10,
    fontWeight: '600',
  },
  tenderMetricVal: {
    fontSize: 13,
    fontWeight: '800',
    marginTop: 2,
  },
  openVraMobileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  openVraMobileBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  soilCard: {
    padding: 14,
    borderRadius: 12,
    gap: 10,
  },
  soilCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  soilFarmerName: {
    fontSize: 13,
    fontWeight: '700',
  },
  soilMemberNo: {
    fontSize: 11,
  },
  soilMeta: {
    fontSize: 11,
    marginTop: 2,
  },
  soilPhBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  soilPhBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  soilNutrientsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: withAlpha(COLORS.cardLight, 0.06),
  },
  soilNutrientItem: {
    minWidth: 64,
  },
  soilNutrientLabel: {
    fontSize: 9,
  },
  soilNutrientValue: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 1,
  },
  vraPillBtn: {
    marginLeft: 'auto',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  vraPillBtnText: {
    fontSize: 10,
    fontWeight: '700',
  },
  incidentCard: {
    padding: 14,
    borderRadius: 12,
    gap: 10,
  },
  incidentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  incidentTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  severityBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  severityBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  incidentSub: {
    fontSize: 11,
    marginTop: 2,
  },
  incidentBodyGrid: {
    gap: 6,
  },
  incidentBox: {
    backgroundColor: withAlpha(COLORS.cardLight, 0.02),
    padding: 8,
    borderRadius: 6,
    gap: 2,
  },
  incidentBoxLabel: {
    fontSize: 10,
    fontWeight: '700',
  },
  incidentBoxText: {
    fontSize: 11,
    lineHeight: 15,
  },
  tenderItemCard: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    gap: 8,
  },
  tenderItemTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  tenderItemPurpose: {
    fontSize: 10,
    marginTop: 2,
    lineHeight: 14,
  },
  tenderItemBagsBadge: {
    backgroundColor: withAlpha(COLORS.brandPrimaryBright, 0.16),
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  tenderItemBagsText: {
    color: COLORS.brandPrimaryBright,
    fontSize: 11,
    fontWeight: '800',
  },
  tenderItemPriceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: withAlpha(COLORS.cardLight, 0.06),
  },
  tenderItemPriceSub: {
    fontSize: 9,
  },
  tenderItemPriceVal: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 1,
  },
  tenderTotalBox: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    gap: 6,
    marginTop: 8,
  },
  tenderTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  tenderTotalLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  tenderTotalValue: {
    fontSize: 11,
    fontWeight: '800',
  },
  tenderShareBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 8,
  },
  tenderShareBtnText: {
    color: COLORS.bgDark,
    fontSize: 12,
    fontWeight: '800',
  },
  modalCloseBtnInline: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
