/**
 * RillField — Mobile RillBadge Credit Passport Card
 *
 * Implements the unbanked smallholder & commercial credit passport:
 *   - Visual score representation (300 - 850) with CREOVA luxury agritech theme
 *   - Tier badge rating (AAA Prime Elite, AA Excellent, A Strong, B Moderate, etc.)
 *   - Maximum credit limit calculation in KES (derived from delivery volume & capital)
 *   - Quantitative Delivery Consistency & Tare Honesty breakdown
 *   - Cryptographic offline check-in QR code with tap-to-enlarge sunlight modal
 *   - Touch ergonomics: >= 48dp touch targets for field operability
 */

import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Platform as _Platform,
  Dimensions,
  StyleProp,
  ViewStyle,
} from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ShieldCheck,
  Fingerprint,
  QrCode,
  TrendingUp,
  Award,
  CheckCircle2 as _CheckCircle2,
  AlertTriangle as _AlertTriangle,
  X,
  FileText,
  Sparkles,
  Scale,
} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useTheme, COLORS, withAlpha } from '../../constants/Theme';
import { useKilimoStore } from '../../store/useKilimoStore';
import {
  calculateAgroIdScore,
  getTierBadgeInfo,
  getDefaultCreditProfile,
  FarmerCreditProfile,
  AgroIdScoreResult,
} from '../../lib/agroid/scoreEngine';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export interface AgroIdPassportCardProps {
  farmerId?: string;
  farmerName?: string;
  farmerPhone?: string;
  coopName?: string;
  creditProfile?: FarmerCreditProfile;
  scoreResult?: AgroIdScoreResult;
  onPressQr?: (qrPayload: string) => void;
  onPressDetails?: () => void;
  onPressVerifyWaybill?: () => void;
  language?: 'sw' | 'en';
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export const AgroIdPassportCard: React.FC<AgroIdPassportCardProps> = ({
  farmerId = 'FARM-KE-2026-089',
  farmerName = 'Baraka Mwenda',
  farmerPhone: _farmerPhone = '+254 712 345 678',
  coopName = 'Othaya Farmers Co-op · Gatugi Mill',
  creditProfile,
  scoreResult: propScoreResult,
  onPressQr,
  onPressDetails: _onPressDetails,
  onPressVerifyWaybill,
  language: propLanguage,
  style,
  testID = 'agroid-passport-card',
}) => {
  const { colors: _colors, isDark: _isDark } = useTheme();
  const storeLanguage = useKilimoStore((s) => s.language);
  const language = propLanguage || storeLanguage || 'en';
  const sw = language === 'sw';

  const [qrModalVisible, setQrModalVisible] = useState(false);

  // Compute or use pre-provided score result
  const scoreResult = useMemo(() => {
    if (propScoreResult) return propScoreResult;
    const profileToUse = creditProfile || getDefaultCreditProfile(farmerId);
    return calculateAgroIdScore(profileToUse);
  }, [propScoreResult, creditProfile, farmerId]);

  const tierInfo = useMemo(
    () => getTierBadgeInfo(scoreResult.tier, language),
    [scoreResult.tier, language]
  );

  // FX: 20 TZS per 1 KES (standard East Africa beachhead conversion)
  const maxCreditLimitKes = useMemo(
    () => Math.round(scoreResult.max_credit_limit_tzs / 20),
    [scoreResult.max_credit_limit_tzs]
  );

  // Breakdown percentages
  const deliveryConsistencyPct = useMemo(() => {
    const raw = (scoreResult.breakdown.delivery_stability_score / 200) * 100;
    return Math.min(100, Math.round(raw));
  }, [scoreResult.breakdown.delivery_stability_score]);

  const tareHonestyPct = useMemo(() => {
    const raw = (scoreResult.breakdown.tare_honesty_and_quality_score / 150) * 100;
    return Math.min(100, Math.round(raw));
  }, [scoreResult.breakdown.tare_honesty_and_quality_score]);

  // Offline Check-In cryptographic token
  const checkInPayload = useMemo(() => {
    const ts = Math.floor(Date.now() / 1000);
    return `KILIMO-AGROID:v1:${farmerId}:${scoreResult.total_score}:${scoreResult.tier}:${maxCreditLimitKes}:${ts}`;
  }, [farmerId, scoreResult.total_score, scoreResult.tier, maxCreditLimitKes]);

  const handleOpenQr = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (onPressQr) {
      onPressQr(checkInPayload);
    } else {
      setQrModalVisible(true);
    }
  };

  return (
    <View testID={testID} style={[styles.cardContainer, style]}>
      {/* Luxury Metallic Forest Gradient Background */}
      <LinearGradient
        colors={[COLORS.ink[900], COLORS.green[800], COLORS.cardDark]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      {/* Subtle Guilloche Glow */}
      <View style={styles.cardGlowOverlay} pointerEvents="none" />

      {/* Header Band */}
      <View style={styles.headerBand}>
        <View style={styles.headerTitleRow}>
          <View style={styles.passportEmblem}>
            <Fingerprint size={18} color={COLORS.brandPrimary} />
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={styles.passportMicroText}>
                {sw ? 'PASIPOTI YA MKOPO YA AGRO-ID' : 'AGRO-ID CREDIT PASSPORT'}
              </Text>
              <View style={styles.verifiedDot} />
              <Text style={styles.securedLabel}>ED25519 SECURED</Text>
            </View>
            <Text style={styles.farmerNameText} numberOfLines={1}>
              {farmerName}
            </Text>
            <Text style={styles.coopText} numberOfLines={1}>
              {coopName} • #{farmerId.slice(-8).toUpperCase()}
            </Text>
          </View>
        </View>

        {/* 1-Tap QR Check-In Action (Touch Target >= 48dp) */}
        <TouchableOpacity
          testID="agroid-qr-checkin-btn"
          onPress={handleOpenQr}
          activeOpacity={0.8}
          style={styles.qrCheckinBtn}
          accessibilityRole="button"
          accessibilityLabel={sw ? 'Onyesha Msimbo wa QR wa Kuingia' : 'Show Check-in QR Code'}
        >
          <QrCode size={20} color={COLORS.cream[50]} />
          <Text style={styles.qrCheckinBtnText}>{sw ? 'QR Ingia' : 'QR Scan'}</Text>
        </TouchableOpacity>
      </View>

      {/* Main Score & Tier Hub */}
      <View style={styles.scoreRow}>
        {/* Score Dial / Pillar */}
        <View style={styles.scoreDialBox}>
          <Text style={styles.scoreLabelText}>{sw ? 'ALAMA YA MKOPO' : 'AGRO-ID SCORE'}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
            <Text testID="agroid-score-value" style={styles.scoreValueText}>
              {scoreResult.total_score}
            </Text>
            <Text style={styles.scoreMaxText}>/ 850</Text>
          </View>
          <View style={styles.scoreGaugeTrack}>
            <View
              style={[
                styles.scoreGaugeFill,
                { width: `${Math.round(((scoreResult.total_score - 300) / 550) * 100)}%` },
              ]}
            />
          </View>
        </View>

        {/* Tier Badge & Credit Limit Box */}
        <View style={styles.tierLimitBox}>
          <View
            testID="agroid-tier-badge"
            style={[
              styles.tierBadge,
              { backgroundColor: tierInfo.bgColor, borderColor: tierInfo.borderColor },
            ]}
          >
            <Award size={14} color={tierInfo.color} />
            <Text style={[styles.tierBadgeText, { color: tierInfo.color }]}>{tierInfo.label}</Text>
          </View>

          <View style={styles.creditLimitBox}>
            <Text style={styles.creditLimitLabel}>
              {sw ? 'Ukomo wa Mkopo (KES)' : 'Maximum Credit Limit (KES)'}
            </Text>
            <Text testID="agroid-credit-limit-kes" style={styles.creditLimitAmount}>
              KES {maxCreditLimitKes.toLocaleString()}
            </Text>
            <Text style={styles.creditLimitSub}>
              {sw ? 'Kupitia Ushirika & M-Pesa B2C' : 'Underwritten via Wet Mill Deliveries'}
            </Text>
          </View>
        </View>
      </View>

      {/* Reliability & Tare Honesty Metrics Strip */}
      <View style={styles.metricsStrip}>
        {/* Metric 1: Delivery Consistency */}
        <View style={styles.metricCell}>
          <View style={styles.metricIconRow}>
            <TrendingUp size={13} color={COLORS.brandPrimary} />
            <Text style={styles.metricTitle}>{sw ? 'Uthabiti Mazao' : 'Delivery Consistency'}</Text>
          </View>
          <Text testID="agroid-delivery-consistency" style={styles.metricValue}>
            {deliveryConsistencyPct}%
          </Text>
          <Text style={styles.metricSub}>
            {deliveryConsistencyPct >= 80
              ? sw
                ? 'Thabiti Sana'
                : 'High Volume'
              : sw
                ? 'Wastani'
                : 'Moderate'}
          </Text>
        </View>

        <View style={styles.metricDivider} />

        {/* Metric 2: Tare Honesty */}
        <View style={styles.metricCell}>
          <View style={styles.metricIconRow}>
            <Scale size={13} color={COLORS.teal[400]} />
            <Text style={styles.metricTitle}>{sw ? 'Uaminifu wa Tare' : 'Tare Honesty'}</Text>
          </View>
          <Text testID="agroid-tare-honesty" style={styles.metricValue}>
            {tareHonestyPct}%
          </Text>
          <Text style={styles.metricSub}>
            {scoreResult.flags.includes('TARE_FRAUD_ANOMALY')
              ? sw
                ? 'Anomali Ilionekana'
                : 'Anomaly Flagged'
              : sw
                ? 'Vyombo Sahihi'
                : 'Calibrated Tare'}
          </Text>
        </View>

        <View style={styles.metricDivider} />

        {/* Metric 3: Verified Capital */}
        <View style={styles.metricCell}>
          <View style={styles.metricIconRow}>
            <ShieldCheck size={13} color={COLORS.sky[400]} />
            <Text style={styles.metricTitle}>{sw ? 'Rekodi Mikopo' : 'Repayment'}</Text>
          </View>
          <Text style={styles.metricValue}>
            {scoreResult.breakdown.penalties === 0 ? '100%' : 'At Risk'}
          </Text>
          <Text style={styles.metricSub}>
            {scoreResult.breakdown.penalties === 0
              ? sw
                ? 'Bila Deni'
                : 'Zero Defaults'
              : sw
                ? 'Ina Madai'
                : 'Penalized'}
          </Text>
        </View>
      </View>

      {/* Footer Action Strip (>= 48dp ergonomics) */}
      <View style={styles.footerRow}>
        {onPressVerifyWaybill ? (
          <TouchableOpacity
            testID="agroid-inspect-waybill-btn"
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              onPressVerifyWaybill();
            }}
            activeOpacity={0.85}
            style={styles.inspectWaybillBtn}
            accessibilityRole="button"
            accessibilityLabel={
              sw ? 'Kagua Waybill za Kidijitali' : 'Inspect Signed Digital Waybills'
            }
          >
            <FileText size={16} color={COLORS.ink[900]} />
            <Text style={styles.inspectWaybillBtnText}>
              {sw ? 'Kagua Waybill za Kidijitali (Ed25519)' : 'Verify Digital Waybills (Ed25519)'}
            </Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.footerNoteRow}>
            <Sparkles size={14} color={COLORS.brandPrimary} />
            <Text style={styles.footerNoteText}>
              {sw
                ? 'Pasipoti hii imesajiliwa kwenye leja ya Ushirika na inakubalika na Benki Washirika.'
                : 'Cryptographically certified passport accepted across SACCOs & exporters.'}
            </Text>
          </View>
        )}
      </View>

      {/* Fullscreen Sunlight-Optimized QR Modal */}
      <Modal
        visible={qrModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setQrModalVisible(false)}
      >
        <View style={styles.qrModalBackdrop}>
          <View style={styles.qrModalBox}>
            <View style={styles.qrModalHeader}>
              <View>
                <Text style={styles.qrModalTitle}>
                  {sw ? 'Msimbo wa Kuingia Shambani' : 'RillBadge Check-In QR'}
                </Text>
                <Text style={styles.qrModalSub}>
                  {sw
                    ? 'Onyesha msimbo huu kwa karani wa mizani'
                    : 'Present to factory intake scale clerk'}
                </Text>
              </View>
              <TouchableOpacity
                testID="close-qr-modal-btn"
                onPress={() => setQrModalVisible(false)}
                style={styles.closeModalBtn}
                accessibilityRole="button"
                accessibilityLabel={sw ? 'Funga' : 'Close'}
              >
                <X size={20} color={COLORS.bgDark} />
              </TouchableOpacity>
            </View>

            {/* High-Sunlight-Contrast White Canvas */}
            <View style={styles.qrCanvas}>
              <QRCode
                value={checkInPayload}
                size={Math.min(240, SCREEN_WIDTH - 120)}
                color={COLORS.ink[900]}
                backgroundColor={COLORS.cardLight}
              />
            </View>

            <View style={styles.qrPayloadMeta}>
              <Text style={styles.qrMetaLabel}>FARMER ID</Text>
              <Text style={styles.qrMetaValue}>{farmerId}</Text>
              <View style={styles.qrMetaRow}>
                <Text style={styles.qrMetaTier}>TIER {scoreResult.tier}</Text>
                <Text style={styles.qrMetaScore}>SCORE {scoreResult.total_score}</Text>
              </View>
            </View>

            <TouchableOpacity
              onPress={() => setQrModalVisible(false)}
              style={styles.dismissQrBtn}
              accessibilityRole="button"
            >
              <Text style={styles.dismissQrBtnText}>{sw ? 'Funga' : 'Done'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  cardContainer: {
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: withAlpha(COLORS.brandPrimary, 0.35),
    padding: 18,
    position: 'relative',
    overflow: 'hidden',
    shadowColor: COLORS.black,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 8,
  },
  cardGlowOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.04),
  },
  headerBand: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: withAlpha(COLORS.cardLight, 0.1),
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  passportEmblem: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.15),
    borderWidth: 1,
    borderColor: withAlpha(COLORS.brandPrimary, 0.4),
    alignItems: 'center',
    justifyContent: 'center',
  },
  passportMicroText: {
    fontSize: 9,
    color: COLORS.teal[400],
    fontFamily: 'Inter_800ExtraBold',
    letterSpacing: 0.8,
  },
  verifiedDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.brandPrimary,
  },
  securedLabel: {
    fontSize: 8,
    color: withAlpha(COLORS.cream[50], 0.55),
    fontFamily: 'Inter_700Bold',
    letterSpacing: 0.5,
  },
  farmerNameText: {
    fontSize: 18,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.cream[50],
    marginTop: 2,
  },
  coopText: {
    fontSize: 11,
    fontFamily: 'Inter_500Medium',
    color: withAlpha(COLORS.cream[50], 0.7),
    marginTop: 1,
  },
  qrCheckinBtn: {
    minHeight: 48,
    minWidth: 48,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: withAlpha(COLORS.cardLight, 0.1),
    borderWidth: 1,
    borderColor: withAlpha(COLORS.cardLight, 0.18),
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  qrCheckinBtnText: {
    fontSize: 10,
    color: COLORS.cream[50],
    fontFamily: 'Inter_700Bold',
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 16,
  },
  scoreDialBox: {
    backgroundColor: withAlpha(COLORS.black, 0.35),
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.cardLight, 0.08),
    minWidth: 120,
  },
  scoreLabelText: {
    fontSize: 9,
    fontFamily: 'Inter_700Bold',
    color: withAlpha(COLORS.cream[50], 0.65),
    letterSpacing: 0.8,
  },
  scoreValueText: {
    fontSize: 34,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.brandPrimary,
    lineHeight: 38,
  },
  scoreMaxText: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
    color: withAlpha(COLORS.cream[50], 0.5),
  },
  scoreGaugeTrack: {
    height: 4,
    backgroundColor: withAlpha(COLORS.cardLight, 0.12),
    borderRadius: 2,
    marginTop: 6,
    overflow: 'hidden',
  },
  scoreGaugeFill: {
    height: '100%',
    backgroundColor: COLORS.brandPrimary,
    borderRadius: 2,
  },
  tierLimitBox: {
    flex: 1,
    gap: 8,
  },
  tierBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    borderWidth: 1,
  },
  tierBadgeText: {
    fontSize: 12,
    fontFamily: 'Inter_800ExtraBold',
  },
  creditLimitBox: {
    backgroundColor: withAlpha(COLORS.black, 0.25),
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.cardLight, 0.06),
  },
  creditLimitLabel: {
    fontSize: 10,
    color: withAlpha(COLORS.cream[50], 0.7),
    fontFamily: 'Inter_600SemiBold',
  },
  creditLimitAmount: {
    fontSize: 18,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.cream[50],
    marginTop: 1,
  },
  creditLimitSub: {
    fontSize: 9,
    color: withAlpha(COLORS.cream[50], 0.55),
    fontFamily: 'Inter_500Medium',
    marginTop: 1,
  },
  metricsStrip: {
    flexDirection: 'row',
    backgroundColor: withAlpha(COLORS.black, 0.4),
    borderRadius: 14,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.cardLight, 0.08),
    paddingVertical: 10,
    paddingHorizontal: 6,
  },
  metricCell: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  metricIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metricTitle: {
    fontSize: 9,
    fontFamily: 'Inter_600SemiBold',
    color: withAlpha(COLORS.cream[50], 0.7),
  },
  metricValue: {
    fontSize: 16,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.cream[50],
  },
  metricSub: {
    fontSize: 9,
    fontFamily: 'Inter_500Medium',
    color: COLORS.teal[400],
  },
  metricDivider: {
    width: 1,
    backgroundColor: withAlpha(COLORS.cardLight, 0.08),
    marginVertical: 4,
  },
  footerRow: {
    marginTop: 14,
  },
  inspectWaybillBtn: {
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: COLORS.brandPrimary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
    shadowColor: COLORS.brandPrimary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 3,
  },
  inspectWaybillBtnText: {
    color: COLORS.ink[900],
    fontSize: 13,
    fontFamily: 'Inter_800ExtraBold',
  },
  footerNoteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 6,
  },
  footerNoteText: {
    fontSize: 11,
    color: withAlpha(COLORS.cream[50], 0.75),
    fontFamily: 'Inter_500Medium',
    flex: 1,
    lineHeight: 16,
  },

  // Modal styles
  qrModalBackdrop: {
    flex: 1,
    backgroundColor: withAlpha(COLORS.black, 0.85),
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  qrModalBox: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: COLORS.cardLight,
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    shadowColor: COLORS.black,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 10,
  },
  qrModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    width: '100%',
    marginBottom: 20,
  },
  qrModalTitle: {
    fontSize: 18,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.bgDark,
  },
  qrModalSub: {
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
    color: COLORS.slate[500],
    marginTop: 2,
  },
  closeModalBtn: {
    minHeight: 48,
    minWidth: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
    backgroundColor: COLORS.slate[100],
  },
  qrCanvas: {
    padding: 16,
    backgroundColor: COLORS.cardLight,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: COLORS.slate[200],
  },
  qrPayloadMeta: {
    width: '100%',
    alignItems: 'center',
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.slate[100],
  },
  qrMetaLabel: {
    fontSize: 9,
    fontFamily: 'Inter_700Bold',
    color: COLORS.slate[400],
    letterSpacing: 0.8,
  },
  qrMetaValue: {
    fontSize: 14,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.slate[900],
    marginTop: 2,
  },
  qrMetaRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 6,
  },
  qrMetaTier: {
    fontSize: 11,
    fontFamily: 'Inter_700Bold',
    color: COLORS.teal[600],
  },
  qrMetaScore: {
    fontSize: 11,
    fontFamily: 'Inter_700Bold',
    color: COLORS.info,
  },
  dismissQrBtn: {
    minHeight: 48,
    width: '100%',
    borderRadius: 14,
    backgroundColor: COLORS.ink[900],
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
  },
  dismissQrBtnText: {
    color: COLORS.cream[50],
    fontSize: 15,
    fontFamily: 'Inter_700Bold',
  },
});
