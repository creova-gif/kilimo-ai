/**
 * Kilimo AI — Mobile VRA Prescription Card
 *
 * Implements the precision agronomy & variable rate application interface:
 *   - Integrates with generateVraPrescription from lib/precision/vraEngine.ts
 *   - Displays multi-zone soil productivity (Low/Medium/High vigor tiers)
 *   - Soil pH status with automatic Agricultural Lime (CaCO3) alert when pH < 5.3
 *   - Recommended fertilizer blends (DAP, CAN, NPK 17:17:17, Lime) in kg & bags
 *   - Total estimated input investment budget in KES
 *   - Sunlight-legible CREOVA luxury agritech theme with >=48dp touch targets
 */

import React, { useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, StyleProp, ViewStyle } from 'react-native';
import {
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  Share2,
  Layers as _Layers,
  TrendingDown,
  DollarSign as _DollarSign,
  Scale as _Scale,
  Leaf as _Leaf,
  Info as _Info,
} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useTheme, COLORS, withAlpha } from '../../constants/Theme';
import { useKilimoStore } from '../../store/useKilimoStore';
import {
  generateVraPrescription,
  calculateFertilizerBlends,
  calculateLimeRequirement as _calculateLimeRequirement,
  CropVraType,
  GridSample,
  VraPrescriptionSummary,
  VraPrescriptionZone,
} from '../../lib/precision/vraEngine';

export interface VraPrescriptionCardProps {
  farmId?: string;
  blockName?: string;
  crop?: CropVraType;
  samples?: GridSample[];
  soilPh?: number;
  targetYieldBagsPerHa?: number;
  prescriptionSummary?: VraPrescriptionSummary;
  onPressShare?: (summaryText: string) => void;
  onPressZoneDetails?: (zone: VraPrescriptionZone) => void;
  language?: 'sw' | 'en';
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

// Default 6-cell calibration grid for field simulation
const DEFAULT_SAMPLES: GridSample[] = [
  { cell_id: 'c1', lat: -0.421, lon: 36.951, ndvi: 0.72 },
  { cell_id: 'c2', lat: -0.421, lon: 36.952, ndvi: 0.68 },
  { cell_id: 'c3', lat: -0.422, lon: 36.951, ndvi: 0.54 },
  { cell_id: 'c4', lat: -0.422, lon: 36.952, ndvi: 0.49 },
  { cell_id: 'c5', lat: -0.423, lon: 36.951, ndvi: 0.36 },
  { cell_id: 'c6', lat: -0.423, lon: 36.952, ndvi: 0.14 },
];

export const VraPrescriptionCard: React.FC<VraPrescriptionCardProps> = ({
  farmId = 'ESTATE-OTHAYA-01',
  blockName = 'Block A · SL28 Arabica',
  crop = 'coffee',
  samples = DEFAULT_SAMPLES,
  soilPh = 4.8, // Default acidic soil triggering lime requirement alert
  targetYieldBagsPerHa = 25,
  prescriptionSummary: propSummary,
  onPressShare,
  onPressZoneDetails,
  language: propLanguage,
  style,
  testID = 'vra-prescription-card',
}) => {
  const { colors: _colors, isDark: _isDark } = useTheme();
  const storeLanguage = useKilimoStore((s) => s.language);
  const language = propLanguage || storeLanguage || 'en';
  const sw = language === 'sw';

  // Compute or reuse VRA prescription
  const summary: VraPrescriptionSummary = useMemo(() => {
    if (propSummary) return propSummary;
    return generateVraPrescription(farmId, crop, samples, 0.25);
  }, [propSummary, farmId, crop, samples]);

  // Compute fertilizer blends, costs in KES, and lime requirements
  const blendsResult = useMemo(() => {
    return calculateFertilizerBlends(summary, soilPh, targetYieldBagsPerHa);
  }, [summary, soilPh, targetYieldBagsPerHa]);

  const limeReq = blendsResult.limeRequirement;

  const handleShare = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const text = `KILIMO AI — VRA PRESCRIPTION\n${blockName} (${summary.total_area_hectares} Ha)\nSoil pH: ${soilPh} (${limeReq.isRequired ? 'LIME REQUIRED' : 'OPTIMAL'})\nTotal N: ${summary.total_nitrogen_kg} kg (Saved ${summary.nitrogen_saved_kg} kg)\nEstimated Cost: KES ${blendsResult.totalInputCostKes.toLocaleString()}\nLime Needed: ${limeReq.totalLimeKg.toLocaleString()} kg (${limeReq.bags50kg} bags)`;
    if (onPressShare) {
      onPressShare(text);
    }
  };

