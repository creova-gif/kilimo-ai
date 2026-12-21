/**
 * RillField — Mobile SACCO Loan Pre-Qualification Modal
 *
 * Deterministic 60-Second Underwriting Gateway for East African Smallholders:
 *   - Financial Institution Selector (SACCOs & Commercial Agribusiness Banks)
 *   - Loan Product Selector (Seasonal Inputs, Drip Irrigation, Solar Pump, Mechanization)
 *   - Interactive Amount Slider / Quick Chips & Tenure Selector
 *   - Instant Underwriting Outcome (Approved, Approved Capped, Referred, Declined)
 *   - Debt-to-Production Ratio (DPR) calculation vs projected crop revenue
 *   - Off-taker Seasonal Harvest Deduction schedule (0 TZS during vegetative growth,
 *     deducted directly from cooperative wet mill cherry delivery payouts)
 *   - Cryptographic SHA-256 Tamper-Evident Credit Passport Token with copy action
 *   - Bilingual Swahili and English with CREOVA luxury agritech theme
 */

import React, { useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  ScrollView,
  Share,
  Platform,
} from 'react-native';
import {
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  X,
  Zap,
  Building2,
  Layers,
  Calendar,
  DollarSign,
  TrendingUp as _TrendingUp,
  Percent as _Percent,
  Copy,
  Check,
  ChevronRight as _ChevronRight,
  Clock,
  Sprout,
  Scale,
  Lock,
  ArrowRight as _ArrowRight,
  Info as _Info,
  Share2 as _Share2,
} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useTheme, COLORS, withAlpha } from '../../constants/Theme';
import { useKilimoStore } from '../../store/useKilimoStore';
import {
  LENDER_REGISTRY,
  LOAN_PRODUCTS,
  LoanProductCategory,
  SupportedCrop,
  LenderProfile as _LenderProfile,
  LoanProductConfig as _LoanProductConfig,
  CooperativeOfftakerAgreement,
  UnderwritingResult,
  underwriteLoanApplication,
  RepaymentSchedule as _RepaymentSchedule,
  CreditPassportToken as _CreditPassportToken,
} from '../../lib/credit/saccoUnderwriter';
import {
  FarmerCreditProfile,
  AgroIdScoreResult,
  calculateAgroIdScore,
} from '../../lib/agroid/scoreEngine';

export interface SaccoPreQualificationModalProps {
  visible: boolean;
  onClose: () => void;
  farmerProfile: FarmerCreditProfile;
  agroIdResult: AgroIdScoreResult;
  crop?: SupportedCrop;
  cooperativeAgreement?: CooperativeOfftakerAgreement;
  initialLenderId?: string;
  initialProductCategory?: LoanProductCategory;
  initialAmountTzs?: number;
  initialTenureMonths?: number;
  language?: 'sw' | 'en';
  testID?: string;
}

const QUICK_AMOUNTS_TZS = [
  { label: '500k', value: 500_000, testID: 'amount-chip-500k' },
  { label: '1M', value: 1_000_000, testID: 'amount-chip-1m' },
  { label: '2.5M', value: 2_500_000, testID: 'amount-chip-2.5m' },
  { label: '5M', value: 5_000_000, testID: 'amount-chip-5m' },
];

