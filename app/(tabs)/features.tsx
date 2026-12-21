/**
 * Features Hub — redesigned: Dribbble-inspired stats + filter tabs + IoT preview
 */
import React, { useMemo, useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  Platform,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path, Defs, LinearGradient as SvgGrad, Stop } from 'react-native-svg';
import { useRouter } from 'expo-router';
import {
  Sparkles,
  Leaf,
  TrendingUp,
  ShieldCheck,
  MapPin,
  ClipboardList,
  Beef,
  Package,
  ShoppingBag,
  FileText,
  Truck,
  Users,
  GraduationCap,
  Wallet,
  BarChart3,
  Cpu,
  Sprout,
  Bell,
  User,
  ChevronRight,
  Lock,
  Camera,
  Zap,
  LayoutGrid,
  Activity,
  Wifi,
  Scale,
  Building2,
  Layers,
  FlaskConical,
  Radio,
} from 'lucide-react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import Animated, { FadeInDown, FadeIn } from 'react-native-reanimated';
import { useTheme, COLORS, withAlpha } from '../../constants/Theme';
import { useKilimoStore } from '../../store/useKilimoStore';
import { useAccess, useCan, Feature, roleLabel } from '../../lib/access';
import { scorePestRisk } from '../../lib/analytics/predictions';

// `|| 360` guards against Dimensions.get('window').width reading 0 on first
// web hydration — an unguarded 0 here flowed into a negative <Svg> chart
// width downstream (real console error + broken chart flash).
const SW = Dimensions.get('window').width || 360;
const CARD_PAD = 20;
const CHART_W = SW - CARD_PAD * 2 - 8;
const CHART_H = 54;

// ── Mini sparkline activity chart ─────────────────────────────────────────────
// Sample values — no per-day farm-activity log exists anywhere in this
// codebase to derive a real weekly series from; labeled "· SAMPLE" below
// rather than presented as this user's real activity.
const ACTIVITY_VALS = [42, 61, 55, 78, 65, 85, 74];

function ActivitySparkline({ isDark: _isDark }: { isDark: boolean }) {
  const max = Math.max(...ACTIVITY_VALS);
  const min = Math.min(...ACTIVITY_VALS);
  const range = max - min || 1;
  const xStep = CHART_W / (ACTIVITY_VALS.length - 1);
  const pts = ACTIVITY_VALS.map((v, i) => ({
    x: +(i * xStep).toFixed(1),
    y: +(CHART_H - ((v - min) / range) * (CHART_H * 0.78) - CHART_H * 0.12).toFixed(1),
  }));
  const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const area = `${line} L ${pts[pts.length - 1].x} ${CHART_H} L 0 ${CHART_H} Z`;
  return (
    <Svg width={CHART_W} height={CHART_H}>
      <Defs>
        <SvgGrad id="spkGrad" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={COLORS.brandPrimary} stopOpacity="0.28" />
          <Stop offset="1" stopColor={COLORS.brandPrimary} stopOpacity="0" />
        </SvgGrad>
      </Defs>
      <Path d={area} fill="url(#spkGrad)" />
      <Path
        d={line}
        fill="none"
        stroke={COLORS.brandPrimary}
        strokeWidth={2.5}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </Svg>
  );
}

// ── Stat chips (Dribbble "Overview Statistics" pattern) ───────────────────────
// Previously hardcoded to the same "18% pest / 74% water / 8.3 pH" for every
// user regardless of their actual farm. Pest score now reuses the real
// scorePestRisk() model (lib/analytics/predictions.ts, same one the
// Analytics tab uses); water/soil read the real per-user farmVitals.
function buildStatChips(vitals: { moisture: number; soilPh: number }, pestScore: number) {
  return [
    {
      key: 'pest',
      labelSw: 'WADUDU',
      labelEn: 'PEST',
      value: `${pestScore}%`,
      subSw:
        pestScore < 25
          ? 'Kiwango cha Kawaida'
          : pestScore < 50
            ? 'Kiwango cha Kati'
            : 'Kiwango cha Juu',
      subEn: pestScore < 25 ? 'Normal Level' : pestScore < 50 ? 'Moderate Level' : 'High Level',
      bg: COLORS.brandPrimary,
      text: COLORS.cardLight,
    },
    {
      key: 'water',
      labelSw: 'MAJI',
      labelEn: 'WATER',
      value: `${Math.round(vitals.moisture)}%`,
      subSw: 'Unyevu wa Udongo',
      subEn: 'Soil Moisture',
      bg: COLORS.ink[800],
      text: COLORS.cardLight,
    },
    {
      key: 'soil',
      labelSw: 'UDONGO',
      labelEn: 'SOIL',
      value: vitals.soilPh.toFixed(1),
      subSw: 'pH ya Udongo',
      subEn: 'Soil pH',
      bg: COLORS.lime[400],
      text: COLORS.black,
    },
  ];
}

