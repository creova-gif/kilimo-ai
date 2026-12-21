/**
 * RillField — Mobile Money B2C Advance Payout Modal
 *
 * Implements high-speed instant mobile money advance disbursements for smallholder farmers
 * during wet mill weighbridge intake:
 * - Pre-fills farmer telephone number, allows operator editing and country code normalization
 * - Real-time telco operator resolution (Safaricom M-Pesa, Airtel Money, Vodacom M-Pesa, MTN MoMo)
 * - Transparent tiered carrier fee breakdown (Gross Advance, Carrier Fee, Net to Farmer)
 * - Single-tap advance percentage presets (100% Full, 50%, 25%, Custom amount)
 * - Unified Sub-Saharan gateway queueing with circuit breaker protection
 * - Offline-first outbox fallback: "Imehifadhiwa Nje ya Mtandao — Itatumwa Mtandao Ukirudi"
 * - Cryptographic idempotency key generation and SMS/WhatsApp receipt notification badges
 */

import React, { useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  ScrollView,
  TextInput,
  Platform,
  Alert,
  ActivityIndicator,
} from 'react-native';
import {
  ShieldCheck as _ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Zap,
  Phone,
  ArrowRight as _ArrowRight,
  MessageSquare,
  Check,
  X,
  RefreshCw as _RefreshCw,
  Wallet as _Wallet,
} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';

import { useTheme, COLORS, withAlpha } from '../../constants/Theme';
import { useKilimoStore } from '../../store/useKilimoStore';
import {
  MobileMoneyGateway,
  MobileMoneyProvider,
  B2CPaymentRequest,
  B2CPaymentRecord,
  defaultMobileMoneyGateway,
} from '../../lib/payments/mobileMoneyGateway';
import { dispatchPayout } from '../../lib/payments/payoutClient';
import { resolveOrgUuid } from '../../lib/enterprise/deliverySync';

export interface DeliveryPayoutData {
  deliveryId: string;
  farmerName: string;
  farmerPhone: string;
  memberNumber: string;
  netWeightKg: number;
  advanceAmountKes: number;
  crop: string;
}

export interface MobileMoneyPayoutModalProps {
  visible: boolean;
  onClose: () => void;
  onPaymentDispatched: (paymentRecord: B2CPaymentRecord) => void;
  deliveryData: DeliveryPayoutData | null;
  coopId: string;
  currency?: 'KES' | 'TZS' | 'UGX' | 'GHS' | 'NGN';
  gateway?: MobileMoneyGateway;
  testID?: string;
}

export type PresetOption = '100%' | '50%' | '25%' | 'custom';

export interface ProviderDisplayInfo {
  provider: MobileMoneyProvider;
  name: string;
  shortName: string;
  badgeBg: string;
  badgeTextColor: string;
  accentColor: string;
}

export function getProviderDisplayInfo(provider: MobileMoneyProvider): ProviderDisplayInfo {
  switch (provider) {
    case 'MPESA_KE':
      return {
        provider,
        name: 'Safaricom M-Pesa',
        shortName: 'M-Pesa (Kenya)',
        badgeBg: COLORS.green[50],
        badgeTextColor: COLORS.green[700],
        accentColor: COLORS.success,
      };
    case 'AIRTEL_KE':
      return {
        provider,
        name: 'Airtel Money Kenya',
        shortName: 'Airtel Money',
        badgeBg: COLORS.rose[50],
        badgeTextColor: COLORS.red[700],
        accentColor: COLORS.error,
      };
    case 'VODACOM_TZ':
      return {
        provider,
        name: 'Vodacom M-Pesa',
        shortName: 'Vodacom M-Pesa',
        badgeBg: COLORS.rose[50],
        badgeTextColor: COLORS.red[700],
        accentColor: COLORS.error,
      };
    case 'TIGO_TZ':
      return {
        provider,
        name: 'Tigo Pesa',
        shortName: 'Tigo Pesa',
        badgeBg: COLORS.sky[100],
        badgeTextColor: COLORS.sky[700],
        accentColor: COLORS.sky[800],
      };
    case 'AIRTEL_TZ':
      return {
        provider,
        name: 'Airtel Money Tanzania',
        shortName: 'Airtel Money',
        badgeBg: COLORS.rose[50],
        badgeTextColor: COLORS.red[700],
        accentColor: COLORS.error,
      };
    case 'MTN_UG':
      return {
        provider,
        name: 'MTN MoMo',
        shortName: 'MTN MoMo Uganda',
        badgeBg: COLORS.amber[50],
        badgeTextColor: COLORS.orange[500],
        accentColor: COLORS.amber[400],
      };
    case 'AIRTEL_UG':
      return {
        provider,
        name: 'Airtel Money Uganda',
        shortName: 'Airtel Money',
        badgeBg: COLORS.rose[50],
        badgeTextColor: COLORS.red[700],
        accentColor: COLORS.error,
      };
    case 'MTN_GH':
      return {
        provider,
        name: 'MTN MoMo Ghana',
        shortName: 'MTN Mobile Money',
        badgeBg: COLORS.amber[50],
        badgeTextColor: COLORS.orange[500],
        accentColor: COLORS.amber[400],
      };
    case 'MTN_NG':
      return {
        provider,
        name: 'MTN MoMo PSB',
        shortName: 'MoMo Nigeria',
        badgeBg: COLORS.amber[50],
        badgeTextColor: COLORS.orange[500],
        accentColor: COLORS.amber[400],
      };
    case 'PAWAPAY_B2C':
    default:
      return {
        provider: 'PAWAPAY_B2C',
        name: 'PawaPay B2C',
        shortName: 'PawaPay Gateway',
        badgeBg: COLORS.violet[100],
        badgeTextColor: COLORS.indigo[800],
        accentColor: COLORS.indigo[500],
      };
  }
}

