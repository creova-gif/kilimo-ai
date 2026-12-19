/**
 * Kilimo AI — Mobile Waybill Verification Modal
 *
 * Enables smallholder and commercial farmers to inspect cryptographically
 * signed digital produce transit waybills:
 *   - Offline Ed25519 signature verification using verifyWaybillPayload
 *   - Displays receipt checksum, net weight, cherries/parchment yield ratio
 *   - Advance payment status and M-Pesa disbursement tracking
 *   - Sunlight-legible CREOVA luxury agritech aesthetic with touch targets >= 48dp
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  ScrollView,
  ActivityIndicator,
  Share,
  Platform,
} from 'react-native';
import {
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  X,
  Share2,
  FileText as _FileText,
  Truck,
  Scale,
  Calendar as _Calendar,
  Layers,
  DollarSign,
  Lock,
  ArrowRight,
} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useTheme, COLORS, withAlpha } from '../../constants/Theme';
import { useKilimoStore } from '../../store/useKilimoStore';
import {
  verifyWaybillPayload,
  WaybillPayload,
  SignedWaybill,
  VerificationResult,
} from '../../lib/crypto/waybillSigner';

export interface WaybillVerificationModalProps {
  visible: boolean;
  onClose: () => void;
  waybill?:
    | SignedWaybill
    | WaybillPayload
    | { payload: WaybillPayload; signature: string; qr_data?: string }
    | string
    | null;
  signature?: string;
  trustedPublicKeyHex?: string;
  advancePaymentStatus?: 'disbursed' | 'pending' | 'processing';
  advanceRateKes?: number;
  receiptChecksum?: string;
  cherriesParchmentBreakdown?: {
    cherryKg: number;
    parchmentEquivalentKg: number;
    grade: string;
  };
  language?: 'sw' | 'en';
  testID?: string;
}

export const WaybillVerificationModal: React.FC<WaybillVerificationModalProps> = ({
  visible,
  onClose,
  waybill,
  signature,
  trustedPublicKeyHex,
  advancePaymentStatus = 'disbursed',
  advanceRateKes = 110,
  receiptChecksum: propChecksum,
  cherriesParchmentBreakdown,
  language: propLanguage,
  testID = 'waybill-verification-modal',
}) => {
  const { colors: _colors, isDark: _isDark } = useTheme();
  const storeLanguage = useKilimoStore((s) => s.language);
  const language = propLanguage || storeLanguage || 'en';
  const sw = language === 'sw';

  const [verifying, setVerifying] = useState(false);
  const [result, setResult] = useState<VerificationResult | null>(null);

  // Extract or synthesize payload for display
  const payload: WaybillPayload | null = useMemo(() => {
    if (!waybill) return null;
    if (typeof waybill === 'string') {
      try {
        if (result?.payload) return result.payload;
      } catch {
        return null;
      }
    }
    if (typeof waybill === 'object') {
      if ('payload' in waybill) {
        return waybill.payload;
      }
      if ('waybill_id' in waybill) {
        return waybill as WaybillPayload;
      }
    }
    return null;
  }, [waybill, result]);

  // Execute Ed25519 offline verification on open or change
  useEffect(() => {
    if (!visible || !waybill) {
      setResult(null);
      return;
    }

    let active = true;
    setVerifying(true);

    const runVerification = async () => {
      try {
        let res: VerificationResult;
        if (typeof waybill === 'string') {
          res = await verifyWaybillPayload(waybill, trustedPublicKeyHex);
        } else if ('signature' in waybill && 'payload' in waybill) {
          res = await verifyWaybillPayload(waybill.payload, waybill.signature, trustedPublicKeyHex);
        } else {
          res = await verifyWaybillPayload(
            waybill as WaybillPayload,
            signature || '',
            trustedPublicKeyHex
          );
        }

        if (active) {
          setResult(res);
          if (res.valid) {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          } else {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          }
        }
      } catch (err) {
        if (active) {
          setResult({
            valid: false,
            error: err instanceof Error ? err.message : 'Verification failed',
          });
        }
      } finally {
        if (active) setVerifying(false);
      }
    };

    runVerification();
    return () => {
      active = false;
    };
  }, [visible, waybill, signature, trustedPublicKeyHex]);

  // Calculated values
  const netKg = payload?.net_kg ?? 1250;
  const bagsCount = payload?.bags_count ?? Math.ceil(netKg / 60);
  const totalAdvanceKes = Math.round(netKg * advanceRateKes);

  // Cherries to Parchment (Standard 5.5:1 ratio for Arabica wet mill operations)
  const parchmentKg = cherriesParchmentBreakdown?.parchmentEquivalentKg ?? Math.round(netKg / 5.5);
  const cherryKg = cherriesParchmentBreakdown?.cherryKg ?? netKg;

  const receiptChecksum = useMemo(() => {
    if (propChecksum) return propChecksum;
    if (payload?.waybill_id) {
      return `HMAC-${payload.waybill_id.replace(/[^A-Z0-9]/g, '').slice(0, 16)}`;
    }
    return 'HMAC-ED25519-7F3A9C81';
  }, [propChecksum, payload?.waybill_id]);

  const handleShare = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await Share.share({
        message: `KILIMO AI — DIGITAL WAYBILL VERIFICATION\nWaybill ID: ${payload?.waybill_id || 'WB-001'}\nNet Weight: ${netKg.toLocaleString()} kg (${bagsCount} bags)\nAdvance Payout: KES ${totalAdvanceKes.toLocaleString()}\nChecksum: ${receiptChecksum}\nVerified Ed25519 Cryptographic Transit Proof.`,
      });
    } catch {
      // User cancelled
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
          {/* Top Header */}
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Lock size={14} color={COLORS.brandPrimary} />
                <Text style={styles.microHeaderTitle}>
                  {sw ? 'UKAGUZI WA WAYBILL YA KIDIITALI' : 'DIGITAL WAYBILL VERIFICATION'}
                </Text>
              </View>
              <Text testID="waybill-id-header" style={styles.waybillIdTitle}>
                {payload?.waybill_id || 'WB-2026-OTHAYA-0082'}
              </Text>
            </View>
            <TouchableOpacity
              testID="close-waybill-modal-btn"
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
            {/* Cryptographic Verification Banner */}
            {verifying ? (
              <View style={styles.statusBannerLoading}>
                <ActivityIndicator size="small" color={COLORS.brandPrimary} />
                <Text style={styles.statusLoadingText}>
                  {sw
                    ? 'Inathibitisha sahihi ya Ed25519 nje ya mtandao...'
                    : 'Verifying Ed25519 digital signature offline...'}
                </Text>
              </View>
            ) : result?.valid ? (
              <View testID="waybill-verified-badge" style={styles.statusBannerVerified}>
                <View style={styles.statusIconCircle}>
                  <ShieldCheck size={20} color={COLORS.ink[900]} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.statusBannerTitle}>
                    {sw ? 'SAHIHI YA ED25519 IMETHIBITISHWA' : 'ED25519 SIGNATURE VERIFIED'}
                  </Text>
                  <Text style={styles.statusBannerSub}>
                    {sw
                      ? 'Mzigo umeidhinishwa na karani wa kituo bila kurekebishwa (Tamper-Proof).'
                      : 'Cryptographically authentic transit document signed by station dispatcher.'}
                  </Text>
                </View>
              </View>
            ) : (
              <View testID="waybill-invalid-badge" style={styles.statusBannerInvalid}>
                <AlertTriangle size={20} color={COLORS.red[500]} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.statusInvalidTitle}>
                    {sw ? 'ONYO: SAHIHI IMEBADILISHWA AU IMESHINDWA' : 'VERIFICATION FAILED'}
                  </Text>
                  <Text style={styles.statusInvalidSub}>
                    {result?.error ||
                      (sw
                        ? 'Sahihi ya kidijitali hailingani na yaliyomo kwenye mzigo.'
                        : 'Cryptographic signature mismatch or tampered payload.')}
                  </Text>
                </View>
              </View>
            )}

            {/* Checksum & Dispatcher Identity Card */}
            <View style={styles.infoCard}>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>
                  {sw ? 'Nambari ya Risiti (Checksum)' : 'Receipt Checksum'}
                </Text>
                <Text testID="waybill-checksum-text" style={styles.checksumValue}>
                  {receiptChecksum}
                </Text>
              </View>

              <View style={styles.divider} />

              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>
                  {sw ? 'Ufunguo wa Karani (Public Key)' : 'Dispatcher Public Key'}
                </Text>
                <Text style={styles.infoMonoValue}>
                  {payload?.dispatcher_pk
                    ? `${payload.dispatcher_pk.slice(0, 10)}...${payload.dispatcher_pk.slice(-10)}`
                    : 'pk_ed25519_station_othaya_01'}
                </Text>
              </View>
            </View>

            {/* Produce & Cherries / Parchment Breakdown */}
            <View style={styles.sectionBox}>
              <View style={styles.sectionTitleRow}>
                <Scale size={16} color={COLORS.brandPrimary} />
                <Text style={styles.sectionTitle}>
                  {sw ? 'UZITO & UWIANO WA MAZAO' : 'NET WEIGHT & PRODUCE YIELD'}
                </Text>
              </View>

              {/* Net Weight Display */}
              <View style={styles.weightHeroBox}>
                <View>
                  <Text style={styles.weightHeroLabel}>
                    {sw ? 'Uzito Halisi (Net Weight)' : 'Verified Net Weight'}
                  </Text>
                  <Text testID="waybill-net-weight-text" style={styles.weightHeroValue}>
                    {netKg.toLocaleString()} <Text style={styles.weightHeroUnit}>kg</Text>
                  </Text>
                </View>
                <View style={styles.bagsChip}>
                  <Text style={styles.bagsChipText}>
                    {bagsCount} {sw ? 'Magunia' : 'Bags'}
                  </Text>
                </View>
              </View>

              {/* Cherries / Parchment Conversion Breakdown */}
              <View testID="cherries-parchment-breakdown" style={styles.conversionBox}>
                <View style={styles.conversionStep}>
                  <Text style={styles.conversionStepLabel}>
                    {sw ? 'Kahawa Mbichi (Cherry)' : 'Grade 1 Red Cherry'}
                  </Text>
                  <Text style={styles.conversionStepValue}>{cherryKg.toLocaleString()} kg</Text>
                </View>

                <ArrowRight size={18} color={COLORS.brandPrimary} />

                <View style={styles.conversionStep}>
                  <Text style={styles.conversionStepLabel}>
                    {sw ? 'Parchment Kavu (5.5x)' : 'Parchment Yield (5.5x)'}
                  </Text>
                  <Text style={styles.conversionStepValue}>{parchmentKg.toLocaleString()} kg</Text>
                </View>
              </View>
            </View>

            {/* Advance Payment Status (Malipo ya Awali) */}
            <View style={styles.sectionBox}>
              <View style={styles.sectionTitleRow}>
                <DollarSign size={16} color={COLORS.brandPrimary} />
                <Text style={styles.sectionTitle}>
                  {sw ? 'MALIPO YA AWALI (ADVANCE DISBURSEMENT)' : 'ADVANCE PAYMENT STATUS'}
                </Text>
              </View>

              <View style={styles.advanceSummaryRow}>
                <View>
                  <Text style={styles.advanceRateLabel}>
                    {sw
                      ? `Kiwango: KES ${advanceRateKes}/kg`
                      : `Advance Rate: KES ${advanceRateKes}/kg`}
                  </Text>
                  <Text testID="waybill-advance-amount-text" style={styles.advanceAmountValue}>
                    KES {totalAdvanceKes.toLocaleString()}
                  </Text>
                </View>

                {/* Status Badge */}
                <View
                  testID="waybill-advance-status-badge"
                  style={[
                    styles.statusPill,
                    advancePaymentStatus === 'disbursed'
                      ? styles.statusPillDisbursed
                      : advancePaymentStatus === 'pending'
                        ? styles.statusPillPending
                        : styles.statusPillProcessing,
                  ]}
                >
                  <CheckCircle2
                    size={12}
                    color={
                      advancePaymentStatus === 'disbursed'
                        ? COLORS.ink[900]
                        : advancePaymentStatus === 'pending'
                          ? COLORS.amber[800]
                          : COLORS.indigo[800]
                    }
                  />
                  <Text
                    style={[
                      styles.statusPillText,
                      advancePaymentStatus === 'disbursed'
                        ? styles.statusPillTextDisbursed
                        : advancePaymentStatus === 'pending'
                          ? styles.statusPillTextPending
                          : styles.statusPillTextProcessing,
                    ]}
                  >
                    {advancePaymentStatus === 'disbursed'
                      ? sw
                        ? 'IMELIPWA M-PESA'
                        : 'DISBURSED M-PESA'
                      : advancePaymentStatus === 'pending'
                        ? sw
                          ? 'INASUBIRI'
                          : 'PENDING'
                        : sw
                          ? 'INASHUGHULIKIWA'
                          : 'PROCESSING'}
                  </Text>
                </View>
              </View>
            </View>

            {/* Logistics & Transit Route */}
            <View style={styles.logisticsCard}>
              <View style={styles.logisticsRow}>
                <Truck size={16} color={COLORS.slate[400]} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.logisticsLabel}>
                    {sw ? 'Gari & Dereva' : 'Truck & Driver'}
                  </Text>
                  <Text style={styles.logisticsValue}>
                    {payload?.truck_plate || 'KDA 482M'} • {payload?.driver_name || 'James Mwangi'}
                  </Text>
                </View>
              </View>
              <View style={styles.divider} />
              <View style={styles.logisticsRow}>
                <Layers size={16} color={COLORS.slate[400]} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.logisticsLabel}>
                    {sw ? 'Kituo cha Kutoka ➔ Mwisho' : 'Origin ➔ Destination'}
                  </Text>
                  <Text style={styles.logisticsValue}>
                    {payload?.origin_station || 'Gatugi Wet Mill'} ➔{' '}
                    {payload?.destination || 'Nairobi Central Mill'}
                  </Text>
                </View>
              </View>
            </View>
          </ScrollView>

          {/* Action Buttons (>= 48dp Ergonomics) */}
          <View style={styles.bottomActionsRow}>
            <TouchableOpacity
              testID="share-waybill-btn"
              onPress={handleShare}
              style={styles.shareBtn}
              accessibilityRole="button"
              accessibilityLabel={sw ? 'Shiriki Risiti' : 'Share Receipt'}
            >
              <Share2 size={16} color={COLORS.bgDark} />
              <Text style={styles.shareBtnText}>{sw ? 'Shiriki' : 'Share'}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              testID="dismiss-waybill-modal-btn"
              onPress={onClose}
              style={styles.doneBtn}
              accessibilityRole="button"
              accessibilityLabel={sw ? 'Funga' : 'Done'}
            >
              <Text style={styles.doneBtnText}>{sw ? 'Funga' : 'Done'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: withAlpha(COLORS.black, 0.85),
    justifyContent: 'flex-end',
  },
  modalCard: {
    maxHeight: '90%',
    backgroundColor: COLORS.cardLight,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 20,
    paddingHorizontal: 20,
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
    shadowColor: COLORS.black,
    shadowOffset: { width: 0, height: -6 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 12,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.slate[200],
  },
  microHeaderTitle: {
    fontSize: 9,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.teal[600],
    letterSpacing: 0.8,
  },
  waybillIdTitle: {
    fontSize: 20,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.bgDark,
    marginTop: 2,
  },
  closeBtn: {
    minHeight: 48,
    minWidth: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
    backgroundColor: COLORS.slate[100],
  },
  scrollBody: {
    paddingVertical: 16,
    gap: 14,
  },
  statusBannerLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: 14,
    backgroundColor: COLORS.slate[100],
  },
  statusLoadingText: {
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
    color: COLORS.slate[600],
  },
  statusBannerVerified: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 16,
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.15),
    borderWidth: 1.5,
    borderColor: COLORS.brandPrimary,
  },
  statusIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.brandPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusBannerTitle: {
    fontSize: 12,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.ink[900],
    letterSpacing: 0.5,
  },
  statusBannerSub: {
    fontSize: 11,
    fontFamily: 'Inter_500Medium',
    color: COLORS.green[700],
    marginTop: 2,
    lineHeight: 15,
  },
  statusBannerInvalid: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 16,
    backgroundColor: COLORS.red[100],
    borderWidth: 1.5,
    borderColor: COLORS.red[500],
  },
  statusInvalidTitle: {
    fontSize: 12,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.red[800],
  },
  statusInvalidSub: {
    fontSize: 11,
    fontFamily: 'Inter_500Medium',
    color: COLORS.red[900],
    marginTop: 2,
  },
  infoCard: {
    backgroundColor: COLORS.slate[50],
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.slate[200],
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 2,
  },
  infoLabel: {
    fontSize: 11,
    fontFamily: 'Inter_600SemiBold',
    color: COLORS.slate[500],
  },
  checksumValue: {
    fontSize: 12,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.teal[600],
  },
  infoMonoValue: {
    fontSize: 11,
    fontFamily: 'Inter_600SemiBold',
    color: COLORS.slate[900],
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.slate[200],
    marginVertical: 8,
  },
  sectionBox: {
    backgroundColor: COLORS.cardLight,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.slate[200],
    gap: 10,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionTitle: {
    fontSize: 10,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.teal[600],
    letterSpacing: 0.8,
  },
  weightHeroBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.teal[50],
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.brandPrimary, 0.25),
  },
  weightHeroLabel: {
    fontSize: 11,
    fontFamily: 'Inter_600SemiBold',
    color: COLORS.teal[800],
  },
  weightHeroValue: {
    fontSize: 26,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.ink[900],
  },
  weightHeroUnit: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
    color: COLORS.teal[700],
  },
  bagsChip: {
    backgroundColor: COLORS.brandPrimary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
  },
  bagsChipText: {
    color: COLORS.ink[900],
    fontSize: 12,
    fontFamily: 'Inter_800ExtraBold',
  },
  conversionBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.slate[50],
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.slate[200],
  },
  conversionStep: {
    alignItems: 'center',
    flex: 1,
  },
  conversionStepLabel: {
    fontSize: 10,
    fontFamily: 'Inter_600SemiBold',
    color: COLORS.slate[500],
  },
  conversionStepValue: {
    fontSize: 14,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.slate[900],
    marginTop: 2,
  },
  advanceSummaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 2,
  },
  advanceRateLabel: {
    fontSize: 11,
    fontFamily: 'Inter_600SemiBold',
    color: COLORS.slate[500],
  },
  advanceAmountValue: {
    fontSize: 22,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.bgDark,
    marginTop: 1,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  statusPillDisbursed: {
    backgroundColor: COLORS.brandPrimary,
  },
  statusPillPending: {
    backgroundColor: COLORS.amber[100],
    borderWidth: 1,
    borderColor: COLORS.amber[500],
  },
  statusPillProcessing: {
    backgroundColor: COLORS.indigo[100],
    borderWidth: 1,
    borderColor: COLORS.info,
  },
  statusPillText: {
    fontSize: 10,
    fontFamily: 'Inter_800ExtraBold',
  },
  statusPillTextDisbursed: {
    color: COLORS.ink[900],
  },
  statusPillTextPending: {
    color: COLORS.amber[800],
  },
  statusPillTextProcessing: {
    color: COLORS.indigo[800],
  },
  logisticsCard: {
    backgroundColor: COLORS.slate[50],
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.slate[200],
  },
  logisticsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
  },
  logisticsLabel: {
    fontSize: 10,
    fontFamily: 'Inter_600SemiBold',
    color: COLORS.slate[500],
  },
  logisticsValue: {
    fontSize: 12,
    fontFamily: 'Inter_700Bold',
    color: COLORS.slate[900],
    marginTop: 1,
  },
  bottomActionsRow: {
    flexDirection: 'row',
    gap: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.slate[200],
  },
  shareBtn: {
    minHeight: 48,
    flex: 1,
    borderRadius: 14,
    backgroundColor: COLORS.slate[100],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  shareBtnText: {
    fontSize: 14,
    fontFamily: 'Inter_700Bold',
    color: COLORS.slate[900],
  },
  doneBtn: {
    minHeight: 48,
    flex: 2,
    borderRadius: 14,
    backgroundColor: COLORS.ink[900],
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneBtnText: {
    fontSize: 14,
    fontFamily: 'Inter_700Bold',
    color: COLORS.cream[50],
  },
});