// ── Feature data ──────────────────────────────────────────────────────────────

type FeatureEntry = {
  feature: Feature;
  label: string;
  sub: string;
  route: string;
  icon: React.ReactNode;
  color: string;
  pinned?: boolean;
};

const ALL_FEATURES: FeatureEntry[] = [
  {
    feature: 'ai_chat',
    label: 'AgroNudge',
    sub: 'Mshauri wako wa AI',
    route: '/(tabs)/ai',
    icon: null,
    color: COLORS.brandPrimary,
    pinned: true,
  },
  {
    feature: 'voice_assistant',
    label: 'Sauti AI',
    sub: 'Ongea na AI kwa sauti',
    route: '/ai-voice',
    icon: null,
    color: COLORS.amber[500],
  },
  {
    feature: 'photo_diagnosis',
    label: 'Skani ya Mazao',
    sub: 'Tambua magonjwa ya mazao',
    route: '/scan',
    icon: null,
    color: COLORS.brandPrimary,
    pinned: true,
  },
  {
    feature: 'analytics_predictive',
    label: 'Uchanganuzi wa AI',
    sub: 'Utabiri na takwimu',
    route: '/analytics',
    icon: null,
    color: COLORS.amber[500],
  },
  {
    feature: 'digital_farm_twin',
    label: 'Shamba Dijiti',
    sub: 'Mfano wa kidijiti',
    route: '/farm-twin',
    icon: null,
    color: COLORS.violet[500],
  },
  {
    feature: 'crop_planning',
    label: 'Upangaji Mazao',
    sub: 'Panga mzunguko wa mazao',
    route: '/crop-planning',
    icon: null,
    color: COLORS.brandPrimary,
  },
  {
    feature: 'crop_library',
    label: 'Maktaba ya Mazao',
    sub: 'Miongozo ya kilimo & magonjwa',
    route: '/crop-library',
    icon: null,
    color: COLORS.brandPrimary,
    pinned: true,
  },
  {
    feature: 'market_prices',
    label: 'Bei za Soko',
    sub: 'Bei za mazao ya sasa hivi',
    route: '/market',
    icon: null,
    color: COLORS.brandPrimary,
    pinned: true,
  },
  {
    feature: 'contract_farming',
    label: 'Mikataba',
    sub: 'Mkataba wa ukulima',
    route: '/contracts',
    icon: null,
    color: COLORS.violet[500],
  },
  {
    feature: 'input_supply',
    label: 'Wauzaji',
    sub: 'Vifaa vya kilimo',
    route: '/input-supply',
    icon: null,
    color: COLORS.info,
  },
  {
    feature: 'marketplace',
    label: 'Soko la Bidhaa',
    sub: 'Nunua na uza mazao',
    route: '/market',
    icon: null,
    color: COLORS.brandPrimary,
  },
  {
    feature: 'farm_mapping',
    label: 'Ramani ya Shamba',
    sub: 'GPS na safu za NDVI',
    route: '/map',
    icon: null,
    color: COLORS.brandPrimary,
    pinned: true,
  },
  {
    feature: 'farm_ops',
    label: 'Misimu na Mavuno',
    sub: 'Shamba, vitunguu na mavuno',
    route: '/farms',
    icon: null,
    color: COLORS.success,
  },
  {
    feature: 'livestock',
    label: 'Mifugo',
    sub: 'Simamia mifugo yako',
    route: '/livestock',
    icon: null,
    color: COLORS.amber[500],
  },
  {
    feature: 'inventory',
    label: 'Pembejeo',
    sub: 'Ghala na vifaa',
    route: '/inventory',
    icon: null,
    color: COLORS.violet[500],
  },
  {
    feature: 'task_management',
    label: 'Kazi',
    sub: 'Orodha ya kazi za shamba',
    route: '/tasks',
    icon: null,
    color: COLORS.slate[500],
  },
  {
    feature: 'offline_mode',
    label: 'Nje ya Mtandao',
    sub: 'Skani bila mtandao',
    route: '/offline-queue',
    icon: null,
    color: COLORS.slate[500],
  },
  {
    feature: 'iot_systems',
    label: 'IoT & Drones',
    sub: 'Mifumo ya kisasa ya shamba',
    route: '/iot-systems',
    icon: null,
    color: COLORS.sky[500],
  },
  {
    feature: 'device_registry',
    label: 'Vifaa Halisi',
    sub: 'Visambaza na takwimu halisi',
    route: '/devices',
    icon: null,
    color: COLORS.cyan[600],
  },
  {
    feature: 'soil_analysis',
    label: 'Udongo & pH',
    sub: 'Uchambuzi wa afya ya udongo',
    route: '/soil-analysis',
    icon: null,
    color: COLORS.lime[400],
  },
  {
    feature: 'finance_tracker',
    label: 'Daftari la Fedha',
    sub: 'Matumizi na mapato',
    route: '/finance',
    icon: null,
    color: COLORS.brandPrimary,
    pinned: true,
  },
  {
    feature: 'mobile_money',
    label: 'M-Pesa / Airtel',
    sub: 'Tuma na pokea pesa',
    route: '/mobile-money',
    icon: null,
    color: COLORS.brandPrimary,
  },
  {
    feature: 'wallet_admin',
    label: 'Pochi Msimamizi',
    sub: 'Malipo na akaunti',
    route: '/wallet-admin',
    icon: null,
    color: COLORS.brandPrimary,
  },
  {
    feature: 'insurance',
    label: 'Bima',
    sub: 'Ulinzi wa mazao yako',
    route: '/insurance',
    icon: null,
    color: COLORS.violet[500],
  },
  {
    feature: 'agro_id',
    label: 'PlotBadge',
    sub: 'Kitambulisho · PDF ya P&L',
    route: '/agro-id',
    icon: null,
    color: COLORS.info,
  },
  {
    feature: 'peer_groups',
    label: 'Vikundi',
    sub: 'Vikundi vya wakulima',
    route: '/peer-groups',
    icon: null,
    color: COLORS.violet[500],
  },
  {
    feature: 'expert_consultations',
    label: 'Wataalamu',
    sub: 'Ushauri wa wataalamu',
    route: '/consultations',
    icon: null,
    color: COLORS.brandPrimary,
  },
  {
    feature: 'weather_alerts',
    label: 'Hali ya Hewa',
    sub: 'Utabiri wa hali ya hewa',
    route: '/forecast',
    icon: null,
    color: COLORS.amber[500],
  },
  {
    feature: 'enterprise_intake',
    label: 'Kupokea Kahawa',
    sub: 'Clerk intake & stakabadhi',
    route: '/enterprise/intake',
    icon: null,
    color: COLORS.brandPrimary,
    pinned: true,
  },
  {
    feature: 'enterprise_reconciliation',
    label: 'Upatanisho wa Malipo',
    sub: 'Hesabu za ushirika & malimbikizo',
    route: '/enterprise/reconciliation',
    icon: null,
    color: COLORS.amber[500],
  },
  {
    feature: 'enterprise_lots',
    label: 'Shehena za Mauzo & EUDR',
    sub: 'Ufuatiliaji wa satelaiti & cheti',
    route: '/enterprise/lots',
    icon: null,
    color: COLORS.brandPrimary,
  },
  {
    feature: 'precision_vra',
    label: 'Kilimo cha Usahihi (VRA)',
    sub: 'Uchambuzi wa mbolea & pH ya udongo',
    route: '/precision',
    icon: null,
    color: COLORS.lime[400],
    pinned: true,
  },
];

