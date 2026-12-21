/**
 * RillField — Kituo cha Ofa na Majadiliano (Offers & Negotiation Hub)
 *
 * Implements two-sided offer tracking, counter-offer negotiations,
 * contract escalation, and order fulfillment transitions.
 */

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  Modal,
  TextInput,
  Platform as _Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  Clock,
  CheckCircle2,
  XCircle,
  FileSignature,
  ArrowRight,
  TrendingUp,
  Tag as _Tag,
  ShieldCheck as _ShieldCheck,
  PackageCheck,
  RefreshCw as _RefreshCw,
} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useTheme, COLORS, withAlpha } from '../../constants/Theme';
import { useKilimoStore } from '../../store/useKilimoStore';
import { useSokoStore, SokoOffer } from '../../store/useSokoStore';
import PageScaffold, { GlassCard } from '../../components/PageScaffold';
import { hydrateSoko, pushSokoOffer, pushSokoFulfillment } from '../../lib/soko/sync';

export default function SokoOffersHubScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const language = useKilimoStore((s) => s.language);

  const offers = useSokoStore((s) => s.offers);
  const respondToOffer = useSokoStore((s) => s.respondToOffer);
  const escalateOfferToContract = useSokoStore((s) => s.escalateOfferToContract);

  useEffect(() => {
    void hydrateSoko();
  }, []);

  // Tabs: 'sent' (buyer perspective) or 'received' (seller perspective)
  const [activeTab, setActiveTab] = useState<'sent' | 'received'>('sent');

  // Counter Modal State
  const [counterModalOffer, setCounterModalOffer] = useState<SokoOffer | null>(null);
  const [counterPrice, setCounterPrice] = useState('');
  const [counterNotes, setCounterNotes] = useState('');

  const filteredOffers = offers.filter((_o) => {
    if (activeTab === 'sent') return true; // Show user's active offers
    return true; // For demonstration, both views are accessible
  });

  const handleAccept = (offer: SokoOffer) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    respondToOffer(offer.id, 'accept');
    void pushSokoOffer(offer.id);
    const accepted = useSokoStore.getState().offers.find((x) => x.id === offer.id);
    if (accepted?.fulfillmentId) void pushSokoFulfillment(accepted.fulfillmentId);
    Alert.alert(
      language === 'sw' ? 'Ofa Imekubaliwa!' : 'Offer Accepted!',
      language === 'sw'
        ? `Agizo limethibitishwa na ufuatiliaji wa usafirishaji umeanza.`
        : `Order confirmed and fulfillment workflow initialized.`,
      [
        {
          text: language === 'sw' ? 'Fuatilia Mzigo' : 'Track Delivery',
          onPress: () => {
            const updated = useSokoStore.getState().offers.find((x) => x.id === offer.id);
            if (updated?.fulfillmentId) {
              router.push(`/soko/fulfillment/${updated.fulfillmentId}`);
            }
          },
        },
      ]
    );
  };

  const handleReject = (offerId: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    Alert.alert(
      language === 'sw' ? 'Kataa Ofa' : 'Decline Offer',
      language === 'sw'
        ? 'Una uhakika unataka kukataa ofa hii?'
        : 'Are you sure you want to decline this offer?',
      [
        { text: 'Hapana (Cancel)', style: 'cancel' },
        {
          text: 'Ndio, Kataa',
          style: 'destructive',
          onPress: () => {
            respondToOffer(offerId, 'reject');
            void pushSokoOffer(offerId);
          },
        },
      ]
    );
  };

  const handleOpenCounter = (offer: SokoOffer) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCounterModalOffer(offer);
    setCounterPrice(String(offer.offeredPricePerUnit));
    setCounterNotes('');
  };

  const handleSubmitCounter = () => {
    if (!counterModalOffer) return;
    const priceNum = parseFloat(counterPrice);
    if (isNaN(priceNum) || priceNum <= 0) {
      Alert.alert('Bei isiyo sahihi', 'Tafadhali weka bei sahihi ya ofa mbadala.');
      return;
    }

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    respondToOffer(counterModalOffer.id, 'counter', {
      price: priceNum,
      notes: counterNotes || 'Ofa mbadala ya makubaliano',
    });
    void pushSokoOffer(counterModalOffer.id);
    setCounterModalOffer(null);
  };

  const handleEscalateToContract = (offerId: string) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const contractId = escalateOfferToContract(offerId);
    void pushSokoOffer(offerId);
    if (contractId) {
      Alert.alert(
        language === 'sw' ? 'Mkataba Umeundwa!' : 'Contract Generated!',
        language === 'sw'
          ? 'Ofa hii imeboreshwa kuwa mkataba rasmi wenye malipo ya awamu (escrow) na uhakiki wa QR.'
          : 'Offer upgraded to milestone contract with escrow and QR verification.',
        [
          {
            text: language === 'sw' ? 'Tazama Mkataba' : 'View Contract',
            onPress: () => router.push(`/contracts/${contractId}`),
          },
        ]
      );
    }
  };

  return (
    <PageScaffold
      title={language === 'sw' ? 'Ofa na Majadiliano' : 'Offers & Negotiation'}
      subtitle={
        language === 'sw'
          ? `${filteredOffers.length} ofa zilizorekodiwa`
          : `${filteredOffers.length} active trade negotiations`
      }
      scroll={false}
    >
      <View style={styles.container}>
        {/* Segmented Top Switcher (Hick's Law) */}
        <View style={[styles.tabBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <TouchableOpacity
            onPress={() => {
              Haptics.selectionAsync();
              setActiveTab('sent');
            }}
            style={[styles.tabBtn, activeTab === 'sent' && { backgroundColor: colors.primary }]}
            accessibilityRole="tab"
            accessibilityLabel="Ofa Nilizotuma"
          >
            <Text
              style={[
                styles.tabBtnText,
                { color: activeTab === 'sent' ? COLORS.cardLight : colors.textMute },
              ]}
            >
              {language === 'sw' ? 'Ofa Nilizotuma' : 'Sent Offers'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              Haptics.selectionAsync();
              setActiveTab('received');
            }}
            style={[styles.tabBtn, activeTab === 'received' && { backgroundColor: colors.primary }]}
            accessibilityRole="tab"
            accessibilityLabel="Ofa Nilizopokea"
          >
            <Text
              style={[
                styles.tabBtnText,
                { color: activeTab === 'received' ? COLORS.cardLight : colors.textMute },
              ]}
            >
              {language === 'sw' ? 'Ofa Nilizopokea' : 'Received Offers'}
            </Text>
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.scrollList} showsVerticalScrollIndicator={false}>
          {filteredOffers.length === 0 ? (
            <GlassCard style={styles.emptyCard}>
              <Clock size={36} color={colors.textMute} />
              <Text style={[styles.emptyTitle, { color: colors.text }]}>
                {language === 'sw' ? 'Hakuna Ofa Zilizopo' : 'No Offers Yet'}
              </Text>
              <Text style={[styles.emptySubtitle, { color: colors.textMute }]}>
                {language === 'sw'
                  ? 'Chagua bidhaa sokoni na utume ofa ya bei unayotaka kuanza majadiliano.'
                  : 'Browse the CropStall marketplace and submit counter offers to begin.'}
              </Text>
              <TouchableOpacity
                onPress={() => router.push('/(tabs)/market')}
                style={[styles.emptyBrowseBtn, { backgroundColor: colors.primary }]}
              >
                <Text style={{ color: COLORS.cardLight, fontWeight: '700' }}>
                  {language === 'sw' ? 'Tazama Bidhaa Sokoni' : 'Browse CropStall'}
                </Text>
              </TouchableOpacity>
            </GlassCard>
          ) : (
            filteredOffers.map((offer) => {
              const isAccepted = offer.status === 'accepted';
              const isCountered = offer.status === 'countered';
              const isPending = offer.status === 'pending';
              const isRejected = offer.status === 'rejected';

              return (
                <GlassCard key={offer.id} style={styles.offerCard}>
                  {/* Card Header & Status Badge */}
                  <View style={styles.cardHeader}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={[styles.listingTitle, { color: colors.text }]}>
                        {offer.listingTitle}
                      </Text>
                      <Text style={{ fontSize: 12, color: colors.textMute }}>
                        {activeTab === 'sent'
                          ? `Muuzaji: ${offer.sellerName}`
                          : `Mnunuzi: ${offer.buyerName}`}
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.statusBadge,
                        {
                          backgroundColor: isAccepted
                            ? withAlpha(COLORS.success, 0.15)
                            : isCountered
                              ? withAlpha(COLORS.info, 0.15)
                              : isPending
                                ? withAlpha(COLORS.amber[500], 0.15)
                                : withAlpha(COLORS.red[500], 0.15),
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusBadgeText,
                          {
                            color: isAccepted
                              ? COLORS.success
                              : isCountered
                                ? COLORS.info
                                : isPending
                                  ? COLORS.amber[500]
                                  : COLORS.red[500],
                          },
                        ]}
                      >
                        {isAccepted
                          ? 'IMEKUBALIWA'
                          : isCountered
                            ? 'OFA MBADALA'
                            : isPending
                              ? 'INASUBIRI'
                              : 'IMEKATALIWA'}
                      </Text>
                    </View>
                  </View>

                  {/* Quantity & Offer Price */}
                  <View style={[styles.pricingBox, { backgroundColor: colors.card }]}>
                    <View>
                      <Text style={{ fontSize: 11, color: colors.textMute }}>
                        Kiasi & Bei ya Ofa
                      </Text>
                      <Text style={[styles.priceNumber, { color: colors.primary }]}>
                        TSh {offer.totalAmount.toLocaleString()}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={{ fontSize: 11, color: colors.textMute }}>Bei kwa Kizio</Text>
                      <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>
                        TSh {offer.offeredPricePerUnit.toLocaleString()} ({offer.requestedQty}{' '}
                        vitengo)
                      </Text>
                    </View>
                  </View>

                  {/* Counter Offer Notice if present */}
                  {offer.counterOffer && (
                    <View style={[styles.counterNotice, { borderColor: COLORS.info }]}>
                      <TrendingUp size={16} color={COLORS.info} />
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>
                          Ofa Mbadala: TSh {offer.counterOffer.counterPricePerUnit.toLocaleString()}{' '}
                          / kitengo
                        </Text>
                        <Text style={{ fontSize: 12, color: colors.textMute }}>
                          {offer.counterOffer.counterNotes}
                        </Text>
                      </View>
                    </View>
                  )}

                  {/* Delivery Location Note */}
                  <Text style={{ fontSize: 12, color: colors.textMute }}>
                    📍 Mahali pa Kufikisha: {offer.deliveryLocation}
                  </Text>

                  {/* ACTION CONTROLS */}
                  <View style={styles.actionsRow}>
                    {/* If pending or countered, allow Accept/Counter */}
                    {!isAccepted && !isRejected && (
                      <>
                        <TouchableOpacity
                          onPress={() => handleAccept(offer)}
                          style={[styles.actionBtnPrimary, { backgroundColor: colors.primary }]}
                        >
                          <CheckCircle2 size={16} color={COLORS.cardLight} />
                          <Text style={styles.actionBtnPrimaryText}>
                            {language === 'sw' ? 'Kubali Ofa' : 'Accept'}
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          onPress={() => handleOpenCounter(offer)}
                          style={[styles.actionBtnOutline, { borderColor: colors.border }]}
                        >
                          <Text style={[styles.actionBtnOutlineText, { color: colors.text }]}>
                            {language === 'sw' ? 'Ofa Mbadala' : 'Counter'}
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          onPress={() => handleReject(offer.id)}
                          style={[
                            styles.actionBtnDecline,
                            { borderColor: withAlpha(COLORS.red[500], 0.3) },
                          ]}
                        >
                          <XCircle size={16} color={COLORS.red[500]} />
                        </TouchableOpacity>
                      </>
                    )}

                    {/* High-value Escalate to Legal Contract */}
                    {!offer.contractId && isAccepted && (
                      <TouchableOpacity
                        onPress={() => handleEscalateToContract(offer.id)}
                        style={[styles.contractEscalateBtn, { borderColor: colors.primary }]}
                      >
                        <FileSignature size={16} color={colors.primary} />
                        <Text style={{ fontSize: 13, fontWeight: '700', color: colors.primary }}>
                          {language === 'sw' ? 'Unda Mkataba Rasmi' : 'Create Formal Contract'}
                        </Text>
                      </TouchableOpacity>
                    )}

                    {/* If fulfillment started, link to fulfillment tracking */}
                    {offer.fulfillmentId && (
                      <TouchableOpacity
                        onPress={() => router.push(`/soko/fulfillment/${offer.fulfillmentId}`)}
                        style={[styles.trackBtn, { backgroundColor: colors.primary }]}
                      >
                        <PackageCheck size={16} color={COLORS.cardLight} />
                        <Text style={{ color: COLORS.cardLight, fontWeight: '700', fontSize: 13 }}>
                          {language === 'sw' ? 'Fuatilia Usafirishaji' : 'Track Order'}
                        </Text>
                        <ArrowRight size={14} color={COLORS.cardLight} />
                      </TouchableOpacity>
                    )}
                  </View>
                </GlassCard>
              );
            })
          )}
        </ScrollView>
      </View>

      {/* COUNTER OFFER MODAL */}
      <Modal
        visible={Boolean(counterModalOffer)}
        animationType="slide"
        transparent
        onRequestClose={() => setCounterModalOffer(null)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalBox,
              { backgroundColor: isDark ? COLORS.cardDark : COLORS.cardLight },
            ]}
          >
            <Text style={[styles.modalHeading, { color: colors.text }]}>
              {language === 'sw' ? 'Weka Ofa Mbadala (Counter Offer)' : 'Submit Counter Offer'}
            </Text>

            <Text style={[styles.modalLabel, { color: colors.textMute }]}>
              {language === 'sw' ? 'Bei Mpya kwa kila Kizio (TSh)' : 'New Unit Price (TSh)'}
            </Text>
            <TextInput
              value={counterPrice}
              onChangeText={setCounterPrice}
              keyboardType="numeric"
              style={[
                styles.modalInput,
                { backgroundColor: colors.card, borderColor: colors.border, color: colors.primary },
              ]}
            />

            <Text style={[styles.modalLabel, { color: colors.textMute }]}>
              {language === 'sw' ? 'Ufafanuzi kwa Mhusika (Sababu ya bei)' : 'Counter Notes'}
            </Text>
            <TextInput
              value={counterNotes}
              onChangeText={setCounterNotes}
              placeholder="Mfano: Gharama za usafirishaji zimepanda kidogo..."
              placeholderTextColor={colors.textMute}
              style={[
                styles.modalInput,
                { backgroundColor: colors.card, borderColor: colors.border, color: colors.text },
              ]}
            />

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
              <TouchableOpacity
                onPress={() => setCounterModalOffer(null)}
                style={[styles.modalCancelBtn, { borderColor: colors.border }]}
              >
                <Text style={{ color: colors.textMute, fontWeight: '600' }}>Ghairi (Cancel)</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleSubmitCounter}
                style={[styles.modalSubmitBtn, { backgroundColor: colors.primary }]}
              >
                <Text style={{ color: COLORS.cardLight, fontWeight: '700' }}>Tuma Ofa Mbadala</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </PageScaffold>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  tabBar: {
    flexDirection: 'row',
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    marginHorizontal: 16,
    marginVertical: 10,
    padding: 4,
    maxWidth: 600,
    width: '92%',
    alignSelf: 'center',
  },
  tabBtn: {
    flex: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  scrollList: {
    padding: 16,
    paddingBottom: 40,
    maxWidth: 600,
    width: '100%',
    alignSelf: 'center',
    gap: 14,
  },
  emptyCard: {
    padding: 32,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    marginTop: 40,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },
  emptyBrowseBtn: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 8,
  },
  offerCard: {
    padding: 16,
    borderRadius: 18,
    gap: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  listingTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  pricingBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
  },
  priceNumber: {
    fontSize: 20,
    fontWeight: '800',
  },
  counterNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    backgroundColor: withAlpha(COLORS.info, 0.08),
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    marginTop: 4,
  },
  actionBtnPrimary: {
    flex: 1.5,
    height: 44,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  actionBtnPrimaryText: {
    color: COLORS.cardLight,
    fontSize: 13,
    fontWeight: '700',
  },
  actionBtnOutline: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnOutlineText: {
    fontSize: 13,
    fontWeight: '600',
  },
  actionBtnDecline: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contractEscalateBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  trackBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: withAlpha(COLORS.black, 0.6),
    justifyContent: 'center',
    padding: 20,
  },
  modalBox: {
    borderRadius: 20,
    padding: 20,
    gap: 10,
    maxWidth: 500,
    width: '100%',
    alignSelf: 'center',
  },
  modalHeading: {
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 4,
  },
  modalLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  modalInput: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 16,
  },
  modalCancelBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSubmitBtn: {
    flex: 1.5,
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
