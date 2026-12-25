/**
 * Daftari la Fedha — Financial Tracker
 * Income/expense ledger with monthly P&L, category breakdown, budget progress tracking,
 * contract-linked invoice generator, cash flow warnings, and mobile money sync hooks.
 */
import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Alert,
  Dimensions,
  Modal,
  Share,
  KeyboardAvoidingView,
  Platform,
  FlatList,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  ChevronLeft,
  TrendingUp,
  TrendingDown,
  Plus,
  ArrowUpRight,
  ArrowDownLeft,
  FileText,
  Tag,
  ChevronRight,
  Wheat,
  Truck,
  Package,
  Droplets,
  Zap,
  ShieldAlert,
  CheckCircle2 as _CheckCircle2,
  Calendar as _Calendar,
  Smartphone,
  X,
} from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme, COLORS, withAlpha } from '../constants/Theme';
import { useKilimoStore } from '../store/useKilimoStore';
import { useT } from '../lib/i18n';
import { useFarmDataStore, LedgerEntry } from '../store/useFarmDataStore';
import { useContractsStore } from '../store/useContractsStore';
import { pushLedgerEntry } from '../lib/credit/ledgerSync';
import { CREDIT_ALLOW_REAL } from '../lib/credit/realDataFlag';
import Svg, {
  Line as SvgLine,
  Text as SvgText,
  Rect as SvgRect,
  Defs as SvgDefs,
  LinearGradient as SvgGrad,
  Stop as SvgStop,
} from 'react-native-svg';
import { BlurView } from 'expo-blur';
import { GlassCard, EmptyState } from '../components/PageScaffold';
import { useActiveMarket } from '../store/useEnterpriseStore';
import { formatMoney, formatDate, MarketConfig } from '../lib/markets';

const { width: _SW } = Dimensions.get('window');

const INVOICE_GENERATION_LIVE = true;

type Category = 'mazao' | 'mbolea' | 'usafirishaji' | 'umwagiliaji' | 'zana' | 'nyingine';
const CATEGORY_KEYS: Category[] = [
  'mazao',
  'mbolea',
  'usafirishaji',
  'umwagiliaji',
  'zana',
  'nyingine',
];
function categoryOf(entry: LedgerEntry): Category {
  return (CATEGORY_KEYS as string[]).includes(entry.category)
    ? (entry.category as Category)
    : 'nyingine';
}

const CAT_META: Record<
  Category,
  { icon: (c: string) => React.ReactNode; color: string; label: string; labelEn: string }
> = {
  mazao: {
    icon: (c) => <Wheat size={14} color={c} />,
    color: COLORS.brandPrimary,
    label: 'Mazao',
    labelEn: 'Crops',
  },
  mbolea: {
    icon: (c) => <Package size={14} color={c} />,
    color: COLORS.amber[500],
    label: 'Mbolea',
    labelEn: 'Inputs',
  },
  usafirishaji: {
    icon: (c) => <Truck size={14} color={c} />,
    color: COLORS.info,
    label: 'Usafirishaji',
    labelEn: 'Transport',
  },
  umwagiliaji: {
    icon: (c) => <Droplets size={14} color={c} />,
    color: COLORS.cyan[500],
    label: 'Umwagiliaji',
    labelEn: 'Irrigation',
  },
  zana: {
    icon: (c) => <Zap size={14} color={c} />,
    color: COLORS.violet[500],
    label: 'Zana',
    labelEn: 'Tools',
  },
  nyingine: {
    icon: (c) => <Tag size={14} color={c} />,
    color: COLORS.slate[400],
    label: 'Nyingine',
    labelEn: 'Other',
  },
};

function fmtTZS(n: number, market: MarketConfig) {
  return formatMoney(Math.round(n), market);
}
function fmtDate(iso: string, market: MarketConfig) {
  return formatDate(iso, market, { month: 'short', day: 'numeric' }, 'sw');
}

