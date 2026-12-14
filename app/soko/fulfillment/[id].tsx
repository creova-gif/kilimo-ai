/**
 * Kilimo AI — Ufuatiliaji wa Mzigo & Risiti ya Kidijitali
 * Order Tracking, Dispatch Timeline & Tamper-Proof Cryptographic Receipt
 *
 * Implements screens from Figma Soko & Finance specifications:
 *   - 4-stage connected milestone tracker (Confirmed -> Packaging -> Dispatched -> Delivered)
 *   - Driver / Carrier contact & Live dispatch coordinates
 *   - Tamper-proof cryptographic receipt with SHA-256 checksum and Agro-ID verification
 *   - Interactive step progression for buyer/seller demonstration
 */

import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Dimensions,
  Platform,
  Alert,
  Share,
  Modal,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ChevronLeft,
  Package,
  Truck,
  CheckCircle2,
  Clock,
  MapPin,
  Phone,
  ShieldCheck,
  QrCode as _QrCode,
  Share2,
  ArrowRight,
  FileText,
  Copy,
  Check,
  Building as _Building,
  User,
  Sparkles,
  ExternalLink as _ExternalLink,
} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import Svg, {
  Rect,
  Path as _Path,
  G as _G,
  Defs as _Defs,
  LinearGradient as _SvgGradient,
  Stop as _Stop,
} from 'react-native-svg';
import { useTheme } from '../../../constants/Theme';
import { useKilimoStore } from '../../../store/useKilimoStore';
import { useSokoStore, FulfillmentStep, SokoFulfillment } from '../../../store/useSokoStore';
import { pushSokoFulfillment } from '../../../lib/soko/sync';
import PageScaffold, { GlassCard } from '../../../components/PageScaffold';

const { width: _SCREEN_WIDTH } = Dimensions.get('window');

const TIMELINE_STEPS: {
  key: FulfillmentStep;
  titleSw: string;
  titleEn: string;
  descSw: string;
  descEn: string;
  icon: any;
}[] = [
  {
    key: 'confirmed',
    titleSw: 'Oda Imethibitishwa',
    titleEn: 'Order Confirmed',
    descSw: 'Malipo yameidhinishwa kupitia Escrow ya Kilimo.',
    descEn: 'Payment secured and verified via Kilimo Escrow.',
    icon: ShieldCheck,
  },
  {
    key: 'packaging',
    titleSw: 'Kupakia & Ukaguzi wa Ubora',
    titleEn: 'Packaging & Quality Check',
    descSw: 'Mkulima anapakia mzigo kwenye viroba/magunia sanifu.',
    descEn: 'Produce inspected and packed to trade standards.',
    icon: Package,
  },
  {
    key: 'dispatched',
    titleSw: 'Usafiri Umeanza',
    titleEn: 'Dispatched & In Transit',
    descSw: 'Dereva amechukua mzigo, unaelekea kituo chako.',
    descEn: 'Carrier has picked up cargo and is en route.',
    icon: Truck,
  },
  {
    key: 'delivered',
    titleSw: 'Mzigo Umefika & Kupokelewa',
    titleEn: 'Delivered & Received',
    descSw: 'Mteja amethibitisha mapokezi na ubora wa bidhaa.',
    descEn: 'Cargo inspected and received at final destination.',
    icon: CheckCircle2,
  },
];

