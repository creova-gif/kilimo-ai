/**
 * RillField — Enterprise Forward Offtake Escrow Pipeline
 *
 * Non-Custodial Multi-Currency Forward Escrow Contracts for B2B Exporters,
 * Cooperatives, Commercial Buyers, and Settlement Bank Partners (Stanbic, KCB, PawaPay).
 *
 * Features:
 *   1. Live Contract Pipeline: DRAFT -> FUNDED -> IN_TRANSIT -> DELIVERED -> INSPECTION_PASSED -> SETTLED
 *   2. 1-Click Trust Deposit Verification & Funding
 *   3. Delivery & Inspection Milestone Confirmation
 *   4. Signed Bank Settlement Instruction Dispatch
 *   5. Dispute Resolution Handling
 */

import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Modal,
  Alert,
  Platform,
  Share,
  useWindowDimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  DollarSign as _DollarSign,
  Building as _Building,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  ArrowRight as _ArrowRight,
  ChevronLeft,
  RefreshCw as _RefreshCw,
  Lock,
  Unlock as _Unlock,
  FileText as _FileText,
  Zap,
  Package,
  Scale,
  Award as _Award,
  Plus,
  X as _X,
  Download as _Download,
  Copy,
  Check,
} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useTheme, COLORS, withAlpha } from '../../constants/Theme';
import { useT } from '../../lib/i18n';
import {
  useActiveMarket,
  useEnterpriseStore,
  EscrowContract,
  EscrowState,
  BankSettlementInstruction,
} from '../../store/useEnterpriseStore';
import PageScaffold, { GlassCard } from '../../components/PageScaffold';
import SyncBadge from '../../components/enterprise/SyncBadge';
import {
  EscrowSettlementDispatchModal,
  CombinedBankSettlementInstruction,
} from '../../components/escrow/EscrowSettlementDispatchModal';
import { formatMoney } from '../../lib/markets';

const STATE_CONFIG: Record<
  EscrowState,
  { label: string; color: string; step: number; description: string }
> = {
  DRAFT: {
    label: 'DRAFT / CREATED',
    color: COLORS.slate[400],
    step: 1,
    description: 'Contract drafted awaiting buyer trust deposit.',
  },
  FUNDED: {
    label: 'ESCROW FUNDED',
    color: COLORS.info,
    step: 2,
    description: 'Deposit verified in partner bank trust account.',
  },
  IN_TRANSIT: {
    label: 'IN TRANSIT',
    color: COLORS.amber[500],
    step: 3,
    description: 'Produce dispatched under digital waybill.',
  },
  DELIVERED: {
    label: 'DELIVERED',
    color: COLORS.violet[500],
    step: 4,
    description: 'Produce received at wet mill / terminal scale.',
  },
  INSPECTION_PASSED: {
    label: 'VERIFIED / PASSED',
    color: COLORS.teal[500],
    step: 5,
    description: 'Quality grading passed agreed contract standard.',
  },
  RELEASE_APPROVED: {
    label: 'RELEASE APPROVED',
    color: COLORS.brandPrimary,
    step: 6,
    description: 'Bank payout authorization token generated.',
  },
  SETTLED: {
    label: 'SETTLED',
    color: COLORS.brandPrimary,
    step: 7,
    description: 'Payout executed to seller beneficiary account.',
  },
  DISPUTED: {
    label: 'DISPUTED',
    color: COLORS.red[500],
    step: 0,
    description: 'Quality or moisture variance dispute open.',
  },
  REFUNDED: {
    label: 'REFUNDED',
    color: COLORS.slate[500],
    step: 0,
    description: 'Deposit refunded to buyer trust account.',
  },
};