function MonthlyChart({
  months,
  colors,
}: {
  months: { label: string; income: number; expense: number }[];
  colors: any;
}) {
  // `|| 360` guards against Dimensions.get('window').width reading 0 on
  // first web hydration — an unguarded 0 here flowed into a negative SVG
  // chart width downstream (real console error + broken chart flash).
  const CW = Math.max(100, (Dimensions.get('window').width || 360) - 64);
  const H = 110;
  const PAD_LEFT = 42;
  const PAD_BOT = 24;
  const PAD_TOP = 8;
  const chartW = CW - PAD_LEFT - 8;
  const chartH = H - PAD_BOT - PAD_TOP;
  const maxVal = Math.max(...months.flatMap((m) => [m.income, m.expense]), 1);
  const toY = (v: number) => PAD_TOP + chartH - (v / maxVal) * chartH;
  const barW = Math.max(6, (chartW / months.length - 6) / 2);
  const colW = chartW / months.length;
  const gridVals = [0.25, 0.5, 0.75, 1.0];

  const fmtK = (v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : `${Math.round(v)}`);

  return (
    <View>
      <View style={{ flexDirection: 'row', gap: 16, marginBottom: 8, paddingHorizontal: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <View
            style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: colors.primary }}
          />
          <Text style={{ fontFamily: 'Inter_600SemiBold', fontSize: 12, color: colors.textMute }}>
            Mapato
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <View
            style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: COLORS.red[500] }}
          />
          <Text style={{ fontFamily: 'Inter_600SemiBold', fontSize: 12, color: colors.textMute }}>
            Matumizi
          </Text>
        </View>
      </View>
      <Svg width={CW} height={H}>
        <SvgDefs>
          <SvgGrad id="incGrad" x1="0" y1="0" x2="0" y2="1">
            <SvgStop offset="0%" stopColor={colors.primary} stopOpacity="1" />
            <SvgStop offset="100%" stopColor={COLORS.brandPrimaryBright} stopOpacity="0.9" />
          </SvgGrad>
          <SvgGrad id="expGrad" x1="0" y1="0" x2="0" y2="1">
            <SvgStop offset="0%" stopColor={COLORS.red[500]} stopOpacity="0.85" />
            <SvgStop offset="100%" stopColor={COLORS.error} stopOpacity="0.7" />
          </SvgGrad>
        </SvgDefs>

        {gridVals.map((pct) => {
          const gy = toY(maxVal * pct);
          return (
            <SvgLine
              key={pct}
              x1={PAD_LEFT}
              y1={gy}
              x2={CW - 8}
              y2={gy}
              stroke={colors.border}
              strokeWidth="0.8"
              strokeDasharray="3,3"
            />
          );
        })}
        {gridVals.map((pct) => (
          <SvgText
            key={pct}
            x={PAD_LEFT - 4}
            y={toY(maxVal * pct) + 3.5}
            fontSize="12"
            fontFamily="Inter_600SemiBold"
            fill={colors.textMute}
            textAnchor="end"
          >
            {fmtK(maxVal * pct)}
          </SvgText>
        ))}

        <SvgLine
          x1={PAD_LEFT}
          y1={PAD_TOP}
          x2={PAD_LEFT}
          y2={PAD_TOP + chartH}
          stroke={colors.border}
          strokeWidth="1"
        />

        {months.map((m, i) => {
          const cx = PAD_LEFT + i * colW + colW / 2;
          const incH = Math.max(2, (m.income / maxVal) * chartH);
          const expH = Math.max(2, (m.expense / maxVal) * chartH);
          const isLast = i === months.length - 1;
          return (
            <React.Fragment key={m.label}>
              <SvgRect
                x={cx - barW - 1}
                y={toY(m.income)}
                width={barW}
                height={incH}
                rx="3"
                fill={isLast ? 'url(#incGrad)' : colors.primary}
                opacity={isLast ? 1 : 0.45}
              />
              <SvgRect
                x={cx + 1}
                y={toY(m.expense)}
                width={barW}
                height={expH}
                rx="3"
                fill={isLast ? 'url(#expGrad)' : COLORS.red[500]}
                opacity={isLast ? 0.85 : 0.3}
              />
              <SvgText
                x={cx}
                y={H - 4}
                fontSize="12"
                fontFamily="Inter_600SemiBold"
                fill={isLast ? colors.text : colors.textMute}
                textAnchor="middle"
              >
                {m.label}
              </SvgText>
              {isLast && (
                <SvgText
                  x={cx - barW / 2 - 1}
                  y={toY(m.income) - 3}
                  fontSize="12"
                  fontFamily="Inter_700Bold"
                  fill={colors.primary}
                  textAnchor="middle"
                >
                  {fmtK(m.income)}
                </SvgText>
              )}
            </React.Fragment>
          );
        })}

        <SvgLine
          x1={PAD_LEFT}
          y1={PAD_TOP + chartH}
          x2={CW - 8}
          y2={PAD_TOP + chartH}
          stroke={colors.border}
          strokeWidth="1"
        />
      </Svg>
    </View>
  );
}

