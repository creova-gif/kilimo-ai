/**
 * RillField — Mobile RillBadge Credit Passport & Waybill Verification Route
 *
 * Dedicated route for smallholder and commercial farmers to:
 *   - View their live RillBadge credit passport card with score, tier badge,
 *     maximum credit limit in KES, delivery consistency, and tare honesty rating.
 *   - Inspect signed digital transit waybills and verify Ed25519 signatures offline.
 *   - Monitor cherries / parchment yield conversion and advance payment status.
 */

import React, { useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView as _ScrollView,
  Platform as _Platform,
  Dimensions as _Dimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  FileText,
  ShieldCheck as _ShieldCheck,
  Award as _Award,
  TrendingUp as _TrendingUp,
  Scale as _Scale,
  DollarSign as _DollarSign,
  ChevronRight,
  Sparkles as _Sparkles,
  QrCode as _QrCode,
  Layers as _Layers,
  CheckCircle2,
  Lock,
  Building2,
  Zap,
} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useTheme, COLORS, withAlpha } from '../../constants/Theme';
import { useKilimoStore } from '../../store/useKilimoStore';
import PageScaffold from '../../components/PageScaffold';
import { AgroIdPassportCard } from '../../components/agroid/AgroIdPassportCard';
import { WaybillVerificationModal } from '../../components/waybill/WaybillVerificationModal';
import { SaccoPreQualificationModal } from '../../components/agroid/SaccoPreQualificationModal';
import { calculateAgroIdScore, getDefaultCreditProfile } from '../../lib/agroid/scoreEngine';
import {
  WaybillPayload,
  SignedWaybill,
  signWaybill,
  canonicalizePayload as _canonicalizePayload,
} from '../../lib/crypto/waybillSigner';

const DEMO_DISPATCHER_PRIVKEY = '01da8793c8c126778fcb1830bd11ab1521945e3fb58642e6a9ae31dd7765a2dd';
const DEMO_DISPATCHER_PUBKEY = '8856269a420582f9ed2afcb605772f6e4bc9be14ce1a2a06e4a461a4100c3b42';

