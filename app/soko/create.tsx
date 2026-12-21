/**
 * RillField — Weka Tangazo la CropStall (Create Marketplace Listing)
 *
 * Implements a 3-step progressive disclosure wizard following UI/UX laws:
 *   Step 1: Taarifa za Zao (Item / Category / Description)
 *   Step 2: Kiasi na Bei (Quantity, Units & TSh Price per Unit)
 *   Step 3: Mahali na Usafirishaji (Location & Fulfillment Options)
 */

import React, { useEffect as _useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Platform,
  Alert,
  KeyboardAvoidingView,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  ChevronLeft,
  CheckCircle2,
  Package,
  Layers,
  MapPin,
  ArrowRight,
  ShieldCheck,
  Calendar as _Calendar,
} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useTheme, COLORS, withAlpha } from '../../constants/Theme';
import { useKilimoStore } from '../../store/useKilimoStore';
import { useSokoStore } from '../../store/useSokoStore';
import PageScaffold, { GlassCard } from '../../components/PageScaffold';
import { pushSokoListing } from '../../lib/soko/sync';

const UNITS = [
  { id: 'magunia_100', labelSw: 'Magunia (100kg)', labelEn: 'Bags (100kg)' },
  { id: 'mifuko_50', labelSw: 'Mifuko (50kg)', labelEn: 'Bags (50kg)' },
  { id: 'viroba', labelSw: 'Viroba (Nets)', labelEn: 'Mesh Nets' },
  { id: 'tenga', labelSw: 'Tenga (Crates)', labelEn: 'Crates' },
  { id: 'kilo', labelSw: 'Kilo (kg)', labelEn: 'Kilograms' },
  { id: 'tani', labelSw: 'Tani (Tons)', labelEn: 'Metric Tons' },
];