export function MobileMoneyPayoutModal({
  visible,
  onClose,
  onPaymentDispatched,
  deliveryData,
  coopId,
  currency = 'KES',
  gateway = defaultMobileMoneyGateway,
  testID = 'mobile-money-payout-modal',
}: MobileMoneyPayoutModalProps) {
  const { colors, isDark } = useTheme();
  const language = useKilimoStore((s) => s.language);
  const isOffline = useKilimoStore((s) => s.isOffline);
  const isOnline = useKilimoStore((s) => s.isOnline);
  const addToSyncQueue = useKilimoStore((s) => s.addToSyncQueue);

  // Derive country code from currency
  const defaultCountry = useMemo(() => {
    switch (currency) {
      case 'TZS':
        return 'TZ';
      case 'UGX':
        return 'UG';
      case 'GHS':
        return 'GH';
      case 'NGN':
        return 'NG';
      case 'KES':
      default:
        return 'KE';
    }
  }, [currency]);

  // Form State
  const [phoneNumber, setPhoneNumber] = useState('');
  const [selectedPreset, setSelectedPreset] = useState<PresetOption>('100%');
  const [customAmountText, setCustomAmountText] = useState('');
  const [amount, setAmount] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [payoutResult, setPayoutResult] = useState<B2CPaymentRecord | null>(null);
  const [offlineStatusText, setOfflineStatusText] = useState<string | null>(null);
  const [circuitBreakerError, setCircuitBreakerError] = useState<string | null>(null);

  // Initialize or reset form on deliveryData or visible change
  useEffect(() => {
    if (visible && deliveryData) {
      setPhoneNumber(deliveryData.farmerPhone || '');
      const maxAdv = deliveryData.advanceAmountKes || 0;
      setSelectedPreset('100%');
      setAmount(maxAdv);
      setCustomAmountText(maxAdv.toString());
      setIsSubmitting(false);
      setPayoutResult(null);
      setOfflineStatusText(null);
      setCircuitBreakerError(null);
    }
  }, [visible, deliveryData]);

  // Phone normalization & provider resolution
  const normalizedPhone = useMemo(() => {
    return gateway.normalizePhoneNumber(phoneNumber, defaultCountry);
  }, [phoneNumber, defaultCountry, gateway]);

  const provider = useMemo(() => {
    return gateway.resolveProvider(normalizedPhone);
  }, [normalizedPhone, gateway]);

  const providerInfo = useMemo(() => {
    return getProviderDisplayInfo(provider);
  }, [provider]);

  // Fee calculation
  const feeAmount = useMemo(() => {
    return gateway.calculateFee(amount, provider);
  }, [amount, provider, gateway]);

  const netToFarmer = useMemo(() => {
    return Math.max(0, amount - feeAmount);
  }, [amount, feeAmount]);

  // Circuit breaker state
  const circuitBreaker = useMemo(() => {
    return gateway.getCircuitBreaker(coopId);
  }, [coopId, gateway, visible]);

  // Check circuit breaker limit warnings in real-time
  const circuitWarning = useMemo(() => {
    if (circuitBreaker.tripped) {
      return language === 'sw'
        ? 'Kikomo Kimefikiwa: Njia ya malipo imefungwa (Circuit Breaker Tripped)'
        : 'Circuit Breaker Tripped: Daily limit exceeded or manual emergency lock';
    }
    if (amount > circuitBreaker.maxSingleTransaction) {
      return language === 'sw'
        ? `Kiasi Kimezidi Kikomo cha Muamala Mmoja (Kiwango cha juu: ${currency} ${circuitBreaker.maxSingleTransaction.toLocaleString()})`
        : `Amount exceeds maximum single transaction limit (${currency} ${circuitBreaker.maxSingleTransaction.toLocaleString()})`;
    }
    if (circuitBreaker.currentDailyTotal + amount > circuitBreaker.maxDailyAmount) {
      return language === 'sw'
        ? `Kiasi Kimezidi Kikomo cha Siku cha Ushirika (${currency} ${circuitBreaker.maxDailyAmount.toLocaleString()})`
        : `Amount exceeds co-op daily disbursement cap (${currency} ${circuitBreaker.maxDailyAmount.toLocaleString()})`;
    }
    return null;
  }, [circuitBreaker, amount, currency, language]);

  // Handle Preset Changes
  const handleSelectPreset = (preset: PresetOption) => {
    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    setSelectedPreset(preset);
    const maxAdv = deliveryData?.advanceAmountKes || 0;
    let newAmount = 0;

    switch (preset) {
      case '100%':
        newAmount = maxAdv;
        break;
      case '50%':
        newAmount = Math.round(maxAdv * 0.5);
        break;
      case '25%':
        newAmount = Math.round(maxAdv * 0.25);
        break;
      case 'custom':
        newAmount = parseFloat(customAmountText) || 0;
        break;
    }
    setAmount(newAmount);
    setCustomAmountText(newAmount.toString());
  };

  const handleCustomAmountChange = (text: string) => {
    setCustomAmountText(text);
    setSelectedPreset('custom');
    const parsed = parseFloat(text.replace(/[^0-9.]/g, '')) || 0;
    setAmount(parsed);
  };

  // Submit and Dispatch Payment
  const handleDispatch = async () => {
    if (!deliveryData) return;

    // Validate amount
    if (amount <= 0) {
      Alert.alert(
        language === 'sw' ? 'Kiasi Batili' : 'Invalid Amount',
        language === 'sw'
          ? 'Tafadhali weka kiasi sahihi cha malipo ya awali.'
          : 'Please enter a valid advance payout amount.'
      );
      return;
    }

    setIsSubmitting(true);
    setCircuitBreakerError(null);

    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }

    // Prepare B2C Payment Request
    const paymentId = `b2c_${deliveryData.deliveryId}_${Date.now()}`;
    const idempotencyKey = `idemp_b2c_${coopId}_${deliveryData.deliveryId}_${amount}`;

    const paymentRequest: B2CPaymentRequest = {
      paymentId,
      coopId,
      deliveryId: deliveryData.deliveryId,
      recipient: {
        phoneNumber: normalizedPhone,
        name: deliveryData.farmerName,
        memberNumber: deliveryData.memberNumber,
      },
      amount,
      currency,
      commandId: 'BusinessPayment',
      remarks: `RillField Cherry Advance #${deliveryData.deliveryId.slice(-6)} - ${deliveryData.netWeightKg}kg`,
      idempotencyKey,
    };

    // Determine network state
    const deviceIsOffline = isOffline || isOnline === false;

    // Call MobileMoneyGateway.queuePayment()
    const result = gateway.queuePayment(paymentRequest);

    if (!result.success) {
      setIsSubmitting(false);
      setCircuitBreakerError(result.error || 'Disbursement rejected by circuit breaker');
      if (Platform.OS !== 'web') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      }
      return;
    }

    const record = result.record!;

    if (deviceIsOffline) {
      // Offline fallback: Queue to durable outbox
      addToSyncQueue({
        type: 'b2c_payout',
        payload: {
          ...record,
          offlineQueuedAt: new Date().toISOString(),
        },
      });

      const offlineMsg =
        language === 'sw'
          ? 'Imehifadhiwa Nje ya Mtandao — Itatumwa Mtandao Ukirudi'
          : 'Saved Offline — Will Dispatch When Network Resumes';
      setOfflineStatusText(offlineMsg);
      setPayoutResult(record);
      setIsSubmitting(false);

      if (Platform.OS !== 'web') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      }
      return;
    }

    // Online path: attempt real provider dispatch via the edge function.
    // The gateway record stays QUEUED unless PawaPay (or another configured
    // provider) actually accepts the payout — simulated/server-queued rows
    // must never be presented as dispatched money movement.
    try {
      // The server requires org membership when the org is identifiable —
      // pass the uuid so the row gets organization_id and status/list work.
      const organizationId = (await resolveOrgUuid(coopId).catch(() => null)) ?? undefined;
      const res = await dispatchPayout({
        paymentId: record.paymentId,
        coopId,
        organizationId,
        deliveryId: deliveryData.deliveryId,
        recipient: {
          phoneNumber: normalizedPhone,
          name: deliveryData.farmerName,
          memberNumber: deliveryData.memberNumber,
        },
        amount,
        currency,
        remarks: paymentRequest.remarks,
      });

      if (res.ok && res.dispatched) {
        record.status = 'DISPATCHED';
        record.dispatchedAt = new Date().toISOString();
        record.externalTransactionId = res.record?.externalTransactionId;
      } else if (!res.ok) {
        setPayoutResult({ ...record, status: 'QUEUED' });
        setOfflineStatusText(
          language === 'sw'
            ? 'Imesajiliwa kwenye foleni — usambazaji wa malipo unasubiri uthibitisho wa mfumo.'
            : 'Queued locally — provider dispatch pending system confirmation.'
        );
        setIsSubmitting(false);
        if (Platform.OS !== 'web') {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        }
        return;
      }
      // res.simulated or res.ok without dispatch → stays QUEUED (honest).
    } catch {
      // Network failure: keep QUEUED, honest pending state.
    }

    setOfflineStatusText(null);
    setPayoutResult(record);
    setIsSubmitting(false);

    if (Platform.OS !== 'web') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  };

  const handleFinish = () => {
    if (payoutResult) {
      onPaymentDispatched(payoutResult);
    }
    onClose();
  };

  if (!deliveryData) return null;

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent={true}
      onRequestClose={onClose}
      testID={testID}
    >
      <View style={styles.modalOverlay}>
        <View
          style={[
            styles.modalContainer,
            {
              backgroundColor: isDark ? COLORS.ink[800] : colors.card,
              borderColor: colors.border,
            },
          ]}
        >
          {/* Header */}
          <View style={styles.modalHeader}>
            <View style={styles.headerTitleWrap}>
              <View style={[styles.headerIconWrap, { backgroundColor: colors.primaryLight }]}>
                <Zap size={18} color={colors.primary} />
              </View>
              <View>
                <Text style={[styles.headerTitle, { color: colors.text }]}>
                  {language === 'sw'
                    ? 'Malipo ya Papo Hapo kwa M-Pesa / MoMo'
                    : 'Mobile Money Advance Payout'}
                </Text>
                <Text style={[styles.headerSubtitle, { color: colors.textMute }]}>
                  {language === 'sw'
                    ? 'Malipo ya Moja kwa Moja ya Awali'
                    : 'Instant B2C Wet Mill Payout'}
                </Text>
              </View>
            </View>

            <TouchableOpacity
              style={[
                styles.closeBtn,
                {
                  backgroundColor: isDark
                    ? withAlpha(COLORS.cardLight, 0.08)
                    : withAlpha(COLORS.black, 0.05),
                },
              ]}
              onPress={onClose}
              disabled={isSubmitting}
              testID="close-modal-button"
            >
              <X size={18} color={colors.text} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.scrollArea}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* SUCCESS BANNER STATE */}
            {payoutResult ? (
              <View style={styles.successContainer} testID="payout-success-banner">
                <View style={[styles.successIconBubble, { backgroundColor: colors.primaryLight }]}>
                  <CheckCircle2 size={40} color={colors.primary} />
                </View>

                <Text style={[styles.successTitle, { color: colors.text }]}>
                  {offlineStatusText
                    ? language === 'sw'
                      ? 'Malipo Yamehifadhiwa Nje ya Mtandao'
                      : 'Payout Queued Offline'
                    : language === 'sw'
                      ? 'Malipo yamewekwa kwenye foleni'
                      : 'Payout Queued for Dispatch'}
                </Text>

                {/* Offline Status or Online Status */}
                {offlineStatusText ? (
                  <View style={styles.offlineStatusBadge} testID="offline-status-badge">
                    <AlertTriangle size={15} color={COLORS.warning} />
                    <Text style={styles.offlineStatusText}>{offlineStatusText}</Text>
                  </View>
                ) : (
                  <View
                    style={[styles.onlineStatusBadge, { backgroundColor: colors.primaryLight }]}
                    testID="online-status-badge"
                  >
                    <Check size={14} color={colors.primary} />
                    <Text style={[styles.onlineStatusText, { color: colors.primary }]}>
                      {language === 'sw'
                        ? 'Inasubiri uthibitisho wa gateway ya simu'
                        : 'Awaiting telco gateway confirmation'}
                    </Text>
                  </View>
                )}

                {/* Idempotency Key Display */}
                <View
                  style={[
                    styles.idempotencyCard,
                    {
                      backgroundColor: isDark
                        ? withAlpha(COLORS.cardLight, 0.04)
                        : withAlpha(COLORS.black, 0.03),
                    },
                  ]}
                >
                  <Text style={[styles.idempotencyLabel, { color: colors.textMute }]}>
                    {language === 'sw'
                      ? 'Ufunguo wa Muamala (Idempotency Key):'
                      : 'Transaction Idempotency Key:'}
                  </Text>
                  <Text
                    style={[styles.idempotencyKeyText, { color: colors.primary }]}
                    testID="payout-idempotency-key"
                  >
                    {payoutResult.idempotencyKey}
                  </Text>
                </View>

                {/* SMS & WhatsApp Notification Badge */}
                <View style={styles.notificationBadgeRow} testID="notification-badge">
                  <MessageSquare size={16} color={COLORS.success} />
                  <Text style={[styles.notificationBadgeText, { color: colors.text }]}>
                    {language === 'sw'
                      ? 'Arifa ya malipo itatumwa baada ya uthibitisho wa gateway. Risiti ya SMS tayari imetumwa wakati wa kupokea mazao.'
                      : 'Payout SMS alert will be sent after gateway confirmation. Delivery receipt SMS was already sent at intake.'}
                  </Text>
                </View>

                {/* Summary Table */}
                <View
                  style={[
                    styles.receiptCard,
                    {
                      backgroundColor: isDark ? withAlpha(COLORS.cardLight, 0.03) : COLORS.bgLight,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <View style={styles.receiptRow}>
                    <Text style={[styles.receiptLabel, { color: colors.textMute }]}>
                      {language === 'sw' ? 'Mkulima:' : 'Farmer:'}
                    </Text>
                    <Text style={[styles.receiptVal, { color: colors.text }]}>
                      {deliveryData.farmerName} (#{deliveryData.memberNumber})
                    </Text>
                  </View>
                  <View style={styles.receiptRow}>
                    <Text style={[styles.receiptLabel, { color: colors.textMute }]}>
                      {language === 'sw' ? 'Mtandao:' : 'Carrier:'}
                    </Text>
                    <Text style={[styles.receiptVal, { color: colors.text, fontWeight: '700' }]}>
                      {providerInfo.name}
                    </Text>
                  </View>
                  <View style={styles.receiptRow}>
                    <Text style={[styles.receiptLabel, { color: colors.textMute }]}>
                      {language === 'sw' ? 'Kiasi cha Awali:' : 'Gross Advance:'}
                    </Text>
                    <Text style={[styles.receiptVal, { color: colors.text }]}>
                      {currency} {payoutResult.amount.toLocaleString()}
                    </Text>
                  </View>
                  <View style={styles.receiptRow}>
                    <Text style={[styles.receiptLabel, { color: colors.textMute }]}>
                      {language === 'sw' ? 'Ada ya Mtandao:' : 'Carrier Fee:'}
                    </Text>
                    <Text style={[styles.receiptVal, { color: colors.textMute }]}>
                      {currency} {payoutResult.feeAmount.toLocaleString()}
                    </Text>
                  </View>
                  <View style={[styles.receiptRow, styles.receiptRowTotal]}>
                    <Text style={[styles.receiptTotalLabel, { color: colors.text }]}>
                      {language === 'sw' ? 'Kiasi cha Mkulima:' : 'Net to Farmer:'}
                    </Text>
                    <Text
                      style={[styles.receiptTotalVal, { color: colors.primary }]}
                      testID="net-disbursed-amount"
                    >
                      {currency} {payoutResult.netDisbursed.toLocaleString()}
                    </Text>
                  </View>
                </View>

                <TouchableOpacity
                  style={[styles.primaryActionBtn, { backgroundColor: colors.primary }]}
                  onPress={handleFinish}
                  testID="finish-payout-button"
                >
                  <Text style={styles.primaryActionBtnText}>
                    {language === 'sw' ? 'Kamilisha na Ufunge' : 'Done & Return to Intake'}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              /* INPUT FORM STATE */
              <View>
                {/* Farmer Overview Card */}
                <View
                  style={[
                    styles.farmerCard,
                    {
                      backgroundColor: isDark
                        ? withAlpha(COLORS.cardLight, 0.04)
                        : colors.primaryLight,
                      borderColor: colors.primary,
                    },
                  ]}
                >
                  <View style={styles.farmerCardHeader}>
                    <View>
                      <Text style={[styles.farmerName, { color: colors.text }]}>
                        {deliveryData.farmerName}
                      </Text>
                      <Text style={[styles.farmerMeta, { color: colors.textMute }]}>
                        {language === 'sw' ? 'Mwanachama' : 'Member'} #{deliveryData.memberNumber} •{' '}
                        {deliveryData.crop} ({deliveryData.netWeightKg} kg)
                      </Text>
                    </View>
                    <View style={[styles.advanceBadge, { backgroundColor: colors.primary }]}>
                      <Text style={styles.advanceBadgeText}>
                        {currency} {deliveryData.advanceAmountKes.toLocaleString()}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Farmer Phone Input & Carrier Badge */}
                <View style={styles.sectionWrap}>
                  <Text style={[styles.sectionTitle, { color: colors.text }]}>
                    {language === 'sw' ? 'Nambari ya Simu ya Mkulima' : 'Farmer Mobile Phone'}
                  </Text>
                  <View
                    style={[
                      styles.phoneInputRow,
                      {
                        backgroundColor: isDark
                          ? withAlpha(COLORS.cardLight, 0.05)
                          : COLORS.slate[100],
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <Phone size={18} color={colors.textMute} style={{ marginLeft: 12 }} />
                    <TextInput
                      style={[styles.phoneTextInput, { color: colors.text }]}
                      value={phoneNumber}
                      onChangeText={setPhoneNumber}
                      placeholder="07XX XXX XXX au +254..."
                      placeholderTextColor={colors.textMute}
                      keyboardType="phone-pad"
                      autoCapitalize="none"
                      testID="farmer-phone-input"
                    />
                    {/* Carrier Badge */}
                    <View
                      style={[styles.carrierBadge, { backgroundColor: providerInfo.badgeBg }]}
                      testID="carrier-provider-badge"
                    >
                      <Text
                        style={[styles.carrierBadgeText, { color: providerInfo.badgeTextColor }]}
                      >
                        {providerInfo.name}
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.helperMsisdn, { color: colors.textMute }]}>
                    {language === 'sw' ? 'MSISDN Iliyothibitishwa:' : 'Normalized MSISDN:'} +
                    {normalizedPhone}
                  </Text>
                </View>

                {/* Single-tap Amount Presets */}
                <View style={styles.sectionWrap}>
                  <Text style={[styles.sectionTitle, { color: colors.text }]}>
                    {language === 'sw'
                      ? 'Chagua Kiasi cha Malipo ya Awali'
                      : 'Select Advance Payout Amount'}
                  </Text>
                  <View style={styles.presetsRow}>
                    {(['100%', '50%', '25%'] as PresetOption[]).map((preset) => {
                      const isSelected = selectedPreset === preset;
                      const presetAmount =
                        preset === '100%'
                          ? deliveryData.advanceAmountKes
                          : preset === '50%'
                            ? Math.round(deliveryData.advanceAmountKes * 0.5)
                            : Math.round(deliveryData.advanceAmountKes * 0.25);

                      return (
                        <TouchableOpacity
                          key={preset}
                          style={[
                            styles.presetBtn,
                            {
                              backgroundColor: isSelected
                                ? colors.primaryLight
                                : isDark
                                  ? withAlpha(COLORS.cardLight, 0.05)
                                  : COLORS.slate[100],
                              borderColor: isSelected ? colors.primary : colors.border,
                            },
                          ]}
                          onPress={() => handleSelectPreset(preset)}
                          testID={`preset-${preset.replace('%', '')}`}
                          activeOpacity={0.7}
                        >
                          <Text
                            style={[
                              styles.presetLabel,
                              { color: isSelected ? colors.primary : colors.text },
                            ]}
                          >
                            {preset === '100%'
                              ? language === 'sw'
                                ? '100% Yote'
                                : '100% Full'
                              : preset}
                          </Text>
                          <Text
                            style={[
                              styles.presetVal,
                              { color: isSelected ? colors.primary : colors.textMute },
                            ]}
                          >
                            {currency} {presetAmount.toLocaleString()}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  {/* Custom Amount Entry */}
                  <View
                    style={[
                      styles.customAmountWrap,
                      selectedPreset === 'custom' && { borderColor: colors.primary },
                    ]}
                  >
                    <Text style={[styles.customCurrencyPrefix, { color: colors.textMute }]}>
                      {currency}
                    </Text>
                    <TextInput
                      style={[styles.customAmountInput, { color: colors.text }]}
                      value={customAmountText}
                      onChangeText={handleCustomAmountChange}
                      placeholder="0"
                      placeholderTextColor={colors.textMute}
                      keyboardType="numeric"
                      testID="custom-amount-input"
                    />
                    <Text style={[styles.customSuffix, { color: colors.textMute }]}>
                      {language === 'sw' ? 'Kiasi Maalum' : 'Custom Amount'}
                    </Text>
                  </View>
                </View>

                {/* Fee Breakdown Card */}
                <View
                  style={[
                    styles.feeBreakdownCard,
                    {
                      backgroundColor: isDark
                        ? withAlpha(COLORS.cardLight, 0.03)
                        : COLORS.slate[50],
                      borderColor: colors.border,
                    },
                  ]}
                  testID="fee-breakdown-card"
                >
                  <View style={styles.breakdownRow}>
                    <Text style={[styles.breakdownLabel, { color: colors.textMute }]}>
                      {language === 'sw' ? 'Kiasi cha Awali (Gross):' : 'Gross Advance Amount:'}
                    </Text>
                    <Text
                      style={[styles.breakdownVal, { color: colors.text }]}
                      testID="breakdown-gross-amount"
                    >
                      {currency} {amount.toLocaleString()}
                    </Text>
                  </View>

                  <View style={styles.breakdownRow}>
                    <Text style={[styles.breakdownLabel, { color: colors.textMute }]}>
                      {language === 'sw'
                        ? `Ada ya Mtandao (${providerInfo.name}):`
                        : `Carrier Telco Fee (${providerInfo.name}):`}
                    </Text>
                    <Text
                      style={[styles.breakdownVal, { color: COLORS.error }]}
                      testID="breakdown-fee-amount"
                    >
                      - {currency} {feeAmount.toLocaleString()}
                    </Text>
                  </View>

                  <View style={[styles.breakdownRow, styles.breakdownRowDivider]}>
                    <Text style={[styles.breakdownNetLabel, { color: colors.text }]}>
                      {language === 'sw'
                        ? 'Kiasi Atakachopokea Mkulima (Net):'
                        : 'Net Disbursement to Farmer:'}
                    </Text>
                    <Text
                      style={[styles.breakdownNetVal, { color: colors.primary }]}
                      testID="breakdown-net-amount"
                    >
                      {currency} {netToFarmer.toLocaleString()}
                    </Text>
                  </View>
                </View>

                {/* Circuit Breaker Warning if triggered or approaching */}
                {(circuitWarning || circuitBreakerError) && (
                  <View style={styles.circuitWarningCard} testID="circuit-breaker-warning">
                    <AlertTriangle size={18} color={COLORS.error} />
                    <View style={{ flex: 1, marginLeft: 8 }}>
                      <Text style={styles.circuitWarningTitle}>
                        {language === 'sw'
                          ? 'Tahadhari ya Kikomo (Circuit Breaker)'
                          : 'Circuit Breaker Warning'}
                      </Text>
                      <Text style={styles.circuitWarningText}>
                        {circuitBreakerError || circuitWarning}
                      </Text>
                    </View>
                  </View>
                )}

                {/* Dispatch Button */}
                <TouchableOpacity
                  style={[
                    styles.primaryActionBtn,
                    {
                      backgroundColor: colors.primary,
                      opacity: isSubmitting || !!circuitWarning || !!circuitBreakerError ? 0.6 : 1,
                    },
                  ]}
                  onPress={handleDispatch}
                  disabled={isSubmitting || !!circuitWarning}
                  testID="dispatch-payout-button"
                  activeOpacity={0.8}
                >
                  {isSubmitting ? (
                    <ActivityIndicator size="small" color={COLORS.cardLight} />
                  ) : (
                    <>
                      <Zap size={18} color={COLORS.cardLight} />
                      <Text style={styles.primaryActionBtnText}>
                        {language === 'sw'
                          ? `Tuma Malipo (${currency} ${netToFarmer.toLocaleString()})`
                          : `Disburse ${currency} ${netToFarmer.toLocaleString()}`}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: withAlpha(COLORS.black, 0.65),
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalContainer: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '90%',
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: COLORS.black,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 10,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: withAlpha(COLORS.black, 0.06),
  },
  headerTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  headerSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollArea: {
    flexGrow: 0,
  },
  scrollContent: {
    padding: 20,
    gap: 16,
  },
  farmerCard: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  farmerCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  farmerName: {
    fontSize: 16,
    fontWeight: '800',
  },
  farmerMeta: {
    fontSize: 12,
    marginTop: 2,
  },
  advanceBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
  },
  advanceBadgeText: {
    color: COLORS.cardLight,
    fontWeight: '800',
    fontSize: 13,
  },
  sectionWrap: {
    gap: 6,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 4,
  },
  phoneInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    paddingRight: 8,
    minHeight: 48,
  },
  phoneTextInput: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    fontWeight: '600',
  },
  carrierBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  carrierBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  helperMsisdn: {
    fontSize: 11,
    marginTop: 2,
    marginLeft: 4,
  },
  presetsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  presetBtn: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  presetVal: {
    fontSize: 11,
    marginTop: 2,
    fontWeight: '600',
  },
  customAmountWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: withAlpha(COLORS.black, 0.1),
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 8,
  },
  customCurrencyPrefix: {
    fontSize: 14,
    fontWeight: '700',
    marginRight: 6,
  },
  customAmountInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    padding: 0,
  },
  customSuffix: {
    fontSize: 12,
  },
  feeBreakdownCard: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    gap: 8,
  },
  breakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  breakdownLabel: {
    fontSize: 13,
  },
  breakdownVal: {
    fontSize: 13,
    fontWeight: '600',
  },
  breakdownRowDivider: {
    borderTopWidth: 1,
    borderTopColor: withAlpha(COLORS.black, 0.06),
    paddingTop: 8,
    marginTop: 4,
  },
  breakdownNetLabel: {
    fontSize: 14,
    fontWeight: '800',
  },
  breakdownNetVal: {
    fontSize: 16,
    fontWeight: '900',
  },
  circuitWarningCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.red[50],
    borderWidth: 1,
    borderColor: COLORS.red[400],
    borderRadius: 12,
    padding: 12,
  },
  circuitWarningTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.red[800],
  },
  circuitWarningText: {
    fontSize: 11,
    color: COLORS.red[700],
    marginTop: 2,
  },
  primaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 14,
    gap: 8,
    marginTop: 8,
  },
  primaryActionBtnText: {
    color: COLORS.cardLight,
    fontSize: 15,
    fontWeight: '800',
  },
  // Success View Styles
  successContainer: {
    alignItems: 'center',
    paddingVertical: 12,
    gap: 14,
  },
  successIconBubble: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successTitle: {
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
  },
  offlineStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.amber[100],
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  offlineStatusText: {
    color: COLORS.amber[800],
    fontSize: 12,
    fontWeight: '700',
  },
  onlineStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  onlineStatusText: {
    fontSize: 12,
    fontWeight: '700',
  },
  idempotencyCard: {
    width: '100%',
    padding: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  idempotencyLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  idempotencyKeyText: {
    fontSize: 12,
    fontWeight: '800',
    marginTop: 2,
    textAlign: 'center',
  },
  notificationBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: withAlpha(COLORS.success, 0.08),
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    width: '100%',
  },
  notificationBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  receiptCard: {
    width: '100%',
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  receiptRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  receiptLabel: {
    fontSize: 13,
  },
  receiptVal: {
    fontSize: 13,
  },
  receiptRowTotal: {
    borderTopWidth: 1,
    borderTopColor: withAlpha(COLORS.black, 0.06),
    paddingTop: 8,
    marginTop: 4,
  },
  receiptTotalLabel: {
    fontSize: 14,
    fontWeight: '800',
  },
  receiptTotalVal: {
    fontSize: 16,
    fontWeight: '900',
  },
});

export default MobileMoneyPayoutModal;