const ICONS: Record<Feature, React.ReactNode> = {
  ai_chat: <Sparkles size={20} color={COLORS.brandPrimary} />,
  photo_diagnosis: <Camera size={20} color={COLORS.brandPrimary} />,
  analytics_predictive: <BarChart3 size={20} color={COLORS.amber[500]} />,
  digital_farm_twin: <Cpu size={20} color={COLORS.violet[500]} />,
  crop_planning: <Sprout size={20} color={COLORS.brandPrimary} />,
  crop_library: <Leaf size={20} color={COLORS.brandPrimary} />,
  market_prices: <TrendingUp size={20} color={COLORS.brandPrimary} />,
  contract_farming: <FileText size={20} color={COLORS.violet[500]} />,
  input_supply: <Truck size={20} color={COLORS.info} />,
  marketplace: <ShoppingBag size={20} color={COLORS.brandPrimary} />,
  farm_mapping: <MapPin size={20} color={COLORS.brandPrimary} />,
  livestock: <Beef size={20} color={COLORS.amber[500]} />,
  inventory: <Package size={20} color={COLORS.violet[500]} />,
  task_management: <ClipboardList size={20} color={COLORS.slate[500]} />,
  wallet_admin: <Wallet size={20} color={COLORS.brandPrimary} />,
  insurance: <ShieldCheck size={20} color={COLORS.violet[500]} />,
  agro_id: <User size={20} color={COLORS.info} />,
  peer_groups: <Users size={20} color={COLORS.violet[500]} />,
  expert_consultations: <GraduationCap size={20} color={COLORS.brandPrimary} />,
  weather_alerts: <Bell size={20} color={COLORS.amber[500]} />,
  voice_assistant: <Zap size={20} color={COLORS.amber[500]} />,
  finance_tracker: <BarChart3 size={20} color={COLORS.brandPrimary} />,
  mobile_money: <Wallet size={20} color={COLORS.brandPrimary} />,
  offline_mode: <Zap size={20} color={COLORS.slate[500]} />,
  iot_systems: <Cpu size={20} color={COLORS.sky[500]} />,
  soil_analysis: <Leaf size={20} color={COLORS.lime[400]} />,
  enterprise_intake: <Scale size={20} color={COLORS.brandPrimary} />,
  enterprise_reconciliation: <Building2 size={20} color={COLORS.amber[500]} />,
  enterprise_lots: <Layers size={20} color={COLORS.brandPrimary} />,
  precision_vra: <FlaskConical size={20} color={COLORS.lime[400]} />,
  farm_ops: <Sprout size={20} color={COLORS.success} />,
  device_registry: <Radio size={20} color={COLORS.cyan[600]} />,
};