export default function FinanceScreen() {
  const market = useActiveMarket();
  const { t } = useT('screens');
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const language = useKilimoStore((s) => s.language);
  const entries = useFarmDataStore((s) => s.ledger);
  const addLedgerEntry = useFarmDataStore((s) => s.addLedgerEntry);
  const contracts = useContractsStore((s) => s.contracts);
  const [filter, setFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [showAdd, setShowAdd] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [newType, setNewType] = useState<'income' | 'expense'>('income');
  const [newCat, setNewCat] = useState<Category>('mazao');

  // Budget state
  const budgetLimit = 200000; // Monthly limit
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [selectedContractId, setSelectedContractId] = useState<string | null>(null);

  const totalIncome = useMemo(
    () => entries.filter((e) => e.amountTZS > 0).reduce((a, b) => a + b.amountTZS, 0),
    [entries]
  );
  const totalExpense = useMemo(
    () => entries.filter((e) => e.amountTZS < 0).reduce((a, b) => a + Math.abs(b.amountTZS), 0),
    [entries]
  );
  const profit = totalIncome - totalExpense;

  // Real month bucketing from the ledger's own dates — not a projection.
  const currentMonthExpense = useMemo(() => {
    const now = new Date();
    return entries
      .filter((e) => {
        const d = new Date(e.date);
        return (
          e.amountTZS < 0 &&
          d.getMonth() === now.getMonth() &&
          d.getFullYear() === now.getFullYear()
        );
      })
      .reduce((a, b) => a + Math.abs(b.amountTZS), 0);
  }, [entries]);

  const budgetProgressPct = Math.min(1, currentMonthExpense / budgetLimit);

  const filtered = useMemo(
    () =>
      filter === 'all'
        ? entries
        : entries.filter((e) => (filter === 'income' ? e.amountTZS > 0 : e.amountTZS < 0)),
    [entries, filter]
  );

  const catTotals = useMemo(() => {
    const map: Partial<Record<Category, number>> = {};
    entries.forEach((e) => {
      const cat = categoryOf(e);
      map[cat] = (map[cat] ?? 0) + e.amountTZS;
    });
    return Object.entries(map)
      .sort((a, b) => Math.abs(b[1]!) - Math.abs(a[1]!))
      .slice(0, 4) as [Category, number][];
  }, [entries]);

  // Real per-month income/expense totals from the ledger's own dates, for
  // the last 6 months — replaces a previous version that generated a
  // sine/cosine "trend" with no relationship to any real transaction.
  const months = useMemo(() => {
    const labels = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'Mei',
      'Jun',
      'Jul',
      'Ago',
      'Sep',
      'Okt',
      'Nov',
      'Des',
    ];
    const now = new Date();
    const buckets: { label: string; income: number; expense: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      buckets.push({ label: labels[d.getMonth()], income: 0, expense: 0 });
    }
    entries.forEach((e) => {
      const d = new Date(e.date);
      const monthsAgo =
        (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth());
      if (monthsAgo < 0 || monthsAgo > 5) return;
      const bucket = buckets[5 - monthsAgo];
      if (e.amountTZS > 0) bucket.income += e.amountTZS;
      else bucket.expense += Math.abs(e.amountTZS);
    });
    return buckets;
  }, [entries]);

  const handleAdd = async () => {
    const amt = parseFloat(newAmount.replace(/,/g, ''));
    if (!newLabel || !amt || amt <= 0) {
      Alert.alert(t('pleaseCompleteTheForm'));
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const id = `l_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const entry: LedgerEntry = {
      id,
      date: new Date().toISOString(),
      category: newCat,
      description: newLabel,
      amountTZS: newType === 'income' ? amt : -amt,
      // Farmer-typed entry: real data (CRE-179).
      source: 'self_reported',
    };
    // Offline-first: saved locally immediately, then best-effort synced to
    // the server ledger backing the RillBadge credit score (same pattern
    // as agro-id.tsx's own entry form).
    addLedgerEntry(entry);
    setShowAdd(false);
    setNewLabel('');
    setNewAmount('');
    await pushLedgerEntry(entry);
  };

  const handleGenerateInvoice = async () => {
    const contract = contracts.find((c) => c.id === selectedContractId);
    if (!contract) return;

    if (!INVOICE_GENERATION_LIVE) {
      setShowInvoiceModal(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      Alert.alert(t('comingSoon'), t('generatingAndSendingAReal'));
      return;
    }

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const nextMilestone = contract.milestones.find((m) => !m.paid);
    const amountTZS = nextMilestone
      ? nextMilestone.amountTZS
      : contract.quantityKg * contract.pricePerKgTZS;
    const invoiceNumber = `INV-KILIMO-${new Date().getFullYear()}-${Date.now()
      .toString(36)
      .slice(-4)
      .toUpperCase()}`;

    const entry: LedgerEntry = {
      id: `l_inv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      date: new Date().toISOString(),
      category: 'mazao',
      description: `${invoiceNumber} · ${contract.title} (${contract.buyer})`,
      amountTZS,
    };

    addLedgerEntry(entry);
    setShowInvoiceModal(false);
    await pushLedgerEntry(entry);

    const invoiceText = `RillField — ANKARA YA MKATABA / CONTRACT INVOICE
Invoice No: ${invoiceNumber}
Date: ${new Date().toISOString().slice(0, 10)}
Contract: ${contract.title}
Buyer: ${contract.buyer}
Milestone: ${nextMilestone ? nextMilestone.label : 'Full Settlement'}
Quantity: ${contract.quantityKg.toLocaleString()} kg @ ${formatMoney(contract.pricePerKgTZS, market)}/kg
Total Due: ${formatMoney(amountTZS, market)}`;

    Share.share({
      title: invoiceNumber,
      message: invoiceText,
    }).catch(() => {});
  };

  const renderEntry = ({ item: e, index: i }: { item: LedgerEntry; index: number }) => {
    const meta = CAT_META[categoryOf(e)];
    const isIncome = e.amountTZS > 0;
    return (
      <Animated.View key={e.id} entering={FadeInDown.delay(i * 40).springify()}>
        <View style={[s.entryRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={[s.entryIcon, { backgroundColor: withAlpha(meta.color, 0.094) }]}>
            {meta.icon(meta.color)}
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[s.entryLabel, { color: colors.text }]} numberOfLines={1}>
              {e.description}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={[s.catBadge, { backgroundColor: withAlpha(meta.color, 0.094) }]}>
                <Text style={[s.catBadgeTxt, { color: meta.color }]}>
                  {language === 'sw' ? meta.label : meta.labelEn}
                </Text>
              </View>
              <Text style={[s.entryDate, { color: colors.textMute }]}>
                {fmtDate(e.date, market)}
              </Text>
            </View>
          </View>
          <Text style={[s.entryAmt, { color: isIncome ? colors.primary : COLORS.red[500] }]}>
            {isIncome ? '+' : '-'}
            {fmtTZS(Math.abs(e.amountTZS), market)}
          </Text>
        </View>
      </Animated.View>
    );
  };

  return (
    <View style={[s.root, { backgroundColor: colors.background }]}>
      <LinearGradient
        colors={
          isDark
            ? [COLORS.bgDark, COLORS.ink[900], colors.background]
            : [COLORS.teal[50], COLORS.slate[50], colors.background]
        }
        style={StyleSheet.absoluteFill}
        locations={[0, 0.3, 1]}
      />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <SafeAreaView style={{ flex: 1 }}>
          {/* Header */}
          <View style={s.header}>
            <TouchableOpacity
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
              style={[s.backBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
              accessibilityRole="button"
              accessibilityLabel={t('goBack')}
            >
              <ChevronLeft size={20} color={colors.text} />
            </TouchableOpacity>
            <View style={{ flex: 1 }}>
              <Text style={[s.title, { color: colors.text }]}>{t('financeTracker')}</Text>
              <Text style={[s.sub, { color: colors.textMute }]}>
                {entries.length} {t('records')}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => router.push('/agro-id')}
              style={[
                s.exportBtn,
                {
                  backgroundColor: withAlpha(colors.primary, 0.094),
                  borderColor: withAlpha(colors.primary, 0.267),
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel={t('downloadPdfReport')}
            >
              <FileText size={14} color={colors.primary} />
              <Text style={[s.exportTxt, { color: colors.primary }]}>PDF</Text>
            </TouchableOpacity>
          </View>

          <FlatList
            data={filtered}
            keyExtractor={(e) => e.id}
            renderItem={renderEntry}
            ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
            ListHeaderComponent={
              <>
                {/* Cash Flow Warning Banner — a real threshold on the real ledger
              totals, not a forecast. Previously worded as "Projected...next
              month" implying a prediction model that doesn't exist. */}
                {entries.length > 0 && profit < 50000 && (
                  <Animated.View entering={FadeInUp} style={s.cashFlowWarning}>
                    <ShieldAlert size={18} color={COLORS.red[500]} />
                    <View style={{ flex: 1 }}>
                      <Text style={s.warningTitle}>{t('cashFlowAlert')}</Text>
                      <Text style={s.warningDesc}>{t('yourCurrentProfitMarginIs')}</Text>
                    </View>
                  </Animated.View>
                )}

                {/* P&L Summary */}
                <Animated.View
                  entering={FadeInUp.springify()}
                  style={{ paddingHorizontal: 16, marginTop: 8 }}
                >
                  <LinearGradient
                    colors={
                      isDark
                        ? [COLORS.cardDark, COLORS.ink[900]]
                        : [COLORS.teal[50], COLORS.green[50]]
                    }
                    style={[
                      s.plCard,
                      {
                        borderColor: isDark
                          ? withAlpha(COLORS.brandPrimary, 0.133)
                          : withAlpha(COLORS.brandPrimary, 0.2),
                      },
                    ]}
                  >
                    <View style={s.plRow}>
                      <View style={s.plItem}>
                        <Text style={[s.plLabel, { color: colors.textMute }]}>{t('income')}</Text>
                        <Text style={[s.plValue, { color: colors.primary }]}>
                          {fmtTZS(totalIncome, market)}
                        </Text>
                      </View>
                      <View style={[s.plDivider, { backgroundColor: colors.border }]} />
                      <View style={s.plItem}>
                        <Text style={[s.plLabel, { color: colors.textMute }]}>{t('expenses')}</Text>
                        <Text style={[s.plValue, { color: COLORS.red[500] }]}>
                          {fmtTZS(totalExpense, market)}
                        </Text>
                      </View>
                      <View style={[s.plDivider, { backgroundColor: colors.border }]} />
                      <View style={s.plItem}>
                        <Text style={[s.plLabel, { color: colors.textMute }]}>{t('profit')}</Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          {profit >= 0 ? (
                            <TrendingUp size={14} color={colors.primary} />
                          ) : (
                            <TrendingDown size={14} color={COLORS.red[500]} />
                          )}
                          <Text
                            style={[
                              s.plValue,
                              { color: profit >= 0 ? colors.primary : COLORS.red[500] },
                            ]}
                          >
                            {fmtTZS(Math.abs(profit), market)}
                          </Text>
                        </View>
                      </View>
                    </View>
                  </LinearGradient>
                </Animated.View>

                {/* Monthly Budgeting Section */}
                <Animated.View
                  entering={FadeInDown}
                  style={{ paddingHorizontal: 16, marginTop: 12 }}
                >
                  <GlassCard style={s.budgetCard}>
                    <View
                      style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <Text style={[s.chartTitle, { color: colors.text }]}>
                        {t('monthlyOperationsBudget')}
                      </Text>
                      <Text
                        style={{ fontFamily: 'Inter_700Bold', fontSize: 12, color: colors.primary }}
                      >
                        {fmtTZS(currentMonthExpense, market)} / {fmtTZS(budgetLimit, market)}
                      </Text>
                    </View>
                    <View style={[s.budgetBarBg, { backgroundColor: colors.border }]}>
                      <View
                        style={[
                          s.budgetBarFill,
                          {
                            width: `${budgetProgressPct * 100}%`,
                            backgroundColor:
                              budgetProgressPct > 0.85 ? COLORS.red[500] : colors.primary,
                          },
                        ]}
                      />
                    </View>
                    <Text
                      style={{
                        fontSize: 12,
                        fontFamily: 'Inter_500Medium',
                        color: colors.textMute,
                      }}
                    >
                      {t('budgetConsumed', { pct: Math.round(budgetProgressPct * 100) })}
                    </Text>
                  </GlassCard>
                </Animated.View>

                {/* Monthly chart */}
                <Animated.View
                  entering={FadeInDown.delay(80).springify()}
                  style={{ paddingHorizontal: 16, marginTop: 12 }}
                >
                  <View
                    style={[
                      s.chartCard,
                      { backgroundColor: colors.card, borderColor: colors.border },
                    ]}
                  >
                    <View style={s.chartHeader}>
                      <Text style={[s.chartTitle, { color: colors.text }]}>
                        {t('6MonthOverview')}
                      </Text>
                      <View style={s.legendRow}>
                        <View style={[s.legendDot, { backgroundColor: colors.primary }]} />
                        <Text style={[s.legendTxt, { color: colors.textMute }]}>
                          {t('income2')}
                        </Text>
                        <View style={[s.legendDot, { backgroundColor: COLORS.red[500] }]} />
                        <Text style={[s.legendTxt, { color: colors.textMute }]}>
                          {t('expenses2')}
                        </Text>
                      </View>
                    </View>
                    <MonthlyChart months={months} colors={colors} />
                  </View>
                </Animated.View>

                {/* Mobile Money Integrations — no real Daraja/Tigo Pesa API wiring
              exists in this codebase yet, so this is honestly disclosed as
              not-yet-connected instead of showing fake "AUTO-SYNC" badges
              with a moving "Last sync: Just now" timestamp. */}
                <Animated.View
                  entering={FadeInDown.delay(100)}
                  style={{ paddingHorizontal: 16, marginTop: 12 }}
                >
                  <GlassCard style={{ padding: 16, gap: 10 }}>
                    <Text style={[s.chartTitle, { color: colors.text }]}>
                      {t('mobileMoneyIntegrations')}
                    </Text>
                    <View style={s.syncRow}>
                      <Smartphone size={16} color={colors.textMute} />
                      <View style={{ flex: 1 }}>
                        <Text style={[s.syncTitle, { color: colors.text }]}>Vodacom M-Pesa</Text>
                        <Text
                          style={{
                            fontSize: 12,
                            fontFamily: 'Inter_500Medium',
                            color: colors.textMute,
                          }}
                        >
                          {t('notConnectedYet')}
                        </Text>
                      </View>
                    </View>

                    <View style={s.syncRow}>
                      <Smartphone size={16} color={colors.textMute} />
                      <View style={{ flex: 1 }}>
                        <Text style={[s.syncTitle, { color: colors.text }]}>Tigo Pesa</Text>
                        <Text
                          style={{
                            fontSize: 12,
                            fontFamily: 'Inter_500Medium',
                            color: colors.textMute,
                          }}
                        >
                          {t('notConnectedYet')}
                        </Text>
                      </View>
                    </View>
                  </GlassCard>
                </Animated.View>

                {/* Category breakdown */}
                <Animated.View
                  entering={FadeInDown.delay(120).springify()}
                  style={{ paddingHorizontal: 16, marginTop: 12 }}
                >
                  <View
                    style={[
                      s.catCard,
                      { backgroundColor: colors.card, borderColor: colors.border },
                    ]}
                  >
                    <Text style={[s.chartTitle, { color: colors.text }]}>
                      {t('breakdownByCategory')}
                    </Text>
                    <View style={{ gap: 10, marginTop: 10 }}>
                      {catTotals.map(([cat, val]) => {
                        const meta = CAT_META[cat];
                        const pct = Math.min(
                          1,
                          Math.abs(val) / Math.max(totalIncome, totalExpense, 1)
                        );
                        return (
                          <View key={cat} style={s.catRow}>
                            <View
                              style={[s.catIcon, { backgroundColor: withAlpha(meta.color, 0.094) }]}
                            >
                              {meta.icon(meta.color)}
                            </View>
                            <View style={{ flex: 1, gap: 4 }}>
                              <View
                                style={{ flexDirection: 'row', justifyContent: 'space-between' }}
                              >
                                <Text style={[s.catLabel, { color: colors.text }]}>
                                  {language === 'sw' ? meta.label : meta.labelEn}
                                </Text>
                                <Text
                                  style={[
                                    s.catVal,
                                    { color: val >= 0 ? colors.primary : COLORS.red[500] },
                                  ]}
                                >
                                  {val >= 0 ? '+' : ''}
                                  {fmtTZS(Math.abs(val), market)}
                                </Text>
                              </View>
                              <View style={[s.catTrack, { backgroundColor: colors.background }]}>
                                <View
                                  style={[
                                    s.catFill,
                                    {
                                      width: `${pct * 100}%`,
                                      backgroundColor: val >= 0 ? colors.primary : COLORS.red[500],
                                    },
                                  ]}
                                />
                              </View>
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  </View>
                </Animated.View>

                {/* Invoice generation & new entry actions */}
                <View style={s.filterRow}>
                  {(['all', 'income', 'expense'] as const).map((f) => (
                    <TouchableOpacity
                      key={f}
                      onPress={() => {
                        Haptics.selectionAsync();
                        setFilter(f);
                      }}
                      style={[
                        s.filterTab,
                        {
                          backgroundColor:
                            filter === f
                              ? f === 'income'
                                ? colors.primary
                                : f === 'expense'
                                  ? COLORS.red[500]
                                  : colors.primary
                              : colors.card,
                          borderColor: filter === f ? 'transparent' : colors.border,
                        },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={
                        f === 'all'
                          ? t('showAllFinancialRecords')
                          : f === 'income'
                            ? t('showIncomeOnly')
                            : t('showExpensesOnly')
                      }
                      accessibilityState={{ selected: filter === f }}
                    >
                      <Text
                        style={[
                          s.filterTxt,
                          { color: filter === f ? COLORS.cardLight : colors.textMute },
                        ]}
                      >
                        {f === 'all' ? t('all') : f === 'income' ? t('income2') : t('expenses2')}
                      </Text>
                    </TouchableOpacity>
                  ))}
                  <TouchableOpacity
                    onPress={() => {
                      Haptics.selectionAsync();
                      setShowInvoiceModal(true);
                    }}
                    style={[s.invoiceBtn, { borderColor: colors.primary }]}
                    accessibilityRole="button"
                    accessibilityLabel={t('generateContractInvoice')}
                  >
                    <FileText size={16} color={colors.primary} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => {
                      Haptics.selectionAsync();
                      setShowAdd((v) => !v);
                    }}
                    style={[s.addBtn, { backgroundColor: colors.primary }]}
                    accessibilityRole="button"
                    accessibilityLabel={t('openFormToAddA')}
                  >
                    <Plus size={16} color={COLORS.cardLight} />
                  </TouchableOpacity>
                </View>

                {/* Add entry form */}
                {showAdd && (
                  <Animated.View
                    entering={FadeInDown.springify()}
                    style={{ paddingHorizontal: 16, marginBottom: 8 }}
                  >
                    <View
                      style={[
                        s.addForm,
                        { backgroundColor: colors.card, borderColor: colors.border },
                      ]}
                    >
                      <Text style={[s.formTitle, { color: colors.text }]}>{t('addEntry')}</Text>
                      <View style={s.typeRow}>
                        {(['income', 'expense'] as const).map((opt) => (
                          <TouchableOpacity
                            key={opt}
                            onPress={() => setNewType(opt)}
                            style={[
                              s.typeBtn,
                              {
                                backgroundColor:
                                  newType === opt
                                    ? opt === 'income'
                                      ? colors.primary
                                      : COLORS.red[500]
                                    : colors.background,
                                borderColor: colors.border,
                              },
                            ]}
                            accessibilityRole="button"
                            accessibilityLabel={
                              opt === 'income' ? t('selectAsIncome') : t('selectAsExpense')
                            }
                            accessibilityState={{ selected: newType === opt }}
                          >
                            {opt === 'income' ? (
                              <ArrowDownLeft
                                size={14}
                                color={newType === opt ? COLORS.cardLight : colors.textMute}
                              />
                            ) : (
                              <ArrowUpRight
                                size={14}
                                color={newType === opt ? COLORS.cardLight : colors.textMute}
                              />
                            )}
                            <Text
                              style={[
                                s.typeTxt,
                                { color: newType === opt ? COLORS.cardLight : colors.textMute },
                              ]}
                            >
                              {opt === 'income' ? t('income2') : t('expense')}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                      <TextInput
                        style={[
                          s.input,
                          {
                            backgroundColor: colors.background,
                            borderColor: colors.border,
                            color: colors.text,
                          },
                        ]}
                        placeholder={t('descriptionEGSoldMaize')}
                        placeholderTextColor={colors.textMute}
                        value={newLabel}
                        onChangeText={setNewLabel}
                        accessibilityLabel={t('recordDescription')}
                        accessibilityHint={t('enterTransactionNameOrDescription')}
                      />
                      <TextInput
                        style={[
                          s.input,
                          {
                            backgroundColor: colors.background,
                            borderColor: colors.border,
                            color: colors.text,
                          },
                        ]}
                        placeholder={t('amountTzs')}
                        placeholderTextColor={colors.textMute}
                        keyboardType="numeric"
                        value={newAmount}
                        onChangeText={setNewAmount}
                        accessibilityLabel={t('transactionAmount')}
                        accessibilityHint={t('enterAmountInTanzanianShillings')}
                      />
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={{ gap: 6 }}
                      >
                        {(Object.keys(CAT_META) as Category[]).map((c) => {
                          const meta = CAT_META[c];
                          return (
                            <TouchableOpacity
                              key={c}
                              onPress={() => setNewCat(c)}
                              style={[
                                s.catChip,
                                {
                                  backgroundColor: newCat === c ? meta.color : colors.background,
                                  borderColor: newCat === c ? meta.color : colors.border,
                                },
                              ]}
                              accessibilityRole="button"
                              accessibilityLabel={t('selectCategory', {
                                label: meta.label,
                                labelEn: meta.labelEn,
                              })}
                              accessibilityState={{ selected: newCat === c }}
                            >
                              {meta.icon(newCat === c ? COLORS.cardLight : meta.color)}
                              <Text
                                style={[
                                  s.catChipTxt,
                                  { color: newCat === c ? COLORS.cardLight : colors.textMute },
                                ]}
                              >
                                {language === 'sw' ? meta.label : meta.labelEn}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </ScrollView>
                      <TouchableOpacity
                        onPress={handleAdd}
                        style={[s.saveBtn, { backgroundColor: colors.primary }]}
                        accessibilityRole="button"
                        accessibilityLabel={t('saveThisRecord')}
                      >
                        <Text style={s.saveTxt}>{t('save')}</Text>
                      </TouchableOpacity>
                    </View>
                  </Animated.View>
                )}
              </>
            }
            ListEmptyComponent={
              entries.length === 0 ? (
                <EmptyState
                  icon={<FileText size={40} color={colors.primary} />}
                  title={t('noRecordsYet')}
                  body={
                    // CRE-179: don't promise a credit score while the legal hold is on.
                    CREDIT_ALLOW_REAL
                      ? t('addYourIncomeAndExpenses')
                      : t('addYourIncomeAndExpenses2')
                  }
                  cta={t('addFirstRecord')}
                  onCta={() => setShowAdd(true)}
                />
              ) : null
            }
            ListFooterComponent={
              <>
                {/* RillBadge export link */}
                <Animated.View
                  entering={FadeInDown.delay(200).springify()}
                  style={{ paddingHorizontal: 16, marginTop: 16 }}
                >
                  <TouchableOpacity
                    onPress={() => router.push('/agro-id')}
                    style={[
                      s.exportLink,
                      { backgroundColor: colors.card, borderColor: colors.border },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={t('exportPLReportOpen')}
                  >
                    <FileText size={18} color={colors.primary} />
                    <View style={{ flex: 1 }}>
                      <Text style={[s.exportLinkTitle, { color: colors.text }]}>
                        {t('exportPLReport')}
                      </Text>
                      <Text style={[s.exportLinkSub, { color: colors.textMute }]}>
                        {t('brandedPdfViaYourRillbadge')}
                      </Text>
                    </View>
                    <ChevronRight size={16} color={colors.textMute} />
                  </TouchableOpacity>
                </Animated.View>
              </>
            }
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: 100 }}
          />
        </SafeAreaView>
      </KeyboardAvoidingView>

      {/* Invoice Generation Modal */}
      <Modal
        visible={showInvoiceModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowInvoiceModal(false)}
      >
        <View style={s.modalOverlay}>
          <BlurView
            intensity={isDark ? 40 : 60}
            tint={isDark ? 'dark' : 'light'}
            style={StyleSheet.absoluteFill}
          />
          <View style={s.modalSheet}>
            <View style={s.modalHeader}>
              <Text style={[s.modalTitle, { color: colors.text }]}>
                {t('generateContractInvoice2')}
              </Text>
              <TouchableOpacity
                onPress={() => setShowInvoiceModal(false)}
                style={s.closeBtn}
                accessibilityRole="button"
                accessibilityLabel={t('closeThisModal')}
              >
                <X size={20} color={colors.text} />
              </TouchableOpacity>
            </View>

            <Text
              style={{
                fontSize: 12,
                fontFamily: 'Inter_800ExtraBold',
                color: colors.textMute,
                letterSpacing: 0.5,
              }}
            >
              CHAGUA MKATABA ULIOKUBALIWA
            </Text>

            {contracts.length === 0 ? (
              <View style={{ paddingVertical: 20, alignItems: 'center' }}>
                <Text
                  style={{
                    fontSize: 13,
                    fontFamily: 'Inter_600SemiBold',
                    color: colors.textMute,
                    textAlign: 'center',
                  }}
                >
                  {t('youHaveNoContractsYet')}
                </Text>
              </View>
            ) : (
              <View style={{ gap: 8 }}>
                {contracts.map((con) => {
                  const selected = selectedContractId === con.id;
                  const value = con.quantityKg * con.pricePerKgTZS;
                  const nextMilestone = con.milestones.find((m) => !m.paid);
                  return (
                    <TouchableOpacity
                      key={con.id}
                      onPress={() => setSelectedContractId(con.id)}
                      style={[
                        s.contractOption,
                        {
                          borderColor: selected ? colors.primary : colors.border,
                          backgroundColor: selected
                            ? withAlpha(colors.primary, 0.063)
                            : 'transparent',
                        },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={t('selectBuyer', { title: con.title, buyer: con.buyer })}
                      accessibilityState={{ selected }}
                    >
                      <Text
                        style={{ fontFamily: 'Inter_700Bold', fontSize: 12, color: colors.text }}
                      >
                        {con.title}
                      </Text>
                      <Text
                        style={{
                          fontSize: 12,
                          fontFamily: 'Inter_500Medium',
                          color: colors.textMute,
                        }}
                      >
                        Buyer: {con.buyer} · Value: {fmtTZS(value, market)}
                      </Text>
                      {nextMilestone && (
                        <Text
                          style={{
                            fontSize: 12,
                            fontFamily: 'Inter_700Bold',
                            color: colors.primary,
                            marginTop: 4,
                          }}
                        >
                          Milestone: {nextMilestone.label} (
                          {formatMoney(nextMilestone.amountTZS, market)})
                        </Text>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            <TouchableOpacity
              onPress={handleGenerateInvoice}
              disabled={!INVOICE_GENERATION_LIVE || !selectedContractId}
              style={[
                s.saveBtn,
                {
                  backgroundColor: colors.primary,
                  marginTop: 12,
                  opacity: INVOICE_GENERATION_LIVE && selectedContractId ? 1 : 0.5,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel={t('generateContractInvoiceAndSave')}
            >
              <Text style={{ color: COLORS.white, fontSize: 14, fontFamily: 'Inter_700Bold' }}>
                {INVOICE_GENERATION_LIVE ? t('generateSave') : t('generateSaveComingSoon')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 10,
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontFamily: 'InstrumentSerif_400Regular', fontSize: 22, letterSpacing: -0.3 },
  sub: { fontFamily: 'Inter_500Medium', fontSize: 12 },
  exportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
    minHeight: 44,
    justifyContent: 'center',
  },
  exportTxt: { fontFamily: 'Inter_800ExtraBold', fontSize: 12 },
  plCard: { borderRadius: 20, padding: 16, borderWidth: 1 },
  plRow: { flexDirection: 'row', alignItems: 'center' },
  plItem: { flex: 1, alignItems: 'center', gap: 4 },
  plLabel: { fontFamily: 'Inter_800ExtraBold', fontSize: 12, letterSpacing: 0.6 },
  plValue: { fontFamily: 'InstrumentSerif_400Regular', fontSize: 18 },
  plDivider: { width: 1, height: 40, marginHorizontal: 4 },
  chartCard: { padding: 16, borderRadius: 16, borderWidth: 1, gap: 4 },
  chartHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chartTitle: { fontFamily: 'Inter_700Bold', fontSize: 13 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendTxt: { fontFamily: 'Inter_500Medium', fontSize: 12 },
  catCard: { padding: 16, borderRadius: 16, borderWidth: 1 },
  catRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  catIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catLabel: { fontFamily: 'Inter_600SemiBold', fontSize: 12 },
  catVal: { fontFamily: 'Inter_700Bold', fontSize: 12 },
  catTrack: { height: 5, borderRadius: 3, overflow: 'hidden' },
  catFill: { height: 5, borderRadius: 3 },
  filterRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    marginVertical: 12,
    gap: 8,
    alignItems: 'center',
  },
  filterTab: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    minHeight: 44,
    justifyContent: 'center',
  },
  filterTxt: { fontFamily: 'Inter_700Bold', fontSize: 12 },
  addBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  invoiceBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addForm: { padding: 16, borderRadius: 16, borderWidth: 1, gap: 12 },
  formTitle: { fontFamily: 'Inter_700Bold', fontSize: 15 },
  typeRow: { flexDirection: 'row', gap: 8 },
  typeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
  },
  typeTxt: { fontFamily: 'Inter_700Bold', fontSize: 12 },
  input: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
  },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
    minHeight: 44,
    justifyContent: 'center',
  },
  catChipTxt: { fontFamily: 'Inter_600SemiBold', fontSize: 12 },
  saveBtn: { height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  saveTxt: { fontFamily: 'Inter_700Bold', fontSize: 14, color: COLORS.cardLight },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    gap: 12,
  },
  entryIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  entryLabel: { fontFamily: 'Inter_600SemiBold', fontSize: 13 },
  entryDate: { fontFamily: 'Inter_500Medium', fontSize: 12 },
  entryAmt: { fontFamily: 'InstrumentSerif_400Regular', fontSize: 16, letterSpacing: -0.2 },
  catBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  catBadgeTxt: { fontFamily: 'Inter_700Bold', fontSize: 12 },
  exportLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
  },
  exportLinkTitle: { fontFamily: 'Inter_700Bold', fontSize: 14 },
  exportLinkSub: { fontFamily: 'Inter_500Medium', fontSize: 12, marginTop: 2 },

  // Budget module
  budgetCard: { padding: 16, gap: 6 },
  budgetBarBg: { height: 8, borderRadius: 4, overflow: 'hidden' },
  budgetBarFill: { height: '100%', borderRadius: 4 },

  // Cash flow alert
  cashFlowWarning: {
    flexDirection: 'row',
    gap: 10,
    padding: 12,
    backgroundColor: withAlpha(COLORS.red[500], 0.08),
    borderWidth: 1,
    borderColor: withAlpha(COLORS.red[500], 0.2),
    marginHorizontal: 16,
    borderRadius: 16,
    marginTop: 8,
  },
  warningTitle: {
    fontSize: 12,
    fontFamily: 'Inter_800ExtraBold',
    color: COLORS.red[500],
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  warningDesc: { fontSize: 12, fontFamily: 'Inter_500Medium', lineHeight: 16 },

  // Sync rows
  syncRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  syncTitle: { fontSize: 12, fontFamily: 'Inter_700Bold' },
  syncStatusBadge: {
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.1),
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  syncStatusText: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: COLORS.brandPrimary },

  // Modals
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: withAlpha(COLORS.black, 0.6),
  },
  modalSheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 24, gap: 14 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modalTitle: { fontSize: 18, fontFamily: 'InstrumentSerif_400Regular' },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: withAlpha(COLORS.black, 0.05),
    alignItems: 'center',
    justifyContent: 'center',
  },
  contractOption: {
    padding: 12,
    borderWidth: 1.5,
    borderRadius: 12,
    gap: 2,
    minHeight: 44,
    justifyContent: 'center',
  },
});