export const SaccoPreQualificationModal: React.FC<SaccoPreQualificationModalProps> = ({
  visible,
  onClose,
  farmerProfile,
  agroIdResult: propAgroIdResult,
  crop = 'Coffee Arabica',
  cooperativeAgreement: propCoopAgreement,
  initialLenderId = 'ushirika_sacco',
  initialProductCategory = 'SEASONAL_INPUTS',
  initialAmountTzs = 1_000_000,
  initialTenureMonths = 6,
  language: propLanguage,
  testID = 'sacco-pre-qualification-modal',
}) => {
  const { colors: _colors, isDark: _isDark } = useTheme();
  const storeLanguage = useKilimoStore((s) => s.language);
  const language = propLanguage || storeLanguage || 'en';
  const sw = language === 'sw';

  // State
  const [selectedLenderId, setSelectedLenderId] = useState<string>(initialLenderId);
  const [selectedProduct, setSelectedProduct] =
    useState<LoanProductCategory>(initialProductCategory);
  const [requestedAmountTzs, setRequestedAmountTzs] = useState<number>(initialAmountTzs);
  const [selectedTenureMonths, setSelectedTenureMonths] = useState<number>(initialTenureMonths);
  const [underwritingResult, setUnderwritingResult] = useState<UnderwritingResult | null>(null);
  const [_isEvaluating, setIsEvaluating] = useState<boolean>(false);
  const [tokenCopied, setTokenCopied] = useState<boolean>(false);

  // Fallback / derived score
  const agroIdResult = useMemo(() => {
    if (propAgroIdResult) return propAgroIdResult;
    return calculateAgroIdScore(farmerProfile);
  }, [propAgroIdResult, farmerProfile]);

  // Cooperative agreement default
  const cooperativeAgreement: CooperativeOfftakerAgreement = useMemo(() => {
    if (propCoopAgreement) return propCoopAgreement;
    return {
      cooperativeId: 'COOP-OTHAYA',
      cooperativeName: 'Othaya Farmers Co-op · Gatugi Wet Mill',
      hasActiveAgreement: true,
      contractVerifiedDate: '2026-01-15',
      deductionSettlementChannel: 'WET_MILL_PAYROLL',
    };
  }, [propCoopAgreement]);

  // Available lenders list
  const lenders = useMemo(() => Object.values(LENDER_REGISTRY), []);
  const currentLender = LENDER_REGISTRY[selectedLenderId] ?? LENDER_REGISTRY['ushirika_sacco'];
  const currentProduct = LOAN_PRODUCTS[selectedProduct];

  // Tenure options based on current product
  const availableTenures = useMemo(() => {
    const { minTenureMonths, maxTenureMonths } = currentProduct;
    const candidates = [3, 6, 12, 18, 24];
    return candidates.filter((m) => m >= minTenureMonths && m <= maxTenureMonths);
  }, [currentProduct]);

  // Auto-reset copied state
  useEffect(() => {
    if (tokenCopied) {
      const timer = setTimeout(() => setTokenCopied(false), 2500);
      return () => clearTimeout(timer);
    }
  }, [tokenCopied]);

  // Reset or constrain tenure when product changes
  useEffect(() => {
    if (!availableTenures.includes(selectedTenureMonths)) {
      setSelectedTenureMonths(availableTenures[0] || currentProduct.minTenureMonths);
    }
  }, [availableTenures, currentProduct, selectedTenureMonths]);

  // Reset underwriting result when parameters change
  useEffect(() => {
    setUnderwritingResult(null);
  }, [selectedLenderId, selectedProduct, requestedAmountTzs, selectedTenureMonths]);

  // Handle Lender Selection
  const handleSelectLender = (lenderId: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedLenderId(lenderId);
    const newLender = LENDER_REGISTRY[lenderId];
    if (newLender && !newLender.supportedProducts.includes(selectedProduct)) {
      setSelectedProduct(newLender.supportedProducts[0]);
    }
  };

  // Handle Product Selection
  const handleSelectProduct = (productCategory: LoanProductCategory) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedProduct(productCategory);
    const prod = LOAN_PRODUCTS[productCategory];
    if (requestedAmountTzs < prod.minAmountTzs) {
      setRequestedAmountTzs(prod.minAmountTzs);
    } else if (requestedAmountTzs > prod.maxAmountTzs) {
      setRequestedAmountTzs(prod.maxAmountTzs);
    }
  };

  // Handle Amount quick chip
  const handleSelectAmount = (amount: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setRequestedAmountTzs(amount);
  };

  // Step Amount
  const handleStepAmount = (delta: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setRequestedAmountTzs((prev) => {
      const next = prev + delta;
      return Math.max(currentProduct.minAmountTzs, Math.min(next, currentProduct.maxAmountTzs));
    });
  };

  // Handle Underwrite Trigger
  const handleUnderwrite = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    setIsEvaluating(true);

    const acreage = farmerProfile.farm_capital?.acreage ?? 3.5;

    const result = underwriteLoanApplication({
      farmerId: farmerProfile.farmer_id,
      scoreResult: agroIdResult,
      productCategory: selectedProduct,
      requestedAmountTzs,
      tenureMonths: selectedTenureMonths,
      crop,
      verifiedAcreage: acreage,
      cooperativeAgreement,
      lenderId: selectedLenderId,
      applicationTimestamp: Date.now(),
    });

    setUnderwritingResult(result);
    setIsEvaluating(false);

    if (result.decision === 'APPROVED' || result.decision === 'APPROVED_CAPPED') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else if (result.decision === 'REFERRED') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }
  };

  // Handle Copy Token
  const handleCopyToken = async (tokenString: string) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setTokenCopied(true);

    // Copy to navigator clipboard if web/node
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(tokenString);
      } catch {
        // Ignore clipboard write failure
      }
    }

    // Native Share fallback
    try {
      if (Share && Share.share) {
        await Share.share({
          message: `RillField — CREDIT PASSPORT TOKEN (SHA-256 SEALED)\nFarmer ID: ${farmerProfile.farmer_id}\nRillBadge Tier: ${agroIdResult.tier} (Score: ${agroIdResult.total_score})\nCredit Token: ${tokenString}`,
        });
      }
    } catch {
      // User cancelled share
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
      <View style={styles.backdrop}>
        <View style={styles.modalCard}>
          {/* Header */}
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <View style={styles.headerTagRow}>
                <Building2 size={13} color={COLORS.brandPrimary} />
                <Text style={styles.headerTagText}>
                  {sw ? 'UKAGUZI WA MKOPO WA SACCO (60s)' : 'SACCO PRE-QUALIFICATION (60s)'}
                </Text>
              </View>
              <Text testID="sacco-modal-title" style={styles.headerTitle}>
                {sw ? 'Hakiki Mkopo wa Pembejeo' : 'Agri-Loan Underwriting Gateway'}
              </Text>
            </View>
            <TouchableOpacity
              testID="close-sacco-modal-btn"
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel={sw ? 'Funga' : 'Close'}
            >
              <X size={20} color={COLORS.bgDark} />
            </TouchableOpacity>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollBody}
          >
            {/* Farmer RillBadge Summary Ribbon */}
            <View testID="farmer-summary-ribbon" style={styles.farmerSummaryRibbon}>
              <View style={styles.farmerSummaryCol}>
                <Text style={styles.summaryLabel}>{sw ? 'Mkulima' : 'Farmer ID'}</Text>
                <Text style={styles.summaryValue}>{farmerProfile.farmer_id}</Text>
              </View>
              <View style={styles.summaryDivider} />
              <View style={styles.farmerSummaryCol}>
                <Text style={styles.summaryLabel}>
                  {sw ? 'Alama ya RillBadge' : 'RillBadge Score'}
                </Text>
                <Text style={styles.summaryScore}>{agroIdResult.total_score}</Text>
              </View>
              <View style={styles.summaryDivider} />
              <View style={styles.farmerSummaryCol}>
                <Text style={styles.summaryLabel}>{sw ? 'Daraja' : 'Credit Tier'}</Text>
                <View style={styles.tierPill}>
                  <Text style={styles.tierPillText}>Tier {agroIdResult.tier}</Text>
                </View>
              </View>
              <View style={styles.summaryDivider} />
              <View style={styles.farmerSummaryCol}>
                <Text style={styles.summaryLabel}>{sw ? 'Mashamba' : 'Acreage'}</Text>
                <Text style={styles.summaryValue}>
                  {farmerProfile.farm_capital?.acreage ?? 3.5} Ac
                </Text>
              </View>
            </View>

            {/* 1. Lender Selector */}
            <View style={styles.sectionBlock}>
              <View style={styles.sectionTitleRow}>
                <Building2 size={16} color={COLORS.brandPrimary} />
                <Text style={styles.sectionTitle}>
                  {sw ? 'Taasisi ya Fedha (Lender)' : 'Select Financial Institution'}
                </Text>
              </View>

              <View style={styles.chipGrid}>
                {lenders.map((lender) => {
                  const isSelected = lender.id === selectedLenderId;
                  return (
                    <TouchableOpacity
                      key={lender.id}
                      testID={`lender-chip-${lender.id}`}
                      onPress={() => handleSelectLender(lender.id)}
                      activeOpacity={0.8}
                      style={[styles.lenderCard, isSelected && styles.lenderCardSelected]}
                      accessibilityRole="button"
                      accessibilityLabel={lender.name}
                    >
                      <View style={styles.lenderCardHeader}>
                        <Text
                          style={[
                            styles.lenderNameText,
                            isSelected && styles.lenderNameTextSelected,
                          ]}
                          numberOfLines={1}
                        >
                          {lender.shortName}
                        </Text>
                        <View
                          style={[
                            styles.instTypeBadge,
                            lender.institutionType === 'SACCO'
                              ? styles.instTypeSacco
                              : styles.instTypeBank,
                          ]}
                        >
                          <Text style={styles.instTypeText}>
                            {lender.institutionType === 'SACCO' ? 'SACCO' : 'BANK'}
                          </Text>
                        </View>
                      </View>
                      <View style={styles.lenderMetaRow}>
                        <Text style={styles.lenderMetaText}>
                          APR:{' '}
                          <Text style={styles.lenderMetaHighlight}>
                            {lender.policy.baseAprPercentage}%
                          </Text>
                        </Text>
                        <Text style={styles.lenderMetaText}>
                          Max:{' '}
                          <Text style={styles.lenderMetaHighlight}>
                            {(lender.policy.maxTicketSizeTzs / 1_000_000).toFixed(1)}M
                          </Text>
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* 2. Loan Product Selector */}
            <View style={styles.sectionBlock}>
              <View style={styles.sectionTitleRow}>
                <Layers size={16} color={COLORS.brandPrimary} />
                <Text style={styles.sectionTitle}>
                  {sw ? 'Bidhaa ya Mkopo' : 'Agricultural Loan Product'}
                </Text>
              </View>

              <View style={styles.productGrid}>
                {(Object.keys(LOAN_PRODUCTS) as LoanProductCategory[]).map((category) => {
                  const prod = LOAN_PRODUCTS[category];
                  const isSelected = prod.category === selectedProduct;
                  const isSupported = currentLender.supportedProducts.includes(prod.category);

                  return (
                    <TouchableOpacity
                      key={prod.category}
                      testID={`product-chip-${prod.category}`}
                      onPress={() => isSupported && handleSelectProduct(prod.category)}
                      activeOpacity={isSupported ? 0.8 : 1}
                      disabled={!isSupported}
                      style={[
                        styles.productCard,
                        isSelected && styles.productCardSelected,
                        !isSupported && styles.productCardDisabled,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={sw ? prod.nameSw : prod.name}
                    >
                      <View style={styles.productCardHeader}>
                        <Text
                          style={[
                            styles.productName,
                            isSelected && styles.productNameSelected,
                            !isSupported && styles.productNameDisabled,
                          ]}
                          numberOfLines={1}
                        >
                          {sw ? prod.nameSw : prod.name}
                        </Text>
                        {isSelected && <CheckCircle2 size={16} color={COLORS.brandPrimary} />}
                      </View>
                      <Text
                        style={[styles.productDesc, !isSupported && styles.productDescDisabled]}
                        numberOfLines={2}
                      >
                        {prod.description}
                      </Text>
                      <View style={styles.productFooter}>
                        <Text style={styles.productTenureText}>
                          {prod.minTenureMonths}-{prod.maxTenureMonths} {sw ? 'Miezi' : 'Months'}
                        </Text>
                        <Text style={styles.productLimitText}>
                          {(prod.minAmountTzs / 1_000_000).toFixed(1)}M -{' '}
                          {(prod.maxAmountTzs / 1_000_000).toFixed(1)}M TZS
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* 3. Loan Amount Selector */}
            <View style={styles.sectionBlock}>
              <View style={styles.sectionTitleRow}>
                <DollarSign size={16} color={COLORS.brandPrimary} />
                <Text style={styles.sectionTitle}>
                  {sw ? 'Kiasi cha Mkopo Unachoomba' : 'Requested Loan Ticket Size'}
                </Text>
              </View>

              {/* Big Amount Card */}
              <View style={styles.amountDisplayCard}>
                <Text style={styles.amountDisplayCurrency}>TZS</Text>
                <Text testID="requested-amount-display" style={styles.amountDisplayNumber}>
                  {requestedAmountTzs.toLocaleString()}
                </Text>
                <View style={styles.stepperRow}>
                  <TouchableOpacity
                    testID="amount-minus-btn"
                    onPress={() => handleStepAmount(-250_000)}
                    style={styles.stepBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Punguza Kiasi"
                  >
                    <Text style={styles.stepBtnText}>- 250k</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    testID="amount-plus-btn"
                    onPress={() => handleStepAmount(250_000)}
                    style={styles.stepBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Ongeza Kiasi"
                  >
                    <Text style={styles.stepBtnText}>+ 250k</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Quick Amount Chips */}
              <View style={styles.quickAmountsRow}>
                {QUICK_AMOUNTS_TZS.map((chip) => {
                  const isSelected = requestedAmountTzs === chip.value;
                  return (
                    <TouchableOpacity
                      key={chip.label}
                      testID={chip.testID}
                      onPress={() => handleSelectAmount(chip.value)}
                      style={[styles.quickAmountChip, isSelected && styles.quickAmountChipSelected]}
                      accessibilityRole="button"
                      accessibilityLabel={`Chagua TZS ${chip.label}`}
                    >
                      <Text
                        style={[
                          styles.quickAmountText,
                          isSelected && styles.quickAmountTextSelected,
                        ]}
                      >
                        {chip.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* 4. Tenure Selector */}
            <View style={styles.sectionBlock}>
              <View style={styles.sectionTitleRow}>
                <Calendar size={16} color={COLORS.brandPrimary} />
                <Text style={styles.sectionTitle}>
                  {sw ? 'Muda wa Mkopo (Tenure)' : 'Repayment Duration'}
                </Text>
              </View>

              <View style={styles.tenureRow}>
                {availableTenures.map((months) => {
                  const isSelected = selectedTenureMonths === months;
                  return (
                    <TouchableOpacity
                      key={months}
                      testID={`tenure-chip-${months}`}
                      onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        setSelectedTenureMonths(months);
                      }}
                      style={[styles.tenureChip, isSelected && styles.tenureChipSelected]}
                      accessibilityRole="button"
                      accessibilityLabel={`${months} miezi`}
                    >
                      <Text style={[styles.tenureText, isSelected && styles.tenureTextSelected]}>
                        {months} {sw ? 'Miezi' : 'Mos'}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* 5. Pre-Qualify Trigger Button */}
            <TouchableOpacity
              testID="pre-qualify-btn"
              onPress={handleUnderwrite}
              activeOpacity={0.85}
              style={styles.preQualifyBtn}
              accessibilityRole="button"
              accessibilityLabel={sw ? 'Hakiki Mkopo Ndani ya Sekunde 60' : 'Pre-Qualify in 60s'}
            >
              <Zap size={18} color={COLORS.ink[900]} />
              <Text style={styles.preQualifyBtnText}>
                {sw ? 'Hakiki Mkopo Ndani ya Sekunde 60' : 'Pre-Qualify in 60s'}
              </Text>
            </TouchableOpacity>

            {/* ============================================================= */}
            {/* 6. Underwriting Outcome Display                               */}
            {/* ============================================================= */}
            {underwritingResult && (
              <View testID="underwriting-outcome-section" style={styles.outcomeContainer}>
                {/* Status Banner */}
                {underwritingResult.decision === 'APPROVED' && (
                  <View testID="decision-badge-approved" style={styles.badgeApproved}>
                    <View style={styles.statusIconWrapApproved}>
                      <CheckCircle2 size={24} color={COLORS.ink[900]} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.statusBadgeTitleApproved}>
                        {sw ? 'UMEIDHINISHWA KIKAMILIFU' : 'APPROVED IN FULL'}
                      </Text>
                      <Text style={styles.statusBadgeSubApproved}>
                        {sw
                          ? 'Kiasi kamili kilichoombwa kimeidhinishwa kupitia leja ya RillBadge.'
                          : 'Full requested loan amount approved backed by verified RillBadge.'}
                      </Text>
                    </View>
                  </View>
                )}

                {underwritingResult.decision === 'APPROVED_CAPPED' && (
                  <View testID="decision-badge-approved-capped" style={styles.badgeCapped}>
                    <View style={styles.statusIconWrapCapped}>
                      <AlertTriangle size={24} color={COLORS.red[900]} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.statusBadgeTitleCapped}>
                        {sw ? 'IMEIDHINISHWA (KIKOMO KIMEWEKWA)' : 'APPROVED (CAPPED)'}
                      </Text>
                      <Text style={styles.statusBadgeSubCapped}>
                        {sw
                          ? 'Kiasi kimepunguzwa hadi kiwango salama cha uwezo wa uzalishaji (DPR ≤ 30%).'
                          : 'Amount capped to safe debt capacity based on verified crop yield.'}
                      </Text>
                    </View>
                  </View>
                )}

                {underwritingResult.decision === 'REFERRED' && (
                  <View testID="decision-badge-referred" style={styles.badgeReferred}>
                    <View style={styles.statusIconWrapReferred}>
                      <Clock size={24} color={COLORS.slate[800]} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.statusBadgeTitleReferred}>
                        {sw ? 'IMEPELEKWA KWA AFISA WA SACCO' : 'REFERRED TO LOAN OFFICER'}
                      </Text>
                      <Text style={styles.statusBadgeSubReferred}>
                        {sw
                          ? 'Inahitaji ukaguzi wa shamba au uthibitisho wa mipaka ya GPS.'
                          : 'Requires farm inspection or parcel boundary survey.'}
                      </Text>
                    </View>
                  </View>
                )}

                {underwritingResult.decision === 'DECLINED' && (
                  <View testID="decision-badge-declined" style={styles.badgeDeclined}>
                    <View style={styles.statusIconWrapDeclined}>
                      <XCircle size={24} color={COLORS.ink[600]} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.statusBadgeTitleDeclined}>
                        {sw ? 'OMBI LIMEKATALIWA' : 'APPLICATION DECLINED'}
                      </Text>
                      <Text style={styles.statusBadgeSubDeclined}>
                        {sw
                          ? 'Haikukidhi vigezo vya hatari vya taasisi hii.'
                          : 'Does not meet lender minimum underwriting risk criteria.'}
                      </Text>
                    </View>
                  </View>
                )}

                {/* Decision Explanations */}
                <View style={styles.reasonsCard}>
                  <Text style={styles.reasonsHeading}>
                    {sw ? 'Sababu za Uamuzi / Decision Criteria:' : 'Decision Rationale:'}
                  </Text>
                  {underwritingResult.decisionReasons.map((reason, idx) => (
                    <View key={idx} style={styles.reasonRow}>
                      <View style={styles.reasonDot} />
                      <Text style={styles.reasonText}>{reason}</Text>
                    </View>
                  ))}
                </View>

                {/* Approved Financial Terms Grid */}
                {(underwritingResult.decision === 'APPROVED' ||
                  underwritingResult.decision === 'APPROVED_CAPPED') && (
                  <View style={styles.termsGrid}>
                    <View style={styles.termBox}>
                      <Text style={styles.termLabel}>
                        {sw ? 'Kiasi Kilichoidhinishwa' : 'Approved Amount'}
                      </Text>
                      <Text testID="approved-amount-display" style={styles.termValueLarge}>
                        TZS {underwritingResult.approvedAmountTzs.toLocaleString()}
                      </Text>
                      {underwritingResult.decision === 'APPROVED_CAPPED' && (
                        <Text style={styles.termSubText}>
                          {sw ? 'Ombi:' : 'Requested:'} TZS{' '}
                          {underwritingResult.requestedAmountTzs.toLocaleString()}
                        </Text>
                      )}
                    </View>

                    <View style={styles.termBox}>
                      <Text style={styles.termLabel}>
                        {sw ? 'Riba Maalumu (APR)' : 'Risk-Adjusted APR'}
                      </Text>
                      <Text testID="applied-apr-display" style={styles.termValueLarge}>
                        {`${underwritingResult.appliedAprPercentage.toFixed(1)}%`}
                      </Text>
                      <Text style={styles.termSubText}>{underwritingResult.lender.shortName}</Text>
                    </View>

                    <View style={styles.termBox}>
                      <Text style={styles.termLabel}>
                        {sw ? 'Ada ya Usindikaji' : 'Processing Fee'}
                      </Text>
                      <Text style={styles.termValueLarge}>
                        TZS {underwritingResult.processingFeeTzs.toLocaleString()}
                      </Text>
                      <Text style={styles.termSubText}>
                        {underwritingResult.lender.policy.processingFeePercentage}%{' '}
                        {sw ? 'ya mkopo' : 'origination'}
                      </Text>
                    </View>

                    <View style={styles.termBox}>
                      <Text style={styles.termLabel}>
                        {sw ? 'Muda wa Mkopo' : 'Tenure Duration'}
                      </Text>
                      <Text style={styles.termValueLarge}>
                        {underwritingResult.tenureMonths} {sw ? 'Miezi' : 'Months'}
                      </Text>
                      <Text style={styles.termSubText}>
                        {underwritingResult.product.repaymentStructure ===
                        'HARVEST_BULLET_DEDUCTION'
                          ? sw
                            ? 'Makato ya Mavuno'
                            : 'Harvest Deduction'
                          : sw
                            ? 'Msimu 2/Mwaka'
                            : 'Biannual Split'}
                      </Text>
                    </View>
                  </View>
                )}

                {/* 7. Debt-to-Production Ratio (DPR) Evaluator Card */}
                <View testID="dpr-eval-card" style={styles.dprCard}>
                  <View style={styles.dprHeaderRow}>
                    <Scale size={18} color={COLORS.brandPrimary} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.dprTitle}>
                        {sw
                          ? 'Uwiano wa Madeni na Uzalishaji (DPR)'
                          : 'Debt-to-Production Ratio (DPR)'}
                      </Text>
                      <Text style={styles.dprSub}>
                        {underwritingResult.dprEvaluation.verifiedAcreage}{' '}
                        {sw ? 'Ekari za' : 'Acres of'} {underwritingResult.dprEvaluation.crop}
                      </Text>
                    </View>
                    <View
                      testID={
                        underwritingResult.dprEvaluation.isWithinDprLimit
                          ? 'dpr-status-ok'
                          : 'dpr-status-capped'
                      }
                      style={[
                        styles.dprStatusBadge,
                        underwritingResult.dprEvaluation.isWithinDprLimit
                          ? styles.dprStatusOk
                          : styles.dprStatusWarning,
                      ]}
                    >
                      <Text style={styles.dprStatusText}>
                        {underwritingResult.dprEvaluation.isWithinDprLimit
                          ? sw
                            ? '≤ 30% KIKOMO'
                            : 'SAFE ≤ 30%'
                          : sw
                            ? '> 30% KIMEZIDI'
                            : 'CAPPED'}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.dprMetricsRow}>
                    <View style={styles.dprMetricCol}>
                      <Text style={styles.dprMetricLabel}>
                        {sw ? 'Makadirio ya Mapato' : 'Projected Crop Rev'}
                      </Text>
                      <Text style={styles.dprMetricValue}>
                        TZS{' '}
                        {underwritingResult.dprEvaluation.projectedGrossRevenueTzs.toLocaleString()}
                      </Text>
                    </View>
                    <View style={styles.dprDivider} />
                    <View style={styles.dprMetricCol}>
                      <Text style={styles.dprMetricLabel}>
                        {sw ? 'Kiwango Salama (30%)' : 'Max Safe Debt (30%)'}
                      </Text>
                      <Text style={styles.dprMetricValueHighlight}>
                        TZS {underwritingResult.dprEvaluation.maxAllowableDebtTzs.toLocaleString()}
                      </Text>
                    </View>
                    <View style={styles.dprDivider} />
                    <View style={styles.dprMetricCol}>
                      <Text style={styles.dprMetricLabel}>
                        {sw ? 'Uwiano Halisi' : 'DPR Ratio'}
                      </Text>
                      <Text style={styles.dprMetricValue}>
                        {Number.isFinite(underwritingResult.dprEvaluation.dprRatio)
                          ? `${(underwritingResult.dprEvaluation.dprRatio * 100).toFixed(1)}%`
                          : 'N/A'}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* 8. Off-taker Seasonal Repayment Schedule */}
                {underwritingResult.repaymentSchedule && (
                  <View testID="repayment-schedule-section" style={styles.scheduleCard}>
                    <View style={styles.scheduleHeaderRow}>
                      <Sprout size={18} color={COLORS.brandPrimary} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.scheduleTitle}>
                          {sw
                            ? 'Ratiba ya Makato ya Mavuno Kiwandani'
                            : 'Off-taker Seasonal Repayment Schedule'}
                        </Text>
                        <Text style={styles.scheduleSub}>
                          {sw
                            ? 'Malipo 0 TZS wakati wa ukuaji wa zao · Makato hufanyika wakati wa kuwasilisha kahawa'
                            : '0 TZS during vegetative stage · Deducted directly from wet mill delivery payout'}
                        </Text>
                      </View>
                    </View>

                    {/* Schedule Overview Chips */}
                    <View style={styles.scheduleSummaryRow}>
                      <View style={styles.scheduleSummaryChip}>
                        <Text style={styles.scheduleSummaryLabel}>
                          {sw ? 'Kipindi cha Ukuaji' : 'Vegetative Grace'}
                        </Text>
                        <Text style={styles.scheduleSummaryValue}>
                          {underwritingResult.repaymentSchedule.gracePeriodMonths}{' '}
                          {sw ? 'Miezi (0 TZS)' : 'Mos (0 TZS)'}
                        </Text>
                      </View>
                      <View style={styles.scheduleSummaryChip}>
                        <Text style={styles.scheduleSummaryLabel}>
                          {sw ? 'Miezi ya Makato' : 'Harvest Deductions'}
                        </Text>
                        <Text style={styles.scheduleSummaryValue}>
                          {underwritingResult.repaymentSchedule.activeHarvestDeductionMonths}{' '}
                          {sw ? 'Miezi' : 'Mos'}
                        </Text>
                      </View>
                      <View style={styles.scheduleSummaryChip}>
                        <Text style={styles.scheduleSummaryLabel}>
                          {sw ? 'Jumla ya Marejesho' : 'Total Repayment'}
                        </Text>
                        <Text style={styles.scheduleSummaryValueHighlight}>
                          TZS{' '}
                          {underwritingResult.repaymentSchedule.totalRepaymentTzs.toLocaleString()}
                        </Text>
                      </View>
                    </View>

                    {/* Installments Breakdown List */}
                    <View style={styles.installmentsList}>
                      {underwritingResult.repaymentSchedule.installments.map((inst) => {
                        const isGrace = inst.type === 'VEGETATIVE_GRACE';
                        return (
                          <View
                            key={inst.installmentNumber}
                            testID={`installment-row-${inst.installmentNumber}`}
                            style={[styles.installmentRow, isGrace && styles.installmentRowGrace]}
                          >
                            <View style={styles.instMonthBox}>
                              <Text style={styles.instMonthNumber}>M{inst.month}</Text>
                              <Text style={styles.instMonthType}>
                                {isGrace ? (sw ? 'Ukuaji' : 'Grace') : sw ? 'Mavuno' : 'Harvest'}
                              </Text>
                            </View>

                            <View style={{ flex: 1, gap: 2 }}>
                              <View style={styles.instAmountRow}>
                                <Text style={styles.instDeductionAmount}>
                                  TZS {inst.scheduledDeductionTzs.toLocaleString()}
                                </Text>
                                <Text style={styles.instRemainingBalance}>
                                  {sw ? 'Baki:' : 'Bal:'} TZS{' '}
                                  {inst.remainingBalanceTzs.toLocaleString()}
                                </Text>
                              </View>
                              <Text style={styles.instNotesText} numberOfLines={1}>
                                {inst.notes}
                              </Text>
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  </View>
                )}

                {/* 9. Tamper-Evident SHA-256 Credit Passport Token */}
                {underwritingResult.creditPassportToken && (
                  <View testID="credit-passport-token-section" style={styles.tokenCard}>
                    <View style={styles.tokenHeaderRow}>
                      <ShieldCheck size={20} color={COLORS.brandPrimary} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.tokenCardTitle}>
                          {sw
                            ? 'Tokeni ya Pasipoti ya Mkopo (SHA-256)'
                            : 'RillBadge Credit Passport Token'}
                        </Text>
                        <Text style={styles.tokenCardSub}>
                          {sw
                            ? 'Imetiwa saini kwa njia salama na haina uwezekano wa kurekebishwa (Tamper-Proof).'
                            : 'Cryptographically sealed SHA-256 token verifiable by any SACCO or bank.'}
                        </Text>
                      </View>
                    </View>

                    {/* Sealed Badge */}
                    <View testID="sha256-sealed-badge" style={styles.sealedBadgeRow}>
                      <Lock size={12} color={COLORS.brandPrimary} />
                      <Text style={styles.sealedBadgeText}>
                        SHA-256 SEALED · TAMPER-EVIDENT VERIFIED
                      </Text>
                    </View>

                    {/* Hash & Token Preview */}
                    <View style={styles.hashBox}>
                      <Text style={styles.hashLabel}>INTEGRITY HASH:</Text>
                      <Text
                        testID="passport-integrity-hash"
                        style={styles.hashValueMono}
                        numberOfLines={1}
                      >
                        {underwritingResult.creditPassportToken.integrityHash}
                      </Text>
                      <Text style={[styles.hashLabel, { marginTop: 6 }]}>TOKEN PAYLOAD:</Text>
                      <Text
                        testID="passport-token-string"
                        style={styles.tokenStringMono}
                        numberOfLines={2}
                      >
                        {underwritingResult.creditPassportToken.tokenString}
                      </Text>
                    </View>

                    {/* Copy Token Button */}
                    <TouchableOpacity
                      testID="copy-token-btn"
                      onPress={() =>
                        handleCopyToken(underwritingResult.creditPassportToken!.tokenString)
                      }
                      activeOpacity={0.8}
                      style={[styles.copyTokenBtn, tokenCopied && styles.copyTokenBtnCopied]}
                      accessibilityRole="button"
                      accessibilityLabel="Nakili Tokeni ya Mkopo"
                    >
                      {tokenCopied ? (
                        <>
                          <Check size={16} color={COLORS.ink[900]} />
                          <Text style={styles.copyTokenBtnTextCopied}>
                            {sw ? 'Imenakiliwa Kwenye Clipboard!' : 'Token Copied to Clipboard!'}
                          </Text>
                        </>
                      ) : (
                        <>
                          <Copy size={16} color={COLORS.brandPrimary} />
                          <Text style={styles.copyTokenBtnText}>
                            {sw
                              ? 'Nakili Tokeni ya Pasipoti ya Mkopo'
                              : 'Copy Sealed Credit Passport Token'}
                          </Text>
                        </>
                      )}
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: withAlpha(COLORS.black, 0.78),
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: COLORS.ink[900],
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.brandPrimary, 0.3),
    maxHeight: '92%',
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
    shadowColor: COLORS.black,
    shadowOffset: { width: 0, height: -6 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 10,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: withAlpha(COLORS.brandPrimary, 0.15),
  },
  headerTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  headerTagText: {
    fontSize: 11,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.brandPrimary,
    letterSpacing: 0.8,
  },
  headerTitle: {
    fontSize: 18,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.cream[50],
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.cream[50],
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollBody: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 16,
  },
  farmerSummaryRibbon: {
    flexDirection: 'row',
    backgroundColor: COLORS.ink[700],
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.brandPrimary, 0.25),
  },
  farmerSummaryCol: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  summaryLabel: {
    fontSize: 9,
    fontFamily: 'Inter_600SemiBold',
    color: withAlpha(COLORS.cream[50], 0.6),
  },
  summaryValue: {
    fontSize: 11,
    fontFamily: 'Inter_700Bold',
    color: COLORS.cream[50],
  },
  summaryScore: {
    fontSize: 13,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.brandPrimary,
  },
  tierPill: {
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.2),
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  tierPillText: {
    fontSize: 10,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.brandPrimary,
  },
  summaryDivider: {
    width: 1,
    backgroundColor: withAlpha(COLORS.cardLight, 0.1),
  },
  sectionBlock: {
    gap: 10,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 4,
  },
  sectionTitle: {
    fontSize: 13,
    fontFamily: 'Inter_700Bold',
    color: COLORS.cream[50],
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  lenderCard: {
    flexBasis: '48%',
    flexGrow: 1,
    backgroundColor: COLORS.ink[700],
    borderRadius: 14,
    padding: 10,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.cardLight, 0.1),
    gap: 6,
  },
  lenderCardSelected: {
    borderColor: COLORS.brandPrimary,
    backgroundColor: COLORS.green[800],
  },
  lenderCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 4,
  },
  lenderNameText: {
    flex: 1,
    fontSize: 12,
    fontFamily: 'Inter_700Bold',
    color: withAlpha(COLORS.cream[50], 0.85),
  },
  lenderNameTextSelected: {
    color: COLORS.cream[50],
  },
  instTypeBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  instTypeSacco: {
    backgroundColor: COLORS.brandPrimary,
  },
  instTypeBank: {
    backgroundColor: COLORS.info,
  },
  instTypeText: {
    fontSize: 8,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.ink[900],
  },
  lenderMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  lenderMetaText: {
    fontSize: 10,
    fontFamily: 'Inter_500Medium',
    color: withAlpha(COLORS.cream[50], 0.6),
  },
  lenderMetaHighlight: {
    color: COLORS.brandPrimary,
    fontFamily: 'Inter_700Bold',
  },
  productGrid: {
    gap: 8,
  },
  productCard: {
    backgroundColor: COLORS.ink[700],
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.cardLight, 0.1),
    gap: 4,
  },
  productCardSelected: {
    borderColor: COLORS.brandPrimary,
    backgroundColor: COLORS.green[800],
  },
  productCardDisabled: {
    opacity: 0.45,
  },
  productCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  productName: {
    fontSize: 13,
    fontFamily: 'Inter_700Bold',
    color: withAlpha(COLORS.cream[50], 0.9),
    flex: 1,
  },
  productNameSelected: {
    color: COLORS.cream[50],
  },
  productNameDisabled: {
    color: withAlpha(COLORS.cream[50], 0.4),
  },
  productDesc: {
    fontSize: 10,
    fontFamily: 'Inter_400Regular',
    color: withAlpha(COLORS.cream[50], 0.6),
    lineHeight: 14,
  },
  productDescDisabled: {
    color: withAlpha(COLORS.cream[50], 0.3),
  },
  productFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  productTenureText: {
    fontSize: 10,
    fontFamily: 'Inter_600SemiBold',
    color: COLORS.teal[400],
  },
  productLimitText: {
    fontSize: 10,
    fontFamily: 'Inter_600SemiBold',
    color: withAlpha(COLORS.cream[50], 0.7),
  },
  amountDisplayCard: {
    backgroundColor: COLORS.ink[900],
    borderRadius: 16,
    padding: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: withAlpha(COLORS.brandPrimary, 0.25),
    gap: 4,
  },
  amountDisplayCurrency: {
    fontSize: 12,
    fontFamily: 'Inter_700Bold',
    color: COLORS.brandPrimary,
  },
  amountDisplayNumber: {
    fontSize: 26,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.cream[50],
  },
  stepperRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 6,
  },
  stepBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.15),
    borderWidth: 1,
    borderColor: withAlpha(COLORS.brandPrimary, 0.3),
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepBtnText: {
    fontSize: 12,
    fontFamily: 'Inter_700Bold',
    color: COLORS.brandPrimary,
  },
  quickAmountsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  quickAmountChip: {
    flex: 1,
    backgroundColor: COLORS.ink[700],
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: withAlpha(COLORS.cardLight, 0.1),
    minHeight: 48,
    justifyContent: 'center',
  },
  quickAmountChipSelected: {
    borderColor: COLORS.brandPrimary,
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.2),
  },
  quickAmountText: {
    fontSize: 12,
    fontFamily: 'Inter_700Bold',
    color: withAlpha(COLORS.cream[50], 0.7),
  },
  quickAmountTextSelected: {
    color: COLORS.brandPrimary,
  },
  tenureRow: {
    flexDirection: 'row',
    gap: 8,
  },
  tenureChip: {
    flex: 1,
    backgroundColor: COLORS.ink[700],
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: withAlpha(COLORS.cardLight, 0.1),
    minHeight: 48,
    justifyContent: 'center',
  },
  tenureChipSelected: {
    borderColor: COLORS.brandPrimary,
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.2),
  },
  tenureText: {
    fontSize: 12,
    fontFamily: 'Inter_700Bold',
    color: withAlpha(COLORS.cream[50], 0.7),
  },
  tenureTextSelected: {
    color: COLORS.brandPrimary,
  },
  preQualifyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.brandPrimary,
    borderRadius: 14,
    paddingVertical: 14,
    minHeight: 52,
    shadowColor: COLORS.brandPrimary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 4,
    marginTop: 4,
  },
  preQualifyBtnText: {
    fontSize: 15,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.ink[900],
  },
  outcomeContainer: {
    marginTop: 8,
    gap: 14,
  },
  badgeApproved: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.brandPrimary,
    borderRadius: 16,
    padding: 14,
  },
  statusIconWrapApproved: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: withAlpha(COLORS.ink[900], 0.2),
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusBadgeTitleApproved: {
    fontSize: 14,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.ink[900],
  },
  statusBadgeSubApproved: {
    fontSize: 11,
    fontFamily: 'Inter_600SemiBold',
    color: withAlpha(COLORS.ink[900], 0.85),
    marginTop: 2,
  },
  badgeCapped: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.amber[500],
    borderRadius: 16,
    padding: 14,
  },
  statusIconWrapCapped: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: withAlpha(COLORS.red[900], 0.2),
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusBadgeTitleCapped: {
    fontSize: 14,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.ink[600],
  },
  statusBadgeSubCapped: {
    fontSize: 11,
    fontFamily: 'Inter_600SemiBold',
    color: withAlpha(COLORS.ink[600], 0.85),
    marginTop: 2,
  },
  badgeReferred: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.info,
    borderRadius: 16,
    padding: 14,
  },
  statusIconWrapReferred: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: withAlpha(COLORS.slate[800], 0.2),
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusBadgeTitleReferred: {
    fontSize: 14,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.slate[900],
  },
  statusBadgeSubReferred: {
    fontSize: 11,
    fontFamily: 'Inter_600SemiBold',
    color: withAlpha(COLORS.slate[900], 0.85),
    marginTop: 2,
  },
  badgeDeclined: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.red[500],
    borderRadius: 16,
    padding: 14,
  },
  statusIconWrapDeclined: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: withAlpha(COLORS.ink[600], 0.2),
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusBadgeTitleDeclined: {
    fontSize: 14,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.ink[800],
  },
  statusBadgeSubDeclined: {
    fontSize: 11,
    fontFamily: 'Inter_600SemiBold',
    color: withAlpha(COLORS.ink[800], 0.85),
    marginTop: 2,
  },
  reasonsCard: {
    backgroundColor: COLORS.ink[700],
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.brandPrimary, 0.2),
    gap: 6,
  },
  reasonsHeading: {
    fontSize: 11,
    fontFamily: 'Inter_700Bold',
    color: COLORS.brandPrimary,
  },
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  reasonDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.brandPrimary,
    marginTop: 6,
  },
  reasonText: {
    fontSize: 11,
    fontFamily: 'Inter_500Medium',
    color: withAlpha(COLORS.cream[50], 0.8),
    flex: 1,
    lineHeight: 16,
  },
  termsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  termBox: {
    flexBasis: '48%',
    flexGrow: 1,
    backgroundColor: COLORS.cardDark,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.brandPrimary, 0.2),
    gap: 2,
  },
  termLabel: {
    fontSize: 10,
    fontFamily: 'Inter_600SemiBold',
    color: withAlpha(COLORS.cream[50], 0.6),
  },
  termValueLarge: {
    fontSize: 14,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.cream[50],
  },
  termSubText: {
    fontSize: 9,
    fontFamily: 'Inter_500Medium',
    color: COLORS.brandPrimary,
  },
  dprCard: {
    backgroundColor: COLORS.ink[700],
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.brandPrimary, 0.25),
    gap: 12,
  },
  dprHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dprTitle: {
    fontSize: 13,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.cream[50],
  },
  dprSub: {
    fontSize: 10,
    fontFamily: 'Inter_500Medium',
    color: withAlpha(COLORS.cream[50], 0.65),
  },
  dprStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  dprStatusOk: {
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.2),
    borderWidth: 1,
    borderColor: COLORS.brandPrimary,
  },
  dprStatusWarning: {
    backgroundColor: withAlpha(COLORS.amber[500], 0.2),
    borderWidth: 1,
    borderColor: COLORS.amber[500],
  },
  dprStatusText: {
    fontSize: 9,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.cream[50],
  },
  dprMetricsRow: {
    flexDirection: 'row',
    backgroundColor: withAlpha(COLORS.black, 0.35),
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  dprMetricCol: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  dprMetricLabel: {
    fontSize: 9,
    fontFamily: 'Inter_600SemiBold',
    color: withAlpha(COLORS.cream[50], 0.6),
  },
  dprMetricValue: {
    fontSize: 12,
    fontFamily: 'Inter_700Bold',
    color: COLORS.cream[50],
  },
  dprMetricValueHighlight: {
    fontSize: 12,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.brandPrimary,
  },
  dprDivider: {
    width: 1,
    backgroundColor: withAlpha(COLORS.cardLight, 0.08),
  },
  scheduleCard: {
    backgroundColor: COLORS.ink[700],
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.brandPrimary, 0.25),
    gap: 12,
  },
  scheduleHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  scheduleTitle: {
    fontSize: 13,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.cream[50],
  },
  scheduleSub: {
    fontSize: 10,
    fontFamily: 'Inter_500Medium',
    color: withAlpha(COLORS.cream[50], 0.65),
    lineHeight: 14,
  },
  scheduleSummaryRow: {
    flexDirection: 'row',
    gap: 8,
  },
  scheduleSummaryChip: {
    flex: 1,
    backgroundColor: withAlpha(COLORS.black, 0.35),
    borderRadius: 10,
    padding: 8,
    alignItems: 'center',
    gap: 2,
  },
  scheduleSummaryLabel: {
    fontSize: 8,
    fontFamily: 'Inter_600SemiBold',
    color: withAlpha(COLORS.cream[50], 0.6),
  },
  scheduleSummaryValue: {
    fontSize: 10,
    fontFamily: 'Inter_700Bold',
    color: COLORS.cream[50],
  },
  scheduleSummaryValueHighlight: {
    fontSize: 10,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.brandPrimary,
  },
  installmentsList: {
    gap: 6,
  },
  installmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.ink[800],
    borderRadius: 10,
    padding: 8,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.brandPrimary, 0.15),
  },
  installmentRowGrace: {
    borderColor: withAlpha(COLORS.cardLight, 0.06),
    backgroundColor: withAlpha(COLORS.black, 0.25),
  },
  instMonthBox: {
    width: 48,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.12),
    borderRadius: 8,
    paddingVertical: 4,
  },
  instMonthNumber: {
    fontSize: 11,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.brandPrimary,
  },
  instMonthType: {
    fontSize: 8,
    fontFamily: 'Inter_600SemiBold',
    color: withAlpha(COLORS.cream[50], 0.7),
  },
  instAmountRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  instDeductionAmount: {
    fontSize: 12,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.cream[50],
  },
  instRemainingBalance: {
    fontSize: 10,
    fontFamily: 'Inter_600SemiBold',
    color: withAlpha(COLORS.cream[50], 0.55),
  },
  instNotesText: {
    fontSize: 9,
    fontFamily: 'Inter_400Regular',
    color: withAlpha(COLORS.cream[50], 0.5),
  },
  tokenCard: {
    backgroundColor: COLORS.ink[700],
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.brandPrimary, 0.25),
    gap: 10,
  },
  tokenHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  tokenCardTitle: {
    fontSize: 13,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.cream[50],
  },
  tokenCardSub: {
    fontSize: 10,
    fontFamily: 'Inter_500Medium',
    color: withAlpha(COLORS.cream[50], 0.65),
    lineHeight: 14,
  },
  sealedBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.12),
    borderWidth: 1,
    borderColor: withAlpha(COLORS.brandPrimary, 0.3),
    alignSelf: 'flex-start',
  },
  sealedBadgeText: {
    fontSize: 9,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.brandPrimary,
    letterSpacing: 0.6,
  },
  hashBox: {
    backgroundColor: withAlpha(COLORS.black, 0.45),
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.cardLight, 0.08),
  },
  hashLabel: {
    fontSize: 8,
    fontFamily: 'Inter_700Bold',
    color: withAlpha(COLORS.cream[50], 0.5),
    letterSpacing: 0.5,
  },
  hashValueMono: {
    fontSize: 10,
    fontFamily: 'Inter_700Bold',
    color: COLORS.teal[400],
    marginTop: 1,
  },
  tokenStringMono: {
    fontSize: 9,
    fontFamily: 'Inter_500Medium',
    color: withAlpha(COLORS.cream[50], 0.65),
    marginTop: 1,
  },
  copyTokenBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.15),
    borderWidth: 1,
    borderColor: withAlpha(COLORS.brandPrimary, 0.35),
    borderRadius: 12,
    paddingVertical: 12,
    minHeight: 48,
  },
  copyTokenBtnCopied: {
    backgroundColor: COLORS.brandPrimary,
    borderColor: COLORS.brandPrimary,
  },
  copyTokenBtnText: {
    fontSize: 12,
    fontFamily: 'Inter_700Bold',
    color: COLORS.brandPrimary,
  },
  copyTokenBtnTextCopied: {
    fontSize: 12,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.ink[900],
  },
});