const CATEGORIES = [
  {
    key: 'enterprise',
    title: 'Biashara & Ushirika',
    titleEn: 'Enterprise & Co-op',
    color: COLORS.brandPrimary,
    features: ['enterprise_intake', 'enterprise_reconciliation', 'enterprise_lots'] as Feature[],
  },
  {
    key: 'ai',
    title: 'Akili Bandia',
    titleEn: 'AI',
    color: COLORS.brandPrimary,
    features: [
      'ai_chat',
      'voice_assistant',
      'photo_diagnosis',
      'analytics_predictive',
      'digital_farm_twin',
      'crop_planning',
      'crop_library',
    ] as Feature[],
  },
  {
    key: 'market',
    title: 'Soko',
    titleEn: 'Market',
    color: COLORS.brandPrimary,
    features: ['market_prices', 'contract_farming', 'input_supply', 'marketplace'] as Feature[],
  },
  {
    key: 'farm',
    title: 'Shamba',
    titleEn: 'Farm',
    color: COLORS.amber[500],
    features: [
      'farm_mapping',
      'livestock',
      'inventory',
      'task_management',
      'offline_mode',
      'iot_systems',
      'device_registry',
      'soil_analysis',
      'precision_vra',
    ] as Feature[],
  },
  {
    key: 'finance',
    title: 'Fedha',
    titleEn: 'Finance',
    color: COLORS.brandPrimary,
    features: [
      'finance_tracker',
      'mobile_money',
      'wallet_admin',
      'insurance',
      'agro_id',
    ] as Feature[],
  },
  {
    key: 'community',
    title: 'Jamii',
    titleEn: 'Community',
    color: COLORS.violet[500],
    features: ['peer_groups', 'expert_consultations', 'weather_alerts'] as Feature[],
  },
];

// ── Sub-components ────────────────────────────────────────────────────────────

