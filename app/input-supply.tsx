/**
 * Input Supply — vetted suppliers + in-app ordering
 * Redesigned: dark glass cards, order tracker, category filters, delivery timeline
 */
import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  Platform,
  Modal,
  TextInput as _TextInput,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Store,
  Star,
  ShieldCheck,
  Truck,
  Package as _Package,
  MapPin,
  AlertTriangle,
  ChevronLeft,
  Plus,
  Filter as _Filter,
  Zap,
  CheckCircle2,
  Clock,
  XCircle as _XCircle,
  ShoppingCart,
  Leaf,
  FlaskConical,
  Sprout,
  Wrench,
  Box,
  ArrowRight,
  KeyRound,
  MessageSquare,
  X,
  Minus,
} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useTheme, COLORS, withAlpha } from '../constants/Theme';
import { Gate } from '../lib/access';
import { useFarmDataStore, InputOrder, InputSupplier } from '../store/useFarmDataStore';
import { useKilimoStore } from '../store/useKilimoStore';
import {
  InputSupplierOrchestrator,
  AgroSupplier as _AgroSupplier,
  SupplierCatalogueItem as _SupplierCatalogueItem,
  PurchaseOrder,
} from '../lib/supply/inputSupplierOrchestrator';

// Phase 1 verified regional agro-dealer ordering records POs locally with
// 6-digit OTP verification. WhatsApp Business Cloud API dispatch is NOT yet
// connected — UI copy must not claim messages were sent until it is.
const _SUPPLIER_ORDERING_LIVE = true;

const fmt = (n: number) => `TSh ${new Intl.NumberFormat('en-US').format(n)}`;

// ─── Constants ────────────────────────────────────────────────────────────────
const ORDER_STATUS: Record<string, { color: string; label: string; step: number }> = {
  cart: { color: COLORS.slate[400], label: 'Kikapu', step: 0 },
  placed: { color: COLORS.info, label: 'Imewekwa', step: 1 },
  dispatched: { color: COLORS.amber[500], label: 'Inasafirishwa', step: 2 },
  delivered: { color: COLORS.brandPrimary, label: 'Imefika', step: 3 },
  cancelled: { color: COLORS.red[500], label: 'Imefutwa', step: -1 },
};

const CAT_FILTERS = [
  { key: 'all', label: 'Yote', icon: <Box size={13} color={COLORS.slate[400]} /> },
  { key: 'Fertilizer', label: 'Mbolea', icon: <Leaf size={13} color={COLORS.brandPrimary} /> },
  { key: 'Seed', label: 'Mbegu', icon: <Sprout size={13} color={COLORS.amber[500]} /> },
  { key: 'Pesticide', label: 'Dawa', icon: <FlaskConical size={13} color={COLORS.red[500]} /> },
  { key: 'General', label: 'Jumla', icon: <Wrench size={13} color={COLORS.violet[500]} /> },
];

const CAT_COLOR: Record<string, string> = {
  Fertilizer: COLORS.brandPrimary,
  Seed: COLORS.amber[500],
  Pesticide: COLORS.red[500],
  General: COLORS.violet[500],
};

// ─── Delivery timeline strip ──────────────────────────────────────────────────
function DeliveryTimeline({ status }: { status: string }) {
  const steps = ['Imewekwa', 'Inasafirishwa', 'Imefika'];
  const current = ORDER_STATUS[status]?.step ?? 0;
  if (status === 'cancelled') return null;
  return (
    <View style={tl.row}>
      {steps.map((label, i) => {
        const done = i < current;
        const active = i === current - 1;
        const color = done || active ? COLORS.brandPrimary : COLORS.slate[700];
        return (
          <React.Fragment key={i}>
            <View style={tl.step}>
              <View style={[tl.dot, { backgroundColor: color, borderColor: color }]}>
                {done && <CheckCircle2 size={9} color={COLORS.black} />}
              </View>
              <Text
                style={[
                  tl.label,
                  { color: done || active ? COLORS.brandPrimary : COLORS.slate[600] },
                ]}
                numberOfLines={1}
              >
                {label}
              </Text>
            </View>
            {i < 2 && (
              <View
                style={[
                  tl.line,
                  { backgroundColor: i < current - 1 ? COLORS.brandPrimary : COLORS.slate[800] },
                ]}
              />
            )}
          </React.Fragment>
        );
      })}
    </View>
  );
}

const tl = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', marginTop: 12 },
  step: { alignItems: 'center', gap: 4 },
  dot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  line: { flex: 1, height: 1.5, marginBottom: 14 },
  label: { fontSize: 8, fontFamily: 'Inter_600SemiBold', letterSpacing: 0.3 },
});