export default function EnterpriseContractsScreen() {
  const market = useActiveMarket();
  const { t } = useT('enterprise');
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 860;

  // Store state & actions
  const escrowContracts = useEnterpriseStore((s) => s.escrowContracts || []);
  const organizations = useEnterpriseStore((s) => s.organizations);
  const activeOrgId = useEnterpriseStore((s) => s.activeOrgId);
  const fundEscrowContract = useEnterpriseStore((s) => s.fundEscrowContract);
  const verifyEscrowDelivery = useEnterpriseStore((s) => s.verifyEscrowDelivery);
  const disburseEscrowPayout = useEnterpriseStore((s) => s.disburseEscrowPayout);
  const disputeEscrowContract = useEnterpriseStore((s) => s.disputeEscrowContract);
  const createEscrowContract = useEnterpriseStore((s) => s.createEscrowContract);

  // Filter state
  const [statusFilter, setStatusFilter] = useState<'all' | EscrowState>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals state
  const [selectedContract, setSelectedContract] = useState<EscrowContract | null>(null);
  const [showFundModal, setShowFundModal] = useState(false);
  const [fundBankRef, setFundBankRef] = useState('');
  const [showVerifyModal, setShowVerifyModal] = useState(false);
  const [deliveredKgInput, setDeliveredKgInput] = useState('');
  const [inspectedGrade, setInspectedGrade] = useState<'AA' | 'A' | 'B'>('AA');
  const [showPayoutModal, setShowPayoutModal] = useState(false);
  const [selectedContractForSettlement, setSelectedContractForSettlement] =
    useState<EscrowContract | null>(null);
  const [showSettlementDispatchModal, setShowSettlementDispatchModal] = useState(false);
  const [beneficiaryAcc, setBeneficiaryAcc] = useState('014098231001');
  const [beneficiaryName, setBeneficiaryName] = useState('Othaya Farmers Cooperative Society');
  const [lastInstruction, setLastInstruction] = useState<BankSettlementInstruction | null>(null);
  const [showInstructionModal, setShowInstructionModal] = useState(false);
  const [showDisputeModal, setShowDisputeModal] = useState(false);
  const [disputeReason, setDisputeReason] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newBuyerId, setNewBuyerId] = useState('buyer_antwerp_coffee_importers');
  const [newCrop, _setNewCrop] = useState('coffee_arabica');
  const [newGrade, setNewGrade] = useState<'AA' | 'A' | 'B'>('AA');
  const [newKg, setNewKg] = useState('18000');
  const [newPrice, setNewPrice] = useState('7500');
  const [newBank, setNewBank] = useState<'STANBIC_TZ' | 'KCB_TZ' | 'PAWAPAY_ESCROW'>('STANBIC_TZ');

  // Filtered contracts
  const filteredContracts = useMemo(() => {
    return escrowContracts.filter((c) => {
      const matchStatus = statusFilter === 'all' || c.state === statusFilter;
      const matchSearch =
        !searchQuery ||
        c.contract_id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.buyer_id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.seller_id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.crop.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (c.bank_reference && c.bank_reference.toLowerCase().includes(searchQuery.toLowerCase()));
      return matchStatus && matchSearch;
    });
  }, [escrowContracts, statusFilter, searchQuery]);

  // Aggregate stats
  const metrics = useMemo(() => {
    let totalEscrowAmountTzs = 0;
    let activeSecuredCount = 0;
    let settledCount = 0;
    let totalVolumeKg = 0;

    for (const c of escrowContracts) {
      totalVolumeKg += c.total_kg;
      if (
        c.state === 'FUNDED' ||
        c.state === 'IN_TRANSIT' ||
        c.state === 'DELIVERED' ||
        c.state === 'INSPECTION_PASSED'
      ) {
        totalEscrowAmountTzs += c.total_amount_tzs;
        activeSecuredCount++;
      }
      if (c.state === 'SETTLED' || c.state === 'RELEASE_APPROVED') {
        settledCount++;
      }
    }

    return {
      totalEscrowAmountTzs,
      activeSecuredCount,
      settledCount,
      totalVolumeKg,
    };
  }, [escrowContracts]);

  // Handlers
  const handleOpenFund = (c: EscrowContract) => {
    setSelectedContract(c);
    // Left blank deliberately — a generated reference recorded against a real
    // escrow would be indistinguishable from an actual bank deposit ref.
    setFundBankRef('');
    setShowFundModal(true);
  };

  const handleConfirmFund = () => {
    if (!selectedContract) return;
    if (!fundBankRef.trim()) {
      Alert.alert(
        'Reference Required',
        'Enter the deposit reference from the partner bank before confirming.'
      );
      return;
    }
    try {
      fundEscrowContract(selectedContract.contract_id, fundBankRef.trim());
      if (Platform.OS !== 'web') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      setShowFundModal(false);
      Alert.alert(
        'Escrow Funded',
        `Contract ${selectedContract.contract_id} funded with ref ${fundBankRef}.`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Funding failed';
      Alert.alert('Funding Error', msg);
    }
  };

  const handleOpenVerify = (c: EscrowContract) => {
    setSelectedContract(c);
    setDeliveredKgInput(c.delivered_kg ? String(c.delivered_kg) : String(c.total_kg));
    setInspectedGrade(c.agreed_grade);
    setShowVerifyModal(true);
  };

  const handleConfirmVerify = () => {
    if (!selectedContract) return;
    const kg = parseFloat(deliveredKgInput);
    if (isNaN(kg) || kg <= 0) {
      Alert.alert('Invalid Weight', 'Please enter a valid delivered weight.');
      return;
    }
    try {
      verifyEscrowDelivery(selectedContract.contract_id, kg, inspectedGrade);
      if (Platform.OS !== 'web') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      setShowVerifyModal(false);
      Alert.alert(
        'Delivery Verified',
        `Delivered ${kg} kg graded ${inspectedGrade}. Ready for bank payout.`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Verification failed';
      Alert.alert('Verification Error', msg);
    }
  };

  const _handleOpenPayout = (c: EscrowContract) => {
    setSelectedContract(c);
    const sellerOrg = organizations.find((o) => o.id === c.seller_id);
    if (sellerOrg) {
      setBeneficiaryName(sellerOrg.name);
    }
    setShowPayoutModal(true);
  };

  const handleConfirmPayout = () => {
    if (!selectedContract) return;
    try {
      const result = disburseEscrowPayout(
        selectedContract.contract_id,
        beneficiaryAcc,
        beneficiaryName
      );
      if (Platform.OS !== 'web') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      setShowPayoutModal(false);
      setLastInstruction(result.instruction);
      setShowInstructionModal(true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Payout failed';
      Alert.alert('Settlement Error', msg);
    }
  };

  const handleOpenSettlementDispatch = (c: EscrowContract) => {
    setSelectedContractForSettlement(c);
    setShowSettlementDispatchModal(true);
  };

  const handleSettlementDispatched = (instruction: CombinedBankSettlementInstruction) => {
    if (selectedContractForSettlement) {
      try {
        const sellerOrg = organizations.find(
          (o) => o.id === selectedContractForSettlement.seller_id
        );
        const res = disburseEscrowPayout(
          selectedContractForSettlement.contract_id,
          instruction.beneficiaryAccountNumber || instruction.beneficiary_account || '014098231001',
          instruction.beneficiaryName ||
            instruction.beneficiary_name ||
            sellerOrg?.name ||
            'Seller Cooperative'
        );
        setLastInstruction(res.instruction);
      } catch {
        // Contract already transitioned or handled
      }
    }
  };

  const handleOpenDispute = (c: EscrowContract) => {
    setSelectedContract(c);
    setDisputeReason('Moisture content exceeded export threshold (14.8% vs 12.5% max)');
    setShowDisputeModal(true);
  };

  const handleConfirmDispute = () => {
    if (!selectedContract) return;
    try {
      disputeEscrowContract(selectedContract.contract_id, disputeReason);
      if (Platform.OS !== 'web') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      }
      setShowDisputeModal(false);
      Alert.alert(
        'Dispute Registered',
        `Contract ${selectedContract.contract_id} marked as DISPUTED.`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Dispute failed';
      Alert.alert('Dispute Error', msg);
    }
  };

  const handleCreateContract = () => {
    const kg = parseFloat(newKg);
    const price = parseFloat(newPrice);
    if (isNaN(kg) || isNaN(price) || kg <= 0 || price <= 0) {
      Alert.alert('Invalid Input', 'Please enter valid quantity and price.');
      return;
    }
    try {
      createEscrowContract({
        buyer_id: newBuyerId,
        seller_id: activeOrgId,
        crop: newCrop,
        agreed_grade: newGrade,
        total_kg: kg,
        price_per_kg_tzs: price,
        bank_partner: newBank,
      });
      setShowCreateModal(false);
      Alert.alert('Contract Created', `Forward contract drafted for ${kg.toLocaleString()} kg.`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Creation failed';
      Alert.alert('Error', msg);
    }
  };

  const handleCopyInstruction = async () => {
    if (!lastInstruction) return;
    const text = JSON.stringify(lastInstruction, null, 2);
    if (Platform.OS === 'web') {
      try {
        await navigator.clipboard.writeText(text);
        Alert.alert('Copied', 'Bank Settlement Instruction copied to clipboard.');
      } catch {
        // Ignored
      }
    } else {
      await Share.share({
        message: text,
        title: `Settlement Instruction — ${lastInstruction.instruction_id}`,
      });
    }
  };

  return (
    <PageScaffold title="" scroll={false}>
      <View style={styles.container}>
        {/* TOP COMMAND BAR */}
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
            <TouchableOpacity
              style={[
                styles.backBtn,
                {
                  backgroundColor: isDark
                    ? withAlpha(COLORS.cardLight, 0.08)
                    : withAlpha(COLORS.black, 0.05),
                },
              ]}
              onPress={() => router.push('/enterprise' as any)}
            >
              <ChevronLeft size={20} color={colors.text} />
            </TouchableOpacity>
            <View>
              <Text style={[styles.pageTitle, { color: colors.text }]}>
                Forward Offtake Escrow Pipeline
              </Text>
              <Text style={[styles.pageSubTitle, { color: colors.textMute }]}>
                Non-Custodial Bank-Partner Trust Settlement • Stanbic & KCB Escrow FSM
              </Text>
            </View>
          </View>

          <View style={styles.topBarRight}>
            <SyncBadge />
            <TouchableOpacity
              style={[styles.createBtn, { backgroundColor: colors.primary }]}
              onPress={() => setShowCreateModal(true)}
            >
              <Plus size={16} color={COLORS.bgDark} />
              <Text style={styles.createBtnText}>Draft Forward Contract</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* CONTENT SCROLL */}
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={[
            styles.contentContainer,
            isDesktop && styles.contentContainerDesktop,
          ]}
          showsVerticalScrollIndicator={false}
        >
          {/* STATS OVERVIEW CARDS */}
          <View style={styles.kpiRow}>
            <GlassCard style={styles.kpiCard}>
              <View style={styles.kpiIconWrap}>
                <Lock size={16} color={COLORS.info} />
              </View>
              <Text style={[styles.kpiLabel, { color: colors.textMute }]}>
                ACTIVE TRUST DEPOSITS
              </Text>
              <Text style={[styles.kpiVal, { color: COLORS.info }]}>
                {formatMoney(metrics.totalEscrowAmountTzs / 1_000_000, market, { form: 'code' })}M
              </Text>
              <Text style={[styles.kpiSub, { color: colors.textMute }]}>
                {metrics.activeSecuredCount} contracts secured in bank escrow
              </Text>
            </GlassCard>

            <GlassCard style={styles.kpiCard}>
              <View style={styles.kpiIconWrap}>
                <Scale size={16} color={COLORS.teal[500]} />
              </View>
              <Text style={[styles.kpiLabel, { color: colors.textMute }]}>
                COMMITTED HARVEST VOLUME
              </Text>
              <Text style={[styles.kpiVal, { color: colors.text }]}>
                {(metrics.totalVolumeKg / 1000).toFixed(1)} MT
              </Text>
              <Text style={[styles.kpiSub, { color: colors.textMute }]}>
                Export Grade Arabica forward allocation
              </Text>
            </GlassCard>

            <GlassCard style={styles.kpiCard}>
              <View style={styles.kpiIconWrap}>
                <CheckCircle2 size={16} color={COLORS.brandPrimary} />
              </View>
              <Text style={[styles.kpiLabel, { color: colors.textMute }]}>SETTLED & DISBURSED</Text>
              <Text style={[styles.kpiVal, { color: COLORS.brandPrimary }]}>
                {metrics.settledCount} Contracts
              </Text>
              <Text style={[styles.kpiSub, { color: colors.textMute }]}>
                100% bank instruction verification rate
              </Text>
            </GlassCard>
          </View>

          {/* SEARCH & STATUS FILTER STRIP */}
          <View style={styles.filterSection}>
            <View
              style={[
                styles.searchBox,
                {
                  borderColor: isDark
                    ? withAlpha(COLORS.cardLight, 0.12)
                    : withAlpha(COLORS.black, 0.1),
                },
              ]}
            >
              <TextInput
                style={[styles.searchInput, { color: colors.text }]}
                placeholder="Search contract ID, buyer, seller, bank ref..."
                placeholderTextColor={colors.textMute}
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterPills}
            >
              {(
                [
                  'all',
                  'DRAFT',
                  'FUNDED',
                  'IN_TRANSIT',
                  'DELIVERED',
                  'INSPECTION_PASSED',
                  'SETTLED',
                  'DISPUTED',
                ] as const
              ).map((status) => {
                const isSelected = statusFilter === status;
                return (
                  <TouchableOpacity
                    key={status}
                    style={[
                      styles.filterPill,
                      isSelected && {
                        backgroundColor: colors.primary,
                        borderColor: colors.primary,
                      },
                      {
                        borderColor: isDark
                          ? withAlpha(COLORS.cardLight, 0.1)
                          : withAlpha(COLORS.black, 0.1),
                      },
                    ]}
                    onPress={() => setStatusFilter(status)}
                  >
                    <Text
                      style={[
                        styles.filterPillText,
                        { color: isSelected ? COLORS.bgDark : colors.textMute },
                      ]}
                    >
                      {status === 'all' ? 'All Contracts' : STATE_CONFIG[status]?.label || status}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          {/* CONTRACTS PIPELINE LIST */}
          <View style={{ gap: 14 }}>
            {filteredContracts.length === 0 ? (
              <GlassCard style={styles.emptyCard}>
                <Package
                  size={32}
                  color={colors.textMute}
                  style={{ alignSelf: 'center', marginBottom: 8 }}
                />
                <Text style={[styles.emptyTitle, { color: colors.text }]}>
                  No Escrow Contracts Found
                </Text>
                <Text style={[styles.emptySub, { color: colors.textMute }]}>
                  Try adjusting your search query or status filter.
                </Text>
              </GlassCard>
            ) : (
              filteredContracts.map((c) => {
                const stateCfg = STATE_CONFIG[c.state] || STATE_CONFIG.DRAFT;
                const buyerOrgName = c.buyer_id
                  .replace(/^buyer_/, '')
                  .replace(/_/g, ' ')
                  .toUpperCase();
                const sellerOrg = organizations.find((o) => o.id === c.seller_id);
                const sellerOrgName = sellerOrg?.name || c.seller_id;

                return (
                  <GlassCard key={c.contract_id} style={styles.contractCard}>
                    {/* Header Row */}
                    <View style={styles.cardHeader}>
                      <View>
                        <View style={styles.contractIdRow}>
                          <Text style={[styles.contractId, { color: colors.text }]}>
                            {c.contract_id.toUpperCase()}
                          </Text>
                          <View
                            style={[
                              styles.stateBadge,
                              {
                                backgroundColor: `${stateCfg.color}20`,
                                borderColor: stateCfg.color,
                              },
                            ]}
                          >
                            <Text style={[styles.stateBadgeText, { color: stateCfg.color }]}>
                              {stateCfg.label}
                            </Text>
                          </View>
                        </View>
                        <Text style={[styles.partiesSub, { color: colors.textMute }]}>
                          Buyer: {buyerOrgName} ➔ Seller: {sellerOrgName}
                        </Text>
                      </View>

                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={[styles.amountText, { color: COLORS.brandPrimary }]}>
                          {formatMoney(c.total_amount_tzs, market, { form: 'code' })}
                        </Text>
                        <Text style={[styles.unitRateText, { color: colors.textMute }]}>
                          {c.total_kg.toLocaleString()} kg @{' '}
                          {formatMoney(c.price_per_kg_tzs, market, { form: 'code' })}/kg
                        </Text>
                      </View>
                    </View>

                    {/* Step Progress Track */}
                    <View style={styles.stepTrackWrap}>
                      <View style={styles.stepTrack}>
                        {(
                          [
                            'DRAFT',
                            'FUNDED',
                            'IN_TRANSIT',
                            'DELIVERED',
                            'INSPECTION_PASSED',
                            'SETTLED',
                          ] as EscrowState[]
                        ).map((stepState, idx) => {
                          const stepCfg = STATE_CONFIG[stepState];
                          const isCurrent = c.state === stepState;
                          const isPast = stateCfg.step > stepCfg.step && c.state !== 'DISPUTED';
                          return (
                            <View key={stepState} style={styles.stepNode}>
                              <View
                                style={[
                                  styles.stepDot,
                                  isPast && {
                                    backgroundColor: COLORS.brandPrimary,
                                    borderColor: COLORS.brandPrimary,
                                  },
                                  isCurrent && {
                                    backgroundColor: stepCfg.color,
                                    borderColor: stepCfg.color,
                                  },
                                  !isPast &&
                                    !isCurrent && {
                                      backgroundColor: 'transparent',
                                      borderColor: isDark
                                        ? withAlpha(COLORS.cardLight, 0.2)
                                        : withAlpha(COLORS.black, 0.2),
                                    },
                                ]}
                              >
                                {isPast && <Check size={10} color={COLORS.bgDark} />}
                              </View>
                              {idx < 5 && (
                                <View
                                  style={[
                                    styles.stepLine,
                                    isPast && { backgroundColor: COLORS.brandPrimary },
                                    !isPast && {
                                      backgroundColor: isDark
                                        ? withAlpha(COLORS.cardLight, 0.08)
                                        : withAlpha(COLORS.black, 0.08),
                                    },
                                  ]}
                                />
                              )}
                            </View>
                          );
                        })}
                      </View>
                    </View>

                    {/* Specs & Bank Reference Grid */}
                    <View style={styles.specsRow}>
                      <View style={styles.specItem}>
                        <Text style={[styles.specLabel, { color: colors.textMute }]}>
                          COMMODITY / GRADE
                        </Text>
                        <Text style={[styles.specVal, { color: colors.text }]}>
                          {c.crop.replace(/_/g, ' ')} • Grade {c.agreed_grade}
                        </Text>
                      </View>

                      <View style={styles.specItem}>
                        <Text style={[styles.specLabel, { color: colors.textMute }]}>
                          BANK TRUST PARTNER
                        </Text>
                        <Text style={[styles.specVal, { color: colors.text }]}>
                          {c.bank_partner.replace(/_/g, ' ')}
                        </Text>
                      </View>

                      <View style={styles.specItem}>
                        <Text style={[styles.specLabel, { color: colors.textMute }]}>
                          BANK DEPOSIT REF
                        </Text>
                        <Text
                          style={[
                            styles.specVal,
                            { color: c.bank_reference ? colors.text : colors.textMute },
                          ]}
                        >
                          {c.bank_reference || 'PENDING DEPOSIT'}
                        </Text>
                      </View>

                      {c.delivered_kg && (
                        <View style={styles.specItem}>
                          <Text style={[styles.specLabel, { color: colors.textMute }]}>
                            DELIVERED / INSPECTED
                          </Text>
                          <Text style={[styles.specVal, { color: COLORS.teal[500] }]}>
                            {c.delivered_kg.toLocaleString()} kg (
                            {c.inspected_grade || c.agreed_grade})
                          </Text>
                        </View>
                      )}

                      {c.dispute_reason && (
                        <View style={[styles.specItem, { flex: 2 }]}>
                          <Text style={[styles.specLabel, { color: COLORS.red[500] }]}>
                            DISPUTE REASON
                          </Text>
                          <Text
                            style={[styles.specVal, { color: COLORS.red[500] }]}
                            numberOfLines={2}
                          >
                            {c.dispute_reason}
                          </Text>
                        </View>
                      )}
                    </View>

                    {/* Action Bar */}
                    <View style={styles.actionRow}>
                      {c.state === 'DRAFT' && (
                        <TouchableOpacity
                          style={[styles.primaryActionBtn, { backgroundColor: COLORS.info }]}
                          onPress={() => handleOpenFund(c)}
                        >
                          <Lock size={14} color={COLORS.cardLight} />
                          <Text style={styles.primaryActionBtnText}>Verify & Fund Escrow</Text>
                        </TouchableOpacity>
                      )}

                      {(c.state === 'FUNDED' || c.state === 'IN_TRANSIT') && (
                        <>
                          <TouchableOpacity
                            style={[styles.primaryActionBtn, { backgroundColor: COLORS.teal[500] }]}
                            onPress={() => handleOpenVerify(c)}
                          >
                            <Scale size={14} color={COLORS.bgDark} />
                            <Text style={[styles.primaryActionBtnText, { color: COLORS.bgDark }]}>
                              Confirm Delivery & Grade
                            </Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={[styles.secondaryActionBtn, { borderColor: COLORS.red[500] }]}
                            onPress={() => handleOpenDispute(c)}
                          >
                            <AlertTriangle size={13} color={COLORS.red[500]} />
                            <Text
                              style={[styles.secondaryActionBtnText, { color: COLORS.red[500] }]}
                            >
                              Raise Dispute
                            </Text>
                          </TouchableOpacity>
                        </>
                      )}

                      {(c.state === 'DELIVERED' || c.state === 'INSPECTION_PASSED') && (
                        <>
                          <TouchableOpacity
                            style={[
                              styles.primaryActionBtn,
                              { backgroundColor: COLORS.brandPrimary },
                            ]}
                            onPress={() => handleOpenSettlementDispatch(c)}
                            testID={`dispatch-settlement-btn-${c.contract_id}`}
                          >
                            <Zap size={14} color={COLORS.bgDark} />
                            <Text
                              style={[
                                styles.primaryActionBtnText,
                                { color: COLORS.bgDark, fontWeight: '800' },
                              ]}
                            >
                              {t('generatePaymentInstruction')}
                            </Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={[styles.secondaryActionBtn, { borderColor: COLORS.red[500] }]}
                            onPress={() => handleOpenDispute(c)}
                          >
                            <AlertTriangle size={13} color={COLORS.red[500]} />
                            <Text
                              style={[styles.secondaryActionBtnText, { color: COLORS.red[500] }]}
                            >
                              Raise Dispute
                            </Text>
                          </TouchableOpacity>
                        </>
                      )}

                      {(c.state === 'RELEASE_APPROVED' || c.state === 'SETTLED') && (
                        <View style={styles.settledBadgeRow}>
                          <ShieldCheck size={16} color={COLORS.brandPrimary} />
                          <Text style={styles.settledBadgeText}>
                            Funds Settled to Seller • Non-Custodial Trust Finalized
                          </Text>
                        </View>
                      )}
                    </View>
                  </GlassCard>
                );
              })
            )}
          </View>
        </ScrollView>

        {/* MODAL 1: FUND ESCROW */}
        <Modal
          visible={showFundModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowFundModal(false)}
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
                <Lock size={24} color={COLORS.info} />
                <Text style={[styles.modalTitle, { color: colors.text }]}>
                  Fund Escrow Trust Account
                </Text>
                <Text style={[styles.modalSubTitle, { color: colors.textMute }]}>
                  {selectedContract?.contract_id} • Deposit Amount: TZS{' '}
                  {selectedContract?.total_amount_tzs.toLocaleString()}
                </Text>
              </View>

              <Text style={[styles.inputLabel, { color: colors.textMute }]}>
                Partner Bank Deposit Reference
              </Text>
              <TextInput
                style={[styles.textInput, { color: colors.text, borderColor: colors.border }]}
                value={fundBankRef}
                onChangeText={setFundBankRef}
                placeholder="e.g. STANBIC_DEP_99214"
                placeholderTextColor={colors.textMute}
              />

              <View style={styles.modalBtnRow}>
                <TouchableOpacity
                  style={[styles.modalCancelBtn, { borderColor: colors.border }]}
                  onPress={() => setShowFundModal(false)}
                >
                  <Text style={[styles.modalCancelBtnText, { color: colors.text }]}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalConfirmBtn, { backgroundColor: COLORS.info }]}
                  onPress={handleConfirmFund}
                >
                  <Text style={styles.modalConfirmBtnText}>Confirm Trust Deposit</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* MODAL 2: CONFIRM DELIVERY & GRADE */}
        <Modal
          visible={showVerifyModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowVerifyModal(false)}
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
                <Scale size={24} color={COLORS.teal[500]} />
                <Text style={[styles.modalTitle, { color: colors.text }]}>
                  Confirm Physical Delivery & Grading
                </Text>
                <Text style={[styles.modalSubTitle, { color: colors.textMute }]}>
                  {selectedContract?.contract_id} • Contract Target:{' '}
                  {selectedContract?.total_kg.toLocaleString()} kg ({selectedContract?.agreed_grade}
                  )
                </Text>
              </View>

              <Text style={[styles.inputLabel, { color: colors.textMute }]}>
                Delivered Net Weight (kg)
              </Text>
              <TextInput
                style={[styles.textInput, { color: colors.text, borderColor: colors.border }]}
                value={deliveredKgInput}
                onChangeText={setDeliveredKgInput}
                keyboardType="numeric"
                placeholder="e.g. 19200"
                placeholderTextColor={colors.textMute}
              />

              <Text style={[styles.inputLabel, { color: colors.textMute }]}>
                Inspected Grade Standard
              </Text>
              <View style={{ flexDirection: 'row', gap: 10, marginVertical: 8 }}>
                {(['AA', 'A', 'B'] as const).map((grade) => (
                  <TouchableOpacity
                    key={grade}
                    style={[
                      styles.gradeSelectPill,
                      inspectedGrade === grade && {
                        backgroundColor: COLORS.teal[500],
                        borderColor: COLORS.teal[500],
                      },
                      { borderColor: colors.border },
                    ]}
                    onPress={() => setInspectedGrade(grade)}
                  >
                    <Text
                      style={{
                        fontWeight: '700',
                        color: inspectedGrade === grade ? COLORS.bgDark : colors.text,
                      }}
                    >
                      Grade {grade}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={styles.modalBtnRow}>
                <TouchableOpacity
                  style={[styles.modalCancelBtn, { borderColor: colors.border }]}
                  onPress={() => setShowVerifyModal(false)}
                >
                  <Text style={[styles.modalCancelBtnText, { color: colors.text }]}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalConfirmBtn, { backgroundColor: COLORS.teal[500] }]}
                  onPress={handleConfirmVerify}
                >
                  <Text style={[styles.modalConfirmBtnText, { color: COLORS.bgDark }]}>
                    Pass Inspection
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* MODAL 3: DISBURSE SETTLEMENT PAYOUT */}
        <Modal
          visible={showPayoutModal}
          transparent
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
                <Zap size={24} color={COLORS.brandPrimary} />
                <Text style={[styles.modalTitle, { color: colors.text }]}>
                  Authorize Bank Settlement Payout
                </Text>
                <Text style={[styles.modalSubTitle, { color: colors.textMute }]}>
                  {selectedContract?.contract_id} • Amount: TZS{' '}
                  {selectedContract?.total_amount_tzs.toLocaleString()}
                </Text>
              </View>

              <Text style={[styles.inputLabel, { color: colors.textMute }]}>
                Beneficiary Account / IBAN
              </Text>
              <TextInput
                style={[styles.textInput, { color: colors.text, borderColor: colors.border }]}
                value={beneficiaryAcc}
                onChangeText={setBeneficiaryAcc}
                placeholder="014098231001"
                placeholderTextColor={colors.textMute}
              />

              <Text style={[styles.inputLabel, { color: colors.textMute }]}>Beneficiary Name</Text>
              <TextInput
                style={[styles.textInput, { color: colors.text, borderColor: colors.border }]}
                value={beneficiaryName}
                onChangeText={setBeneficiaryName}
                placeholder="Seller Name"
                placeholderTextColor={colors.textMute}
              />

              <View style={styles.modalBtnRow}>
                <TouchableOpacity
                  style={[styles.modalCancelBtn, { borderColor: colors.border }]}
                  onPress={() => setShowPayoutModal(false)}
                >
                  <Text style={[styles.modalCancelBtnText, { color: colors.text }]}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalConfirmBtn, { backgroundColor: COLORS.brandPrimary }]}
                  onPress={handleConfirmPayout}
                >
                  <Text style={[styles.modalConfirmBtnText, { color: COLORS.bgDark }]}>
                    Authorize Settlement
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* MODAL 4: SIGNED BANK INSTRUCTION PAYLOAD */}
        <Modal
          visible={showInstructionModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowInstructionModal(false)}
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
                <ShieldCheck size={28} color={COLORS.brandPrimary} />
                <Text style={[styles.modalTitle, { color: colors.text }]}>
                  Signed Bank Settlement Instruction
                </Text>
                <Text style={[styles.modalSubTitle, { color: colors.textMute }]}>
                  Generated for {lastInstruction?.bank_partner} • Ready for Gateway Ingestion
                </Text>
              </View>

              {lastInstruction && (
                <ScrollView
                  style={[
                    styles.instructionBox,
                    {
                      backgroundColor: isDark
                        ? withAlpha(COLORS.black, 0.5)
                        : withAlpha(COLORS.black, 0.05),
                    },
                  ]}
                >
                  <Text style={styles.instructionText}>
                    {JSON.stringify(lastInstruction, null, 2)}
                  </Text>
                </ScrollView>
              )}

              <View style={styles.modalBtnRow}>
                <TouchableOpacity
                  style={[styles.modalCancelBtn, { borderColor: colors.border }]}
                  onPress={() => setShowInstructionModal(false)}
                >
                  <Text style={[styles.modalCancelBtnText, { color: colors.text }]}>Close</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalConfirmBtn, { backgroundColor: COLORS.brandPrimary }]}
                  onPress={handleCopyInstruction}
                >
                  <Copy size={15} color={COLORS.bgDark} />
                  <Text style={[styles.modalConfirmBtnText, { color: COLORS.bgDark }]}>
                    Copy Payload
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* MODAL 5: DISPUTE ESCROW */}
        <Modal
          visible={showDisputeModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowDisputeModal(false)}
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
                <AlertTriangle size={24} color={COLORS.red[500]} />
                <Text style={[styles.modalTitle, { color: colors.text }]}>
                  Open Escrow Contract Dispute
                </Text>
                <Text style={[styles.modalSubTitle, { color: colors.textMute }]}>
                  {selectedContract?.contract_id} • Freezes fund release pending arbitrator review
                </Text>
              </View>

              <Text style={[styles.inputLabel, { color: colors.textMute }]}>
                Dispute Reason / Defect Specification
              </Text>
              <TextInput
                style={[
                  styles.textInput,
                  { color: colors.text, borderColor: colors.border, height: 70 },
                ]}
                value={disputeReason}
                onChangeText={setDisputeReason}
                multiline
                placeholder="Specify quality, weight, or moisture defect..."
                placeholderTextColor={colors.textMute}
              />

              <View style={styles.modalBtnRow}>
                <TouchableOpacity
                  style={[styles.modalCancelBtn, { borderColor: colors.border }]}
                  onPress={() => setShowDisputeModal(false)}
                >
                  <Text style={[styles.modalCancelBtnText, { color: colors.text }]}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalConfirmBtn, { backgroundColor: COLORS.red[500] }]}
                  onPress={handleConfirmDispute}
                >
                  <Text style={styles.modalConfirmBtnText}>Freeze & Dispute</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* MODAL 6: DRAFT NEW FORWARD CONTRACT */}
        <Modal
          visible={showCreateModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowCreateModal(false)}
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
                <Plus size={24} color={colors.primary} />
                <Text style={[styles.modalTitle, { color: colors.text }]}>
                  Draft Forward Harvest Contract
                </Text>
                <Text style={[styles.modalSubTitle, { color: colors.textMute }]}>
                  Seller: {organizations.find((o) => o.id === activeOrgId)?.name || activeOrgId}
                </Text>
              </View>

              <Text style={[styles.inputLabel, { color: colors.textMute }]}>Buyer ID / Name</Text>
              <TextInput
                style={[styles.textInput, { color: colors.text, borderColor: colors.border }]}
                value={newBuyerId}
                onChangeText={setNewBuyerId}
                placeholder="buyer_antwerp_coffee_importers"
                placeholderTextColor={colors.textMute}
              />

              <Text style={[styles.inputLabel, { color: colors.textMute }]}>Volume (kg)</Text>
              <TextInput
                style={[styles.textInput, { color: colors.text, borderColor: colors.border }]}
                value={newKg}
                onChangeText={setNewKg}
                keyboardType="numeric"
                placeholder="18000"
                placeholderTextColor={colors.textMute}
              />

              <Text style={[styles.inputLabel, { color: colors.textMute }]}>
                Price per kg (TZS)
              </Text>
              <TextInput
                style={[styles.textInput, { color: colors.text, borderColor: colors.border }]}
                value={newPrice}
                onChangeText={setNewPrice}
                keyboardType="numeric"
                placeholder="7500"
                placeholderTextColor={colors.textMute}
              />

              <Text style={[styles.inputLabel, { color: colors.textMute }]}>Agreed Grade</Text>
              <View style={{ flexDirection: 'row', gap: 10, marginVertical: 6 }}>
                {(['AA', 'A', 'B'] as const).map((g) => (
                  <TouchableOpacity
                    key={g}
                    style={[
                      styles.gradeSelectPill,
                      newGrade === g && {
                        backgroundColor: colors.primary,
                        borderColor: colors.primary,
                      },
                      { borderColor: colors.border },
                    ]}
                    onPress={() => setNewGrade(g)}
                  >
                    <Text
                      style={{
                        fontWeight: '700',
                        color: newGrade === g ? COLORS.bgDark : colors.text,
                      }}
                    >
                      Grade {g}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={[styles.inputLabel, { color: colors.textMute }]}>
                Partner Bank Escrow
              </Text>
              <View style={{ flexDirection: 'row', gap: 8, marginVertical: 6 }}>
                {(['STANBIC_TZ', 'KCB_TZ', 'PAWAPAY_ESCROW'] as const).map((b) => (
                  <TouchableOpacity
                    key={b}
                    style={[
                      styles.gradeSelectPill,
                      newBank === b && {
                        backgroundColor: colors.primary,
                        borderColor: colors.primary,
                      },
                      { borderColor: colors.border, flex: 1 },
                    ]}
                    onPress={() => setNewBank(b)}
                  >
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: '700',
                        color: newBank === b ? COLORS.bgDark : colors.text,
                      }}
                      numberOfLines={1}
                    >
                      {b.replace('_TZ', '')}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={styles.modalBtnRow}>
                <TouchableOpacity
                  style={[styles.modalCancelBtn, { borderColor: colors.border }]}
                  onPress={() => setShowCreateModal(false)}
                >
                  <Text style={[styles.modalCancelBtnText, { color: colors.text }]}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalConfirmBtn, { backgroundColor: colors.primary }]}
                  onPress={handleCreateContract}
                >
                  <Text style={[styles.modalConfirmBtnText, { color: COLORS.bgDark }]}>
                    Draft Contract
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* NON-CUSTODIAL ESCROW BANK SETTLEMENT DISPATCH MODAL */}
        <EscrowSettlementDispatchModal
          visible={showSettlementDispatchModal}
          onClose={() => {
            setShowSettlementDispatchModal(false);
            setSelectedContractForSettlement(null);
          }}
          contract={selectedContractForSettlement}
          onSettlementDispatched={handleSettlementDispatched}
          testID="contracts-settlement-dispatch-modal"
        />
      </View>
    </PageScaffold>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  topBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageTitle: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  pageSubTitle: {
    fontSize: 11,
    marginTop: 2,
  },
  topBarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  createBtnText: {
    color: COLORS.bgDark,
    fontSize: 12,
    fontWeight: '800',
  },
  scrollView: {
    flex: 1,
  },
  contentContainer: {
    padding: 16,
    paddingBottom: 40,
    width: '100%',
  },
  contentContainerDesktop: {
    maxWidth: 1380,
    alignSelf: 'center',
  },
  kpiRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 16,
  },
  kpiCard: {
    flex: 1,
    minWidth: 180,
    padding: 14,
    borderRadius: 12,
  },
  kpiIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: withAlpha(COLORS.cardLight, 0.06),
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  kpiLabel: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  kpiVal: {
    fontSize: 20,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
    marginVertical: 4,
  },
  kpiSub: {
    fontSize: 10,
  },
  filterSection: {
    flexDirection: 'column',
    gap: 10,
    marginBottom: 16,
  },
  searchBox: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'ios' ? 8 : 4,
    backgroundColor: withAlpha(COLORS.cardLight, 0.03),
  },
  searchInput: {
    fontSize: 13,
  },
  filterPills: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    backgroundColor: withAlpha(COLORS.cardLight, 0.04),
  },
  filterPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  contractCard: {
    padding: 16,
    borderRadius: 14,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  contractIdRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  contractId: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  stateBadge: {
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  stateBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  partiesSub: {
    fontSize: 11,
    marginTop: 4,
  },
  amountText: {
    fontSize: 17,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  unitRateText: {
    fontSize: 10,
    marginTop: 2,
  },
  stepTrackWrap: {
    marginVertical: 12,
    paddingVertical: 6,
  },
  stepTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepNode: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  stepDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  stepLine: {
    flex: 1,
    height: 2,
    marginHorizontal: -2,
    zIndex: 1,
  },
  specsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    backgroundColor: withAlpha(COLORS.black, 0.2),
    padding: 10,
    borderRadius: 8,
    marginVertical: 10,
  },
  specItem: {
    flex: 1,
    minWidth: 120,
  },
  specLabel: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  specVal: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    marginTop: 6,
  },
  primaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  primaryActionBtnText: {
    color: COLORS.cardLight,
    fontSize: 12,
    fontWeight: '800',
  },
  secondaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  secondaryActionBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  settledBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  settledBadgeText: {
    color: COLORS.brandPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  emptyCard: {
    padding: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 4,
  },
  emptySub: {
    fontSize: 12,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: withAlpha(COLORS.black, 0.85),
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    maxWidth: 540,
    width: '100%',
    alignSelf: 'center',
  },
  modalHeader: {
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    marginTop: 8,
  },
  modalSubTitle: {
    fontSize: 11,
    marginTop: 2,
    textAlign: 'center',
  },
  inputLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginTop: 10,
    marginBottom: 4,
  },
  textInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    backgroundColor: withAlpha(COLORS.cardLight, 0.03),
  },
  gradeSelectPill: {
    flex: 1,
    paddingVertical: 8,
    borderWidth: 1,
    borderRadius: 6,
    alignItems: 'center',
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 20,
  },
  modalCancelBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  modalCancelBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  modalConfirmBtn: {
    flex: 1,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  modalConfirmBtnText: {
    color: COLORS.cardLight,
    fontSize: 13,
    fontWeight: '800',
  },
  instructionBox: {
    maxHeight: 240,
    padding: 12,
    borderRadius: 8,
    marginVertical: 10,
  },
  instructionText: {
    color: COLORS.brandPrimary,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    fontSize: 10,
  },
});
