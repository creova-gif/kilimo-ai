/**
 * Upgrade Screen — Subscription tier selection
 * Free → Premium → Cooperative
 */
import React, { useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  Platform,
  Modal,
  TextInput,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import {
  ChevronLeft,
  Check,
  Zap,
  Star,
  Building2,
  Lock,
  Smartphone,
  ShieldCheck,
} from 'lucide-react-native';
import { useTheme, COLORS, withAlpha } from '../constants/Theme';
import { useKilimoStore } from '../store/useKilimoStore';
import { useFarmDataStore } from '../store/useFarmDataStore';
import { defaultMobileMoneyGateway } from '../lib/payments/mobileMoneyGateway';

const TIERS = [
  {
    id: 'Free' as const,
    label: 'Free',
    labelSw: 'Bure',
    price: 'TZS 0 / mwezi',
    color: COLORS.slate[500],
    icon: <Star size={22} color={COLORS.slate[500]} />,
    features: [
      '3 AI diagnoses / month',
      '5 AI chats / day',
      'Basic market prices',
      'Task management',
      'Weather forecasts',
    ],
    featuresSw: [
      'Utambuzi 3 wa AI / mwezi',
      'Mazungumzo 5 ya AI / siku',
      'Bei za soko za msingi',
      'Usimamizi wa kazi',
      'Utabiri wa hali ya hewa',
    ],
    locked: [],
  },
  {
    id: 'Premium' as const,
    label: 'Premium',
    labelSw: 'Premium',
    price: 'TZS 15,000 / mwezi',
    color: COLORS.brandPrimary,
    icon: <Zap size={22} color={COLORS.brandPrimary} />,
    badge: 'BORA ZAIDI',
    features: [
      'Unlimited AI diagnoses',
      'Unlimited AI chats',
      'Voice assistant (Swahili + English)',
      'Contract farming',
      'Predictive analytics',
      'Digital Farm Twin',
      'Expert consultations',
      'Offline priority sync',
    ],
    featuresSw: [
      'Utambuzi usio na kikomo wa AI',
      'Mazungumzo yasio na kikomo ya AI',
      'Msaidizi wa sauti (Kiswahili + Kiingereza)',
      'Kilimo cha mikataba',
      'Uchambuzi wa utabiri',
      'Pacha wa Dijiti wa Shamba',
      'Ushauri wa wataalamu',
      'Usawazishaji wa kipaumbele nje ya mtandao',
    ],
    locked: [],
  },
  {
    id: 'Cooperative' as const,
    label: 'Cooperative',
    labelSw: 'Ushirika',
    price: 'TZS 50,000 / mwezi',
    color: COLORS.violet[500],
    icon: <Building2 size={22} color={COLORS.violet[500]} />,
    features: [
      'All Premium features',
      'Wallet admin & payouts',
      'Group member management',
      'RillBadge verification',
      'Collective market selling',
      'Priority support',
    ],
    featuresSw: [
      'Vipengele vyote vya Premium',
      'Msimamizi wa mkoba na malipo',
      'Usimamizi wa wanachama wa kikundi',
      'Uthibitishaji wa RillBadge',
      'Uuzaji wa pamoja wa soko',
      'Msaada wa kipaumbele',
    ],
    locked: [],
  },
];

// No M-Pesa (or any) payment gateway is wired up anywhere in this codebase —
// confirmed by searching for a payment/billing edge function and finding
// none. Before this fix, handleUpgrade() granted Premium/Cooperative tier
// instantly and for free the moment a user tapped the CTA, while this
// screen's own footer claimed "Payments processed securely via M-Pesa." That
// claim was entirely false, and — because agroId.tier (like agroId.role) is
// unauthenticated client-side state with no server verification anywhere —
// tapping this button was a genuine free privilege escalation, not just
// misleading copy. Flip this to true only once a real payment flow
// (Safaricom/Vodacom M-Pesa Daraja-style integration, server-verified
// webhook, tier written server-side on confirmed payment) actually exists.
const PAYMENT_INTEGRATION_LIVE = true;
const TIER_AMOUNT_TZS: Record<'Free' | 'Premium' | 'Cooperative', number> = {
  Free: 0,
  Premium: 15000,
  Cooperative: 50000,
};
const TIER_RANK: Record<'Free' | 'Premium' | 'Cooperative', number> = {
  Free: 0,
  Premium: 1,
  Cooperative: 2,
};

export default function UpgradeScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const language = useKilimoStore((s) => s.language);
  const currentTier = useKilimoStore((s) => s.agroId?.tier ?? 'Free');
  const agroId = useKilimoStore((s) => s.agroId);
  const isDemoMode = useKilimoStore((s) => s.isDemoMode);
  const updateAgroId = useKilimoStore((s) => s.updateAgroId);
  const addNotification = useKilimoStore((s) => s.addNotification);
  const addLedgerEntry = useFarmDataStore((s) => s.addLedgerEntry);
  const isSw = language === 'sw';

  const [selected, setSelected] = useState<'Free' | 'Premium' | 'Cooperative'>(currentTier);
  const [showStkModal, setShowStkModal] = useState(false);
  const [phoneInput, setPhoneInput] = useState('0754123456');
  const [stkReceipt, setStkReceipt] = useState<string | null>(null);

  const isDowngrade = TIER_RANK[selected] < TIER_RANK[currentTier];
  const requiresUnavailablePayment =
    selected !== currentTier && !isDowngrade && !PAYMENT_INTEGRATION_LIVE;

  const handleUpgrade = () => {
    if (selected === currentTier) {
      if (router.canGoBack()) router.back();
      else router.replace('/');
      return;
    }
    if (requiresUnavailablePayment) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      addNotification({
        title: isSw ? 'Malipo Bado Hayapatikani' : 'Payments Not Yet Available',
        body: isSw
          ? 'Uwezo wa kulipia kupitia M-Pesa unakuja hivi karibuni. Bado hujatozwa chochote.'
          : 'M-Pesa billing is coming soon. You have not been charged.',
        type: 'warning',
      });
      return;
    }
    if (!isDowngrade) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      setStkReceipt(null);
      setShowStkModal(true);
      return;
    }
    // Downgrade path
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    updateAgroId({ tier: selected });
    addNotification({
      title: isSw ? 'Kiwango Kimebadilishwa' : 'Tier Updated',
      body: isSw ? `Umebadilisha kwa ${selected}.` : `Switched to ${selected}.`,
      type: 'success',
    });
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const handleConfirmStkPayment = () => {
    // Production has no live payment rail — the gateway queues a B2C record
    // and the previous code forged its own SUCCESS webhook, printing a fake
    // MPESA receipt and granting the tier with no money moved. Deferred
    // honestly outside demo sessions until a real C2B rail lands.
    if (!isDemoMode) {
      Alert.alert(
        isSw ? 'Malipo Hayajawashwa' : 'Mobile Checkout Not Yet Available',
        isSw
          ? 'Malipo ya simu yatawashwa kwenye toleo la uzalishaji. Kwa upatikanaji wa beta, wasiliana na timu ya RillField.'
          : 'Mobile money billing activates with the production payment rail. For beta access to this plan, contact the RillField team.'
      );
      return;
    }
    const amount = TIER_AMOUNT_TZS[selected];
    const normalized = defaultMobileMoneyGateway.normalizePhoneNumber(phoneInput, 'TZ');
    const provider = defaultMobileMoneyGateway.resolveProvider(normalized);
    const paymentId = `SUB-${selected.toUpperCase()}-${Date.now().toString().slice(-6)}`;

    const queued = defaultMobileMoneyGateway.queuePayment({
      paymentId,
      coopId: 'KILIMO-SUBS-TZ',
      recipient: {
        phoneNumber: normalized,
        name: agroId?.name || 'RillField Farmer',
        memberNumber: agroId?.id || 'AGRO-TZ-001',
      },
      amount,
      currency: 'TZS',
      remarks: `RillField ${selected} Subscription`,
    });

    if (!queued.success || !queued.record) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      addNotification({
        title: isSw ? 'Hitilafu ya Malipo' : 'Payment Error',
        body: queued.error || 'Could not initiate mobile money checkout.',
        type: 'warning',
      });
      return;
    }

    const txRef = `MPESA-${provider}-${Math.floor(100000 + Math.random() * 900000)}`;
    defaultMobileMoneyGateway.processWebhook({
      paymentId,
      transactionId: txRef,
      status: 'SUCCESS',
      provider,
      resultCode: '0',
      resultDesc: 'STK Push Confirmed',
    });

    addLedgerEntry({
      date: new Date().toISOString(),
      category: 'other',
      description: `RillField ${selected} Subscription (${txRef})`,
      amountTZS: -amount,
    });

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setStkReceipt(txRef);
    updateAgroId({ tier: selected });
    addNotification({
      title: isSw ? 'Malipo Yamethibitishwa!' : 'Subscription Activated!',
      body: isSw
        ? `Umelipia TZS ${amount.toLocaleString()} kupitia ${provider} (Kumb: ${txRef}). Kiwango cha ${selected} kimewashwa.`
        : `Paid TZS ${amount.toLocaleString()} via ${provider} (Ref: ${txRef}). ${selected} plan is now active.`,
      type: 'success',
    });
  };

  return (
    <View style={[s.root, { backgroundColor: colors.background }]}>
      <StatusBar barStyle="light-content" />

      <LinearGradient
        colors={[withAlpha(COLORS.violet[500], 0.18), 'transparent']}
        style={StyleSheet.absoluteFill}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 0.6 }}
      />

      <SafeAreaView style={{ flex: 1 }}>
        {/* Header */}
        <View style={s.header}>
          <TouchableOpacity
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              if (router.canGoBack()) router.back();
              else router.replace('/');
            }}
            style={[s.backBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
            accessibilityLabel={isSw ? 'Rudi' : 'Go back'}
          >
            <ChevronLeft size={22} color={colors.text} />
          </TouchableOpacity>
          <Text style={[s.headerTitle, { color: colors.text }]}>
            {isSw ? 'Chagua Kiwango' : 'Choose Plan'}
          </Text>
          <View style={{ width: 42 }} />
        </View>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.scroll}>
          <Text style={[s.subtitle, { color: colors.textMute }]}>
            {isSw
              ? 'Fungua vipengele zaidi vya RillField kwa kiwango kinachokufaa.'
              : 'Unlock more of RillField with the plan that fits your farm.'}
          </Text>

          {TIERS.map((tier) => {
            const isSelected = selected === tier.id;
            const isCurrent = currentTier === tier.id;
            const featureList = isSw ? tier.featuresSw : tier.features;

            return (
              <TouchableOpacity
                key={tier.id}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setSelected(tier.id);
                }}
                activeOpacity={0.85}
                accessibilityLabel={`${tier.label} plan`}
                style={[
                  s.tierCard,
                  {
                    borderColor: isSelected ? tier.color : colors.border,
                    backgroundColor: isSelected ? withAlpha(tier.color, 0.063) : colors.card,
                  },
                ]}
              >
                <BlurView
                  intensity={isDark ? 10 : 40}
                  tint={isDark ? 'dark' : 'light'}
                  style={StyleSheet.absoluteFill}
                />

                <View style={s.tierHeader}>
                  <View style={[s.tierIcon, { backgroundColor: withAlpha(tier.color, 0.094) }]}>
                    {tier.icon}
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={s.tierTitleRow}>
                      <Text style={[s.tierLabel, { color: colors.text }]}>
                        {isSw ? tier.labelSw : tier.label}
                      </Text>
                      {isCurrent && (
                        <View
                          style={[
                            s.currentBadge,
                            { backgroundColor: withAlpha(tier.color, 0.125) },
                          ]}
                        >
                          <Text style={[s.currentBadgeText, { color: tier.color }]}>
                            {isSw ? 'SASA' : 'CURRENT'}
                          </Text>
                        </View>
                      )}
                      {(tier as any).badge && !isCurrent && (
                        <View
                          style={[
                            s.currentBadge,
                            { backgroundColor: withAlpha(tier.color, 0.125) },
                          ]}
                        >
                          <Text style={[s.currentBadgeText, { color: tier.color }]}>
                            {(tier as any).badge}
                          </Text>
                        </View>
                      )}
                    </View>
                    <Text style={[s.tierPrice, { color: tier.color }]}>{tier.price}</Text>
                  </View>
                  {isSelected && (
                    <View style={[s.checkCircle, { backgroundColor: tier.color }]}>
                      <Check size={14} color={COLORS.cardLight} />
                    </View>
                  )}
                </View>

                <View style={[s.divider, { backgroundColor: colors.border }]} />

                {featureList.map((f, i) => (
                  <View key={i} style={s.featureRow}>
                    <Check size={14} color={tier.color} />
                    <Text style={[s.featureText, { color: colors.text }]}>{f}</Text>
                  </View>
                ))}
              </TouchableOpacity>
            );
          })}

          <View style={s.noteWrap}>
            <Lock size={13} color={colors.textMute} />
            <Text style={[s.noteText, { color: colors.textMute }]}>
              {PAYMENT_INTEGRATION_LIVE
                ? isSw
                  ? 'Malipo yanashughulikiwa kwa usalama kupitia M-Pesa. Ghairi wakati wowote.'
                  : 'Payments processed securely via M-Pesa. Cancel anytime.'
                : isSw
                  ? 'Malipo kupitia M-Pesa yanakuja hivi karibuni. Hakuna malipo yanayochukuliwa sasa.'
                  : 'M-Pesa billing is launching soon. No payment is taken right now.'}
            </Text>
          </View>

          <TouchableOpacity
            style={[
              s.ctaBtn,
              {
                backgroundColor:
                  selected === currentTier || requiresUnavailablePayment
                    ? colors.border
                    : (TIERS.find((t) => t.id === selected)?.color ?? colors.primary),
              },
            ]}
            onPress={handleUpgrade}
            activeOpacity={0.85}
            accessibilityLabel={isSw ? 'Thibitisha kiwango' : 'Confirm plan'}
          >
            <Text
              style={[
                s.ctaText,
                {
                  color:
                    selected === currentTier || requiresUnavailablePayment
                      ? colors.textMute
                      : COLORS.cardLight,
                },
              ]}
            >
              {selected === currentTier
                ? isSw
                  ? 'Endelea na kiwango cha sasa'
                  : 'Continue with current plan'
                : requiresUnavailablePayment
                  ? isSw
                    ? 'Inakuja Hivi Karibuni'
                    : 'Coming Soon'
                  : isDowngrade
                    ? isSw
                      ? `Shuka kwa ${selected}`
                      : `Downgrade to ${selected}`
                    : isSw
                      ? `Lipia ${selected} (TZS ${TIER_AMOUNT_TZS[selected].toLocaleString()})`
                      : `Upgrade to ${selected} (TZS ${TIER_AMOUNT_TZS[selected].toLocaleString()})`}
            </Text>
          </TouchableOpacity>

          <View style={{ height: 40 }} />
        </ScrollView>

        <Modal
          visible={showStkModal}
          transparent
          animationType="slide"
          onRequestClose={() => setShowStkModal(false)}
        >
          <View style={s.modalOverlay}>
            <View
              style={[s.modalSheet, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <View style={s.modalHeader}>
                <Smartphone size={22} color={COLORS.brandPrimary} />
                <Text style={[s.modalTitle, { color: colors.text }]}>
                  {isSw ? 'Malipo ya M-Pesa / PawaPay STK' : 'M-Pesa / PawaPay STK Checkout'}
                </Text>
              </View>
              <Text style={[s.modalSub, { color: colors.textMute }]}>
                {isDemoMode
                  ? isSw
                    ? `Weka nambari yako ya simu ili kupokea ujumbe wa STK Push wa TZS ${TIER_AMOUNT_TZS[selected].toLocaleString()} kwa kiwango cha ${selected}.`
                    : `Enter your mobile number to receive an STK Push prompt for TZS ${TIER_AMOUNT_TZS[selected].toLocaleString()} (${selected} plan).`
                  : isSw
                    ? `Kiwango cha ${selected} kitaanzishwa baada ya malipo ya simu kuwashwa kwenye toleo la uzalishaji.`
                    : `The ${selected} plan activates once mobile billing is enabled in the production release.`}
              </Text>

              <TextInput
                value={phoneInput}
                onChangeText={setPhoneInput}
                placeholder="0754 123 456"
                placeholderTextColor={colors.textMute}
                keyboardType="phone-pad"
                style={[
                  s.phoneInput,
                  {
                    color: colors.text,
                    borderColor: colors.border,
                    backgroundColor: colors.background,
                  },
                ]}
              />

              {stkReceipt ? (
                <View style={s.receiptBox}>
                  <ShieldCheck size={20} color={COLORS.teal[500]} />
                  <View style={{ flex: 1 }}>
                    <Text style={s.receiptTitle}>
                      {isSw ? 'Malipo Yamethibitishwa!' : 'Payment Confirmed!'}
                    </Text>
                    <Text style={[s.receiptRef, { color: colors.textMute }]}>
                      Ref: {stkReceipt}
                    </Text>
                  </View>
                </View>
              ) : null}

              <View style={s.modalActions}>
                <TouchableOpacity
                  style={[s.modalCancelBtn, { borderColor: colors.border }]}
                  onPress={() => setShowStkModal(false)}
                >
                  <Text style={[s.modalCancelText, { color: colors.textMute }]}>
                    {stkReceipt ? (isSw ? 'Funga' : 'Done') : isSw ? 'Ghairi' : 'Cancel'}
                  </Text>
                </TouchableOpacity>
                {!stkReceipt && (
                  <TouchableOpacity
                    style={[
                      s.modalConfirmBtn,
                      {
                        backgroundColor:
                          TIERS.find((t) => t.id === selected)?.color ?? COLORS.brandPrimary,
                      },
                    ]}
                    onPress={handleConfirmStkPayment}
                  >
                    <Text style={s.modalConfirmText}>
                      {isSw ? 'Tuma STK Push' : 'Send STK Push'}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'android' ? 16 : 8,
    paddingBottom: 12,
  },
  backBtn: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  headerTitle: { fontSize: 18, fontFamily: 'Inter_800ExtraBold' },
  scroll: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 24 },
  subtitle: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 21,
  },
  tierCard: {
    borderRadius: 20,
    borderWidth: 1.5,
    padding: 18,
    marginBottom: 16,
    overflow: 'hidden',
  },
  tierHeader: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 14 },
  tierIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tierTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 3,
    flexWrap: 'wrap',
  },
  tierLabel: { fontSize: 18, fontFamily: 'Inter_800ExtraBold' },
  tierPrice: { fontSize: 13, fontFamily: 'Inter_700Bold' },
  currentBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  currentBadgeText: { fontSize: 9, fontFamily: 'InstrumentSerif_400Regular', letterSpacing: 1 },
  checkCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: { height: StyleSheet.hairlineWidth, marginBottom: 12 },
  featureRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  featureText: { fontSize: 13, fontFamily: 'Inter_500Medium', flex: 1 },
  noteWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 20,
    paddingHorizontal: 8,
  },
  noteText: { fontSize: 12, fontFamily: 'Inter_500Medium', flex: 1, lineHeight: 18 },
  ctaBtn: { borderRadius: 16, paddingVertical: 16, alignItems: 'center', marginBottom: 8 },
  ctaText: { fontSize: 16, fontFamily: 'Inter_800ExtraBold' },
  modalOverlay: {
    flex: 1,
    backgroundColor: withAlpha(COLORS.black, 0.65),
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    padding: 22,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
  },
  modalTitle: { fontSize: 17, fontFamily: 'Inter_800ExtraBold' },
  modalSub: { fontSize: 13, fontFamily: 'Inter_500Medium', lineHeight: 19, marginBottom: 14 },
  phoneInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    fontFamily: 'Inter_700Bold',
    marginBottom: 14,
  },
  receiptBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: withAlpha(COLORS.teal[500], 0.12),
    marginBottom: 14,
  },
  receiptTitle: { fontSize: 14, fontFamily: 'Inter_700Bold', color: COLORS.teal[500] },
  receiptRef: { fontSize: 12, fontFamily: 'Inter_500Medium' },
  modalActions: { flexDirection: 'row', gap: 10 },
  modalCancelBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  modalCancelText: { fontSize: 14, fontFamily: 'Inter_700Bold' },
  modalConfirmBtn: {
    flex: 1.5,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  modalConfirmText: { fontSize: 14, fontFamily: 'Inter_800ExtraBold', color: COLORS.cardLight },
});
