import React, { useState, useMemo } from 'react';
import {
  View,
  StyleSheet,
  Text,
  TouchableOpacity,
  TextInput,
  Platform,
  StatusBar,
  Dimensions,
  Image as _Image,
  type DimensionValue,
  KeyboardAvoidingView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  Search,
  Plus,
  Minus as _Minus,
  Droplets,
  AlertTriangle as _AlertTriangle,
  Target,
  Menu,
  Bell,
  Info as _Info,
  Check as _Check,
  ChevronRight,
  Sparkles,
  X,
} from 'lucide-react-native';
import MapView, {
  Polygon as MapPolygon,
  Marker,
  PROVIDER_GOOGLE as _PROVIDER_GOOGLE,
} from '../../components/MapViewWrapper';
import { BlurView as _BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { useTheme, COLORS, withAlpha } from '../../constants/Theme';
import { useKilimoStore } from '../../store/useKilimoStore';
import { useT } from '../../lib/i18n';
import _Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  withSequence,
  FadeIn as _FadeIn,
  FadeInDown as _FadeInDown,
} from 'react-native-reanimated';

const { width: _SW, height: _SH } = Dimensions.get('window');

// Data representing the farm zones (fields)
import { ZoneData, ZONES } from '../../constants/FarmData';

type MapFilter = 'productivity' | 'ndvi' | 'ph';

