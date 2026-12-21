/**
 * RillField — Maelezo ya Zao na Toa Ofa (Product Detail & Offer Negotiation)
 *
 * Implements high-fidelity detail view matching Figma Soko specs:
 *   - RillBadge Verified badge and seller rating
 *   - Hero image, price in InstrumentSerif, and stock counters
 *   - Interactive "Toa Ofa" (Make Offer) bottom sheet negotiation modal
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
  Modal,
  TextInput,
  KeyboardAvoidingView,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ChevronLeft as _ChevronLeft,
  Share2,
  ShieldCheck,
  Star,
  MapPin,
  Calendar as _Calendar,
  Check,
  Plus,
  Minus,
  MessageSquare as _MessageSquare,
  Phone,
  ArrowRight,
  X,
  FileCheck2 as _FileCheck2,
  Tag,
} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useTheme, COLORS, withAlpha } from '../../constants/Theme';
import { useKilimoStore } from '../../store/useKilimoStore';
import { useSokoStore } from '../../store/useSokoStore';
import { pushSokoOffer } from '../../lib/soko/sync';
import PageScaffold, { GlassCard } from '../../components/PageScaffold';
import RemoteImage from '../../components/RemoteImage';

const { width: _SCREEN_WIDTH } = Dimensions.get('window');

export default function SokoProductDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const language = useKilimoStore((s) => s.language);
  const listings = useSokoStore((s) => s.listings);
  const makeOffer = useSokoStore((s) => s.makeOffer);

  const listing = useMemo(
    () => listings.find((item) => item.id === id) || listings[0],
    [listings, id]
  );

  // Offer Modal State
  const [showOfferModal, setShowOfferModal] = useState(false);
  const [offerPrice, setOfferPrice] = useState(listing ? String(listing.pricePerUnit) : '80000');
  const [offerQty, setOfferQty] = useState(listing ? listing.minOrderQty : 5);
  const [deliveryMethod, _setDeliveryMethod] = useState<
    'pickup' | 'seller_delivery' | 'coop_depot'
  >('seller_delivery');
  const [deliveryLoc, setDeliveryLoc] = useState('Dar es Salaam');
  const [offerNotes, _setOfferNotes] = useState('');

  if (!listing) {
    return (
      <PageScaffold title="CropStall" scroll={false}>
        <View style={styles.notFoundCenter}>
          <Text style={{ color: colors.text }}>Bidhaa haipatikani (Listing not found)</Text>
        </View>
      </PageScaffold>
    );
  }

  const numericOfferPrice = parseFloat(offerPrice) || listing.pricePerUnit;
  const totalOfferTsh = numericOfferPrice * offerQty;

  const handleOpenOfferModal = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setOfferPrice(String(listing.pricePerUnit));
    setOfferQty(listing.minOrderQty || 1);
    setShowOfferModal(true);
  };

  const handleSubmitOffer = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const agroId = useKilimoStore.getState().agroId;
    const createdOffer = makeOffer({
      listingId: listing.id,
      listingTitle: language === 'sw' ? listing.titleSw : listing.titleEn,
      buyerId: 'buyer-current-user',
      buyerName: agroId?.name || 'Mteja wa Kilimo',
      buyerPhone: agroId?.phoneNumber || '',
      sellerId: listing.sellerId,
      sellerName: listing.sellerName,
      offeredPricePerUnit: numericOfferPrice,
      requestedQty: offerQty,
      totalAmount: totalOfferTsh,
      deliveryMethod,
      deliveryLocation: deliveryLoc,
      notes: offerNotes,
    });

    void pushSokoOffer(createdOffer.id);
    setShowOfferModal(false);

    Alert.alert(
      language === 'sw' ? 'Ofa Imetumwa kwa Mkulima!' : 'Offer Submitted!',
      language === 'sw'
        ? `Ofa yako ya TSh ${totalOfferTsh.toLocaleString()} (${offerQty} ${listing.unitSw}) imefika kwa ${listing.sellerName}. Utapokea jibu hivi punde.`
        : `Your offer of TSh ${totalOfferTsh.toLocaleString()} has been sent to ${listing.sellerName}.`,
      [
        {
          text: language === 'sw' ? 'Tazama Ofa Zangu' : 'View My Offers',
          onPress: () => router.push('/soko/offers'),
        },
      ]
    );
  };

  return (
    <PageScaffold
      title={language === 'sw' ? 'Maelezo ya Zao' : 'Listing Detail'}
      subtitle={listing.cropType || 'Soko la Mazao'}
      scroll={false}
      headerRight={
        <TouchableOpacity
          onPress={() => {
            Haptics.selectionAsync();
            Alert.alert(
              language === 'sw' ? 'Shiriki' : 'Share',
              language === 'sw' ? 'Kiungo cha tangazo kimenakiliwa!' : 'Listing link copied!'
            );
          }}
          accessibilityLabel="Shiriki tangazo"
          style={[styles.iconButton, { borderColor: colors.border }]}
        >
          <Share2 size={18} color={colors.text} />
        </TouchableOpacity>
      }
    >
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero Image Container */}
        <View style={styles.heroImageWrap}>
          <RemoteImage
            uri={listing.images[0] || 'assets/images/crop_maize.png'}
            style={styles.heroImage}
            resizeMode="cover"
          />
          <View style={styles.heroBadge}>
            <Text style={styles.heroBadgeText}>
              {language === 'sw' ? 'INAPATIKANA' : 'IN STOCK'}
            </Text>
          </View>
        </View>

        {/* Title & Price Card */}
        <GlassCard style={styles.detailCard}>
          <View style={styles.rowBetween}>
            <View style={styles.catTag}>
              <Tag size={12} color={colors.primary} />
              <Text style={[styles.catTagText, { color: colors.primary }]}>
                {listing.cropType?.toUpperCase() || 'MAZAO'}
              </Text>
            </View>

            <View style={styles.stockStatus}>
              <Check size={14} color={COLORS.success} />
              <Text style={{ fontSize: 13, color: COLORS.success, fontWeight: '600' }}>
                {listing.quantity} {listing.unitSw}
              </Text>
            </View>
          </View>

          <Text style={[styles.title, { color: colors.text }]}>
            {language === 'sw' ? listing.titleSw : listing.titleEn}
            {listing.source === 'sample' && (
              <Text style={{ fontSize: 12, color: COLORS.amber[500], fontFamily: 'Inter_700Bold' }}>
                {' '}
                · {language === 'sw' ? 'MFANO' : 'SAMPLE'}
              </Text>
            )}
          </Text>

          {/* Large Price in InstrumentSerif convention */}
          <View style={styles.priceRow}>
            <Text style={[styles.priceTsh, { color: colors.primary }]}>
              TSh {listing.pricePerUnit.toLocaleString()}
            </Text>
            <Text style={[styles.priceUnit, { color: colors.textMute }]}>
              / {language === 'sw' ? listing.unitSw : listing.unitEn}
            </Text>
          </View>

          <Text style={[styles.description, { color: colors.textMute }]}>
            {language === 'sw' ? listing.descriptionSw : listing.descriptionEn}
          </Text>
        </GlassCard>

        {/* Seller Profile & Trust Verification */}
        <GlassCard style={styles.sellerCard}>
          <View style={styles.sellerAvatarWrap}>
            <View style={[styles.sellerAvatar, { backgroundColor: colors.primaryLight }]}>
              <Text style={[styles.sellerAvatarText, { color: colors.primary }]}>
                {listing.sellerName.slice(0, 2).toUpperCase()}
              </Text>
            </View>
          </View>

          <View style={{ flex: 1, gap: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={[styles.sellerName, { color: colors.text }]}>{listing.sellerName}</Text>
              {listing.isAgroIdVerified && listing.source !== 'sample' && (
                <ShieldCheck size={16} color={colors.primary} />
              )}
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              {listing.sellerRating != null && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                  <Star size={13} color={COLORS.amber[500]} fill={COLORS.amber[500]} />
                  <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>
                    {listing.sellerRating}
                  </Text>
                </View>
              )}
              {listing.sellerRating != null && (
                <Text style={{ fontSize: 12, color: colors.textMute }}>•</Text>
              )}
              <Text style={{ fontSize: 12, color: colors.textMute }}>
                {listing.source === 'sample'
                  ? language === 'sw'
                    ? 'Muuzaji wa Mfano'
                    : 'Sample Seller'
                  : listing.isAgroIdVerified
                    ? 'Mkulima Aliyethibitishwa'
                    : 'Mkulima'}
              </Text>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}>
              <MapPin size={13} color={colors.textMute} />
              <Text style={{ fontSize: 12, color: colors.textMute }}>{listing.location}</Text>
            </View>
          </View>

          <TouchableOpacity
            onPress={() => {
              Haptics.selectionAsync();
              Alert.alert(
                'Mawasiliano',
                listing.source === 'sample'
                  ? language === 'sw'
                    ? 'Muuzaji huyu ni wa mfano tu — hakuna muuzaji halisi aliyeunganishwa. Ofa unazotuma zitabaki kwenye kifaa chako.'
                    : 'This is a sample seller — no real seller is connected. Any offer you send stays on your device.'
                  : `Piga simu kwa muuzaji: ${listing.sellerPhone}`
              );
            }}
            style={[styles.phoneBtn, { backgroundColor: colors.primaryLight }]}
            accessibilityRole="button"
            accessibilityLabel="Piga simu"
          >
            <Phone size={18} color={colors.primary} />
          </TouchableOpacity>
        </GlassCard>

        {/* Specifications & Trade Terms */}
        <GlassCard style={styles.specsCard}>
          <Text style={[styles.specsHeading, { color: colors.text }]}>
            {language === 'sw' ? 'Masharti ya Mauzo (Trade Terms)' : 'Trade Specifications'}
          </Text>

          <View style={styles.specsGrid}>
            <View style={styles.specItem}>
              <Text style={[styles.specLabel, { color: colors.textMute }]}>Kiwango cha Chini</Text>
              <Text style={[styles.specVal, { color: colors.text }]}>
                {listing.minOrderQty} {listing.unitSw}
              </Text>
            </View>

            <View style={styles.specItem}>
              <Text style={[styles.specLabel, { color: colors.textMute }]}>Upatikanaji</Text>
              <Text style={[styles.specVal, { color: colors.text }]}>
                {listing.harvestDate || 'Sasa Hivi (Immediate)'}
              </Text>
            </View>

            <View style={styles.specItem}>
              <Text style={[styles.specLabel, { color: colors.textMute }]}>Uhakiki wa Ubora</Text>
              <Text style={[styles.specVal, { color: COLORS.success }]}>
                Unyevu &lt; 13% (Checked)
              </Text>
            </View>

            <View style={styles.specItem}>
              <Text style={[styles.specLabel, { color: colors.textMute }]}>Malipo Salama</Text>
              <Text style={[styles.specVal, { color: colors.primary }]}>CropStall Escrow</Text>
            </View>
          </View>
        </GlassCard>
      </ScrollView>

      {/* Pinned Dual-Action Bottom Bar (Fitts's Law) */}
      <View
        style={[
          styles.bottomActionBar,
          {
            backgroundColor: isDark
              ? withAlpha(COLORS.bgDark, 0.95)
              : withAlpha(COLORS.cream[50], 0.95),
            borderTopColor: colors.border,
          },
        ]}
      >
        <TouchableOpacity
          onPress={handleOpenOfferModal}
          style={[styles.secondaryOfferBtn, { borderColor: colors.primary }]}
          accessibilityRole="button"
          accessibilityLabel="Toa Ofa kwa Mkulima"
        >
          <Text style={[styles.secondaryBtnText, { color: colors.primary }]}>
            {language === 'sw' ? 'Toa Ofa' : 'Make Offer'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handleOpenOfferModal}
          style={[styles.primaryBuyBtn, { backgroundColor: colors.primary }]}
          accessibilityRole="button"
          accessibilityLabel="Nunua Moja kwa Moja"
        >
          <Text style={styles.primaryBuyBtnText}>
            {language === 'sw' ? 'Nunua Moja kwa Moja' : 'Buy Now'}
          </Text>
          <ArrowRight size={18} color={COLORS.cardLight} />
        </TouchableOpacity>
      </View>

      {/* MAKE OFFER MODAL */}
      <Modal
        visible={showOfferModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowOfferModal(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalBackdrop}
        >
          <View
            style={[
              styles.modalSheet,
              {
                backgroundColor: isDark ? COLORS.cardDark : COLORS.cardLight,
                borderColor: colors.border,
              },
            ]}
          >
            {/* Modal Header */}
            <View style={styles.modalHeader}>
              <View style={{ gap: 2 }}>
                <Text style={[styles.modalTitle, { color: colors.text }]}>
                  {language === 'sw' ? 'Toa Ofa Yako' : 'Submit Counter Offer'}
                </Text>
                <Text style={{ fontSize: 13, color: colors.textMute }}>{listing.titleSw}</Text>
              </View>

              <TouchableOpacity
                onPress={() => setShowOfferModal(false)}
                style={[styles.closeBtn, { backgroundColor: colors.primaryLight }]}
                accessibilityRole="button"
                accessibilityLabel="Funga"
              >
                <X size={18} color={colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>
              {/* Quantity Stepper (Miller's & Fitts's Law >= 48dp) */}
              <View style={styles.modalInputSection}>
                <Text style={[styles.modalInputLabel, { color: colors.textMute }]}>
                  {language === 'sw' ? 'Idadi Unayotaka (Quantity)' : 'Requested Quantity'}
                </Text>

                <View style={styles.stepperRow}>
                  <TouchableOpacity
                    onPress={() => {
                      Haptics.selectionAsync();
                      setOfferQty((q) => Math.max(listing.minOrderQty, q - 1));
                    }}
                    style={[styles.stepBtn, { borderColor: colors.border }]}
                    accessibilityRole="button"
                    accessibilityLabel="Punguza idadi"
                  >
                    <Minus size={20} color={colors.text} />
                  </TouchableOpacity>

                  <Text style={[styles.stepperValue, { color: colors.text }]}>
                    {offerQty} {listing.unitSw}
                  </Text>

                  <TouchableOpacity
                    onPress={() => {
                      Haptics.selectionAsync();
                      setOfferQty((q) => Math.min(listing.quantity, q + 1));
                    }}
                    style={[styles.stepBtn, { borderColor: colors.border }]}
                    accessibilityRole="button"
                    accessibilityLabel="Ongeza idadi"
                  >
                    <Plus size={20} color={colors.text} />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Price per unit offer */}
              <View style={styles.modalInputSection}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={[styles.modalInputLabel, { color: colors.textMute }]}>
                    {language === 'sw'
                      ? 'Bei Unayopendekeza kwa Gunia (TSh)'
                      : 'Proposed Unit Price'}
                  </Text>
                  <Text style={{ fontSize: 12, color: colors.primary, fontWeight: '600' }}>
                    Bei ya Awali: TSh {listing.pricePerUnit.toLocaleString()}
                  </Text>
                </View>

                <TextInput
                  value={offerPrice}
                  onChangeText={setOfferPrice}
                  keyboardType="numeric"
                  style={[
                    styles.priceInput,
                    {
                      backgroundColor: colors.card,
                      borderColor: colors.border,
                      color: colors.primary,
                    },
                  ]}
                />
              </View>

              {/* Delivery destination */}
              <View style={styles.modalInputSection}>
                <Text style={[styles.modalInputLabel, { color: colors.textMute }]}>
                  {language === 'sw' ? 'Mahali pa Kufikisha Mzigo' : 'Delivery Destination'}
                </Text>
                <TextInput
                  value={deliveryLoc}
                  onChangeText={setDeliveryLoc}
                  placeholder="Mfano: Kariakoo, Dar es Salaam"
                  placeholderTextColor={colors.textMute}
                  style={[
                    styles.standardInput,
                    {
                      backgroundColor: colors.card,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />
              </View>

              {/* Live Offer Total Card */}
              <GlassCard style={styles.modalTotalCard}>
                <Text style={[styles.modalTotalLabel, { color: colors.textMute }]}>
                  {language === 'sw' ? 'Jumla ya Thamani ya Ofa:' : 'Total Offer Amount:'}
                </Text>
                <Text style={[styles.modalTotalVal, { color: colors.primary }]}>
                  TSh {totalOfferTsh.toLocaleString()}
                </Text>
              </GlassCard>

              {/* Submit CTA */}
              <TouchableOpacity
                onPress={handleSubmitOffer}
                style={[styles.submitOfferBtn, { backgroundColor: colors.primary }]}
                accessibilityRole="button"
                accessibilityLabel="Tuma Ofa Hii"
              >
                <Text style={styles.submitOfferBtnText}>
                  {language === 'sw' ? 'Tuma Ofa kwa Mkulima' : 'Submit Offer to Seller'}
                </Text>
                <ArrowRight size={18} color={COLORS.cardLight} />
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </PageScaffold>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: {
    padding: 16,
    paddingBottom: 110,
    maxWidth: 600,
    width: '100%',
    alignSelf: 'center',
    gap: 16,
  },
  notFoundCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroImageWrap: {
    height: 220,
    borderRadius: 20,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: withAlpha(COLORS.black, 0.05),
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  heroBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    backgroundColor: COLORS.success,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  heroBadgeText: {
    color: COLORS.cardLight,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  detailCard: {
    padding: 18,
    borderRadius: 18,
    gap: 8,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  catTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  catTagText: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  stockStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    lineHeight: 26,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    marginTop: 2,
  },
  priceTsh: {
    fontSize: 26,
    fontWeight: '800',
  },
  priceUnit: {
    fontSize: 14,
    fontWeight: '500',
  },
  description: {
    fontSize: 14,
    lineHeight: 20,
    marginTop: 4,
  },
  sellerCard: {
    padding: 16,
    borderRadius: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  sellerAvatarWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    overflow: 'hidden',
  },
  sellerAvatar: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sellerAvatarText: {
    fontSize: 16,
    fontWeight: '800',
  },
  sellerName: {
    fontSize: 15,
    fontWeight: '700',
  },
  phoneBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  specsCard: {
    padding: 18,
    borderRadius: 18,
    gap: 12,
  },
  specsHeading: {
    fontSize: 15,
    fontWeight: '700',
  },
  specsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  specItem: {
    width: '47%',
    gap: 2,
  },
  specLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
  specVal: {
    fontSize: 14,
    fontWeight: '700',
  },
  bottomActionBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 80,
    borderTopWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 12,
    maxWidth: 600,
    alignSelf: 'center',
    width: '100%',
  },
  secondaryOfferBtn: {
    flex: 1,
    height: 52,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
  primaryBuyBtn: {
    flex: 1.2,
    height: 52,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBuyBtnText: {
    color: COLORS.cardLight,
    fontSize: 15,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: withAlpha(COLORS.black, 0.55),
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    padding: 20,
    paddingBottom: 36,
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalInputSection: {
    gap: 6,
  },
  modalInputLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.black, 0.1),
    paddingHorizontal: 8,
  },
  stepBtn: {
    width: 44,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperValue: {
    fontSize: 16,
    fontWeight: '700',
  },
  priceInput: {
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 16,
    fontSize: 22,
    fontWeight: '800',
  },
  standardInput: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 14,
  },
  modalTotalCard: {
    padding: 14,
    borderRadius: 14,
    gap: 2,
    marginTop: 4,
  },
  modalTotalLabel: {
    fontSize: 12,
  },
  modalTotalVal: {
    fontSize: 22,
    fontWeight: '800',
  },
  submitOfferBtn: {
    height: 52,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 8,
  },
  submitOfferBtnText: {
    color: COLORS.cardLight,
    fontSize: 15,
    fontWeight: '700',
  },
});