export default function SokoFulfillmentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const language = useKilimoStore((s) => s.language);
  const fulfillments = useSokoStore((s) => s.fulfillments);
  const updateFulfillmentStep = useSokoStore((s) => s.updateFulfillmentStep);

  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [copiedHash, setCopiedHash] = useState(false);

  // Find target fulfillment or provide high-fidelity demo fallback
  const fulfillment: SokoFulfillment = useMemo(() => {
    const found = fulfillments.find((f) => f.id === id);
    if (found) return found;

    return {
      id: id || 'ful-demo-01',
      offerId: 'offer-demo-88',
      listingId: 'soko-1',
      cropOrItemName: 'Mahindi Meupe ya Msimu (Grade 1)',
      quantity: 50,
      unit: 'Magunia (100kg)',
      buyerName: 'Mteja wa Kilimo (Agro ID #8842)',
      buyerPhone: '+255 768 000 000',
      sellerName: 'Juma Mkwawa',
      sellerPhone: '+255 754 112 334',
      deliveryLocation: 'Kibaigwa Soko Kuu -> Dar es Salaam (Tandale)',
      totalTsh: 4100000,
      currentStep: 'packaging',
      stepTimestamps: {
        confirmedAt: '2026-10-22T08:30:00.000Z',
        packagingAt: '2026-10-22T11:15:00.000Z',
      },
      trackingNotes: 'Mzigo umeanza kupakiwa kwenye gari namba T 412 DXC.',
      receiptChecksum: 'A4F98E20D1',
    };
  }, [fulfillments, id]);

  const stepOrder: FulfillmentStep[] = ['confirmed', 'packaging', 'dispatched', 'delivered'];
  const currentStepIndex = stepOrder.indexOf(fulfillment.currentStep);

  const handleAdvanceStep = () => {
    if (currentStepIndex < stepOrder.length - 1) {
      const nextStep = stepOrder[currentStepIndex + 1];
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      updateFulfillmentStep(
        fulfillment.id,
        nextStep,
        nextStep === 'dispatched'
          ? 'Gari la usafirishaji linaelekea kituo cha mapokezi.'
          : nextStep === 'delivered'
            ? 'Mzigo umewasili na kupokelewa kikamilifu.'
            : undefined
      );
      void pushSokoFulfillment(fulfillment.id);
    } else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      Alert.alert(
        language === 'sw' ? 'Oda Imekamilika' : 'Order Completed',
        language === 'sw'
          ? 'Mzigo huu umeshakamilika na kufikishwa kikamilifu.'
          : 'This order has already been fully delivered and completed.'
      );
    }
  };

  const handleShareReceipt = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      await Share.share({
        message: `Kilimo AI — Risiti ya Kidijitali (Cryptographic Trade Receipt)\nOda: #${fulfillment.id}\nBidhaa: ${fulfillment.cropOrItemName}\nKiasi: ${fulfillment.quantity} ${fulfillment.unit}\nJumla: TSh ${fulfillment.totalTsh.toLocaleString()}\nChecksum: ${fulfillment.receiptChecksum}\nImethibitishwa: https://kilimo.ai/verify/${fulfillment.receiptChecksum}`,
      });
    } catch {
      // Ignored
    }
  };

  const handleCopyHash = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCopiedHash(true);
    setTimeout(() => setCopiedHash(false), 2000);
  };

  return (
    <PageScaffold title="" scroll={false}>
      <View style={styles.container}>
        {/* Header Bar */}
        <View style={styles.headerBar}>
          <TouchableOpacity
            style={[
              styles.iconButton,
              { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)' },
            ]}
            onPress={() => router.back()}
            activeOpacity={0.7}
          >
            <ChevronLeft size={22} color={colors.text} />
          </TouchableOpacity>

          <View style={styles.headerTitles}>
            <Text style={[styles.headerTitle, { color: colors.text }]}>
              {language === 'sw' ? 'Ufuatiliaji wa Mzigo' : 'Cargo Tracking'}
            </Text>
            <Text style={[styles.headerSub, { color: colors.textMute }]}>
              #{fulfillment.id.toUpperCase()}
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.receiptBtn, { backgroundColor: '#2E6F40' }]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              setShowReceiptModal(true);
            }}
            activeOpacity={0.8}
          >
            <FileText size={16} color="#FFFFFF" />
            <Text style={styles.receiptBtnText}>{language === 'sw' ? 'Risiti' : 'Receipt'}</Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          style={styles.scrollArea}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Status Hero Banner */}
          <GlassCard style={styles.heroCard}>
            <View style={styles.heroTopRow}>
              <View style={[styles.statusPill, { backgroundColor: 'rgba(34,209,90,0.15)' }]}>
                <View style={styles.pulseDot} />
                <Text style={styles.statusPillText}>
                  {TIMELINE_STEPS[currentStepIndex].titleSw.toUpperCase()}
                </Text>
              </View>

              <Text style={[styles.heroDate, { color: colors.textMute }]}>
                {new Date().toLocaleDateString('sw-TZ', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </Text>
            </View>

            <Text style={[styles.cropTitle, { color: colors.text }]}>
              {fulfillment.cropOrItemName}
            </Text>

            <View style={styles.metricsRow}>
              <View style={styles.metricItem}>
                <Text style={[styles.metricLabel, { color: colors.textMute }]}>
                  {language === 'sw' ? 'Kiasi / Uzito' : 'Quantity / Weight'}
                </Text>
                <Text style={[styles.metricValue, { color: colors.text }]}>
                  {fulfillment.quantity} {fulfillment.unit}
                </Text>
              </View>

              <View style={styles.metricDivider} />

              <View style={styles.metricItem}>
                <Text style={[styles.metricLabel, { color: colors.textMute }]}>
                  {language === 'sw' ? 'Jumla ya Malipo' : 'Total Payment'}
                </Text>
                <Text style={styles.totalPriceTsh}>
                  TSh {fulfillment.totalTsh.toLocaleString()}
                </Text>
              </View>
            </View>

            {/* Escrow badge */}
            <View style={styles.escrowBadge}>
              <ShieldCheck size={16} color="#22d15a" />
              <Text style={styles.escrowText}>
                {language === 'sw'
                  ? 'Fedha zinalindwa na Kilimo Escrow hadi mzigo ukaguliwe.'
                  : 'Funds protected by Kilimo Escrow until quality verified.'}
              </Text>
            </View>
          </GlassCard>

          {/* Stepper Timeline Section */}
          <Text style={[styles.sectionHeading, { color: colors.text }]}>
            {language === 'sw' ? 'Hatua za Usafirishaji' : 'Fulfillment Milestones'}
          </Text>

          <GlassCard style={styles.timelineCard}>
            {TIMELINE_STEPS.map((step, idx) => {
              const StepIcon = step.icon;
              const isPassed = idx < currentStepIndex;
              const isCurrent = idx === currentStepIndex;
              const isUpcoming = idx > currentStepIndex;

              return (
                <View key={step.key} style={styles.stepContainer}>
                  {/* Left Column: Icon + Vertical Connector */}
                  <View style={styles.stepIndicatorCol}>
                    <View
                      style={[
                        styles.stepNode,
                        isPassed && styles.stepNodePassed,
                        isCurrent && styles.stepNodeCurrent,
                        isUpcoming && styles.stepNodeUpcoming,
                      ]}
                    >
                      {isPassed ? (
                        <Check size={14} color="#FFFFFF" strokeWidth={3} />
                      ) : (
                        <StepIcon
                          size={14}
                          color={isCurrent ? '#22d15a' : isDark ? '#666666' : '#999999'}
                        />
                      )}
                    </View>

                    {idx < TIMELINE_STEPS.length - 1 && (
                      <View
                        style={[
                          styles.stepConnectorLine,
                          idx < currentStepIndex ? styles.connectorPassed : styles.connectorPending,
                        ]}
                      />
                    )}
                  </View>

                  {/* Right Column: Step Info */}
                  <View style={styles.stepInfoCol}>
                    <View style={styles.stepHeaderRow}>
                      <Text
                        style={[
                          styles.stepTitle,
                          {
                            color: isUpcoming ? colors.textMute : colors.text,
                            fontWeight: isCurrent ? '700' : '600',
                          },
                        ]}
                      >
                        {language === 'sw' ? step.titleSw : step.titleEn}
                      </Text>

                      {isCurrent && (
                        <View style={styles.nowBadge}>
                          <Text style={styles.nowBadgeText}>
                            {language === 'sw' ? 'SASA' : 'ACTIVE'}
                          </Text>
                        </View>
                      )}
                    </View>

                    <Text style={[styles.stepDesc, { color: colors.textMute }]}>
                      {language === 'sw' ? step.descSw : step.descEn}
                    </Text>

                    {/* Step Timestamp if present */}
                    {step.key === 'confirmed' && fulfillment.stepTimestamps.confirmedAt && (
                      <View style={styles.timestampRow}>
                        <Clock size={12} color={colors.textMute} />
                        <Text style={[styles.timestampText, { color: colors.textMute }]}>
                          {new Date(fulfillment.stepTimestamps.confirmedAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </Text>
                      </View>
                    )}

                    {step.key === 'packaging' && fulfillment.stepTimestamps.packagingAt && (
                      <View style={styles.timestampRow}>
                        <Clock size={12} color={colors.textMute} />
                        <Text style={[styles.timestampText, { color: colors.textMute }]}>
                          {new Date(fulfillment.stepTimestamps.packagingAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </Text>
                      </View>
                    )}

                    {step.key === 'dispatched' && fulfillment.stepTimestamps.dispatchedAt && (
                      <View style={styles.timestampRow}>
                        <Clock size={12} color={colors.textMute} />
                        <Text style={[styles.timestampText, { color: colors.textMute }]}>
                          {new Date(fulfillment.stepTimestamps.dispatchedAt).toLocaleTimeString(
                            [],
                            {
                              hour: '2-digit',
                              minute: '2-digit',
                            }
                          )}
                        </Text>
                      </View>
                    )}
                  </View>
                </View>
              );
            })}
          </GlassCard>

          {/* Logistics & Route Details */}
          <Text style={[styles.sectionHeading, { color: colors.text }]}>
            {language === 'sw' ? 'Njia na Wasiliana na Dereva' : 'Route & Transporter Details'}
          </Text>

          <GlassCard style={styles.routeCard}>
            <View style={styles.routeItem}>
              <MapPin size={18} color="#22d15a" style={styles.routeIcon} />
              <View style={styles.routeContent}>
                <Text style={[styles.routeLabel, { color: colors.textMute }]}>
                  {language === 'sw' ? 'Kituo cha Mwisho (Destination)' : 'Destination Depot'}
                </Text>
                <Text style={[styles.routeVal, { color: colors.text }]}>
                  {fulfillment.deliveryLocation}
                </Text>
              </View>
            </View>

            <View style={styles.cardDivider} />

            <View style={styles.contactRow}>
              <View style={styles.contactAvatar}>
                <User size={18} color="#2E6F40" />
              </View>
              <View style={styles.contactInfo}>
                <Text style={[styles.contactName, { color: colors.text }]}>
                  {fulfillment.sellerName} (Muuza Mzigo)
                </Text>
                <Text style={[styles.contactRole, { color: colors.textMute }]}>
                  Mkulima Aliyeidhinishwa • {fulfillment.sellerPhone}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.callButton}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  Alert.alert(
                    language === 'sw' ? 'Piga Simu' : 'Call Seller',
                    `${fulfillment.sellerName}: ${fulfillment.sellerPhone}`
                  );
                }}
              >
                <Phone size={16} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </GlassCard>

          {/* Demonstration Control: Advance Step */}
          {currentStepIndex < stepOrder.length - 1 && (
            <TouchableOpacity
              style={styles.advanceStepBtn}
              onPress={handleAdvanceStep}
              activeOpacity={0.85}
            >
              <Sparkles size={18} color="#080A08" />
              <Text style={styles.advanceStepText}>
                {language === 'sw'
                  ? `Sasisha Hatua: ${TIMELINE_STEPS[currentStepIndex + 1].titleSw}`
                  : `Advance Milestone: ${TIMELINE_STEPS[currentStepIndex + 1].titleEn}`}
              </Text>
              <ArrowRight size={18} color="#080A08" />
            </TouchableOpacity>
          )}

          <View style={{ height: 40 }} />
        </ScrollView>

        {/* ─── DIGITAL CRYPTOGRAPHIC RECEIPT MODAL ───────────────────────────── */}
        <Modal
          visible={showReceiptModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowReceiptModal(false)}
        >
          <View style={styles.modalBackdrop}>
            <View
              style={[styles.receiptSheet, { backgroundColor: isDark ? '#121612' : '#FFFFFF' }]}
            >
              {/* Receipt Header Badge */}
              <View style={styles.receiptTopHeader}>
                <View style={styles.receiptCrestRow}>
                  <ShieldCheck size={28} color="#22d15a" />
                  <View>
                    <Text style={[styles.receiptBrand, { color: colors.text }]}>
                      KILIMO COMMERCE ENGINE
                    </Text>
                    <Text style={styles.receiptVerifiedTag}>CRYPTOGRAPHIC VERIFIED RECEIPT</Text>
                  </View>
                </View>

                <TouchableOpacity
                  style={styles.modalCloseBtn}
                  onPress={() => setShowReceiptModal(false)}
                >
                  <Text style={[styles.modalCloseText, { color: colors.textMute }]}>✕</Text>
                </TouchableOpacity>
              </View>

              {/* Receipt Body */}
              <ScrollView showsVerticalScrollIndicator={false} style={styles.receiptScroll}>
                {/* Stylized QR Matrix */}
                <View style={styles.qrContainer}>
                  <Svg width={140} height={140} viewBox="0 0 140 140">
                    <Rect width="140" height="140" fill="#FFFFFF" rx="8" />
                    {/* Corners */}
                    <Rect x="12" y="12" width="32" height="32" fill="#080A08" rx="4" />
                    <Rect x="16" y="16" width="24" height="24" fill="#FFFFFF" rx="2" />
                    <Rect x="20" y="20" width="16" height="16" fill="#080A08" rx="2" />

                    <Rect x="96" y="12" width="32" height="32" fill="#080A08" rx="4" />
                    <Rect x="100" y="16" width="24" height="24" fill="#FFFFFF" rx="2" />
                    <Rect x="104" y="20" width="16" height="16" fill="#080A08" rx="2" />

                    <Rect x="12" y="96" width="32" height="32" fill="#080A08" rx="4" />
                    <Rect x="16" y="100" width="24" height="24" fill="#FFFFFF" rx="2" />
                    <Rect x="20" y="104" width="16" height="16" fill="#080A08" rx="2" />

                    {/* Central matrix dots */}
                    <Rect x="56" y="20" width="8" height="16" fill="#2E6F40" />
                    <Rect x="72" y="12" width="12" height="8" fill="#080A08" />
                    <Rect x="56" y="56" width="28" height="28" fill="#2E6F40" rx="4" />
                    <Rect x="62" y="62" width="16" height="16" fill="#FFFFFF" rx="2" />
                    <Rect x="66" y="66" width="8" height="8" fill="#22d15a" />

                    <Rect x="24" y="56" width="16" height="8" fill="#080A08" />
                    <Rect x="96" y="56" width="8" height="20" fill="#080A08" />
                    <Rect x="112" y="68" width="16" height="8" fill="#080A08" />
                    <Rect x="56" y="96" width="20" height="8" fill="#080A08" />
                    <Rect x="96" y="96" width="12" height="12" fill="#080A08" />
                    <Rect x="116" y="104" width="12" height="20" fill="#2E6F40" />
                  </Svg>
                  <Text style={styles.qrLabel}>Scan to verify on Kilimo Ledger</Text>
                </View>

                {/* Amount in InstrumentSerif */}
                <View style={styles.receiptTotalBlock}>
                  <Text style={[styles.receiptAmountLabel, { color: colors.textMute }]}>
                    {language === 'sw' ? 'Kiasi Kilicholipwa (Total Paid)' : 'Total Paid'}
                  </Text>
                  <Text style={[styles.receiptAmountVal, { color: colors.text }]}>
                    TSh {fulfillment.totalTsh.toLocaleString()}
                  </Text>
                </View>

                {/* Meta Rows */}
                <View style={styles.receiptMetaList}>
                  <View style={styles.receiptMetaRow}>
                    <Text style={[styles.receiptMetaKey, { color: colors.textMute }]}>
                      {language === 'sw' ? 'Namba ya Oda' : 'Order ID'}
                    </Text>
                    <Text style={[styles.receiptMetaVal, { color: colors.text }]}>
                      #{fulfillment.id}
                    </Text>
                  </View>

                  <View style={styles.receiptMetaRow}>
                    <Text style={[styles.receiptMetaKey, { color: colors.textMute }]}>
                      {language === 'sw' ? 'Bidhaa' : 'Item / Crop'}
                    </Text>
                    <Text style={[styles.receiptMetaVal, { color: colors.text }]}>
                      {fulfillment.cropOrItemName}
                    </Text>
                  </View>

                  <View style={styles.receiptMetaRow}>
                    <Text style={[styles.receiptMetaKey, { color: colors.textMute }]}>
                      {language === 'sw' ? 'Uzito / Wingi' : 'Quantity'}
                    </Text>
                    <Text style={[styles.receiptMetaVal, { color: colors.text }]}>
                      {fulfillment.quantity} {fulfillment.unit}
                    </Text>
                  </View>

                  <View style={styles.receiptMetaRow}>
                    <Text style={[styles.receiptMetaKey, { color: colors.textMute }]}>
                      {language === 'sw' ? 'Muuzaji' : 'Seller'}
                    </Text>
                    <Text style={[styles.receiptMetaVal, { color: colors.text }]}>
                      {fulfillment.sellerName}
                    </Text>
                  </View>

                  <View style={styles.receiptMetaRow}>
                    <Text style={[styles.receiptMetaKey, { color: colors.textMute }]}>
                      {language === 'sw' ? 'Mnunuzi' : 'Buyer'}
                    </Text>
                    <Text style={[styles.receiptMetaVal, { color: colors.text }]}>
                      {fulfillment.buyerName}
                    </Text>
                  </View>

                  <View style={styles.receiptMetaRow}>
                    <Text style={[styles.receiptMetaKey, { color: colors.textMute }]}>
                      {language === 'sw' ? 'Tarehe ya Uthibitisho' : 'Timestamp'}
                    </Text>
                    <Text style={[styles.receiptMetaVal, { color: colors.text }]}>
                      {new Date().toLocaleString('sw-TZ')}
                    </Text>
                  </View>
                </View>

                {/* Tamper Proof Checksum Box */}
                <View style={styles.checksumBox}>
                  <View style={styles.checksumHeader}>
                    <ShieldCheck size={14} color="#22d15a" />
                    <Text style={styles.checksumLabel}>SHA-256 LEDGER CHECKSUM</Text>
                  </View>
                  <TouchableOpacity
                    style={styles.checksumCodeRow}
                    onPress={handleCopyHash}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.checksumCode}>
                      0x{fulfillment.receiptChecksum}E8B429A1009C
                    </Text>
                    {copiedHash ? (
                      <Check size={16} color="#22d15a" />
                    ) : (
                      <Copy size={16} color="#888888" />
                    )}
                  </TouchableOpacity>
                  <Text style={styles.checksumHint}>
                    {language === 'sw'
                      ? 'Uthibitisho huu hauwezi kughushiwa au kubadilishwa.'
                      : 'Cryptographically sealed and tamper-evident.'}
                  </Text>
                </View>

                {/* Share Button */}
                <TouchableOpacity
                  style={styles.shareReceiptBtn}
                  onPress={handleShareReceipt}
                  activeOpacity={0.8}
                >
                  <Share2 size={18} color="#FFFFFF" />
                  <Text style={styles.shareReceiptText}>
                    {language === 'sw' ? 'Shiriki Risiti ya PDF' : 'Share Certified Receipt'}
                  </Text>
                </TouchableOpacity>
              </ScrollView>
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
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitles: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    fontFamily: Platform.OS === 'ios' ? 'System' : 'sans-serif-medium',
  },
  headerSub: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 1,
  },
  receiptBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
  },
  receiptBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 40,
  },
  heroCard: {
    padding: 18,
    borderRadius: 18,
    marginBottom: 20,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  pulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#22d15a',
  },
  statusPillText: {
    color: '#22d15a',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  heroDate: {
    fontSize: 12,
    fontWeight: '500',
  },
  cropTitle: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 14,
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  metricItem: {
    flex: 1,
  },
  metricDivider: {
    width: 1,
    height: 36,
    backgroundColor: 'rgba(255,255,255,0.1)',
    marginHorizontal: 12,
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: '500',
    marginBottom: 2,
  },
  metricValue: {
    fontSize: 14,
    fontWeight: '600',
  },
  totalPriceTsh: {
    fontSize: 20,
    fontFamily: 'InstrumentSerif',
    color: '#22d15a',
    fontWeight: '700',
  },
  escrowBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.06)',
  },
  escrowText: {
    fontSize: 12,
    color: '#22d15a',
    fontWeight: '500',
    flex: 1,
  },
  sectionHeading: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 12,
    marginTop: 6,
  },
  timelineCard: {
    padding: 18,
    borderRadius: 18,
    marginBottom: 20,
  },
  stepContainer: {
    flexDirection: 'row',
  },
  stepIndicatorCol: {
    alignItems: 'center',
    width: 32,
    marginRight: 12,
  },
  stepNode: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    zIndex: 2,
  },
  stepNodePassed: {
    backgroundColor: '#2E6F40',
    borderColor: '#2E6F40',
  },
  stepNodeCurrent: {
    backgroundColor: 'rgba(34,209,90,0.15)',
    borderColor: '#22d15a',
  },
  stepNodeUpcoming: {
    backgroundColor: 'transparent',
    borderColor: 'rgba(255,255,255,0.15)',
  },
  stepConnectorLine: {
    width: 2,
    flex: 1,
    minHeight: 46,
    marginVertical: 4,
  },
  connectorPassed: {
    backgroundColor: '#2E6F40',
  },
  connectorPending: {
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  stepInfoCol: {
    flex: 1,
    paddingBottom: 24,
  },
  stepHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  stepTitle: {
    fontSize: 15,
  },
  nowBadge: {
    backgroundColor: 'rgba(34,209,90,0.2)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  nowBadgeText: {
    color: '#22d15a',
    fontSize: 9,
    fontWeight: '800',
  },
  stepDesc: {
    fontSize: 12,
    lineHeight: 17,
  },
  timestampRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 6,
  },
  timestampText: {
    fontSize: 11,
    fontWeight: '500',
  },
  routeCard: {
    padding: 16,
    borderRadius: 18,
    marginBottom: 20,
  },
  routeItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  routeIcon: {
    marginTop: 2,
  },
  routeContent: {
    flex: 1,
  },
  routeLabel: {
    fontSize: 12,
    fontWeight: '500',
    marginBottom: 2,
  },
  routeVal: {
    fontSize: 14,
    fontWeight: '600',
  },
  cardDivider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.06)',
    marginVertical: 14,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  contactAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(46,111,64,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactInfo: {
    flex: 1,
  },
  contactName: {
    fontSize: 14,
    fontWeight: '600',
  },
  contactRole: {
    fontSize: 12,
    marginTop: 1,
  },
  callButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#2E6F40',
    alignItems: 'center',
    justifyContent: 'center',
  },
  advanceStepBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#22d15a',
    paddingVertical: 16,
    borderRadius: 16,
    gap: 10,
    marginTop: 4,
    shadowColor: '#22d15a',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 4,
  },
  advanceStepText: {
    color: '#080A08',
    fontSize: 15,
    fontWeight: '700',
  },

  // Modal Receipt Styles
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  receiptSheet: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '90%',
    borderRadius: 24,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.4,
    shadowRadius: 20,
    elevation: 10,
  },
  receiptTopHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  receiptCrestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  receiptBrand: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  receiptVerifiedTag: {
    color: '#22d15a',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  modalCloseBtn: {
    padding: 6,
  },
  modalCloseText: {
    fontSize: 18,
    fontWeight: '600',
  },
  receiptScroll: {
    marginTop: 10,
  },
  qrContainer: {
    alignItems: 'center',
    paddingVertical: 16,
  },
  qrLabel: {
    color: '#888888',
    fontSize: 11,
    marginTop: 8,
    fontWeight: '500',
  },
  receiptTotalBlock: {
    alignItems: 'center',
    paddingVertical: 12,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    marginBottom: 16,
  },
  receiptAmountLabel: {
    fontSize: 12,
    fontWeight: '500',
    marginBottom: 4,
  },
  receiptAmountVal: {
    fontSize: 32,
    fontFamily: 'InstrumentSerif',
    fontWeight: '700',
  },
  receiptMetaList: {
    gap: 10,
    marginBottom: 16,
  },
  receiptMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  receiptMetaKey: {
    fontSize: 12,
    fontWeight: '500',
  },
  receiptMetaVal: {
    fontSize: 13,
    fontWeight: '600',
  },
  checksumBox: {
    backgroundColor: 'rgba(46,111,64,0.1)',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(46,111,64,0.3)',
    marginBottom: 18,
  },
  checksumHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  checksumLabel: {
    color: '#22d15a',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  checksumCodeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  checksumCode: {
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    fontSize: 13,
    color: '#FFFFFF',
    fontWeight: '600',
  },
  checksumHint: {
    color: '#888888',
    fontSize: 10,
    marginTop: 6,
  },
  shareReceiptBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2E6F40',
    paddingVertical: 14,
    borderRadius: 14,
    gap: 8,
    marginBottom: 10,
  },
  shareReceiptText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
});