export default function FarmHub() {
  const { t } = useT('fields');
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const language = useKilimoStore((s) => s.language);
  const agroId = useKilimoStore((s) => s.agroId);

  const [activeZoneId, setActiveZoneId] = useState<number>(42);
  const [activeFilter, setActiveFilter] = useState<MapFilter>('productivity');
  const [zoomLevel, setZoomLevel] = useState<number>(1.0);
  const [searchQuery, setSearchQuery] = useState('');
  const [fieldSearchFocused, setFieldSearchFocused] = useState(false);

  // Pulsing Warnings Shared Values
  const pulseVal = useSharedValue(0.9);
  const pulseOpacity = useSharedValue(0.7);

  React.useEffect(() => {
    pulseVal.value = withRepeat(
      withSequence(withTiming(1.25, { duration: 900 }), withTiming(0.9, { duration: 900 })),
      -1,
      true
    );
    pulseOpacity.value = withRepeat(
      withSequence(withTiming(0.3, { duration: 900 }), withTiming(0.7, { duration: 900 })),
      -1,
      true
    );
  }, []);

  const _animatedPulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseVal.value }],
    opacity: pulseOpacity.value,
  }));

  // Localized Farm Name
  const farmName = useMemo(() => {
    if (agroId?.name) {
      return t('farm', { name: agroId.name });
    }
    return t('northValleyaFarm');
  }, [agroId, language]);

  // Zoom configuration coordinates
  const viewBox = useMemo(() => {
    // Find bounding box for active zone to frame it perfectly
    const activeZone = ZONES.find((z) => z.id === activeZoneId);
    let lat = -6.828;
    let lng = 37.6695;
    if (activeZone && zoomLevel > 1.0) {
      lat = activeZone.centerLat;
      lng = activeZone.centerLng;
    }
    // Return Region
    return {
      latitude: lat,
      longitude: lng,
      latitudeDelta: 0.005 / zoomLevel,
      longitudeDelta: 0.005 / zoomLevel,
    };
  }, [zoomLevel, activeZoneId]);

  const activeZone = useMemo(() => {
    return ZONES.find((z) => z.id === activeZoneId) || ZONES[0];
  }, [activeZoneId]);

  // Filtered zones based on search query
  const filteredZones = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();
    if (!query) return ZONES;
    return ZONES.filter(
      (z) =>
        z.nameEn.toLowerCase().includes(query) ||
        z.nameSw.toLowerCase().includes(query) ||
        z.cropEn.toLowerCase().includes(query) ||
        z.cropSw.toLowerCase().includes(query) ||
        z.id.toString() === query
    );
  }, [searchQuery]);

  // Function to determine polygon color depending on active filter and zone values
  const getZoneColor = (zone: ZoneData) => {
    if (activeFilter === 'productivity') {
      if (zone.productivity === 'High') return colors.primary;
      if (zone.productivity === 'Average') return COLORS.brandPrimary;
      return COLORS.amber[500]; // Low
    }
    if (activeFilter === 'ndvi') {
      if (zone.ndvi >= 0.8) return COLORS.brandShadow;
      if (zone.ndvi >= 0.6) return COLORS.brandPrimaryDim;
      if (zone.ndvi >= 0.5) return COLORS.brandPrimaryBright;
      return COLORS.green[300];
    }
    // Soil pH
    if (zone.ph < 6.0) return COLORS.orange[600]; // Acidic (Orange)
    if (zone.ph <= 7.0) return colors.primary; // Optimal (Green)
    return COLORS.cyan[600]; // Alkaline (Teal)
  };

  const handleZoneSelect = (id: number) => {
    Haptics.selectionAsync();
    setActiveZoneId(id);
  };

  const _handleZoom = (type: 'in' | 'out') => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setZoomLevel((prev) => {
      if (type === 'in') return Math.min(2.5, prev + 0.3);
      return Math.max(1.0, prev - 0.3);
    });
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <SafeAreaView style={styles.safe}>
          {/* ── Top Header ───────────────────────────────────────── */}
          <View style={styles.header}>
            <TouchableOpacity
              style={styles.iconBtn}
              accessibilityRole="button"
              accessibilityLabel="Menu"
              onPress={() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)}
            >
              <Menu size={22} color={colors.text} />
            </TouchableOpacity>
            <Text style={[styles.headerTitle, { color: colors.text }]}>{farmName}</Text>
            <TouchableOpacity
              style={styles.iconBtn}
              accessibilityRole="button"
              accessibilityLabel="Notifications"
              onPress={() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)}
            >
              <Bell size={22} color={colors.text} />
            </TouchableOpacity>
          </View>

          <View style={styles.mainContent}>
            {/* ── Search Input overlay ────────────────────────────── */}
            <View
              style={[
                styles.searchBar,
                {
                  backgroundColor: isDark ? withAlpha(COLORS.cardLight, 0.06) : colors.card,
                  borderColor: fieldSearchFocused ? colors.primary : colors.border,
                },
              ]}
            >
              <View
                style={[
                  styles.searchIconWrap,
                  {
                    backgroundColor: fieldSearchFocused
                      ? colors.primary
                      : withAlpha(colors.textMute, 0.094),
                  },
                ]}
              >
                <Search size={16} color={fieldSearchFocused ? colors.primary : colors.textMute} />
              </View>
              <TextInput
                style={[styles.searchInput, { color: colors.text }]}
                placeholder={t('searchFieldsZoneOrSensor')}
                placeholderTextColor={colors.textMute}
                value={searchQuery}
                onChangeText={setSearchQuery}
                onFocus={() => setFieldSearchFocused(true)}
                onBlur={() => setFieldSearchFocused(false)}
                accessibilityLabel="Search Fields"
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity
                  onPress={() => setSearchQuery('')}
                  accessibilityRole="button"
                  accessibilityLabel="Clear"
                >
                  <View
                    style={[
                      styles.searchClearBtn,
                      { backgroundColor: withAlpha(colors.textMute, 0.125) },
                    ]}
                  >
                    <X size={12} color={colors.textMute} />
                  </View>
                </TouchableOpacity>
              )}
            </View>

            {/* ── SVG Map Visualizer ───────────────────────────────── */}
            <View
              style={[
                styles.mapContainer,
                {
                  borderRadius: 0,
                  marginHorizontal: -16,
                  marginTop: -8,
                  backgroundColor: colors.background,
                },
              ]}
            >
              <MapView style={StyleSheet.absoluteFillObject} mapType="satellite" region={viewBox}>
                {filteredZones.map((zone) => {
                  const isSelected = activeZoneId === zone.id;
                  const fillColor = getZoneColor(zone);

                  return (
                    <MapPolygon
                      key={zone.id}
                      coordinates={zone.coordinates}
                      fillColor={
                        isSelected ? withAlpha(fillColor, 0.502) : withAlpha(fillColor, 0.188)
                      }
                      strokeColor={isSelected ? COLORS.cardLight : withAlpha(COLORS.cardLight, 0.4)}
                      strokeWidth={isSelected ? 3 : 1}
                      tappable={true}
                      onPress={() => handleZoneSelect(zone.id)}
                    />
                  );
                })}

                {/* Markers for specific zones */}
                {filteredZones.some((z) => z.id === 8) && (
                  <Marker coordinate={{ latitude: -6.829, longitude: 37.6688 }}>
                    <View style={[styles.hudBadge, { position: 'relative', left: 0, top: 0 }]}>
                      <Droplets size={10} color={COLORS.info} />
                      <Text style={styles.hudBadgeText}>{t('82Humidity')}</Text>
                    </View>
                  </Marker>
                )}

                {filteredZones.some((z) => z.id === 12) && (
                  <Marker coordinate={{ latitude: -6.8268, longitude: 37.6705 }}>
                    <View style={[styles.hudLabel, { position: 'relative', left: 0, top: 0 }]}>
                      <Text style={styles.hudLabelText}>{t('lowNitrogen')}</Text>
                    </View>
                  </Marker>
                )}
              </MapView>

              {/* Filter selectors floating over map */}
              <View
                style={[
                  styles.filterContainer,
                  { position: 'absolute', top: 10, left: 16, right: 16, zIndex: 10 },
                ]}
              >
                {(['productivity', 'ndvi', 'ph'] as MapFilter[]).map((filter) => {
                  const active = activeFilter === filter;
                  let label = '';
                  if (filter === 'productivity') label = t('productivity');
                  if (filter === 'ndvi') label = 'NDVI Index';
                  if (filter === 'ph') label = 'Soil pH';

                  return (
                    <TouchableOpacity
                      key={filter}
                      onPress={() => {
                        Haptics.selectionAsync();
                        setActiveFilter(filter);
                      }}
                      style={[
                        styles.filterPill,
                        {
                          borderColor: colors.border,
                          backgroundColor: withAlpha(COLORS.cardLight, 0.9),
                        },
                        active && { backgroundColor: colors.primary, borderColor: colors.primary },
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterText,
                          active && styles.filterTextActive,
                          { color: active ? COLORS.cream[50] : colors.primary },
                        ]}
                      >
                        {label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* ── Active Selection Bottom Details Card ────────────── */}
            <View style={styles.bottomSheetContainer}>
              <TouchableOpacity
                activeOpacity={0.92}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  router.push(`/field/${activeZone.id}`);
                }}
              >
                {/* Card shell */}
                <View
                  style={[
                    styles.bottomSheet,
                    {
                      backgroundColor: isDark ? COLORS.ink[800] : COLORS.cardLight,
                      borderColor:
                        activeZone.alertType === 'warning'
                          ? withAlpha(COLORS.amber[500], 0.35)
                          : isDark
                            ? withAlpha(colors.primary, 0.2)
                            : withAlpha(colors.primary, 0.251),
                      padding: 0,
                      flexDirection: 'row',
                      overflow: 'hidden',
                    },
                  ]}
                >
                  {/* ── Left accent strip ── */}
                  <LinearGradient
                    colors={
                      activeZone.alertType === 'warning'
                        ? [COLORS.amber[500], COLORS.warning]
                        : [colors.primary, COLORS.green[700]]
                    }
                    style={{ width: 4, alignSelf: 'stretch' }}
                  />

                  {/* ── Main content ── */}
                  <View style={{ flex: 1, padding: 15 }}>
                    {/* Header row */}
                    <View
                      style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                      }}
                    >
                      <View style={{ flex: 1, paddingRight: 8 }}>
                        {/* Micro label + live dot */}
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 5,
                            marginBottom: 3,
                          }}
                        >
                          <View
                            style={{
                              width: 5,
                              height: 5,
                              borderRadius: 3,
                              backgroundColor:
                                activeZone.alertType === 'warning'
                                  ? COLORS.amber[500]
                                  : colors.primary,
                            }}
                          />
                          <Text
                            style={{
                              fontSize: 8.5,
                              fontFamily: 'Inter_700Bold',
                              color:
                                activeZone.alertType === 'warning'
                                  ? COLORS.amber[500]
                                  : colors.primary,
                              letterSpacing: 1.6,
                              textTransform: 'uppercase',
                            }}
                          >
                            {t('activeSelection')}
                          </Text>
                        </View>
                        {/* Zone title — editorial serif */}
                        <Text
                          style={{
                            fontFamily: 'InstrumentSerif_400Regular',
                            fontSize: 20,
                            lineHeight: 23,
                            color: colors.text,
                          }}
                        >
                          {language === 'sw' ? activeZone.nameSw : activeZone.nameEn}
                        </Text>
                        {/* Status message */}
                        <Text
                          style={{
                            fontFamily: 'Inter_500Medium',
                            fontSize: 11,
                            color: colors.textMute,
                            marginTop: 3,
                          }}
                        >
                          {language === 'sw' ? activeZone.messageSw : activeZone.messageEn}
                        </Text>
                      </View>

                      {/* Recenter pill button */}
                      <TouchableOpacity
                        onPress={() => {
                          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                          setZoomLevel(1.5);
                        }}
                        style={[styles.recenterBtn, { backgroundColor: colors.primaryLight }]}
                        accessibilityRole="button"
                        accessibilityLabel="Recenter map"
                      >
                        <Target size={15} color={colors.primary} />
                      </TouchableOpacity>
                    </View>

                    {/* Thin rule */}
                    <View
                      style={{ height: 1, backgroundColor: colors.border, marginVertical: 12 }}
                    />

                    {/* ── Metrics grid ── */}
                    <View style={{ flexDirection: 'row', gap: 7 }}>
                      {(
                        [
                          {
                            key: 'size',
                            label: t('size'),
                            value: activeZone.area,
                            pct: 0.45,
                            barColor: colors.primary,
                          },
                          {
                            key: 'ndvi',
                            label: 'NDVI',
                            value: String(activeZone.ndvi),
                            pct: activeZone.ndvi,
                            barColor: colors.primary,
                          },
                          {
                            key: 'ph',
                            label: 'PH',
                            value: String(activeZone.ph),
                            pct: activeZone.ph / 14,
                            barColor:
                              activeZone.ph < 6.0
                                ? COLORS.orange[600]
                                : activeZone.ph <= 7.0
                                  ? colors.primary
                                  : COLORS.cyan[600],
                          },
                          {
                            key: 'moisture',
                            label: t('moist'),
                            value: activeZone.moisture,
                            pct: parseInt(activeZone.moisture) / 100,
                            barColor: COLORS.info,
                          },
                        ] as {
                          key: string;
                          label: string;
                          value: string;
                          pct: number;
                          barColor: string;
                        }[]
                      ).map((m) => (
                        <View
                          key={m.key}
                          style={{
                            flex: 1,
                            backgroundColor: isDark
                              ? withAlpha(COLORS.cardLight, 0.04)
                              : withAlpha(COLORS.black, 0.025),
                            borderRadius: 11,
                            padding: 9,
                            borderWidth: 1,
                            borderColor: colors.border,
                            overflow: 'hidden',
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 7,
                              fontFamily: 'Inter_700Bold',
                              color: colors.textMute,
                              letterSpacing: 0.8,
                              marginBottom: 5,
                            }}
                          >
                            {m.label}
                          </Text>
                          <Text
                            style={{
                              fontFamily: 'InstrumentSerif_400Regular',
                              fontSize: 15,
                              color: colors.text,
                            }}
                          >
                            {m.value}
                          </Text>
                          {/* Percentage fill bar */}
                          <View
                            style={{
                              height: 2,
                              backgroundColor: colors.border,
                              borderRadius: 1,
                              marginTop: 8,
                            }}
                          >
                            <View
                              style={{
                                height: 2,
                                borderRadius: 1,
                                backgroundColor: m.barColor,
                                width: `${Math.min(Math.round(m.pct * 100), 100)}%`,
                              }}
                            />
                          </View>
                        </View>
                      ))}
                    </View>

                    {/* ── Nutrient section ── */}
                    <View
                      style={{
                        marginTop: 10,
                        backgroundColor: isDark
                          ? withAlpha(COLORS.cardLight, 0.03)
                          : withAlpha(COLORS.black, 0.02),
                        borderRadius: 13,
                        padding: 11,
                        borderWidth: 1,
                        borderColor: colors.border,
                      }}
                    >
                      {/* Section header */}
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 5,
                          marginBottom: 10,
                        }}
                      >
                        <Sparkles size={11} color={colors.primary} />
                        <Text
                          style={{
                            fontFamily: 'Inter_700Bold',
                            fontSize: 10,
                            color: colors.text,
                            letterSpacing: 0.3,
                          }}
                        >
                          {t('soilNutrientAnalysis')}
                        </Text>
                      </View>

                      {/* N / P / K rows */}
                      {(
                        [
                          {
                            key: 'n',
                            symbol: 'N',
                            name: t('nitrogen'),
                            data: activeZone.nitrogen,
                          },
                          {
                            key: 'p',
                            symbol: 'P',
                            name: t('phosphorus'),
                            data: activeZone.phosphorus,
                          },
                          {
                            key: 'k',
                            symbol: 'K',
                            name: t('potassium'),
                            data: activeZone.potassium,
                          },
                        ] as {
                          key: string;
                          symbol: string;
                          name: string;
                          data: {
                            statusEn: string;
                            statusSw: string;
                            value: string;
                            color: string;
                          };
                        }[]
                      ).map((n, i) => (
                        <View key={n.key} style={{ marginBottom: i < 2 ? 8 : 0 }}>
                          {/* Label row */}
                          <View
                            style={{
                              flexDirection: 'row',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              marginBottom: 4,
                            }}
                          >
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              {/* Symbol badge */}
                              <View
                                style={{
                                  width: 18,
                                  height: 18,
                                  borderRadius: 5,
                                  backgroundColor: withAlpha(n.data.color, 0.133),
                                  justifyContent: 'center',
                                  alignItems: 'center',
                                }}
                              >
                                <Text
                                  style={{
                                    fontFamily: 'Inter_800ExtraBold',
                                    fontSize: 8.5,
                                    color: n.data.color,
                                  }}
                                >
                                  {n.symbol}
                                </Text>
                              </View>
                              <Text
                                style={{
                                  fontFamily: 'Inter_600SemiBold',
                                  fontSize: 10,
                                  color: colors.textMute,
                                }}
                              >
                                {n.name}
                              </Text>
                            </View>
                            {/* Status pill */}
                            <View
                              style={{
                                backgroundColor: withAlpha(n.data.color, 0.094),
                                paddingHorizontal: 7,
                                paddingVertical: 2,
                                borderRadius: 20,
                              }}
                            >
                              <Text
                                style={{
                                  fontFamily: 'Inter_700Bold',
                                  fontSize: 9,
                                  color: n.data.color,
                                }}
                              >
                                {language === 'sw' ? n.data.statusSw : n.data.statusEn}
                              </Text>
                            </View>
                          </View>
                          {/* Progress bar */}
                          <View
                            style={{ height: 3, backgroundColor: colors.border, borderRadius: 1.5 }}
                          >
                            <LinearGradient
                              colors={
                                // Zone nutrient data (constants/FarmData.ts) marks "Optimal"
                                // readings with COLORS.brandPrimary, a green distinct from the theme's
                                // colors.primary — matching against colors.primary here made
                                // every optimal N/P/K bar fall through to the red gradient.
                                n.data.color === COLORS.brandPrimary ||
                                n.data.color === colors.primary
                                  ? [colors.primary, COLORS.green[700]]
                                  : n.data.color === COLORS.warning
                                    ? [COLORS.amber[400], COLORS.warning]
                                    : [COLORS.red[400], COLORS.error]
                              }
                              start={{ x: 0, y: 0 }}
                              end={{ x: 1, y: 0 }}
                              style={{
                                height: 3,
                                borderRadius: 1.5,
                                width: n.data.value as DimensionValue,
                              }}
                            />
                          </View>
                        </View>
                      ))}
                    </View>

                    {/* Tap hint */}
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginTop: 9,
                        gap: 3,
                        opacity: 0.38,
                      }}
                    >
                      <ChevronRight size={9} color={colors.textMute} />
                      <Text
                        style={{
                          fontFamily: 'Inter_600SemiBold',
                          fontSize: 9,
                          color: colors.textMute,
                        }}
                      >
                        {t('tapForFullDetails')}
                      </Text>
                    </View>
                  </View>
                </View>
              </TouchableOpacity>
            </View>
          </View>

          {/* Floating circular Add (+) button */}
          <TouchableOpacity
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              router.push('/crop-planning');
            }}
            activeOpacity={0.85}
            style={styles.floatingAddBtn}
            accessibilityRole="button"
            accessibilityLabel="Add Field"
          >
            <Plus size={24} color={COLORS.cream[50]} />
          </TouchableOpacity>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safe: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'ios' ? 8 : 16,
    paddingBottom: 8,
  },
  iconBtn: {
    padding: 6,
  },
  headerTitle: {
    fontSize: 18,
    fontFamily: 'InstrumentSerif_400Regular',
    letterSpacing: -0.5,
  },
  mainContent: {
    flex: 1,
    paddingHorizontal: 16,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 28,
    borderWidth: 1.5,
    paddingHorizontal: 12,
    height: 54,
    marginTop: 8,
    gap: 10,
  },
  searchIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchClearBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    height: '100%',
  },
  filterContainer: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
    marginBottom: 8,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
  },
  filterText: {
    fontSize: 12,
    fontFamily: 'Inter_700Bold',
  },
  filterTextActive: {
    color: COLORS.cream[50],
  },
  mapContainer: {
    flex: 1,
    borderRadius: 24,
    overflow: 'hidden',
    marginTop: 6,
    marginBottom: 20,
    position: 'relative',
  },
  zoomControls: {
    position: 'absolute',
    bottom: 20,
    right: 16,
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    zIndex: 10,
    elevation: 3,
    backgroundColor: withAlpha(COLORS.black, 0.5),
  },
  zoomBtn: {
    width: 38,
    height: 38,
    justifyContent: 'center',
    alignItems: 'center',
  },
  zoomDivider: {
    height: 1,
  },
  hudBadge: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: withAlpha(COLORS.black, 0.7),
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
    gap: 4,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.cardLight, 0.1),
  },
  hudBadgeIcon: {
    marginRight: 2,
  },
  hudBadgeText: {
    color: COLORS.cardLight,
    fontSize: 9,
    fontFamily: 'Inter_700Bold',
  },
  hudLabel: {
    position: 'absolute',
    backgroundColor: withAlpha(COLORS.warning, 0.9),
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  hudLabelText: {
    color: COLORS.cardLight,
    fontSize: 8,
    fontFamily: 'Inter_800ExtraBold',
  },
  hudWarningDot: {
    position: 'absolute',
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.orange[600],
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.cardLight,
  },
  bottomSheetContainer: {
    position: 'absolute',
    bottom: 28,
    left: 0,
    right: 0,
    zIndex: 20,
  },
  bottomSheet: {
    borderRadius: 24,
    borderWidth: 1.5,
    padding: 18,
    shadowColor: COLORS.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 5,
  },
  sheetTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  activeSelectionLabel: {
    fontSize: 9,
    fontFamily: 'InstrumentSerif_400Regular',
    color: COLORS.brandPrimary,
    letterSpacing: 1.2,
  },
  activeZoneTitle: {
    fontSize: 16,
    fontFamily: 'Inter_800ExtraBold',
    marginTop: 2,
  },
  recenterBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    fontSize: 11,
    fontFamily: 'Inter_600SemiBold',
    opacity: 0.8,
  },
  metricsGrid: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  metricBox: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    alignItems: 'center',
  },
  metricName: {
    fontSize: 8,
    fontFamily: 'Inter_700Bold',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  metricValue: {
    fontSize: 12,
    fontFamily: 'Inter_800ExtraBold',
    marginTop: 4,
  },
  nutrientsBar: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 10,
    marginTop: 10,
  },
  nutrientsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  nutrientsTitle: {
    fontSize: 11,
    fontFamily: 'Inter_700Bold',
  },
  nutrientsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
  },
  nutrientElem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  nutrientLabel: {
    fontSize: 11,
    fontFamily: 'InstrumentSerif_400Regular',
  },
  nutrientVal: {
    fontSize: 11,
    fontFamily: 'Inter_800ExtraBold',
  },
  elemDivider: {
    width: 1,
    marginVertical: 2,
  },
  floatingAddBtn: {
    position: 'absolute',
    bottom: -10,
    alignSelf: 'center',
    backgroundColor: COLORS.brandPrimary,
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: COLORS.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
    zIndex: 30,
  },

  // Map HUD Pulsing Indicator Styles
  hudLabelPulse: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.orange[600],
    backgroundColor: withAlpha(COLORS.orange[600], 0.15),
  },
  hudWarningDotContainer: {
    position: 'absolute',
    width: 22,
    height: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  hudWarningRingPulse: {
    position: 'absolute',
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    borderColor: COLORS.orange[600],
    backgroundColor: withAlpha(COLORS.orange[600], 0.25),
  },
});