export default function CreateSokoListingScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const language = useKilimoStore((s) => s.language);
  const addListing = useSokoStore((s) => s.addListing);

  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Form State
  const [category, setCategory] = useState<'crops' | 'inputs' | 'livestock' | 'equipment'>('crops');
  const [title, setTitle] = useState('');
  const [cropType, setCropType] = useState('Mahindi');
  const [description, setDescription] = useState('');

  const [quantity, setQuantity] = useState('');
  const [selectedUnit, setSelectedUnit] = useState(UNITS[0]);
  const [pricePerUnit, setPricePerUnit] = useState('');
  const [minOrder, setMinOrder] = useState('1');

  const [location, setLocation] = useState('Kibaigwa, Dodoma');
  const [harvestDate, _setHarvestDate] = useState('Msimu Huu (Current)');

  const handleNext = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (step === 1) {
      if (!title.trim()) {
        Alert.alert(
          language === 'sw' ? 'Jina linahitajika' : 'Title required',
          language === 'sw'
            ? 'Tafadhali weka jina la bidhaa/zao lako.'
            : 'Please enter a title for your listing.'
        );
        return;
      }
      setStep(2);
    } else if (step === 2) {
      const qtyNum = parseFloat(quantity);
      const priceNum = parseFloat(pricePerUnit);
      if (isNaN(qtyNum) || qtyNum <= 0 || isNaN(priceNum) || priceNum <= 0) {
        Alert.alert(
          language === 'sw' ? 'Nambari zisizo sahihi' : 'Invalid numbers',
          language === 'sw'
            ? 'Tafadhali weka kiasi na bei sahihi kwa nambari.'
            : 'Please enter valid quantity and price numbers.'
        );
        return;
      }
      setStep(3);
    } else if (step === 3) {
      handleSubmit();
    }
  };

  const handleSubmit = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const newListing = addListing({
      sellerId: 'current-farmer',
      sellerName: 'Mkulima Mwenyeji',
      sellerPhone: '+255 754 000 000',
      sellerLocation: location,
      isAgroIdVerified: false,
      category,
      titleSw: title,
      titleEn: title,
      descriptionSw: description || 'Zao safi kutoka shambani, tayari kwa soko.',
      descriptionEn: description || 'Fresh farm harvest ready for wholesale.',
      cropType,
      quantity: parseFloat(quantity),
      unitSw: selectedUnit.labelSw,
      unitEn: selectedUnit.labelEn,
      pricePerUnit: parseFloat(pricePerUnit),
      minOrderQty: parseFloat(minOrder) || 1,
      location,
      harvestDate,
      images: ['assets/images/crop_maize.png'],
    });

    void pushSokoListing(newListing.id);

    Alert.alert(
      language === 'sw' ? 'Hongera! Tangazo Limewekwa' : 'Listing Published!',
      language === 'sw'
        ? `Tangazo lako la "${title}" lipo hewani sokoni.`
        : `Your listing for "${title}" is now active on CropStall.`,
      [
        {
          text: 'Sawa (OK)',
          onPress: () => router.replace(`/soko/${newListing.id}`),
        },
      ]
    );
  };

  const calculatedTotal = (parseFloat(quantity) || 0) * (parseFloat(pricePerUnit) || 0);

  return (
    <PageScaffold
      title={language === 'sw' ? 'Weka Tangazo la CropStall' : 'New CropStall Listing'}
      subtitle={
        language === 'sw'
          ? `Hatua ya ${step} kati ya 3: ${
              step === 1 ? 'Aina ya Zao' : step === 2 ? 'Kiasi na Bei' : 'Mahali na Usafiri'
            }`
          : `Step ${step} of 3: ${
              step === 1 ? 'Crop & Category' : step === 2 ? 'Quantity & Price' : 'Location'
            }`
      }
      scroll={false}
    >
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Progress Bar */}
        <View style={styles.progressContainer}>
          <View
            style={[
              styles.progressBar,
              {
                width: `${(step / 3) * 100}%`,
                backgroundColor: colors.primary,
              },
            ]}
          />
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* STEP 1: CATEGORY & TITLE */}
          {step === 1 && (
            <View style={styles.stepBox}>
              <Text style={[styles.sectionHeading, { color: colors.text }]}>
                {language === 'sw' ? 'Unauza zao au bidhaa gani?' : 'What are you listing?'}
              </Text>

              {/* Category selector */}
              <View style={styles.pillsRow}>
                {[
                  { id: 'crops', labelSw: 'Mazao (Crops)', icon: Package },
                  { id: 'inputs', labelSw: 'Pembejeo (Inputs)', icon: Layers },
                  { id: 'livestock', labelSw: 'Mifugo (Livestock)', icon: CheckCircle2 },
                ].map((c) => {
                  const active = category === c.id;
                  const Icon = c.icon;
                  return (
                    <TouchableOpacity
                      key={c.id}
                      onPress={() => {
                        Haptics.selectionAsync();
                        setCategory(c.id as any);
                      }}
                      accessibilityRole="button"
                      style={[
                        styles.catPill,
                        {
                          backgroundColor: active ? colors.primary : colors.card,
                          borderColor: active ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <Icon size={16} color={active ? COLORS.cardLight : colors.textMute} />
                      <Text
                        style={[
                          styles.catPillText,
                          { color: active ? COLORS.cardLight : colors.text },
                        ]}
                      >
                        {c.labelSw}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Title input */}
              <Text style={[styles.label, { color: colors.textMute }]}>
                {language === 'sw' ? 'Kichwa cha Tangazo' : 'Listing Title'} *
              </Text>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder={
                  language === 'sw'
                    ? 'Mfano: Mahindi Meupe ya Msimu (Daraja 1)'
                    : 'e.g., Seasonal White Maize (Grade 1)'
                }
                placeholderTextColor={colors.textMute}
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
              />

              {/* Crop type */}
              <Text style={[styles.label, { color: colors.textMute }]}>
                {language === 'sw' ? 'Aina Kuu (Crop Variety)' : 'Crop Variety'}
              </Text>
              <TextInput
                value={cropType}
                onChangeText={setCropType}
                placeholder="Mahindi, Vitunguu, Mpunga, Maharage..."
                placeholderTextColor={colors.textMute}
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
              />

              {/* Description */}
              <Text style={[styles.label, { color: colors.textMute }]}>
                {language === 'sw' ? 'Maelezo ya Ziada (Unyevu, ubora n.k)' : 'Additional Notes'}
              </Text>
              <TextInput
                value={description}
                onChangeText={setDescription}
                multiline
                numberOfLines={3}
                placeholder={
                  language === 'sw'
                    ? 'Eleza kiwango cha unyevu, jinsi yalivyohifadhiwa...'
                    : 'Moisture level, storage method, grade...'
                }
                placeholderTextColor={colors.textMute}
                style={[
                  styles.input,
                  styles.textArea,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
              />
            </View>
          )}

          {/* STEP 2: QUANTITY & PRICE */}
          {step === 2 && (
            <View style={styles.stepBox}>
              <Text style={[styles.sectionHeading, { color: colors.text }]}>
                {language === 'sw' ? 'Kiasi na Bei ya Mauzo' : 'Quantity and Asking Price'}
              </Text>

              {/* Quantity */}
              <Text style={[styles.label, { color: colors.textMute }]}>
                {language === 'sw' ? 'Kiasi Unachouza' : 'Available Quantity'} *
              </Text>
              <TextInput
                value={quantity}
                onChangeText={setQuantity}
                keyboardType="numeric"
                placeholder="Mfano: 150"
                placeholderTextColor={colors.textMute}
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
              />

              {/* Unit selector pills */}
              <Text style={[styles.label, { color: colors.textMute }]}>
                {language === 'sw' ? 'Kizio cha Kipimo (Unit)' : 'Unit of Measurement'}
              </Text>
              <View style={styles.pillsWrap}>
                {UNITS.map((u) => {
                  const active = selectedUnit.id === u.id;
                  return (
                    <TouchableOpacity
                      key={u.id}
                      onPress={() => {
                        Haptics.selectionAsync();
                        setSelectedUnit(u);
                      }}
                      style={[
                        styles.unitPill,
                        {
                          backgroundColor: active ? colors.primary : colors.card,
                          borderColor: active ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: active ? COLORS.cardLight : colors.text,
                          fontWeight: '600',
                          fontSize: 13,
                        }}
                      >
                        {u.labelSw}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Price per unit */}
              <Text style={[styles.label, { color: colors.textMute }]}>
                {language === 'sw'
                  ? `Bei kwa kila ${selectedUnit.labelSw} (TSh)`
                  : `Price per ${selectedUnit.labelEn} (TSh)`}{' '}
                *
              </Text>
              <TextInput
                value={pricePerUnit}
                onChangeText={setPricePerUnit}
                keyboardType="numeric"
                placeholder="Mfano: 85000"
                placeholderTextColor={colors.textMute}
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    color: colors.text,
                    fontSize: 20,
                    fontWeight: '700',
                  },
                ]}
              />

              {/* Live Gross Value Card */}
              {calculatedTotal > 0 && (
                <GlassCard style={styles.totalPreviewCard}>
                  <Text style={[styles.totalLabel, { color: colors.textMute }]}>
                    {language === 'sw'
                      ? 'Thamani ya Jumla (Gross Value):'
                      : 'Estimated Gross Value:'}
                  </Text>
                  <Text style={[styles.totalValue, { color: colors.primary }]}>
                    TSh {calculatedTotal.toLocaleString()}
                  </Text>
                </GlassCard>
              )}
            </View>
          )}

          {/* STEP 3: LOCATION & HARVEST */}
          {step === 3 && (
            <View style={styles.stepBox}>
              <Text style={[styles.sectionHeading, { color: colors.text }]}>
                {language === 'sw' ? 'Mahali na Makabidhiano' : 'Location & Logistics'}
              </Text>

              {/* Location */}
              <Text style={[styles.label, { color: colors.textMute }]}>
                {language === 'sw'
                  ? 'Mahali Mzigo Ulipo (Kituo/Kijiji)'
                  : 'Pickup Location / Market'}{' '}
                *
              </Text>
              <View
                style={[
                  styles.inputWithIcon,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <MapPin size={18} color={colors.primary} />
                <TextInput
                  value={location}
                  onChangeText={setLocation}
                  placeholder="Kibaigwa Soko Kuu, Dodoma"
                  placeholderTextColor={colors.textMute}
                  style={[styles.inputInner, { color: colors.text }]}
                />
              </View>

              {/* Minimum order */}
              <Text style={[styles.label, { color: colors.textMute }]}>
                {language === 'sw' ? 'Kiwango cha Chini cha Agizo (Min Order)' : 'Minimum Order'}
              </Text>
              <TextInput
                value={minOrder}
                onChangeText={setMinOrder}
                keyboardType="numeric"
                placeholder="1"
                placeholderTextColor={colors.textMute}
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
              />

              {/* RillBadge Trust Banner */}
              <GlassCard style={styles.trustBanner}>
                <ShieldCheck size={24} color={colors.primary} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.trustTitle, { color: colors.text }]}>
                    {language === 'sw' ? 'Uthibitisho wa RillBadge' : 'RillBadge Verified'}
                  </Text>
                  <Text style={[styles.trustSubtitle, { color: colors.textMute }]}>
                    {language === 'sw'
                      ? 'Tangazo lako litaonekana na beji ya mkulima aliyethibitishwa ili kuvutia wanunuzi wakubwa.'
                      : 'Your listing will carry the verified producer badge to attract institutional buyers.'}
                  </Text>
                </View>
              </GlassCard>
            </View>
          )}
        </ScrollView>

        {/* Pinned Bottom CTA (Fitts's Law) */}
        <View
          style={[
            styles.bottomBar,
            {
              backgroundColor: isDark
                ? withAlpha(COLORS.bgDark, 0.95)
                : withAlpha(COLORS.cream[50], 0.95),
              borderTopColor: colors.border,
            },
          ]}
        >
          {step > 1 && (
            <TouchableOpacity
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setStep((s) => (s - 1) as any);
              }}
              style={[styles.backBtn, { borderColor: colors.border, backgroundColor: colors.card }]}
              accessibilityRole="button"
              accessibilityLabel="Rudi nyuma"
            >
              <ChevronLeft size={20} color={colors.text} />
            </TouchableOpacity>
          )}

          <TouchableOpacity
            onPress={handleNext}
            style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
            accessibilityRole="button"
            accessibilityLabel={step === 3 ? 'Kamilisha na Weka Tangazo' : 'Endelea'}
          >
            <Text style={styles.primaryBtnText}>
              {step === 3
                ? language === 'sw'
                  ? 'Weka Tangazo Sokoni'
                  : 'Publish Listing'
                : language === 'sw'
                  ? 'Endelea'
                  : 'Continue'}
            </Text>
            <ArrowRight size={18} color={COLORS.cardLight} />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </PageScaffold>
  );
}

const styles = StyleSheet.create({
  progressContainer: {
    height: 4,
    width: '100%',
    backgroundColor: withAlpha(COLORS.black, 0.06),
  },
  progressBar: {
    height: '100%',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 110,
    maxWidth: 600,
    width: '100%',
    alignSelf: 'center',
    gap: 16,
  },
  stepBox: {
    gap: 12,
  },
  sectionHeading: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 4,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: 6,
  },
  input: {
    height: 52,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 16,
    fontSize: 15,
  },
  inputWithIcon: {
    height: 52,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  inputInner: {
    flex: 1,
    height: '100%',
    fontSize: 15,
  },
  textArea: {
    height: 90,
    paddingTop: 12,
    textAlignVertical: 'top',
  },
  pillsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 4,
  },
  catPill: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  catPillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  pillsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  unitPill: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  totalPreviewCard: {
    padding: 16,
    borderRadius: 14,
    marginTop: 8,
    gap: 4,
  },
  totalLabel: {
    fontSize: 13,
    fontWeight: '500',
  },
  totalValue: {
    fontSize: 24,
    fontWeight: '800',
  },
  trustBanner: {
    padding: 16,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginTop: 10,
  },
  trustTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  trustSubtitle: {
    fontSize: 12,
    lineHeight: 17,
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 76,
    borderTopWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 12,
    maxWidth: 600,
    alignSelf: 'center',
    width: '100%',
  },
  backBtn: {
    width: 48,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtn: {
    flex: 1,
    height: 50,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: {
    color: COLORS.cardLight,
    fontSize: 15,
    fontWeight: '700',
  },
});