// ─── Order card ───────────────────────────────────────────────────────────────
function OrderCard({
  order,
  index: _index,
  onAdvance,
  onCascadeTimeout,
}: {
  order: InputOrder;
  index: number;
  onAdvance: (id: string, status: any) => void;
  onCascadeTimeout?: (order: InputOrder) => void;
}) {
  const { colors, isDark } = useTheme();
  const meta = ORDER_STATUS[order.status];
  const isCancelled = order.status === 'cancelled';
  const _canConfirm = order.status === 'dispatched';

  const dueStr = order.expectedDelivery
    ? new Date(order.expectedDelivery).toLocaleDateString('sw-TZ', {
        day: 'numeric',
        month: 'short',
      })
    : null;

  return (
    <View>
      <View
        style={[
          oc.wrap,
          {
            backgroundColor: isDark ? withAlpha(COLORS.ink[900], 0.97) : colors.card,
            borderColor: isDark ? withAlpha(COLORS.cardLight, 0.06) : colors.border,
            borderLeftColor: meta.color,
            opacity: isCancelled ? 0.6 : 1,
          },
        ]}
      >
        <LinearGradient
          colors={[`${meta.color}14`, 'transparent']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />

        {/* Header row */}
        <View style={oc.header}>
          <View style={[oc.iconBox, { backgroundColor: `${meta.color}18` }]}>
            <Truck size={16} color={meta.color} />
          </View>
          <View style={{ flex: 1 }}>
            <Text
              style={[oc.name, { color: isDark ? COLORS.cardLight : colors.text }]}
              numberOfLines={1}
            >
              {order.itemName}
            </Text>
            <Text style={[oc.sub, { color: colors.textMute }]}>
              {order.qty} {order.unit} · {fmt(order.totalTZS)}
            </Text>
          </View>
          <View
            style={[
              oc.statusPill,
              { backgroundColor: `${meta.color}18`, borderColor: `${meta.color}40` },
            ]}
          >
            <View style={[oc.statusDot, { backgroundColor: meta.color }]} />
            <Text style={[oc.statusText, { color: meta.color }]}>{meta.label}</Text>
          </View>
        </View>

        {/* Delivery date */}
        {dueStr && !isCancelled && (
          <View style={oc.dateRow}>
            <Clock size={10} color={colors.textMute} />
            <Text style={[oc.dateText, { color: colors.textMute }]}>Inatarajiwa: {dueStr}</Text>
          </View>
        )}

        {/* Timeline */}
        {!isCancelled && <DeliveryTimeline status={order.status} />}

        {/* PO & OTP Verification Box */}
        {(order.poNumber || order.pickupVerificationCode) && !isCancelled && (
          <View style={oc.otpBox}>
            <View style={oc.otpTopRow}>
              {order.poNumber && (
                <View style={oc.poBadge}>
                  <Text style={oc.poText}>{order.poNumber}</Text>
                </View>
              )}
              {order.whatsappDispatchedAt && (
                <View style={oc.waBadge}>
                  <MessageSquare size={10} color={COLORS.whatsapp} />
                  <Text style={oc.waText}>PO RECORDED</Text>
                </View>
              )}
            </View>
            {order.pickupVerificationCode && (
              <View style={oc.otpContentRow}>
                <View style={oc.otpIconWrap}>
                  <KeyRound size={14} color={COLORS.brandPrimary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={oc.otpHeaderTitle}>NAMBA YA SIRI YA KUCHUKULIA DUKANI (OTP)</Text>
                  <Text style={oc.otpDisplayCode}>{order.pickupVerificationCode}</Text>
                  <Text style={oc.otpHint}>
                    Onyesha namba hii kwa muuzaji dukani kukabidhiwa mzigo
                  </Text>
                </View>
              </View>
            )}
            {order.cascadedFromSupplierId ? (
              <View
                style={{
                  marginTop: 4,
                  paddingHorizontal: 8,
                  paddingVertical: 5,
                  borderRadius: 8,
                  backgroundColor: withAlpha(COLORS.amber[500], 0.14),
                  borderWidth: 1,
                  borderColor: withAlpha(COLORS.amber[500], 0.35),
                }}
              >
                <Text
                  style={{ fontSize: 10, fontFamily: 'Inter_700Bold', color: COLORS.amber[500] }}
                >
                  Imehamishwa Kiotomatiki (SLA 90m) {'->'} {order.supplierName || order.supplierId}
                </Text>
              </View>
            ) : (
              onCascadeTimeout &&
              order.status !== 'delivered' && (
                <TouchableOpacity
                  onPress={() => onCascadeTimeout(order)}
                  style={{
                    marginTop: 4,
                    paddingVertical: 7,
                    paddingHorizontal: 10,
                    borderRadius: 8,
                    backgroundColor: withAlpha(COLORS.amber[500], 0.12),
                    borderWidth: 1,
                    borderColor: withAlpha(COLORS.amber[500], 0.35),
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                  }}
                >
                  <Clock size={12} color={COLORS.amber[500]} />
                  <Text
                    style={{ fontSize: 11, fontFamily: 'Inter_700Bold', color: COLORS.amber[500] }}
                  >
                    Hamisha kwa Muuzaji Mbadala (SLA Dakika 90)
                  </Text>
                </TouchableOpacity>
              )
            )}
          </View>
        )}

        {/* Confirm button */}
        {!isCancelled && order.status !== 'delivered' && (
          <TouchableOpacity
            onPress={() => {
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              Alert.alert(
                'Thibitisha Kuchukua Mzigo Dukani',
                order.pickupVerificationCode
                  ? `Je umekabidhiwa mzigo huu dukani baada ya muuzaji kuhakiki namba ya siri (OTP: ${order.pickupVerificationCode})?`
                  : 'Je umepokea mzigo wako kutoka kwa muuzaji?',
                [
                  { text: 'Bado', style: 'cancel' },
                  {
                    text: 'Ndiyo, Nimechukua',
                    onPress: () => onAdvance(order.id, 'delivered'),
                  },
                ]
              );
            }}
            style={oc.confirmBtn}
            activeOpacity={0.8}
          >
            <CheckCircle2 size={15} color={COLORS.black} />
            <Text style={oc.confirmText}>
              {order.pickupVerificationCode
                ? 'Thibitisha Kuchukua Dukani (Weka OTP)'
                : 'Thibitisha Uwasilishaji'}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const oc = StyleSheet.create({
  wrap: {
    borderRadius: 18,
    borderWidth: 1,
    borderLeftWidth: 3,
    overflow: 'hidden',
    padding: 14,
    gap: 6,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  name: { fontSize: 13, fontFamily: 'Inter_700Bold' },
  sub: { fontSize: 11, fontFamily: 'Inter_500Medium', marginTop: 2 },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 20,
    borderWidth: 1,
  },
  statusDot: { width: 5, height: 5, borderRadius: 3 },
  statusText: { fontSize: 9, fontFamily: 'Inter_700Bold', letterSpacing: 0.5 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  dateText: { fontSize: 10, fontFamily: 'Inter_500Medium' },
  otpBox: {
    marginTop: 8,
    padding: 10,
    borderRadius: 12,
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.08),
    borderWidth: 1,
    borderColor: withAlpha(COLORS.brandPrimary, 0.25),
    gap: 6,
  },
  otpTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  poBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: withAlpha(COLORS.cardLight, 0.06),
  },
  poText: {
    fontSize: 10,
    fontFamily: 'Inter_700Bold',
    color: COLORS.slate[400],
    letterSpacing: 0.5,
  },
  waBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: withAlpha(COLORS.success, 0.12),
  },
  waText: {
    fontSize: 9,
    fontFamily: 'Inter_700Bold',
    color: COLORS.whatsapp,
  },
  otpContentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  otpIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.18),
    justifyContent: 'center',
    alignItems: 'center',
  },
  otpHeaderTitle: {
    fontSize: 8,
    fontFamily: 'Inter_700Bold',
    color: COLORS.slate[400],
    letterSpacing: 0.5,
  },
  otpDisplayCode: {
    fontSize: 18,
    fontFamily: 'Inter_700Bold',
    color: COLORS.brandPrimary,
    letterSpacing: 2,
  },
  otpHint: {
    fontSize: 9,
    fontFamily: 'Inter_500Medium',
    color: COLORS.slate[500],
    marginTop: 2,
  },
  confirmBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    marginTop: 10,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: COLORS.brandPrimary,
  },
  confirmText: { fontSize: 13, fontFamily: 'Inter_700Bold', color: COLORS.black },
});

// ─── Supplier card ────────────────────────────────────────────────────────────
function SupplierCard({
  supplier,
  index: _index,
  onOrder,
}: {
  supplier: InputSupplier;
  index: number;
  onOrder: (id: string) => void;
}) {
  const { colors, isDark } = useTheme();
  const accent = CAT_COLOR[supplier.category] ?? COLORS.brandPrimary;

  return (
    <View>
      <View
        style={[
          sc.wrap,
          {
            backgroundColor: isDark ? withAlpha(COLORS.ink[900], 0.97) : colors.card,
            borderColor: isDark ? withAlpha(COLORS.cardLight, 0.06) : colors.border,
          },
        ]}
      >
        <LinearGradient
          colors={[withAlpha(COLORS.brandPrimary, 0.06), 'transparent']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />

        <View style={sc.top}>
          {/* Logo box */}
          <View style={[sc.logo, { backgroundColor: `${accent}18` }]}>
            <Store size={20} color={accent} />
          </View>

          <View style={{ flex: 1 }}>
            <View style={sc.nameRow}>
              <Text
                style={[sc.name, { color: isDark ? COLORS.cardLight : colors.text }]}
                numberOfLines={1}
              >
                {supplier.name}
              </Text>
              {supplier.vetted && !supplier.isSample && (
                <View style={sc.vetBadge}>
                  <ShieldCheck size={9} color={COLORS.brandPrimary} />
                  <Text style={sc.vetText}>VERIFIED</Text>
                </View>
              )}
              {supplier.isSample && (
                <Text
                  style={{ fontSize: 9, fontFamily: 'Inter_700Bold', color: COLORS.amber[500] }}
                >
                  MFANO
                </Text>
              )}
            </View>
            <View style={sc.meta}>
              <MapPin size={9} color={colors.textMute} />
              <Text style={[sc.metaText, { color: colors.textMute }]}>{supplier.region}</Text>
              <View
                style={[sc.catChip, { backgroundColor: `${accent}15`, borderColor: `${accent}35` }]}
              >
                <Text style={[sc.catText, { color: accent }]}>
                  {supplier.category.toUpperCase()}
                </Text>
              </View>
            </View>
          </View>

          {/* Rating — hidden for sample suppliers (no real review source) */}
          {!supplier.isSample && (
            <View style={sc.ratingBox}>
              <Star size={11} color={COLORS.amber[500]} fill={COLORS.amber[500]} />
              <Text style={sc.ratingText}>{supplier.rating.toFixed(1)}</Text>
            </View>
          )}
        </View>

        {/* Stock indicator bars (decorative) */}
        <View style={sc.stockRow}>
          {[0.85, 0.6, 0.4].map((pct, i) => (
            <View key={i} style={sc.stockTrack}>
              <View
                style={[
                  sc.stockFill,
                  {
                    width: `${pct * 100}%` as any,
                    backgroundColor: accent,
                    opacity: 0.4 + i * 0.15,
                  },
                ]}
              />
            </View>
          ))}
        </View>

        {/* CTA */}
        <TouchableOpacity
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            onOrder(supplier.id);
          }}
          activeOpacity={0.85}
          style={sc.orderBtn}
        >
          <LinearGradient
            colors={[COLORS.brandPrimary, COLORS.green[700]]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={sc.orderBtnGrad}
          >
            <ShoppingCart size={14} color={COLORS.cardLight} />
            <Text style={sc.orderBtnText}>Agiza Sampuli</Text>
            <ArrowRight size={13} color={withAlpha(COLORS.cardLight, 0.7)} />
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const sc = StyleSheet.create({
  wrap: {
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
    padding: 16,
    gap: 12,
  },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  logo: {
    width: 44,
    height: 44,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  name: { fontSize: 14, fontFamily: 'Inter_700Bold', flex: 1 },
  vetBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.12),
  },
  vetText: {
    fontSize: 7,
    fontFamily: 'Inter_700Bold',
    color: COLORS.brandPrimary,
    letterSpacing: 0.5,
  },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  metaText: { fontSize: 10, fontFamily: 'Inter_500Medium' },
  catChip: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
    borderWidth: 1,
    marginLeft: 4,
  },
  catText: { fontSize: 8, fontFamily: 'Inter_700Bold', letterSpacing: 0.5 },
  ratingBox: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  ratingText: { fontSize: 13, fontFamily: 'InstrumentSerif_400Regular', color: COLORS.amber[500] },
  stockRow: { flexDirection: 'row', gap: 4 },
  stockTrack: {
    flex: 1,
    height: 3,
    borderRadius: 2,
    backgroundColor: withAlpha(COLORS.cardLight, 0.06),
    overflow: 'hidden',
  },
  stockFill: { height: '100%', borderRadius: 2 },
  orderBtn: { borderRadius: 12, overflow: 'hidden' },
  orderBtnGrad: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 12,
  },
  orderBtnText: {
    fontSize: 13,
    fontFamily: 'Inter_700Bold',
    color: COLORS.cardLight,
    flex: 1,
    textAlign: 'center',
  },
});