  return (
    <View testID={testID} style={[styles.cardContainer, style]}>
      {/* Header Band */}
      <View style={styles.headerBand}>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Sparkles size={14} color={COLORS.brandPrimary} />
            <Text style={styles.microHeaderTitle}>
              {sw ? 'KILIMO AI · KILIMO CHA USAHIHI (VRA)' : 'KILIMO AI · PRECISION AGRONOMY (VRA)'}
            </Text>
          </View>
          <Text testID="vra-block-title" style={styles.blockTitle}>
            {blockName}
          </Text>
          <Text style={styles.blockMeta}>
            {summary.total_area_hectares} Hectares • {crop.toUpperCase()} • {targetYieldBagsPerHa}{' '}
            {sw ? 'Magunia/Ha' : 'Bags/Ha Target'}
          </Text>
        </View>

        {/* Share / Export Action (Touch Target >= 48dp) */}
        <TouchableOpacity
          testID="vra-share-prescription-btn"
          onPress={handleShare}
          style={styles.shareBtn}
          accessibilityRole="button"
          accessibilityLabel={sw ? 'Shiriki Dawa ya VRA' : 'Share VRA Prescription'}
        >
          <Share2 size={18} color={COLORS.cream[50]} />
          <Text style={styles.shareBtnText}>{sw ? 'Shiriki' : 'Share'}</Text>
        </TouchableOpacity>
      </View>

      {/* Soil pH Status & Agricultural Lime (CaCO3) Alert Section */}
      <View style={styles.sectionContainer}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>
            {sw ? 'HALI YA TINDIKALI (SOIL pH)' : 'SOIL pH & ACIDITY STATUS'}
          </Text>
          <View
            style={[
              styles.phStatusChip,
              soilPh < 5.3 ? styles.phStatusChipAcidic : styles.phStatusChipOptimal,
            ]}
          >
            <Text
              testID="soil-ph-value-text"
              style={[
                styles.phStatusChipText,
                soilPh < 5.3 ? styles.phStatusTextAcidic : styles.phStatusTextOptimal,
              ]}
            >
              pH {soilPh} • {soilPh < 5.3 ? (sw ? 'Tindikali' : 'Acidic') : sw ? 'Safi' : 'Optimal'}
            </Text>
          </View>
        </View>

        {/* Conditional Lime Requirement Alert (triggers when pH < 5.3) */}
        {limeReq.isRequired ? (
          <View testID="lime-requirement-alert" style={styles.limeAlertBox}>
            <View style={styles.limeAlertTop}>
              <View style={styles.limeAlertIconWrap}>
                <AlertTriangle size={18} color={COLORS.red[800]} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.limeAlertTitle}>
                  {sw
                    ? 'TAHADHARI YA CHOKAA (LIME REQUIREMENT ALERT)'
                    : 'LIME REQUIREMENT ALERT (CaCO₃)'}
                </Text>
                <Text style={styles.limeAlertSub}>
                  {sw
                    ? `Kiwango cha pH ${soilPh} kiko chini ya 5.3 (Hatari ya sumu ya alumini).`
                    : `Soil pH ${soilPh} is below critical 5.3 threshold (Aluminum toxicity risk).`}
                </Text>
              </View>
            </View>

            {/* Lime Dosage Metrics Grid */}
            <View style={styles.limeMetricsGrid}>
              <View style={styles.limeMetricItem}>
                <Text style={styles.limeMetricLabel}>
                  {sw ? 'Kiwango kwa Eka/Ha' : 'Application Rate'}
                </Text>
                <Text testID="lime-rate-per-ha" style={styles.limeMetricVal}>
                  {limeReq.rateKgPerHa.toLocaleString()} kg/ha
                </Text>
              </View>
              <View style={styles.limeDivider} />
              <View style={styles.limeMetricItem}>
                <Text style={styles.limeMetricLabel}>
                  {sw ? 'Jumla ya Chokaa' : 'Total Lime Needed'}
                </Text>
                <Text testID="lime-total-dosage" style={styles.limeMetricVal}>
                  {limeReq.totalLimeKg.toLocaleString()} kg
                </Text>
                <Text style={styles.limeMetricSub}>
                  ({limeReq.bags50kg} {sw ? 'mifuko 50kg' : 'bags'})
                </Text>
              </View>
              <View style={styles.limeDivider} />
              <View style={styles.limeMetricItem}>
                <Text style={styles.limeMetricLabel}>
                  {sw ? 'Gharama ya Chokaa' : 'Est. Lime Cost'}
                </Text>
                <Text testID="lime-cost-kes" style={styles.limeMetricCost}>
                  KES {limeReq.estimatedCostKes.toLocaleString()}
                </Text>
              </View>
            </View>

            <Text style={styles.limeRecommendationText}>
              {sw ? limeReq.recommendationSw : limeReq.recommendationEn}
            </Text>
          </View>
        ) : (
          <View testID="soil-ph-optimal-badge" style={styles.optimalPhBox}>
            <CheckCircle2 size={18} color={COLORS.brandPrimary} />
            <Text style={styles.optimalPhText}>
              {sw
                ? `Udongo una kiwango salama cha pH (${soilPh}). Hakuna chokaa inayohitajika kwa sasa.`
                : `Optimal soil pH (${soilPh}). No agricultural lime required for this block.`}
            </Text>
          </View>
        )}
      </View>