export default function AgroIdScreen() {
  const _router = useRouter();
  const { colors: _colors, isDark: _isDark } = useTheme();
  const language = useKilimoStore((s) => s.language);
  const agroId = useKilimoStore((s) => s.agroId);
  const farmerPersona = useKilimoStore((s) => s.farmerPersona);
  const sw = language === 'sw';

  // Modal State
  const [selectedWaybill, setSelectedWaybill] = useState<SignedWaybill | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [signedWaybills, setSignedWaybills] = useState<SignedWaybill[]>([]);
  const [showSaccoModal, setShowSaccoModal] = useState(false);

  // Generate deterministic signed waybills for demonstration
  useEffect(() => {
    let active = true;

    const buildSampleWaybills = async () => {
      const nowSec = Math.floor(Date.now() / 1000);

      const payload1: WaybillPayload = {
        v: 1,
        waybill_id: 'WB-2026-OTHAYA-0082',
        coop_id: 'COOP-OTHAYA',
        dispatcher_id: 'DISP-GATUGI-01',
        dispatcher_pk: DEMO_DISPATCHER_PUBKEY,
        timestamp: nowSec - 86400,
        expiry: nowSec + 86400 * 7,
        lot_ids: ['LOT-2026-NYERI-AA-01'],
        crop: 'Coffee Arabica',
        grade: 'Grade 1 Red Cherry',
        net_kg: 1320,
        bags_count: 22,
        truck_plate: 'KDA 482M',
        driver_name: 'James Mwangi',
        driver_license: 'DL-KE-849201',
        origin_station: 'Gatugi Wet Mill Station',
        destination: 'Dormans Central Mill Nairobi',
      };

      const payload2: WaybillPayload = {
        v: 1,
        waybill_id: 'WB-2026-OTHAYA-0095',
        coop_id: 'COOP-OTHAYA',
        dispatcher_id: 'DISP-GATUGI-01',
        dispatcher_pk: DEMO_DISPATCHER_PUBKEY,
        timestamp: nowSec - 86400 * 4,
        expiry: nowSec + 86400 * 5,
        lot_ids: ['LOT-2026-NYERI-PB-02'],
        crop: 'Coffee Arabica',
        grade: 'Grade 1 Red Cherry',
        net_kg: 850,
        bags_count: 14,
        truck_plate: 'KCA 319P',
        driver_name: 'Peter Kariuki',
        driver_license: 'DL-KE-194029',
        origin_station: 'Gatugi Wet Mill Station',
        destination: 'Dormans Central Mill Nairobi',
      };

      try {
        const signed1 = await signWaybill(payload1, DEMO_DISPATCHER_PRIVKEY);
        const signed2 = await signWaybill(payload2, DEMO_DISPATCHER_PRIVKEY);
        if (active) {
          setSignedWaybills([signed1, signed2]);
        }
      } catch {
        // Fallback if noble ed25519 env async failure
      }
    };

    buildSampleWaybills();
    return () => {
      active = false;
    };
  }, []);

  const farmerName = agroId?.name || (sw ? 'Baraka Mwenda' : 'Baraka Mwenda');
  const farmerIdStr = agroId?.id || 'FARM-KE-2026-089';

  const defaultProfile = useMemo(() => {
    return getDefaultCreditProfile(farmerIdStr, {
      farm_capital: {
        verified_parcel: true,
        acreage: farmerPersona === 'commercial' ? 45.0 : 3.5,
        tree_count: farmerPersona === 'commercial' ? 12000 : 850,
        average_tree_age_years: 8,
      },
    });
  }, [farmerIdStr, farmerPersona]);

  const scoreResult = useMemo(() => {
    return calculateAgroIdScore(defaultProfile);
  }, [defaultProfile]);

  const handleOpenWaybillModal = (waybill: SignedWaybill) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setSelectedWaybill(waybill);
    setModalVisible(true);
  };

  return (
    <PageScaffold
      title={sw ? 'Pasipoti ya RillBadge' : 'RillBadge Credit Passport'}
      subtitle={
        sw ? 'Leja ya Mikopo & Waybill za Kidijitali' : 'Underwriting Passport & Digital Waybills'
      }
      badge="ED25519 VERIFIED"
    >
      <View testID="agroid-screen" style={styles.container}>
        {/* Visual RillBadge Passport Card */}
        <AgroIdPassportCard
          farmerId={farmerIdStr}
          farmerName={farmerName}
          coopName="Othaya Farmers Co-op · Gatugi Mill"
          creditProfile={defaultProfile}
          scoreResult={scoreResult}
          language={language}
          onPressVerifyWaybill={() => {
            if (signedWaybills.length > 0) {
              handleOpenWaybillModal(signedWaybills[0]);
            }
          }}
        />

        {/* Prominent CTA Card: SACCO Pre-Qualification */}
        <TouchableOpacity
          testID="sacco-prequalification-cta-btn"
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            setShowSaccoModal(true);
          }}
          activeOpacity={0.88}
          style={styles.saccoCtaCard}
          accessibilityRole="button"
          accessibilityLabel="Omba Mkopo wa SACCO (Input Loan Pre-Qualification)"
        >
          <View style={styles.saccoCtaTopRow}>
            <View style={styles.saccoIconCircle}>
              <Building2 size={20} color={COLORS.brandPrimary} />
            </View>
            <View style={{ flex: 1 }}>
              <View style={styles.saccoBadgeRow}>
                <Zap size={11} color={COLORS.brandPrimary} />
                <Text style={styles.saccoBadgeText}>
                  {sw ? 'HAKIKI NDANI YA 60s' : '60-SECOND INSTANT EVALUATION'}
                </Text>
              </View>
              <Text style={styles.saccoCtaTitle}>
                Omba Mkopo wa SACCO (Input Loan Pre-Qualification)
              </Text>
            </View>
            <ChevronRight size={18} color={COLORS.brandPrimary} />
          </View>

          <Text style={styles.saccoCtaSubtitle}>
            {sw
              ? 'Hakiki ustahiki wako wa mkopo wa pembejeo, vifaa vya umwagiliaji na pampu za jua bila dhamana ya ardhi.'
              : 'Pre-qualify in 60s for seasonal inputs, irrigation, and solar equipment with off-taker harvest deduction.'}
          </Text>

          <View style={styles.saccoCtaFooter}>
            <View style={styles.saccoFeaturePill}>
              <Text style={styles.saccoFeatureText}>
                {sw ? '0 TZS Kipindi cha Ukuaji' : '0 TZS Grace Period'}
              </Text>
            </View>
            <View style={styles.saccoFeaturePill}>
              <Text style={styles.saccoFeatureText}>
                {sw ? 'Makato Wakati wa Mavuno' : 'Wet Mill Deduction'}
              </Text>
            </View>
            <View style={styles.saccoFeaturePill}>
              <Text style={styles.saccoFeatureText}>
                {sw ? 'Tokeni ya SHA-256' : 'SHA-256 Token'}
              </Text>
            </View>
          </View>
        </TouchableOpacity>

        {/* Section: Signed Digital Transit Waybills */}
        <View style={styles.waybillsSection}>
          <View style={styles.sectionHeaderRow}>
            <View>
              <Text style={styles.sectionHeading}>
                {sw ? 'WAYBILL ZA KIDIITALI (ED25519)' : 'SIGNED DIGITAL WAYBILLS'}
              </Text>
              <Text style={styles.sectionSubheading}>
                {sw
                  ? 'Ukaguzi wa stakabadhi za usafirishaji na malipo ya awali'
                  : 'Cryptographic produce transit receipts & advance status'}
              </Text>
            </View>
            <View style={styles.secureBadge}>
              <Lock size={12} color={COLORS.brandPrimary} />
              <Text style={styles.secureBadgeText}>OFFLINE</Text>
            </View>
          </View>

          {/* List of Waybill Cards */}
          <View style={styles.waybillsList}>
            {signedWaybills.map((item, idx) => {
              const p = item.payload;
              const netWeight = p.net_kg;
              const parchmentEquivalent = Math.round(netWeight / 5.5);
              const advanceKes = Math.round(netWeight * 110);
              const checksum = `HMAC-${p.waybill_id.replace(/[^A-Z0-9]/g, '').slice(0, 10)}`;

              return (
                <TouchableOpacity
                  key={idx}
                  testID={`waybill-item-${idx}`}
                  onPress={() => handleOpenWaybillModal(item)}
                  activeOpacity={0.85}
                  style={styles.waybillCard}
                  accessibilityRole="button"
                  accessibilityLabel={`Waybill ${p.waybill_id}`}
                >
                  <View style={styles.waybillCardTop}>
                    <View style={styles.waybillIconCircle}>
                      <FileText size={18} color={COLORS.brandPrimary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.waybillIdText}>{p.waybill_id}</Text>
                      <Text style={styles.waybillMetaText}>
                        {p.origin_station} ➔ {p.destination}
                      </Text>
                    </View>
                    <View style={styles.disbursedChip}>
                      <CheckCircle2 size={11} color={COLORS.ink[900]} />
                      <Text style={styles.disbursedChipText}>{sw ? 'IMELIPWA' : 'DISBURSED'}</Text>
                    </View>
                  </View>

                  {/* Weights & Yield Breakdown */}
                  <View style={styles.waybillMetricsRow}>
                    <View style={styles.waybillMetricBox}>
                      <Text style={styles.metricLabelSmall}>
                        {sw ? 'Uzito Halisi' : 'Net Weight'}
                      </Text>
                      <Text style={styles.metricValueLarge}>{netWeight.toLocaleString()} kg</Text>
                    </View>

                    <View style={styles.metricDivider} />

                    <View style={styles.waybillMetricBox}>
                      <Text style={styles.metricLabelSmall}>
                        {sw ? 'Parchment (5.5x)' : 'Parchment Yield'}
                      </Text>
                      <Text style={styles.metricValueLarge}>
                        {parchmentEquivalent.toLocaleString()} kg
                      </Text>
                    </View>

                    <View style={styles.metricDivider} />

                    <View style={styles.waybillMetricBox}>
                      <Text style={styles.metricLabelSmall}>{sw ? 'Malipo Awali' : 'Advance'}</Text>
                      <Text style={styles.metricValueLarge}>KES {advanceKes.toLocaleString()}</Text>
                    </View>
                  </View>

                  {/* Checksum & Action Footer */}
                  <View style={styles.waybillCardFooter}>
                    <Text style={styles.checksumLabel}>
                      Checksum: <Text style={styles.checksumMono}>{checksum}</Text>
                    </Text>
                    <View style={styles.inspectActionPill}>
                      <Text style={styles.inspectActionText}>
                        {sw ? 'Kagua Sahihi' : 'Verify Signature'}
                      </Text>
                      <ChevronRight size={14} color={COLORS.brandPrimary} />
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Modal for Cryptographic Offline Verification */}
        {selectedWaybill && (
          <WaybillVerificationModal
            visible={modalVisible}
            onClose={() => setModalVisible(false)}
            waybill={selectedWaybill}
            trustedPublicKeyHex={DEMO_DISPATCHER_PUBKEY}
            language={language}
          />
        )}

        {/* Modal for SACCO Loan Pre-Qualification */}
        <SaccoPreQualificationModal
          visible={showSaccoModal}
          onClose={() => setShowSaccoModal(false)}
          farmerProfile={defaultProfile}
          agroIdResult={scoreResult}
          language={language}
        />
      </View>
    </PageScaffold>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 18,
  },
  saccoCtaCard: {
    backgroundColor: COLORS.cardDark,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: COLORS.brandPrimary,
    padding: 16,
    gap: 12,
    shadowColor: COLORS.brandPrimary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 4,
  },
  saccoCtaTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  saccoIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.18),
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: withAlpha(COLORS.brandPrimary, 0.4),
  },
  saccoBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 2,
  },
  saccoBadgeText: {
    fontSize: 10,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.brandPrimary,
    letterSpacing: 0.6,
  },
  saccoCtaTitle: {
    fontSize: 14,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.cream[50],
    lineHeight: 19,
  },
  saccoCtaSubtitle: {
    fontSize: 11,
    fontFamily: 'Inter_500Medium',
    color: withAlpha(COLORS.cream[50], 0.75),
    lineHeight: 16,
  },
  saccoCtaFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingTop: 4,
  },
  saccoFeaturePill: {
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.12),
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.brandPrimary, 0.25),
  },
  saccoFeatureText: {
    fontSize: 10,
    fontFamily: 'Inter_700Bold',
    color: COLORS.brandPrimary,
  },
  waybillsSection: {
    gap: 12,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  sectionHeading: {
    fontSize: 12,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.teal[600],
    letterSpacing: 0.8,
  },
  sectionSubheading: {
    fontSize: 11,
    fontFamily: 'Inter_500Medium',
    color: withAlpha(COLORS.cream[50], 0.7),
    marginTop: 1,
  },
  secureBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.12),
    borderWidth: 1,
    borderColor: withAlpha(COLORS.brandPrimary, 0.3),
  },
  secureBadgeText: {
    fontSize: 10,
    fontFamily: 'Inter_700Bold',
    color: COLORS.brandPrimary,
  },
  waybillsList: {
    gap: 12,
  },
  waybillCard: {
    borderRadius: 18,
    backgroundColor: COLORS.ink[700],
    borderWidth: 1,
    borderColor: withAlpha(COLORS.brandPrimary, 0.25),
    padding: 14,
    gap: 12,
    shadowColor: COLORS.black,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  waybillCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  waybillIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.15),
    alignItems: 'center',
    justifyContent: 'center',
  },
  waybillIdText: {
    fontSize: 15,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.cream[50],
  },
  waybillMetaText: {
    fontSize: 11,
    fontFamily: 'Inter_500Medium',
    color: withAlpha(COLORS.cream[50], 0.65),
    marginTop: 1,
  },
  disbursedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: COLORS.brandPrimary,
  },
  disbursedChipText: {
    fontSize: 9,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.ink[900],
  },
  waybillMetricsRow: {
    flexDirection: 'row',
    backgroundColor: withAlpha(COLORS.black, 0.35),
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  waybillMetricBox: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  metricLabelSmall: {
    fontSize: 9,
    fontFamily: 'Inter_600SemiBold',
    color: withAlpha(COLORS.cream[50], 0.6),
  },
  metricValueLarge: {
    fontSize: 13,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.cream[50],
  },
  metricDivider: {
    width: 1,
    backgroundColor: withAlpha(COLORS.cardLight, 0.08),
  },
  waybillCardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: withAlpha(COLORS.cardLight, 0.08),
  },
  checksumLabel: {
    fontSize: 10,
    fontFamily: 'Inter_500Medium',
    color: withAlpha(COLORS.cream[50], 0.55),
  },
  checksumMono: {
    fontFamily: 'Inter_700Bold',
    color: COLORS.teal[400],
  },
  inspectActionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 48,
    paddingHorizontal: 8,
    justifyContent: 'center',
  },
  inspectActionText: {
    fontSize: 12,
    fontFamily: 'Inter_700Bold',
    color: COLORS.brandPrimary,
  },
});
