/**
 * RillField — Mobile Precision Agronomy & Variable Rate Application (VRA) Hub
 *
 * Dedicated route for progressive smallholders and commercial estate managers:
 *   - Field / Block selector (Block A SL28, Block B Ruiru 11, Block C Batian, Tea Fleet)
 *   - Target yield stepper (bags/hectare & tons/acre conversion)
 *   - Dynamic soil pH diagnostic tuning with automatic lime requirement alerts
 *   - Export & Share prescription via SMS / WhatsApp with offline caching
 */

import React, { useState, useMemo, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Share } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { TrendingUp, Share2, Plus, Minus, Smartphone } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useKilimoStore } from '../../store/useKilimoStore';
import PageScaffold from '../../components/PageScaffold';
import { VraPrescriptionCard } from '../../components/precision/VraPrescriptionCard';
import { CropVraType, GridSample } from '../../lib/precision/vraEngine';
import { COLORS, withAlpha } from '../../constants/Theme';

export interface FieldBlockOption {
  id: string;
  name: string;
  nameSw: string;
  crop: CropVraType;
  variety: string;
  defaultPh: number;
  cellAreaHectares: number;
  samples: GridSample[];
}

export const ESTATE_BLOCKS: FieldBlockOption[] = [
  {
    id: 'block_a',
    name: 'Block A · SL28 Arabica',
    nameSw: 'Kitalu A · Kahawa SL28',
    crop: 'coffee',
    variety: 'SL28 High Vigor',
    defaultPh: 4.8, // Triggers Lime alert (< 5.3)
    cellAreaHectares: 0.25,
    samples: [
      { cell_id: 'a1', lat: -0.421, lon: 36.951, ndvi: 0.72 },
      { cell_id: 'a2', lat: -0.421, lon: 36.952, ndvi: 0.67 },
      { cell_id: 'a3', lat: -0.422, lon: 36.951, ndvi: 0.54 },
      { cell_id: 'a4', lat: -0.422, lon: 36.952, ndvi: 0.49 },
      { cell_id: 'a5', lat: -0.423, lon: 36.951, ndvi: 0.36 },
      { cell_id: 'a6', lat: -0.423, lon: 36.952, ndvi: 0.14 },
    ],
  },
  {
    id: 'block_b',
    name: 'Block B · Ruiru 11 Estate',
    nameSw: 'Kitalu B · Kahawa Ruiru 11',
    crop: 'coffee',
    variety: 'Ruiru 11 Clonal',
    defaultPh: 5.9, // Optimal (> 5.3, no lime required)
    cellAreaHectares: 0.25,
    samples: [
      { cell_id: 'b1', lat: -0.424, lon: 36.951, ndvi: 0.75 },
      { cell_id: 'b2', lat: -0.424, lon: 36.952, ndvi: 0.71 },
      { cell_id: 'b3', lat: -0.425, lon: 36.951, ndvi: 0.66 },
      { cell_id: 'b4', lat: -0.425, lon: 36.952, ndvi: 0.58 },
    ],
  },
  {
    id: 'block_c',
    name: 'Block C · Batian Specialty',
    nameSw: 'Kitalu C · Kahawa Batian',
    crop: 'coffee',
    variety: 'Batian CBD-Resistant',
    defaultPh: 5.1, // Mild Acidity (< 5.3, triggers lime)
    cellAreaHectares: 0.25,
    samples: [
      { cell_id: 'c1', lat: -0.426, lon: 36.951, ndvi: 0.62 },
      { cell_id: 'c2', lat: -0.426, lon: 36.952, ndvi: 0.44 },
      { cell_id: 'c3', lat: -0.427, lon: 36.951, ndvi: 0.32 },
    ],
  },
  {
    id: 'block_d',
    name: 'Block D · Commercial Tea Fleet',
    nameSw: 'Kitalu D · Chai ya Biashara',
    crop: 'tea',
    variety: 'TRFK 303/579 Clonal Tea',
    defaultPh: 4.5, // Strongly acidic (< 5.3, critical lime)
    cellAreaHectares: 0.5,
    samples: [
      { cell_id: 'd1', lat: -0.428, lon: 36.951, ndvi: 0.78 },
      { cell_id: 'd2', lat: -0.428, lon: 36.952, ndvi: 0.69 },
      { cell_id: 'd3', lat: -0.429, lon: 36.951, ndvi: 0.52 },
      { cell_id: 'd4', lat: -0.429, lon: 36.952, ndvi: 0.22 },
    ],
  },
];