      {/* Multi-Zone Soil Productivity & Nutrient Breakdown */}
      <View style={styles.sectionContainer}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>
            {sw ? 'VITENGO VYA UZALISHAJI (VRA ZONES)' : 'SOIL PRODUCTIVITY ZONES (VRA)'}
          </Text>
          <Text style={styles.sectionSub}>
            {summary.zones.length} {sw ? 'Vitalu Vimebainishwa' : 'Zones Mapped'}
          </Text>
        </View>

        {/* Zones Grid */}
        <View style={styles.zonesGrid}>
          {summary.zones.map((zone) => {
            const isHigh = zone.vigor_tier === 'HIGH';
            const isMed = zone.vigor_tier === 'MEDIUM';
            const isLow = zone.vigor_tier === 'LOW';

            const tierColor = isHigh
              ? COLORS.brandPrimary
              : isMed
                ? COLORS.sky[400]
                : isLow
                  ? COLORS.amber[500]
                  : COLORS.slate[400];
            const tierLabel = isHigh
              ? sw
                ? 'Uzalishaji Juu'
                : 'High Vigor'
              : isMed
                ? sw
                  ? 'Uzalishaji Wastani'
                  : 'Medium Vigor'
                : isLow
                  ? sw
                    ? 'Uzalishaji Chini'
                    : 'Low Remedial'
                  : sw
                    ? 'Sio Shamba'
                    : 'Non-Crop';

            return (
              <TouchableOpacity
                key={zone.zone_id}
                testID={`vra-zone-${zone.vigor_tier.toLowerCase()}`}
                onPress={() => onPressZoneDetails && onPressZoneDetails(zone)}
                activeOpacity={0.8}
                style={[styles.zoneTile, { borderColor: withAlpha(tierColor, 0.251) }]}
                accessibilityRole="button"
                accessibilityLabel={`Zone ${tierLabel}`}
              >
                <View style={styles.zoneTileTop}>
                  <View style={[styles.zoneColorDot, { backgroundColor: tierColor }]} />
                  <Text style={[styles.zoneTierLabel, { color: tierColor }]}>{tierLabel}</Text>
                </View>

                <View style={styles.zoneMetricsRow}>
                  <Text style={styles.zoneAreaText}>{zone.area_hectares} ha</Text>
                  <Text style={styles.zoneNdviText}>NDVI {zone.avg_ndvi}</Text>
                </View>

                <View style={styles.zoneRateRow}>
                  <Text style={styles.zoneRateLabel}>N Rate:</Text>
                  <Text style={styles.zoneRateValue}>
                    {zone.recommended_n_rate_kg_per_ha} kg/ha
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Nitrogen & Cost Savings Banner */}
        <View style={styles.savingsBanner}>
          <TrendingDown size={18} color={COLORS.brandPrimary} />
          <View style={{ flex: 1 }}>
            <Text style={styles.savingsTitle}>
              {sw
                ? `Akiba: Kilo ${summary.nitrogen_saved_kg} za Nitrojeni Zimeokolewa`
                : `Precision Savings: ${summary.nitrogen_saved_kg} kg Nitrogen Conserved`}
            </Text>
            <Text style={styles.savingsSub}>
              {sw
                ? `Gharama iliyookolewa vs utoaji wa zamani: ~$${summary.cost_savings_usd.toFixed(2)}`
                : `Estimated input cost reduction vs blanket application: ~$${summary.cost_savings_usd.toFixed(2)}`}
            </Text>
          </View>
        </View>
      </View>

      {/* Required Fertilizer Blends & Input Budget (KES) */}
      <View style={styles.sectionContainer}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>
            {sw
              ? 'MBOLEA ZINAZOHITAJIKA & BAJETI (KES)'
              : 'REQUIRED FERTILIZER BLENDS & BUDGET (KES)'}
          </Text>
        </View>

        <View testID="fertilizer-blends-table" style={styles.blendsTable}>
          {blendsResult.blends.map((blend) => (
            <View key={blend.id} testID={`blend-item-${blend.id}`} style={styles.blendRow}>
              <View style={{ flex: 1.2 }}>
                <Text style={styles.blendName}>{sw ? blend.nameSw : blend.name}</Text>
                <Text style={styles.blendFormula}>{blend.formula}</Text>
              </View>

              <View style={styles.blendAmounts}>
                <Text style={styles.blendKg}>{blend.totalKg.toLocaleString()} kg</Text>
                <Text style={styles.blendBags}>
                  {blend.bags50kg} {sw ? 'mifuko' : 'bags'}
                </Text>
              </View>

              <View style={styles.blendCostBox}>
                <Text style={styles.blendCostText}>KES {blend.totalCostKes.toLocaleString()}</Text>
              </View>
            </View>
          ))}

          {/* Total Investment Summary */}
          <View style={styles.totalInvestmentRow}>
            <View>
              <Text style={styles.totalInvestmentLabel}>
                {sw ? 'Jumla ya Gharama ya Pembejeo' : 'Total Input Investment Budget'}
              </Text>
              <Text style={styles.totalInvestmentSub}>
                {sw ? 'Inajumuisha mbolea na chokaa' : 'Includes blended fertilizer & CaCO₃'}
              </Text>
            </View>
            <Text testID="total-input-cost-kes" style={styles.totalInvestmentAmount}>
              KES {blendsResult.totalInputCostKes.toLocaleString()}
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  cardContainer: {
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: withAlpha(COLORS.brandPrimary, 0.35),
    backgroundColor: COLORS.ink[800],
    padding: 18,
    gap: 16,
    shadowColor: COLORS.black,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 8,
  },
  headerBand: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: withAlpha(COLORS.cardLight, 0.1),
    gap: 10,
  },
  microHeaderTitle: {
    fontSize: 9,
    color: COLORS.teal[400],
    fontFamily: 'Inter_800ExtraBold',
    letterSpacing: 0.8,
  },
  blockTitle: {
    fontSize: 18,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.cream[50],
    marginTop: 2,
  },
  blockMeta: {
    fontSize: 11,
    fontFamily: 'Inter_500Medium',
    color: withAlpha(COLORS.cream[50], 0.65),
    marginTop: 1,
  },
  shareBtn: {
    minHeight: 48,
    minWidth: 48,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.2),
    borderWidth: 1,
    borderColor: COLORS.brandPrimary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  shareBtnText: {
    fontSize: 12,
    fontFamily: 'Inter_700Bold',
    color: COLORS.cream[50],
  },
  sectionContainer: {
    gap: 8,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 10,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.teal[400],
    letterSpacing: 0.8,
  },
  sectionSub: {
    fontSize: 11,
    fontFamily: 'Inter_500Medium',
    color: withAlpha(COLORS.cream[50], 0.6),
  },
  phStatusChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  phStatusChipAcidic: {
    backgroundColor: COLORS.red[100],
    borderColor: COLORS.red[500],
  },
  phStatusChipOptimal: {
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.15),
    borderColor: COLORS.brandPrimary,
  },
  phStatusChipText: {
    fontSize: 10,
    fontFamily: 'Inter_800ExtraBold',
  },
  phStatusTextAcidic: {
    color: COLORS.red[800],
  },
  phStatusTextOptimal: {
    color: COLORS.brandPrimary,
  },
  limeAlertBox: {
    backgroundColor: COLORS.rose[50],
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: COLORS.rose[500],
    padding: 12,
    gap: 10,
  },
  limeAlertTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  limeAlertIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.rose[100],
    alignItems: 'center',
    justifyContent: 'center',
  },
  limeAlertTitle: {
    fontSize: 11,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.rose[800],
    letterSpacing: 0.5,
  },
  limeAlertSub: {
    fontSize: 11,
    fontFamily: 'Inter_500Medium',
    color: COLORS.rose[900],
    marginTop: 1,
  },
  limeMetricsGrid: {
    flexDirection: 'row',
    backgroundColor: COLORS.cardLight,
    borderRadius: 10,
    padding: 8,
    borderWidth: 1,
    borderColor: COLORS.rose[200],
  },
  limeMetricItem: {
    flex: 1,
    alignItems: 'center',
  },
  limeMetricLabel: {
    fontSize: 9,
    fontFamily: 'Inter_600SemiBold',
    color: COLORS.slate[400],
  },
  limeMetricVal: {
    fontSize: 13,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.slate[900],
    marginTop: 1,
  },
  limeMetricSub: {
    fontSize: 9,
    fontFamily: 'Inter_500Medium',
    color: COLORS.slate[500],
  },
  limeMetricCost: {
    fontSize: 13,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.rose[800],
    marginTop: 1,
  },
  limeDivider: {
    width: 1,
    backgroundColor: COLORS.rose[200],
    marginVertical: 2,
  },
  limeRecommendationText: {
    fontSize: 10,
    fontFamily: 'Inter_500Medium',
    color: COLORS.rose[900],
    lineHeight: 14,
  },
  optimalPhBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.12),
    borderRadius: 12,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.brandPrimary, 0.3),
    padding: 10,
  },
  optimalPhText: {
    fontSize: 11,
    fontFamily: 'Inter_600SemiBold',
    color: COLORS.cream[50],
    flex: 1,
  },
  zonesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  zoneTile: {
    width: '48.5%',
    backgroundColor: withAlpha(COLORS.black, 0.4),
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    gap: 4,
    minHeight: 74,
  },
  zoneTileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  zoneColorDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  zoneTierLabel: {
    fontSize: 10,
    fontFamily: 'Inter_700Bold',
  },
  zoneMetricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  zoneAreaText: {
    fontSize: 13,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.cream[50],
  },
  zoneNdviText: {
    fontSize: 10,
    fontFamily: 'Inter_500Medium',
    color: withAlpha(COLORS.cream[50], 0.6),
  },
  zoneRateRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: withAlpha(COLORS.cardLight, 0.08),
  },
  zoneRateLabel: {
    fontSize: 9,
    fontFamily: 'Inter_600SemiBold',
    color: withAlpha(COLORS.cream[50], 0.55),
  },
  zoneRateValue: {
    fontSize: 11,
    fontFamily: 'Inter_700Bold',
    color: COLORS.brandPrimary,
  },
  savingsBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.12),
    borderRadius: 12,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.brandPrimary, 0.3),
    padding: 10,
  },
  savingsTitle: {
    fontSize: 11,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.brandPrimary,
  },
  savingsSub: {
    fontSize: 10,
    fontFamily: 'Inter_500Medium',
    color: withAlpha(COLORS.cream[50], 0.7),
    marginTop: 1,
  },
  blendsTable: {
    backgroundColor: withAlpha(COLORS.black, 0.35),
    borderRadius: 14,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.cardLight, 0.08),
    padding: 10,
    gap: 8,
  },
  blendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: withAlpha(COLORS.cardLight, 0.06),
  },
  blendName: {
    fontSize: 11,
    fontFamily: 'Inter_700Bold',
    color: COLORS.cream[50],
  },
  blendFormula: {
    fontSize: 9,
    fontFamily: 'Inter_500Medium',
    color: withAlpha(COLORS.cream[50], 0.55),
  },
  blendAmounts: {
    flex: 1,
    alignItems: 'flex-end',
    paddingHorizontal: 8,
  },
  blendKg: {
    fontSize: 12,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.cream[50],
  },
  blendBags: {
    fontSize: 9,
    fontFamily: 'Inter_500Medium',
    color: withAlpha(COLORS.cream[50], 0.6),
  },
  blendCostBox: {
    alignItems: 'flex-end',
    minWidth: 80,
  },
  blendCostText: {
    fontSize: 12,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.brandPrimary,
  },
  totalInvestmentRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
    marginTop: 4,
  },
  totalInvestmentLabel: {
    fontSize: 11,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.cream[50],
  },
  totalInvestmentSub: {
    fontSize: 9,
    fontFamily: 'Inter_500Medium',
    color: withAlpha(COLORS.cream[50], 0.55),
  },
  totalInvestmentAmount: {
    fontSize: 16,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.brandPrimary,
  },
});