function PinnedCard({ item }: { item: FeatureEntry }) {
  const router = useRouter();
  const { colors } = useTheme();
  const can = useCan(item.feature);
  return (
    <TouchableOpacity
      onPress={() => {
        if (!can) return;
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        router.push(item.route as any);
      }}
      activeOpacity={0.8}
      style={{ width: (SW - 56) / 2, opacity: can ? 1 : 0.4 }}
    >
      <LinearGradient
        colors={[withAlpha(item.color, 0.133), withAlpha(item.color, 0.031)]}
        style={[pc.card, { borderColor: withAlpha(item.color, 0.188) }]}
      >
        <View
          style={[
            pc.iconRing,
            {
              backgroundColor: withAlpha(item.color, 0.094),
              borderColor: withAlpha(item.color, 0.188),
            },
          ]}
        >
          {React.cloneElement(ICONS[item.feature] as React.ReactElement<any>, {
            color: item.color,
          })}
        </View>
        <Text style={[pc.label, { color: colors.text }]} numberOfLines={1}>
          {item.label}
        </Text>
        <Text style={[pc.sub, { color: colors.textMute }]} numberOfLines={1}>
          {item.sub}
        </Text>
        {!can && <Lock size={12} color={colors.textMute} style={{ marginTop: 4 }} />}
      </LinearGradient>
    </TouchableOpacity>
  );
}

function FeatureRow({ item }: { item: FeatureEntry }) {
  const router = useRouter();
  const { colors } = useTheme();
  const access = useAccess(item.feature);
  const locked = access === 'none';
  return (
    <TouchableOpacity
      onPress={() => {
        if (locked) return;
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        router.push(item.route as any);
      }}
      activeOpacity={locked ? 1 : 0.75}
      style={[fr.row, { opacity: locked ? 0.38 : 1 }]}
    >
      <View style={[fr.iconWrap, { backgroundColor: withAlpha(item.color, 0.082) }]}>
        {React.cloneElement(ICONS[item.feature] as React.ReactElement<any>, { color: item.color })}
      </View>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={[fr.label, { color: colors.text }]}>{item.label}</Text>
          {access === 'basic' && !locked && (
            <View style={fr.basicBadge}>
              <Text style={fr.basicText}>BASIC</Text>
            </View>
          )}
        </View>
        <Text style={[fr.sub, { color: colors.textMute }]}>{item.sub}</Text>
      </View>
      {locked ? (
        <Lock size={14} color={colors.textMute} />
      ) : (
        <ChevronRight size={16} color={colors.textMute} />
      )}
    </TouchableOpacity>
  );
}

// ── Main screen ───────────────────────────────────────────────────────────────