export default function PrecisionAgronomyScreen() {
  const language = useKilimoStore((s) => s.language);
  const sw = language === 'sw';

  // Active Block State
  const [selectedBlockId, setSelectedBlockId] = useState<string>('block_a');
  const activeBlock = useMemo(
    () => ESTATE_BLOCKS.find((b) => b.id === selectedBlockId) || ESTATE_BLOCKS[0],
    [selectedBlockId]
  );

  // Target Yield State (Default 25 bags/ha)
  const [targetYieldBags, setTargetYieldBags] = useState<number>(25);

  // Soil pH Diagnostic Override State
  const [soilPh, setSoilPh] = useState<number>(activeBlock.defaultPh);

  // Sync pH when switching blocks
  useEffect(() => {
    setSoilPh(activeBlock.defaultPh);
  }, [activeBlock]);

  // Offline Caching & Persistence
  useEffect(() => {
    const saveToCache = async () => {
      try {
        const cacheData = {
          blockId: activeBlock.id,
          targetYield: targetYieldBags,
          ph: soilPh,
          cachedAt: Date.now(),
        };
        await AsyncStorage.setItem(
          `@kilimo_vra_cache_${activeBlock.id}`,
          JSON.stringify(cacheData)
        );
      } catch {
        // Non-blocking caching
      }
    };
    saveToCache();
  }, [activeBlock.id, targetYieldBags, soilPh]);

  // Stepper handlers (Ergonomics: >= 48dp)
  const handleIncreaseYield = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setTargetYieldBags((prev) => Math.min(50, prev + 2));
  };

  const handleDecreaseYield = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setTargetYieldBags((prev) => Math.max(10, prev - 2));
  };

  // Convert bags/ha to tons/acre (1 bag ~ 60kg parchment, 1 ha = 2.471 acres)
  const tonsPerAcre = useMemo(() => {
    const totalKg = targetYieldBags * 60;
    const kgPerAcre = totalKg / 2.471;
    return Number((kgPerAcre / 1000).toFixed(2));
  }, [targetYieldBags]);

  // Quick Share via WhatsApp / SMS
  const handleSharePrescription = async (customText?: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const message =
      customText ||
      `RillField — RIPOTI YA MBOLEA YA USAHIHI (VRA)\nKitalu: ${activeBlock.name}\npH ya Udongo: ${soilPh}\nLengo la Mavuno: ${targetYieldBags} Magunia/Ha (${tonsPerAcre} Tani/Eka)\nImezalishwa kidijitali kwa matumizi ya shamba.`;

    try {
      await Share.share({
        message,
        title: 'RillField VRA Prescription',
      });
    } catch {
      // User cancelled
    }
  };

  return (
    <PageScaffold
      title={sw ? 'Kilimo cha Usahihi (VRA)' : 'Precision Agronomy & VRA'}
      subtitle={
        sw ? 'Ugawaji wa Mbolea & Hali ya Chokaa' : 'Variable Rate Nutrition & Lime Diagnostics'
      }
      badge="VRA ENGINE v2.4"
    >
      <View testID="precision-vra-screen" style={styles.container}>
        {/* Block / Field Selector */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionHeading}>
            {sw ? 'CHAGUA KITALU CHA SHAMBA' : 'SELECT FIELD BLOCK / PARCEL'}
          </Text>
          <Text style={styles.sectionSub}>
            {sw ? 'Chagua eneo la kupima mbolea' : 'Switch blocks to compute tailored VRA rates'}
          </Text>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.blocksScroll}
        >
          {ESTATE_BLOCKS.map((block) => {
            const isSelected = block.id === selectedBlockId;
            return (
              <TouchableOpacity
                key={block.id}
                testID={`block-tab-${block.id}`}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setSelectedBlockId(block.id);
                }}
                activeOpacity={0.8}
                style={[styles.blockChip, isSelected && styles.blockChipActive]}
                accessibilityRole="tab"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={block.name}
              >
                <View style={styles.blockChipTop}>
                  <View
                    style={[
                      styles.blockChipDot,
                      { backgroundColor: isSelected ? COLORS.ink[900] : COLORS.brandPrimary },
                    ]}
                  />
                  <Text
                    style={[
                      styles.blockCropBadge,
                      { color: isSelected ? COLORS.ink[900] : COLORS.teal[400] },
                    ]}
                  >
                    {block.crop.toUpperCase()}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.blockChipTitle,
                    isSelected ? styles.blockChipTitleActive : styles.blockChipTitleInactive,
                  ]}
                  numberOfLines={1}
                >
                  {sw ? block.nameSw : block.name}
                </Text>
                <Text
                  style={[
                    styles.blockChipSub,
                    isSelected ? styles.blockChipSubActive : styles.blockChipSubInactive,
                  ]}
                >
                  pH {block.defaultPh} • {block.samples.length * block.cellAreaHectares} Ha
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Target Yield Slider / Stepper Hub */}
        <View style={styles.yieldCard}>
          <View style={styles.yieldHeaderRow}>
            <View>
              <Text style={styles.yieldCardTitle}>
                {sw ? 'LENGO LA MAVUNO (TARGET YIELD)' : 'TARGET YIELD GOAL'}
              </Text>
              <Text style={styles.yieldCardSub}>
                {sw
                  ? 'Rekebisha ili kukokotoa mahitaji ya mbolea'
                  : 'Adjust target to modulate nutrient blends'}
              </Text>
            </View>
            <View style={styles.yieldIconBox}>
              <TrendingUp size={18} color={COLORS.brandPrimary} />
            </View>
          </View>

          {/* Stepper Display (>=48dp touch targets) */}
          <View style={styles.stepperRow}>
            <TouchableOpacity
              testID="yield-decrease-btn"
              onPress={handleDecreaseYield}
              activeOpacity={0.8}
              style={styles.stepperBtn}
              accessibilityRole="button"
              accessibilityLabel={sw ? 'Punguza Lengo' : 'Decrease Yield Goal'}
            >
              <Minus size={20} color={COLORS.cream[50]} />
            </TouchableOpacity>

            <View style={styles.yieldValueDisplay}>
              <Text testID="target-yield-bags-text" style={styles.yieldNumberBig}>
                {targetYieldBags}
              </Text>
              <Text style={styles.yieldUnitsLabel}>
                {sw ? 'Magunia / Hekta' : 'Bags / Hectare'}
              </Text>
              <Text testID="target-yield-tons-acre-text" style={styles.yieldSubUnits}>
                ≈ {tonsPerAcre} {sw ? 'Tani / Eka' : 'Tons / Acre'}
              </Text>
            </View>

            <TouchableOpacity
              testID="yield-increase-btn"
              onPress={handleIncreaseYield}
              activeOpacity={0.8}
              style={styles.stepperBtn}
              accessibilityRole="button"
              accessibilityLabel={sw ? 'Ongeza Lengo' : 'Increase Yield Goal'}
            >
              <Plus size={20} color={COLORS.cream[50]} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Precision VRA Prescription Card */}
        <VraPrescriptionCard
          farmId={activeBlock.id}
          blockName={sw ? activeBlock.nameSw : activeBlock.name}
          crop={activeBlock.crop}
          samples={activeBlock.samples}
          soilPh={soilPh}
          targetYieldBagsPerHa={targetYieldBags}
          onPressShare={handleSharePrescription}
          language={language}
        />

        {/* Offline Cache & SMS Integration Note */}
        <View style={styles.offlineCacheCard}>
          <View style={styles.offlineCacheHeader}>
            <Smartphone size={16} color={COLORS.teal[400]} />
            <Text style={styles.offlineCacheTitle}>
              {sw ? 'IMEHIFADHIWA NJE YA MTANDAO (OFFLINE CACHED)' : 'OFFLINE FIELD DISPATCH'}
            </Text>
          </View>
          <Text style={styles.offlineCacheText}>
            {sw
              ? 'Dawa hii imehifadhiwa kwenye kumbukumbu ya simu yako na inaweza kusafirishwa kwa njia ya SMS au WhatsApp kwa trekta shambani bila intaneti.'
              : 'Prescription is cached locally for field deployment. Dispatch directly to tractor operators via SMS or WhatsApp.'}
          </Text>

          <TouchableOpacity
            testID="export-sms-whatsapp-btn"
            onPress={() => handleSharePrescription()}
            style={styles.exportBtn}
            accessibilityRole="button"
            accessibilityLabel={sw ? 'Tuma kwa WhatsApp / SMS' : 'Export via WhatsApp / SMS'}
          >
            <Share2 size={16} color={COLORS.ink[900]} />
            <Text style={styles.exportBtnText}>
              {sw ? 'Tuma kwa WhatsApp / SMS' : 'Export via WhatsApp / SMS'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </PageScaffold>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 16,
  },
  sectionHeader: {
    gap: 2,
    paddingHorizontal: 2,
  },
  sectionHeading: {
    fontSize: 11,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.teal[400],
    letterSpacing: 0.8,
  },
  sectionSub: {
    fontSize: 11,
    fontFamily: 'Inter_500Medium',
    color: withAlpha(COLORS.cream[50], 0.65),
  },
  blocksScroll: {
    gap: 10,
    paddingVertical: 4,
  },
  blockChip: {
    minHeight: 64,
    minWidth: 150,
    borderRadius: 14,
    backgroundColor: COLORS.ink[700],
    borderWidth: 1.5,
    borderColor: withAlpha(COLORS.brandPrimary, 0.25),
    padding: 10,
    justifyContent: 'space-between',
  },
  blockChipActive: {
    backgroundColor: COLORS.brandPrimary,
    borderColor: COLORS.brandPrimary,
    shadowColor: COLORS.brandPrimary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 4,
  },
  blockChipTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  blockChipDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  blockCropBadge: {
    fontSize: 9,
    fontFamily: 'Inter_800ExtraBold',
    letterSpacing: 0.5,
  },
  blockChipTitle: {
    fontSize: 12,
    marginTop: 4,
  },
  blockChipTitleActive: {
    color: COLORS.ink[900],
    fontFamily: 'Inter_800ExtraBold',
  },
  blockChipTitleInactive: {
    color: COLORS.cream[50],
    fontFamily: 'Inter_700Bold',
  },
  blockChipSub: {
    fontSize: 10,
  },
  blockChipSubActive: {
    color: COLORS.ink[900],
    fontFamily: 'Inter_600SemiBold',
  },
  blockChipSubInactive: {
    color: withAlpha(COLORS.cream[50], 0.6),
    fontFamily: 'Inter_500Medium',
  },
  yieldCard: {
    borderRadius: 18,
    backgroundColor: COLORS.ink[700],
    borderWidth: 1.5,
    borderColor: withAlpha(COLORS.brandPrimary, 0.3),
    padding: 16,
    gap: 14,
  },
  yieldHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  yieldCardTitle: {
    fontSize: 11,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.teal[400],
    letterSpacing: 0.8,
  },
  yieldCardSub: {
    fontSize: 11,
    fontFamily: 'Inter_500Medium',
    color: withAlpha(COLORS.cream[50], 0.65),
    marginTop: 1,
  },
  yieldIconBox: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.15),
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: withAlpha(COLORS.black, 0.35),
    borderRadius: 16,
    padding: 10,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.cardLight, 0.08),
  },
  stepperBtn: {
    minHeight: 48,
    minWidth: 48,
    borderRadius: 14,
    backgroundColor: withAlpha(COLORS.cardLight, 0.12),
    borderWidth: 1,
    borderColor: withAlpha(COLORS.cardLight, 0.18),
    alignItems: 'center',
    justifyContent: 'center',
  },
  yieldValueDisplay: {
    alignItems: 'center',
    gap: 1,
  },
  yieldNumberBig: {
    fontSize: 32,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.brandPrimary,
    lineHeight: 36,
  },
  yieldUnitsLabel: {
    fontSize: 12,
    fontFamily: 'Inter_700Bold',
    color: COLORS.cream[50],
  },
  yieldSubUnits: {
    fontSize: 10,
    fontFamily: 'Inter_500Medium',
    color: withAlpha(COLORS.cream[50], 0.6),
  },
  offlineCacheCard: {
    borderRadius: 16,
    backgroundColor: withAlpha(COLORS.black, 0.4),
    borderWidth: 1,
    borderColor: withAlpha(COLORS.cardLight, 0.1),
    padding: 14,
    gap: 8,
  },
  offlineCacheHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  offlineCacheTitle: {
    fontSize: 10,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.teal[400],
    letterSpacing: 0.8,
  },
  offlineCacheText: {
    fontSize: 11,
    fontFamily: 'Inter_400Regular',
    color: withAlpha(COLORS.cream[50], 0.7),
    lineHeight: 16,
  },
  exportBtn: {
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: COLORS.brandPrimary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  exportBtnText: {
    fontSize: 13,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.ink[900],
  },
});