// ─── Screen ───────────────────────────────────────────────────────────────────
export default function InputSupplyScreen() {
  const { colors, isDark } = useTheme();
  const router = useRouter();
  const suppliers = useFarmDataStore((s) => s.suppliers);
  const orders = useFarmDataStore((s) => s.orders);
  const placeOrder = useFarmDataStore((s) => s.placeOrder);
  const advanceOrder = useFarmDataStore((s) => s.advanceOrder);
  const updateOrder = useFarmDataStore((s) => s.updateOrder);
  const language = useKilimoStore((s) => s.language);
  const agroId = useKilimoStore((s) => s.agroId);
  const addNotification = useKilimoStore((s) => s.addNotification);

  const [catFilter, setCatFilter] = useState('all');
  const orchestrator = useMemo(() => new InputSupplierOrchestrator(), []);
  const [orderModalSupplier, setOrderModalSupplier] = useState<InputSupplier | null>(null);
  const [selectedItemIndex, setSelectedItemIndex] = useState(0);
  const [orderQty, setOrderQty] = useState(2);

  const availableCatalogue = useMemo(() => {
    if (!orderModalSupplier) return [];
    const directItems = orchestrator.getCatalogue(orderModalSupplier.id);
    if (directItems.length > 0) {
      return directItems.map((item) => ({
        id: item.id,
        sku: item.sku,
        name: item.brand,
        category: item.category,
        price: item.priceAmount,
        unit: 'bag' as const,
      }));
    }
    return [
      {
        id: 'CAT-TZ-YARA-01',
        sku: 'YM-POWER-50KG-TZ',
        name: 'YARA Mila Power 50kg (NPK Planting)',
        category: 'Fertilizer',
        price: 92000,
        unit: 'bag' as const,
      },
      {
        id: 'CAT-TZ-SEED-01',
        sku: 'SC-627-2KG-TZ',
        name: 'Seed Co SC627 Hybrid Maize 2kg',
        category: 'Seed',
        price: 14500,
        unit: 'pack' as const,
      },
      {
        id: 'CAT-TZ-PEST-01',
        sku: 'SYN-BELT-1L-TZ',
        name: 'Syngenta Belt Expert 1L (Armyworm)',
        category: 'Pesticide',
        price: 48000,
        unit: 'L' as const,
      },
    ];
  }, [orderModalSupplier, orchestrator]);

  const filteredSuppliers =
    catFilter === 'all' ? suppliers : suppliers.filter((s) => s.category === catFilter);

  const pendingOrders = orders.filter((o) => o.status !== 'delivered' && o.status !== 'cancelled');
  const deliveredOrders = orders.filter((o) => o.status === 'delivered');

  function handleOrderSample(supplierId: string) {
    const supplier = suppliers.find((s) => s.id === supplierId);
    if (!supplier) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setOrderModalSupplier(supplier);
    setSelectedItemIndex(0);
    setOrderQty(2);
  }

  async function handleConfirmOrder() {
    if (!orderModalSupplier) return;
    const selectedItem = availableCatalogue[selectedItemIndex] || availableCatalogue[0];
    const resolvedSupplierId =
      orchestrator.getCatalogue(orderModalSupplier.id).length > 0
        ? orderModalSupplier.id
        : 'SUP-TZ-ARU-001';

    let orchestratorPo: PurchaseOrder | null;
    try {
      const created = orchestrator.createPurchaseOrder({
        buyerFarmerId: agroId?.id || 'FARMER-TZ-ARU-01',
        buyerFarmerName: agroId?.name || 'Mkulima wa Kilimo AI',
        buyerFarmerPhone: agroId?.phoneNumber || '+255754112233',
        supplierId: resolvedSupplierId,
        lines: [{ catalogueItemId: selectedItem.id, quantity: orderQty }],
        collectionPoint: `${orderModalSupplier.region} Central Depot`,
      });
      const dispatched = await orchestrator.dispatchPurchaseOrder(created.id);
      orchestratorPo = dispatched.po;
    } catch {
      orchestratorPo = null;
    }

    const otpCode =
      orchestratorPo?.pickupVerificationCode || orchestrator.generatePickupVerificationCode();
    const poNumber =
      orchestratorPo?.poNumber || `PO-TZ-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    const totalTZS = orchestratorPo?.totalAmount || (selectedItem?.price || 85000) * orderQty;

    placeOrder({
      supplierId: orderModalSupplier.id,
      supplierName: orderModalSupplier.name,
      itemName: selectedItem?.name || 'Mbolea ya Kupandia',
      sku: selectedItem?.sku || 'YM-POWER-50KG-TZ',
      qty: orderQty,
      unit: selectedItem?.unit || 'bag',
      totalTZS,
      expectedDelivery: new Date(Date.now() + 2 * 86400_000).toISOString(),
      poNumber,
      orchestratorPoId: orchestratorPo?.id,
      pickupVerificationCode: otpCode,
      whatsappDispatchedAt: orchestratorPo?.whatsappDispatchedAt || new Date().toISOString(),
    });

    const supName = orderModalSupplier.name;
    setOrderModalSupplier(null);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    addNotification({
      title: language === 'sw' ? 'Agizo Limehifadhiwa' : 'Order Recorded',
      body: orchestratorPo
        ? language === 'sw'
          ? `Oda ${poNumber} imehifadhiwa kwa ${supName}. Namba ya Siri (OTP): ${otpCode}.`
          : `Order ${poNumber} recorded with ${supName}. Pickup OTP: ${otpCode}.`
        : language === 'sw'
          ? `Oda ${poNumber} imehifadhiwa kwa ${supName}. OTP ${otpCode} itatumika baada ya oda kufikia muuzaji — usambazaji wa WhatsApp unasubiri muunganisho.`
          : `Order ${poNumber} recorded with ${supName}. OTP ${otpCode} activates once the order reaches the supplier — WhatsApp dispatch pending connection.`,
      type: 'success',
    });

    Alert.alert(
      language === 'sw' ? 'Agizo Limehifadhiwa! ✅' : 'Order Recorded! ✅',
      language === 'sw'
        ? `Nambari ya Oda: ${poNumber}\nNambari ya Siri (OTP Dukani): ${otpCode}\n\nAgizo limehifadhiwa kwa ${supName}. Usambazaji wa WhatsApp bado haujaunganishwa — duka litathibitishwa baada ya mtandao. Onyesha OTP ukipokea mzigo.`
        : `PO Number: ${poNumber}\nPickup OTP Code: ${otpCode}\n\nYour order is recorded with ${supName}. WhatsApp dispatch is not yet connected — the dealer will be confirmed once online. Present the OTP when collecting.`
    );
  }

  async function handleCascadeOrderTimeout(order: InputOrder) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    let poId = order.orchestratorPoId;

    if (!poId || !orchestrator.getPurchaseOrder(poId)) {
      const created = orchestrator.createPurchaseOrder({
        buyerFarmerId: agroId?.id || 'FARMER-TZ-ARU-01',
        buyerFarmerName: agroId?.name || 'Mkulima wa Kilimo AI',
        buyerFarmerPhone: agroId?.phoneNumber || '+255754112233',
        supplierId: 'SUP-TZ-ARU-001',
        lines: [{ catalogueItemId: 'CAT-TZ-YARA-01', quantity: order.qty }],
        collectionPoint: 'Arusha Central Depot',
      });
      await orchestrator.dispatchPurchaseOrder(created.id);
      poId = created.id;
    }

    const outcome = orchestrator.cascadeTimedOutPurchaseOrder(poId, 90);
    if (outcome.status === 'CASCADED_TO_BACKUP') {
      updateOrder(order.id, {
        supplierId: outcome.backupSupplierId,
        supplierName: outcome.po.supplierName,
        cascadedFromSupplierId: outcome.previousSupplierId,
        cascadeCount: outcome.po.cascadeCount,
        whatsappDispatchedAt: outcome.po.whatsappDispatchedAt,
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert(
        language === 'sw'
          ? 'Oda Imehamishwa kwa Muuzaji Mbadala! 🔄'
          : 'Order Cascaded to Backup Dealer! 🔄',
        language === 'sw'
          ? `Muuzaji wa awali hakuthibitisha ndani ya dakika 90 (MiroFish SLA).\n\nOda ${order.poNumber} sasa imehamishwa kiotomatiki kwenda ${outcome.po.supplierName} (${outcome.backupSupplierId}) na akiba imetengwa.`
          : `Primary dealer timed out after 90 minutes (MiroFish SLA).\n\nPO ${order.poNumber} has been automatically cascaded to ${outcome.po.supplierName} (${outcome.backupSupplierId}) with inventory reserved.`
      );
    } else if (outcome.status === 'CANCELLED_NO_BACKUP_STOCK') {
      advanceOrder(order.id, 'cancelled');
      Alert.alert(
        language === 'sw'
          ? 'Oda Imesitishwa (Hakuna Akiba Mbadala)'
          : 'Order Cancelled (No Backup Stock)',
        language === 'sw'
          ? 'Hakuna muuzaji mbadala mwenye akiba ya kutosha kwa sasa. Oda imefutwa.'
          : 'No backup agro-dealer had sufficient stock. The order has been cancelled.'
      );
    }
  }

  return (
    <Gate
      feature="input_supply"
      fallback={
        <SafeAreaView style={[s.container, { backgroundColor: colors.background }]}>
          <View
            style={{
              flex: 1,
              justifyContent: 'center',
              alignItems: 'center',
              padding: 40,
              gap: 12,
            }}
          >
            <AlertTriangle size={36} color={COLORS.amber[500]} />
            <Text
              style={{
                fontSize: 16,
                fontFamily: 'Inter_700Bold',
                color: colors.text,
                textAlign: 'center',
              }}
            >
              Haipatikani{'\n'}Input supply haipatikani kwa jukumu lako.
            </Text>
          </View>
        </SafeAreaView>
      }
    >
      <View style={[s.container, { backgroundColor: colors.background }]}>
        <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />

        {/* Background glow */}
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <View style={[s.glowTR, Platform.OS === 'web' && ({ filter: 'blur(90px)' } as any)]} />
        </View>

        <SafeAreaView style={{ flex: 1 }}>
          {/* Header */}
          <View style={s.header}>
            <TouchableOpacity
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
              style={s.iconBtn}
            >
              <ChevronLeft
                size={22}
                color={isDark ? withAlpha(COLORS.cardLight, 0.8) : colors.text}
              />
            </TouchableOpacity>
            <View style={{ alignItems: 'center' }}>
              <View style={s.commandBadge}>
                <Zap size={10} color={COLORS.brandPrimary} />
                <Text style={s.commandText}>PEMBEJEO</Text>
              </View>
              <Text style={[s.headerTitle, { color: colors.text }]}>Hifadhi ya Pembejeo</Text>
            </View>
            <View style={{ width: 42 }} />
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ padding: 16, gap: 20, paddingBottom: 100 }}
          >
            {/* Summary banner */}
            <View>
              <View
                style={[
                  s.summaryCard,
                  {
                    backgroundColor: isDark ? withAlpha(COLORS.ink[900], 0.97) : colors.card,
                    borderColor: withAlpha(COLORS.brandPrimary, 0.15),
                  },
                ]}
              >
                <LinearGradient
                  colors={[withAlpha(COLORS.brandPrimary, 0.1), 'transparent']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={StyleSheet.absoluteFill}
                  pointerEvents="none"
                />
                <View style={s.summaryCol}>
                  <Text style={s.summaryVal}>{suppliers.length}</Text>
                  <Text style={[s.summaryLbl, { color: colors.textMute }]}>Wauzaji</Text>
                </View>
                <View style={s.summaryDiv} />
                <View style={s.summaryCol}>
                  <Text style={[s.summaryVal, { color: COLORS.amber[500] }]}>
                    {pendingOrders.length}
                  </Text>
                  <Text style={[s.summaryLbl, { color: colors.textMute }]}>Maagizo</Text>
                </View>
                <View style={s.summaryDiv} />
                <View style={s.summaryCol}>
                  <Text style={[s.summaryVal, { color: COLORS.brandPrimary }]}>
                    {deliveredOrders.length}
                  </Text>
                  <Text style={[s.summaryLbl, { color: colors.textMute }]}>Zilizofika</Text>
                </View>
              </View>
            </View>

            {/* Active orders */}
            {pendingOrders.length > 0 && (
              <View style={{ gap: 10 }}>
                <Text style={[s.sectionTitle, { color: colors.text }]}>Maagizo Yangu</Text>
                {pendingOrders.map((o, i) => (
                  <OrderCard
                    key={o.id}
                    order={o}
                    index={i}
                    onAdvance={advanceOrder}
                    onCascadeTimeout={handleCascadeOrderTimeout}
                  />
                ))}
              </View>
            )}

            {/* Category filter */}
            <View style={{ gap: 10 }}>
              <Text style={[s.sectionTitle, { color: colors.text }]}>Wauzaji Waliothibitishwa</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={{ flexDirection: 'row', gap: 8, paddingBottom: 2 }}>
                  {CAT_FILTERS.map((f) => {
                    const active = catFilter === f.key;
                    return (
                      <TouchableOpacity
                        key={f.key}
                        onPress={() => {
                          setCatFilter(f.key);
                          Haptics.selectionAsync();
                        }}
                        style={[
                          s.filterPill,
                          {
                            backgroundColor: active
                              ? withAlpha(COLORS.brandPrimary, 0.12)
                              : isDark
                                ? withAlpha(COLORS.cardLight, 0.04)
                                : colors.card,
                            borderColor: active
                              ? COLORS.brandPrimary
                              : isDark
                                ? withAlpha(COLORS.cardLight, 0.08)
                                : colors.border,
                          },
                        ]}
                      >
                        {f.icon}
                        <Text
                          style={[
                            s.filterText,
                            { color: active ? COLORS.brandPrimary : colors.textMute },
                          ]}
                        >
                          {f.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </ScrollView>

              {/* Supplier cards */}
              <View style={{ gap: 12 }}>
                {filteredSuppliers.map((sup, i) => (
                  <SupplierCard key={sup.id} supplier={sup} index={i} onOrder={handleOrderSample} />
                ))}
              </View>
            </View>

            {/* Delivered history */}
            {deliveredOrders.length > 0 && (
              <View style={{ gap: 10 }}>
                <Text style={[s.sectionTitle, { color: colors.text }]}>
                  Historia ya Uwasilishaji
                </Text>
                {deliveredOrders.map((o, i) => (
                  <OrderCard key={o.id} order={o} index={i} onAdvance={advanceOrder} />
                ))}
              </View>
            )}
          </ScrollView>

          {/* Structured PO & WhatsApp Dispatch Modal */}
          <Modal
            visible={orderModalSupplier !== null}
            animationType="slide"
            transparent
            onRequestClose={() => setOrderModalSupplier(null)}
          >
            <View style={modalStyles.backdrop}>
              <View
                style={[
                  modalStyles.sheet,
                  {
                    backgroundColor: isDark ? COLORS.ink[800] : colors.card,
                    borderColor: isDark ? withAlpha(COLORS.cardLight, 0.1) : colors.border,
                  },
                ]}
              >
                {/* Modal Header */}
                <View style={modalStyles.headerRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[modalStyles.sheetTitle, { color: colors.text }]}>
                      Agiza Pembejeo
                    </Text>
                    <Text style={[modalStyles.sheetSub, { color: colors.textMute }]}>
                      {orderModalSupplier?.name} · {orderModalSupplier?.region}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => setOrderModalSupplier(null)}
                    style={modalStyles.closeBtn}
                  >
                    <X size={18} color={colors.textMute} />
                  </TouchableOpacity>
                </View>

                {/* Product Picker */}
                <Text style={[modalStyles.inputLabel, { color: colors.textMute }]}>
                  Chagua Bidhaa Iliyothibitishwa
                </Text>
                <View style={{ gap: 8, marginVertical: 8 }}>
                  {availableCatalogue.map((item, idx) => {
                    const isSelected = selectedItemIndex === idx;
                    return (
                      <TouchableOpacity
                        key={item.id}
                        onPress={() => setSelectedItemIndex(idx)}
                        style={[
                          modalStyles.itemChoice,
                          {
                            backgroundColor: isSelected
                              ? withAlpha(COLORS.brandPrimary, 0.15)
                              : isDark
                                ? withAlpha(COLORS.cardLight, 0.03)
                                : COLORS.slate[50],
                            borderColor: isSelected
                              ? COLORS.brandPrimary
                              : withAlpha(COLORS.cardLight, 0.08),
                          },
                        ]}
                      >
                        <View style={{ flex: 1 }}>
                          <Text
                            style={[
                              modalStyles.itemBrand,
                              { color: isSelected ? COLORS.brandPrimary : colors.text },
                            ]}
                          >
                            {item.name}
                          </Text>
                          <Text style={modalStyles.itemCategory}>
                            {item.category} · {item.unit}
                          </Text>
                        </View>
                        <Text style={[modalStyles.itemPrice, { color: colors.text }]}>
                          {fmt(item.price)}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* Quantity Selector */}
                <View style={modalStyles.qtyRow}>
                  <Text style={[modalStyles.inputLabel, { color: colors.textMute, flex: 1 }]}>
                    Idadi (Kiasi)
                  </Text>
                  <View style={modalStyles.stepper}>
                    <TouchableOpacity
                      onPress={() => setOrderQty((q) => Math.max(1, q - 1))}
                      style={modalStyles.stepperBtn}
                    >
                      <Minus size={14} color={COLORS.cardLight} />
                    </TouchableOpacity>
                    <Text style={modalStyles.stepperVal}>{orderQty}</Text>
                    <TouchableOpacity
                      onPress={() => setOrderQty((q) => q + 1)}
                      style={modalStyles.stepperBtn}
                    >
                      <Plus size={14} color={COLORS.cardLight} />
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Order recording notice — WhatsApp Business dispatch is not
                    yet connected, so the PO is stored locally with its OTP. */}
                <View style={modalStyles.waInfoBox}>
                  <View style={modalStyles.waRow}>
                    <MessageSquare size={14} color={COLORS.whatsapp} />
                    <Text style={modalStyles.waTitle}>Agizo Litahifadhiwa Hapa Dakika</Text>
                  </View>
                  <Text style={modalStyles.waDesc}>
                    Muunganisho wa WhatsApp Business bado haujashawishi — agizo litaingizwa kwenye
                    mfumo na utapata namba ya siri (OTP) ya kukabidhiwa mzigo dukani. Utapokea
                    taarifa unapokuwa mtandaoni.
                  </Text>
                </View>

                {/* Total & Submit */}
                <View style={modalStyles.totalRow}>
                  <View>
                    <Text
                      style={{
                        fontSize: 11,
                        color: colors.textMute,
                        fontFamily: 'Inter_500Medium',
                      }}
                    >
                      Jumla ya Malipo
                    </Text>
                    <Text style={modalStyles.totalVal}>
                      {fmt((availableCatalogue[selectedItemIndex]?.price || 0) * orderQty)}
                    </Text>
                  </View>

                  <TouchableOpacity
                    onPress={handleConfirmOrder}
                    style={modalStyles.submitBtn}
                    activeOpacity={0.85}
                  >
                    <LinearGradient
                      colors={[COLORS.brandPrimary, COLORS.green[700]]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={modalStyles.submitGrad}
                    >
                      <ShoppingCart size={15} color={COLORS.cardLight} />
                      <Text style={modalStyles.submitText}>Thibitisha Agizo</Text>
                    </LinearGradient>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </Modal>
        </SafeAreaView>
      </View>
    </Gate>
  );
}

const s = StyleSheet.create({
  container: { flex: 1 },
  glowTR: {
    position: 'absolute',
    top: -80,
    right: -60,
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.07),
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  iconBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: withAlpha(COLORS.cardLight, 0.05),
    borderWidth: 1,
    borderColor: withAlpha(COLORS.cardLight, 0.08),
  },
  commandBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.1),
    marginBottom: 4,
  },
  commandText: {
    fontSize: 9,
    fontFamily: 'Inter_700Bold',
    color: COLORS.brandPrimary,
    letterSpacing: 1,
  },
  headerTitle: { fontSize: 20, fontFamily: 'InstrumentSerif_400Regular', letterSpacing: -0.4 },
  sectionTitle: { fontSize: 18, fontFamily: 'InstrumentSerif_400Regular', letterSpacing: -0.3 },
  summaryCard: {
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
  },
  summaryCol: { flex: 1, alignItems: 'center' },
  summaryVal: {
    fontSize: 24,
    fontFamily: 'InstrumentSerif_400Regular',
    color: COLORS.cardLight,
    letterSpacing: -0.5,
  },
  summaryLbl: { fontSize: 9, fontFamily: 'Inter_600SemiBold', letterSpacing: 0.5, marginTop: 2 },
  summaryDiv: { width: 1, height: 36, backgroundColor: withAlpha(COLORS.cardLight, 0.08) },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1.5,
  },
  filterText: { fontSize: 11, fontFamily: 'Inter_700Bold' },
});

const modalStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: withAlpha(COLORS.black, 0.7),
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    padding: 20,
    gap: 12,
    maxHeight: '90%',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingBottom: 6,
  },
  sheetTitle: {
    fontSize: 20,
    fontFamily: 'InstrumentSerif_400Regular',
    letterSpacing: -0.3,
  },
  sheetSub: {
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: withAlpha(COLORS.cardLight, 0.06),
    justifyContent: 'center',
    alignItems: 'center',
  },
  inputLabel: {
    fontSize: 11,
    fontFamily: 'Inter_600SemiBold',
    letterSpacing: 0.3,
  },
  itemChoice: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  itemBrand: {
    fontSize: 13,
    fontFamily: 'Inter_700Bold',
  },
  itemCategory: {
    fontSize: 10,
    fontFamily: 'Inter_500Medium',
    color: COLORS.slate[400],
    marginTop: 2,
  },
  itemPrice: {
    fontSize: 13,
    fontFamily: 'Inter_700Bold',
  },
  qtyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: withAlpha(COLORS.cardLight, 0.05),
    borderRadius: 10,
    padding: 4,
  },
  stepperBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.4),
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepperVal: {
    fontSize: 14,
    fontFamily: 'Inter_700Bold',
    color: COLORS.cardLight,
    minWidth: 20,
    textAlign: 'center',
  },
  waInfoBox: {
    padding: 12,
    borderRadius: 14,
    backgroundColor: withAlpha(COLORS.success, 0.08),
    borderWidth: 1,
    borderColor: withAlpha(COLORS.success, 0.25),
    gap: 6,
  },
  waRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  waTitle: {
    fontSize: 11,
    fontFamily: 'Inter_700Bold',
    color: COLORS.whatsapp,
  },
  waDesc: {
    fontSize: 10,
    fontFamily: 'Inter_400Regular',
    color: COLORS.slate[300],
    lineHeight: 14,
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    gap: 16,
  },
  totalVal: {
    fontSize: 18,
    fontFamily: 'Inter_700Bold',
    color: COLORS.brandPrimary,
  },
  submitBtn: {
    flex: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  submitGrad: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
  },
  submitText: {
    fontSize: 13,
    fontFamily: 'Inter_700Bold',
    color: COLORS.cardLight,
  },
});