export default function FeaturesScreen() {
  const { colors, isDark } = useTheme();
  const lang = useKilimoStore((s) => s.language);
  const agroId = useKilimoStore((s) => s.agroId);
  const farmVitals = useKilimoStore((s) => s.farmVitals);
  const hasFarmVitals = useKilimoStore((s) => s.hasFarmVitals);
  const farmProfile = useKilimoStore((s) => s.farmProfile);
  const role = (agroId?.role ?? 'farmer') as any;
  const router = useRouter();
  const [activeTab, setActiveTab] = useState('ai');

  // Only score from a real (or demo-flagged) reading — inert vitals must
  // not produce a fabricated pest-risk score.
  const pestRisk = useMemo(
    () => (hasFarmVitals ? scorePestRisk(farmVitals, farmProfile) : null),
    [hasFarmVitals, farmVitals, farmProfile]
  );
  const statChips = useMemo(
    () => (pestRisk ? buildStatChips(farmVitals, pestRisk.score) : []),
    [farmVitals, pestRisk]
  );

  const featureMap = useMemo(() => {
    const map: Record<string, FeatureEntry> = {};
    ALL_FEATURES.forEach((f) => {
      map[f.feature] = { ...f, icon: ICONS[f.feature] };
    });
    return map;
  }, []);

  const pinnedItems = ALL_FEATURES.filter((f) => f.pinned);
  const activeCategory = CATEGORIES.find((c) => c.key === activeTab)!;

  return (
    <View style={[s.root, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <View
        style={[
          s.orb1,
          {
            backgroundColor: isDark
              ? withAlpha(COLORS.brandPrimary, 0.1)
              : withAlpha(COLORS.brandPrimary, 0.05),
          },
        ]}
      />
      <View
        style={[
          s.orb2,
          {
            backgroundColor: isDark
              ? withAlpha(COLORS.brandPrimaryDim, 0.08)
              : withAlpha(COLORS.brandPrimaryDim, 0.04),
          },
        ]}
      />

      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
          {/* ── Hero + sparkline ──────────────────────────────────────── */}
          <Animated.View entering={FadeInDown.springify()}>
            <LinearGradient
              colors={
                isDark ? [COLORS.cardDark, COLORS.ink[900]] : [COLORS.teal[50], COLORS.slate[50]]
              }
              style={[
                s.hero,
                {
                  borderColor: isDark
                    ? withAlpha(COLORS.brandPrimary, 0.22)
                    : withAlpha(COLORS.brandPrimary, 0.15),
                },
              ]}
            >
              {/* Top row */}
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                }}
              >
                <View style={{ flex: 1, gap: 4 }}>
                  <View
                    style={[
                      s.heroBadge,
                      {
                        backgroundColor: isDark
                          ? withAlpha(COLORS.brandPrimary, 0.25)
                          : withAlpha(COLORS.brandPrimary, 0.1),
                      },
                    ]}
                  >
                    <Sparkles size={11} color={isDark ? COLORS.green[300] : colors.primary} />
                    <Text
                      style={[
                        s.heroBadgeText,
                        { color: isDark ? COLORS.green[300] : colors.primary },
                      ]}
                    >
                      FEATURES HUB
                    </Text>
                  </View>
                  <Text style={[s.heroTitle, { color: isDark ? COLORS.cardLight : colors.text }]}>
                    {lang === 'sw' ? 'Vipengele Vyako' : 'Your Features'}
                  </Text>
                  <Text style={[s.heroRole, { color: colors.textMute }]}>{roleLabel(role)}</Text>
                </View>
                <LinearGradient
                  colors={[COLORS.brandPrimary, COLORS.brandShadow]}
                  style={s.heroCircle}
                >
                  <LayoutGrid size={22} color={COLORS.cardLight} strokeWidth={2.5} />
                </LinearGradient>
              </View>

              {/* Sparkline label */}
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  marginTop: 18,
                  marginBottom: 10,
                }}
              >
                <Activity size={11} color={COLORS.brandPrimary} />
                <Text
                  style={{
                    fontFamily: 'Inter_700Bold',
                    fontSize: 9,
                    color: COLORS.brandPrimary,
                    letterSpacing: 1,
                  }}
                >
                  {lang === 'sw' ? 'SHUGHULI ZA WIKI HILI' : 'WEEKLY FARM ACTIVITY'}
                  {lang === 'sw' ? ' · MFANO' : ' · SAMPLE'}
                </Text>
              </View>

              {/* Chart */}
              <ActivitySparkline isDark={isDark} />
            </LinearGradient>
          </Animated.View>

          {/* ── Overview Statistics (Dribbble-inspired chips) ─────────── */}
          <Animated.View entering={FadeInDown.delay(60).springify()} style={{ marginTop: 24 }}>
            <Text style={[s.secLabel, { color: colors.textMute }]}>
              {lang === 'sw' ? 'TAKWIMU ZA JUMLA' : 'OVERVIEW STATISTICS'}
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ marginHorizontal: -20 }}
              contentContainerStyle={{ paddingHorizontal: 20, gap: 10 }}
            >
              {statChips.map((chip) => (
                <View key={chip.key} style={[s.statChip, { backgroundColor: chip.bg }]}>
                  <Text style={[s.statChipLabel, { color: chip.text, opacity: 0.72 }]}>
                    {lang === 'sw' ? chip.labelSw : chip.labelEn}
                  </Text>
                  <Text style={[s.statChipVal, { color: chip.text }]}>{chip.value}</Text>
                  <Text
                    style={[s.statChipSub, { color: chip.text, opacity: 0.65 }]}
                    numberOfLines={2}
                  >
                    {lang === 'sw' ? chip.subSw : chip.subEn}
                  </Text>
                </View>
              ))}
            </ScrollView>
          </Animated.View>

          {/* ── IoT Equipment Preview card ────────────────────────────── */}
          <Animated.View entering={FadeInDown.delay(100).springify()} style={{ marginTop: 20 }}>
            <TouchableOpacity
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                router.push('/iot-systems' as any);
              }}
              activeOpacity={0.85}
            >
              <LinearGradient
                colors={
                  isDark
                    ? [withAlpha(COLORS.sky[500], 0.14), withAlpha(COLORS.sky[500], 0.04)]
                    : [withAlpha(COLORS.sky[500], 0.07), withAlpha(COLORS.sky[500], 0.02)]
                }
                style={[
                  s.iotCard,
                  {
                    borderColor: isDark
                      ? withAlpha(COLORS.sky[500], 0.28)
                      : withAlpha(COLORS.sky[500], 0.2),
                  },
                ]}
              >
                {/* Header row */}
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 16,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <View style={s.iotIconRing}>
                      <Cpu size={15} color={COLORS.sky[500]} />
                    </View>
                    <View>
                      <Text
                        style={{
                          fontFamily: 'Inter_800ExtraBold',
                          fontSize: 13,
                          color: isDark ? COLORS.cardLight : colors.text,
                        }}
                      >
                        {lang === 'sw' ? 'KITUO CHA VIFAA' : 'EQUIPMENT HUB'}
                      </Text>
                      <Text
                        style={{
                          fontFamily: 'Inter_500Medium',
                          fontSize: 11,
                          color: colors.textMute,
                        }}
                      >
                        IoT · Drones · Sensors
                      </Text>
                    </View>
                  </View>
                  <ChevronRight size={14} color={colors.textMute} />
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Wifi size={12} color={COLORS.sky[500]} />
                  <Text
                    style={{
                      fontFamily: 'Inter_600SemiBold',
                      fontSize: 12,
                      color: isDark ? COLORS.green[50] : colors.text,
                      flex: 1,
                    }}
                  >
                    {lang === 'sw'
                      ? 'Sajili na simamia vifaa vyako vya IoT na drones'
                      : 'Register and manage your IoT devices and drones'}
                  </Text>
                </View>
              </LinearGradient>
            </TouchableOpacity>
          </Animated.View>

          {/* ── Quick launch grid ─────────────────────────────────────── */}
          <Animated.View entering={FadeInDown.delay(140).springify()} style={{ marginTop: 28 }}>
            <Text style={[s.secLabel, { color: colors.textMute }]}>
              {lang === 'sw' ? 'VIPENGELE VYA HARAKA' : 'QUICK LAUNCH'}
            </Text>
            <View style={s.pinnedGrid}>
              {pinnedItems.map((item, i) => (
                <Animated.View
                  key={item.feature}
                  entering={FadeInDown.delay(160 + i * 45).springify()}
                >
                  <PinnedCard item={item} />
                </Animated.View>
              ))}
            </View>
          </Animated.View>

          {/* ── Category filter tabs ──────────────────────────────────── */}
          <Animated.View entering={FadeInDown.delay(200).springify()} style={{ marginTop: 28 }}>
            <Text style={[s.secLabel, { color: colors.textMute }]}>
              {lang === 'sw' ? 'VIPENGELE VYOTE' : 'ALL FEATURES'}
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ marginHorizontal: -20 }}
              contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}
            >
              {CATEGORIES.map((cat) => {
                const isActive = cat.key === activeTab;
                const activeBg = cat.color;
                const activeText = COLORS.black;
                return (
                  <TouchableOpacity
                    key={cat.key}
                    onPress={() => {
                      Haptics.selectionAsync();
                      setActiveTab(cat.key);
                    }}
                    activeOpacity={0.75}
                    style={[
                      s.filterTab,
                      isActive
                        ? { backgroundColor: activeBg, borderColor: 'transparent' }
                        : {
                            backgroundColor: isDark
                              ? withAlpha(COLORS.cardLight, 0.06)
                              : withAlpha(COLORS.black, 0.05),
                            borderColor: isDark ? withAlpha(COLORS.cardLight, 0.1) : colors.border,
                          },
                    ]}
                  >
                    <Text
                      style={[s.filterTabText, { color: isActive ? activeText : colors.textMute }]}
                    >
                      {lang === 'sw' ? cat.title : cat.titleEn}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </Animated.View>

          {/* ── Features for active tab ───────────────────────────────── */}
          <Animated.View key={activeTab} entering={FadeIn.duration(220)} style={{ marginTop: 12 }}>
            <BlurView
              intensity={isDark ? 18 : 55}
              tint={isDark ? 'dark' : 'light'}
              style={[s.card, { borderColor: colors.border }]}
            >
              <View style={[s.catAccent, { backgroundColor: activeCategory.color }]} />
              {activeCategory.features.map((feat, idx) => {
                const item = featureMap[feat];
                if (!item) return null;
                return (
                  <View key={feat}>
                    <FeatureRow item={item} />
                    {idx < activeCategory.features.length - 1 && (
                      <View
                        style={[s.divider, { backgroundColor: colors.border, marginLeft: 72 }]}
                      />
                    )}
                  </View>
                );
              })}
            </BlurView>
          </Animated.View>

          <View style={{ height: 110 }} />
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  root: { flex: 1 },
  orb1: { position: 'absolute', width: 360, height: 360, borderRadius: 180, top: -80, right: -80 },
  orb2: {
    position: 'absolute',
    width: 280,
    height: 280,
    borderRadius: 140,
    bottom: 100,
    left: -60,
  },
  scroll: { paddingHorizontal: 20, paddingTop: Platform.OS === 'ios' ? 8 : 16, paddingBottom: 40 },

  // Hero
  hero: { borderRadius: 24, borderWidth: 1, padding: 20, overflow: 'hidden' },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    alignSelf: 'flex-start',
  },
  heroBadgeText: { fontSize: 10, fontFamily: 'Inter_800ExtraBold', letterSpacing: 1.2 },
  heroTitle: {
    fontSize: 26,
    fontFamily: 'InstrumentSerif_400Regular',
    letterSpacing: -0.8,
    marginTop: 8,
  },
  heroRole: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
    textTransform: 'capitalize',
    marginTop: 2,
  },
  heroCircle: {
    width: 50,
    height: 50,
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Stat chips
  statChip: { width: 112, paddingHorizontal: 14, paddingVertical: 14, borderRadius: 20, gap: 6 },
  statChipLabel: { fontFamily: 'Inter_800ExtraBold', fontSize: 9, letterSpacing: 1 },
  statChipVal: {
    fontFamily: 'InstrumentSerif_400Regular',
    fontSize: 32,
    letterSpacing: -1,
    lineHeight: 36,
  },
  statChipSub: { fontFamily: 'Inter_500Medium', fontSize: 10, lineHeight: 14 },

  // IoT preview
  iotCard: { borderRadius: 20, borderWidth: 1, padding: 16 },
  iotIconRing: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: withAlpha(COLORS.sky[500], 0.12),
    justifyContent: 'center',
    alignItems: 'center',
  },
  // Sections
  secLabel: {
    fontSize: 11,
    fontFamily: 'InstrumentSerif_400Regular',
    letterSpacing: 1.5,
    marginBottom: 12,
    marginLeft: 2,
  },
  pinnedGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },

  // Filter tabs
  filterTab: { paddingHorizontal: 18, paddingVertical: 9, borderRadius: 22, borderWidth: 1 },
  filterTabText: { fontFamily: 'Inter_700Bold', fontSize: 12 },

  // Feature list card
  card: { borderRadius: 20, borderWidth: 1, overflow: 'hidden', position: 'relative' },
  catAccent: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 3, borderRadius: 2 },
  divider: { height: StyleSheet.hairlineWidth },
});

const pc = StyleSheet.create({
  card: { borderRadius: 18, borderWidth: 1, padding: 16, gap: 8 },
  iconRing: {
    width: 44,
    height: 44,
    borderRadius: 13,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  label: { fontSize: 13, fontFamily: 'Inter_800ExtraBold' },
  sub: { fontSize: 10, fontFamily: 'Inter_500Medium', lineHeight: 14 },
});

const fr = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 15,
  },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: 13,
    justifyContent: 'center',
    alignItems: 'center',
  },
  label: { fontSize: 14, fontFamily: 'Inter_800ExtraBold', marginBottom: 1 },
  sub: { fontSize: 11, fontFamily: 'Inter_500Medium', lineHeight: 15 },
  basicBadge: {
    backgroundColor: withAlpha(COLORS.amber[500], 0.14),
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.amber[500], 0.25),
  },
  basicText: {
    color: COLORS.amber[500],
    fontSize: 9,
    fontFamily: 'Inter_800ExtraBold',
    letterSpacing: 0.8,
  },
});
