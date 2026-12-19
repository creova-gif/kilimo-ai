import React, { useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Dimensions,
  Platform as _Platform,
  StatusBar,
  RefreshControl,
  ActivityIndicator,
  ImageBackground,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useWeather } from '../hooks/useWeather';
import {
  Cloud as _Cloud,
  Sun,
  CloudRain,
  Wind as _Wind,
  Droplets,
  CloudLightning,
  MapPin,
  ChevronRight as _ChevronRight,
  RefreshCw as _RefreshCw,
  Sparkles,
  Zap,
  ArrowLeft,
  Thermometer as _Thermometer,
  CloudSun,
} from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import Animated, { FadeIn, FadeInDown, FadeInUp } from 'react-native-reanimated';
import { useTheme, COLORS, withAlpha } from '../constants/Theme';
import { useRouter } from 'expo-router';
import { useKilimoStore } from '../store/useKilimoStore';

const { width: _SCREEN_WIDTH, height: _SCREEN_HEIGHT } = Dimensions.get('window');

export default function ForecastScreen() {
  const { colors: _colors, isDark: _isDark } = useTheme();
  const router = useRouter();
  const language = useKilimoStore((s) => s.language);
  const [refreshing, setRefreshing] = useState(false);
  const {
    configured,
    location,
    current: realCurrent,
    forecast: realForecast,
    loading,
    error,
    errorKind,
    refetch,
  } = useWeather();

  const current = realCurrent;
  const forecastDays = realForecast ?? [];

  const onRefresh = React.useCallback(async () => {
    if (!configured) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    setRefreshing(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await refetch();
    } finally {
      setRefreshing(false);
    }
  }, [configured, refetch]);

  // Localized "today" label
  const todayLabel = React.useMemo(() => {
    const d = new Date();
    if (language === 'sw') {
      const months = [
        'JAN',
        'FEB',
        'MAC',
        'APR',
        'MEI',
        'JUN',
        'JUL',
        'AGO',
        'SEP',
        'OKT',
        'NOV',
        'DES',
      ];
      return `LEO, ${d.getDate()} ${months[d.getMonth()]}`;
    } else {
      const months = [
        'JAN',
        'FEB',
        'MAR',
        'APR',
        'MAY',
        'JUN',
        'JUL',
        'AUG',
        'SEP',
        'OCT',
        'NOV',
        'DEC',
      ];
      return `TODAY, ${d.getDate()} ${months[d.getMonth()]}`;
    }
  }, [language]);

  const renderWeatherIcon = (condition: string, size = 24, color = COLORS.cardLight) => {
    switch (condition) {
      case 'sun':
        return <Sun size={size} color={color} strokeWidth={2} />;
      case 'cloud':
        return <CloudSun size={size} color={color} strokeWidth={2} />;
      case 'rain':
        return <CloudRain size={size} color={color} strokeWidth={2} />;
      case 'storm':
        return <CloudLightning size={size} color={color} strokeWidth={2} />;
      default:
        return <Sun size={size} color={color} strokeWidth={2} />;
    }
  };

  // Calculate position on the temp slider bar
  const tempSliderProgress = React.useMemo(() => {
    if (current == null || forecastDays[0] == null) return 0;
    const temp = current.temp;
    const low = forecastDays[0].low;
    const high = forecastDays[0].high;
    const range = high - low || 1;
    const fraction = (temp - low) / range;
    return Math.max(0, Math.min(100, Math.round(fraction * 100)));
  }, [current?.temp, forecastDays]);

  const errorCopy = React.useMemo(() => {
    if (errorKind === 'unknown_location') {
      return {
        title: language === 'sw' ? 'ENEO HALITAMBULIWI' : 'UNKNOWN LOCATION',
        body:
          language === 'sw'
            ? `Mfumo haukutambui "${location}". Sahihisha eneo lako kwenye Wasifu.`
            : `We couldn't recognize "${location}". Please correct your location in Profile.`,
      };
    }
    if (errorKind === 'network') {
      return {
        title: language === 'sw' ? 'HITILAFU YA MTANDAO' : 'NETWORK ERROR',
        body:
          language === 'sw'
            ? 'Hakikisha mtandao unafanya kazi kisha jaribu tena.'
            : 'Please check your internet connection and try again.',
      };
    }
    return {
      title: language === 'sw' ? 'HITILAFU' : 'ERROR',
      body:
        language === 'sw'
          ? 'Imeshindwa kupata data ya hali ya hewa.'
          : 'Failed to retrieve weather data.',
    };
  }, [errorKind, location, language]);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      <ImageBackground
        source={require('../assets/images/rice-field-bg.png')}
        style={StyleSheet.absoluteFillObject}
        resizeMode="cover"
      >
        <LinearGradient
          colors={[withAlpha(COLORS.ink[900], 0.85), withAlpha(COLORS.bgDark, 0.95)]}
          style={StyleSheet.absoluteFillObject}
        />
      </ImageBackground>

      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Go back"
            style={styles.backButton}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              if (router.canGoBack()) router.back();
              else router.replace('/');
            }}
          >
            <BlurView intensity={30} tint="dark" style={styles.backBlur}>
              <ArrowLeft size={20} color={COLORS.cardLight} />
            </BlurView>
          </TouchableOpacity>

          <Text style={styles.headerTitle}>{language === 'sw' ? 'Hali ya Hewa' : 'Weather'}</Text>

          <View style={styles.locationBadge}>
            <BlurView intensity={25} tint="dark" style={styles.badgeBlur}>
              <MapPin size={12} color={COLORS.lime[400]} />
              <Text style={styles.badgeText}>{realCurrent?.location || location}</Text>
            </BlurView>
          </View>
        </View>

        <ScrollView
          style={styles.scrollView}
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={COLORS.lime[400]}
            />
          }
          contentContainerStyle={styles.scrollContent}
        >
          <Animated.View entering={FadeInUp.duration(600).springify()}>
            {/* Main Glass Card */}
            <BlurView intensity={40} tint="dark" style={styles.mainCard}>
              <View style={styles.heroTop}>
                <View style={styles.tempSection}>
                  <Text style={styles.todayText}>{todayLabel}</Text>
                  <View style={styles.tempMainContainer}>
                    <Text style={styles.tempMain}>{current?.temp ?? '—'}</Text>
                    {current && <Text style={styles.tempDegree}>°C</Text>}
                  </View>
                  <View style={styles.conditionRow}>
                    <View style={styles.conditionDot} />
                    <Text style={styles.conditionMain}>
                      {current?.conditionLabel
                        ? current.conditionLabel.charAt(0).toUpperCase() +
                          current.conditionLabel.slice(1)
                        : loading
                          ? language === 'sw'
                            ? 'Inapakia…'
                            : 'Loading…'
                          : language === 'sw'
                            ? 'Data haipatikani'
                            : 'Data unavailable'}
                    </Text>
                  </View>
                </View>
                <View style={styles.heroIconContainer}>
                  {renderWeatherIcon(current?.condition ?? 'cloud', 90, COLORS.lime[400])}
                </View>
              </View>

              {/* OpenWeather's free forecast endpoint does not supply a true
                  hourly series, so do not invent one from the current reading. */}
              {current && forecastDays[0] ? (
                <View style={styles.sliderContainer}>
                  <View style={styles.sliderLabels}>
                    <Text style={styles.sliderLabelText}>{forecastDays[0].low}°C</Text>
                    <Text style={[styles.sliderLabelText, { opacity: 0.5 }]}>
                      {language === 'sw' ? 'Siku inayofuata' : 'Next forecast day'}
                    </Text>
                    <Text style={styles.sliderLabelText}>{forecastDays[0].high}°C</Text>
                  </View>
                  <View style={styles.sliderTrack}>
                    <LinearGradient
                      colors={[
                        COLORS.brandPrimary,
                        COLORS.lime[400],
                        COLORS.amber[500],
                        COLORS.red[500],
                      ]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.sliderGradient}
                    />
                    <View style={[styles.sliderPointer, { left: `${tempSliderProgress}%` }]} />
                  </View>
                </View>
              ) : null}

              <View style={styles.cardDivider} />

              {/* Hourly Forecast Capsules */}
              <Text style={styles.hourlyTitle}>
                {language === 'sw' ? 'Utabiri wa Saa' : 'Hourly Forecast'}
              </Text>
              <Text style={styles.unavailableText}>
                {language === 'sw'
                  ? 'Utabiri wa saa haupatikani kutoka chanzo cha sasa.'
                  : 'Hourly data is unavailable from the current weather source.'}
              </Text>
            </BlurView>
          </Animated.View>

          {/* Bento Grid Metrics */}
          <View style={styles.bentoContainer}>
            {/* UV Index Card */}
            <Animated.View
              entering={FadeInDown.delay(100).duration(600).springify()}
              style={styles.bentoHalf}
            >
              <BlurView intensity={30} tint="dark" style={styles.bentoCard}>
                <View style={styles.bentoHeader}>
                  <Zap size={14} color={COLORS.amber[500]} />
                  <Text style={styles.bentoTitle}>
                    {language === 'sw' ? 'Kielezo cha UV' : 'UV Index'}
                  </Text>
                </View>
                <Text style={styles.bentoValue}>—</Text>
                <Text style={[styles.bentoSubText, { color: COLORS.amber[500] }]}>
                  {language === 'sw' ? 'Haipatikani' : 'Unavailable'}
                </Text>
              </BlurView>
            </Animated.View>

            {/* Humidity Card */}
            <Animated.View
              entering={FadeInDown.delay(200).duration(600).springify()}
              style={styles.bentoHalf}
            >
              <BlurView intensity={30} tint="dark" style={styles.bentoCard}>
                <View style={styles.bentoHeader}>
                  <Droplets size={14} color={COLORS.info} />
                  <Text style={styles.bentoTitle}>
                    {language === 'sw' ? 'Unyevunyevu' : 'Humidity'}
                  </Text>
                </View>
                <Text style={styles.bentoValue}>
                  {current?.humidity == null ? '—' : `${current.humidity}%`}
                </Text>
                <Text style={[styles.bentoSubText, { color: COLORS.info }]}>
                  {current
                    ? language === 'sw'
                      ? 'Soma la sasa'
                      : 'Current reading'
                    : language === 'sw'
                      ? 'Haipatikani'
                      : 'Unavailable'}
                </Text>
              </BlurView>
            </Animated.View>
          </View>

          {/* Guidance is derived from the live daily forecast, not an AI model. */}
          <Animated.View entering={FadeInDown.delay(300).duration(600).springify()}>
            <BlurView intensity={35} tint="dark" style={styles.alertCard}>
              <View style={styles.alertHeader}>
                <Sparkles size={16} color={COLORS.lime[400]} />
                <Text style={styles.alertTitle}>
                  {language === 'sw' ? 'DOKEZO LA HALI YA HEWA' : 'WEATHER-BASED FIELD NOTE'}
                </Text>
              </View>
              <View style={styles.alertBody}>
                <Text style={styles.alertText}>
                  {forecastDays[0]?.desc ??
                    (language === 'sw'
                      ? 'Dokezo la shambani litapatikana baada ya utabiri wa moja kwa moja kupakiwa.'
                      : 'A field note will appear once live forecast data is available.')}
                </Text>
              </View>
            </BlurView>
          </Animated.View>

          {/* Error notifications if API fails */}
          {configured && !!error && (
            <Animated.View entering={FadeIn}>
              <BlurView intensity={20} tint="dark" style={styles.errorCard}>
                <Zap size={16} color={COLORS.red[500]} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.errorTitle}>{errorCopy.title}</Text>
                  <Text style={styles.errorText}>{errorCopy.body}</Text>
                </View>
              </BlurView>
            </Animated.View>
          )}

          {/* Do not backfill unavailable live weather with fabricated forecasts. */}
          {!configured && (
            <Animated.View entering={FadeIn}>
              <BlurView intensity={20} tint="dark" style={styles.demoBanner}>
                <Sparkles size={14} color={COLORS.lime[400]} />
                <Text style={styles.demoText}>
                  {language === 'sw'
                    ? 'Data ya hali ya hewa ya moja kwa moja haipatikani sasa.'
                    : 'Live weather data is currently unavailable.'}
                </Text>
              </BlurView>
            </Animated.View>
          )}

          {/* Weekly Forecast List */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>
              {language === 'sw' ? 'Wiki Nzima' : '7-Day Forecast'}
            </Text>
            <View style={styles.sectionLine} />
          </View>

          {loading && realForecast?.length === 0 && (
            <View style={styles.loadingContainer}>
              <ActivityIndicator color={COLORS.lime[400]} size="large" />
            </View>
          )}

          {forecastDays.length === 0 ? (
            <Text style={styles.unavailableText}>
              {language === 'sw'
                ? 'Utabiri wa siku 7 utaonekana hapa baada ya data ya moja kwa moja kupatikana.'
                : 'The 7-day forecast will appear here once live weather data is available.'}
            </Text>
          ) : (
            <View style={styles.forecastList}>
              {forecastDays.map((item, index) => (
                <Animated.View
                  key={item.day}
                  entering={FadeInDown.delay(100 + index * 50).duration(500)}
                >
                  <BlurView intensity={20} tint="dark" style={styles.dayRow}>
                    <View style={styles.dayMain}>
                      <Text style={styles.dayName}>{item.day}</Text>
                      <Text style={styles.dayDate}>{item.date}</Text>
                    </View>

                    <View style={styles.dayIconSection}>
                      <View style={styles.dayIconBg}>
                        {renderWeatherIcon(item.condition, 20, COLORS.lime[400])}
                      </View>
                      <View style={styles.popBadge}>
                        <Droplets size={10} color={COLORS.lime[400]} />
                        <Text style={styles.popText}>{item.pop}</Text>
                      </View>
                    </View>

                    <View style={styles.dayTempRange}>
                      <Text style={styles.dayHighTemp}>{item.high}°</Text>
                      <View style={styles.dayTempBarBg}>
                        <LinearGradient
                          colors={[COLORS.brandPrimary, COLORS.lime[400]]}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 0 }}
                          style={styles.dayTempBarFill}
                        />
                      </View>
                      <Text style={styles.dayLowTemp}>{item.low}°</Text>
                    </View>
                  </BlurView>
                </Animated.View>
              ))}
            </View>
          )}

          <View style={{ height: 60 }} />
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.ink[900],
  },
  safeArea: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 40,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    zIndex: 10,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    overflow: 'hidden',
  },
  backBlur: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 24,
    fontFamily: 'InstrumentSerif_400Regular',
    color: COLORS.cardLight,
    letterSpacing: -0.5,
  },
  locationBadge: {
    borderRadius: 20,
    overflow: 'hidden',
  },
  badgeBlur: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    gap: 6,
  },
  badgeText: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
    color: COLORS.cardLight,
  },
  mainCard: {
    borderRadius: 32,
    padding: 24,
    marginBottom: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: withAlpha(COLORS.cardLight, 0.12),
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  tempSection: {
    flex: 1,
  },
  todayText: {
    fontSize: 11,
    fontFamily: 'Inter_700Bold',
    color: withAlpha(COLORS.cardLight, 0.5),
    letterSpacing: 1.5,
    marginBottom: 4,
    textTransform: 'uppercase',
  },
  tempMainContainer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  tempMain: {
    fontSize: 72,
    fontFamily: 'InstrumentSerif_400Regular',
    color: COLORS.cardLight,
    letterSpacing: -2,
    lineHeight: 76,
  },
  tempDegree: {
    fontSize: 28,
    fontFamily: 'InstrumentSerif_400Regular',
    color: COLORS.lime[400],
    marginTop: 4,
    marginLeft: 2,
  },
  conditionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    gap: 6,
  },
  conditionDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.lime[400],
  },
  conditionMain: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    color: withAlpha(COLORS.cardLight, 0.85),
  },
  heroIconContainer: {
    width: 100,
    height: 100,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sliderContainer: {
    marginBottom: 20,
  },
  sliderLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  sliderLabelText: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
    color: COLORS.cardLight,
  },
  sliderTrack: {
    height: 6,
    width: '100%',
    borderRadius: 3,
    position: 'relative',
    justifyContent: 'center',
  },
  sliderGradient: {
    height: '100%',
    width: '100%',
    borderRadius: 3,
  },
  sliderPointer: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: COLORS.cardLight,
    borderWidth: 2,
    borderColor: COLORS.brandPrimary,
    position: 'absolute',
    transform: [{ translateX: -7 }],
  },
  cardDivider: {
    height: 1,
    width: '100%',
    backgroundColor: withAlpha(COLORS.cardLight, 0.1),
    marginBottom: 20,
  },
  hourlyTitle: {
    fontSize: 14,
    fontFamily: 'Inter_700Bold',
    color: COLORS.cardLight,
    marginBottom: 14,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  hourlyList: {
    gap: 10,
    paddingRight: 10,
  },
  hourlyCapsule: {
    width: 65,
    height: 110,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.cardLight, 0.08),
    overflow: 'hidden',
  },
  activeHourlyCapsule: {
    borderColor: withAlpha(COLORS.lime[400], 0.4),
    backgroundColor: withAlpha(COLORS.ink[900], 0.5),
  },
  hourlyTime: {
    fontSize: 10,
    fontFamily: 'Inter_600SemiBold',
    color: withAlpha(COLORS.cardLight, 0.6),
  },
  hourlyIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  hourlyTemp: {
    fontSize: 14,
    fontFamily: 'Inter_700Bold',
    color: COLORS.cardLight,
  },
  bentoContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  bentoHalf: {
    width: '48.5%',
  },
  bentoCard: {
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.cardLight, 0.1),
    overflow: 'hidden',
    height: 150,
    position: 'relative',
  },
  bentoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  bentoTitle: {
    fontSize: 10,
    fontFamily: 'Inter_700Bold',
    color: withAlpha(COLORS.cardLight, 0.5),
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  bentoValue: {
    fontSize: 28,
    fontFamily: 'InstrumentSerif_400Regular',
    color: COLORS.cardLight,
  },
  bentoSubText: {
    fontSize: 11,
    fontFamily: 'Inter_600SemiBold',
    marginTop: 2,
  },
  bentoSparkline: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 60,
    overflow: 'hidden',
  },
  alertCard: {
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.lime[400], 0.25),
    marginBottom: 28,
    overflow: 'hidden',
  },
  alertHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  alertTitle: {
    fontSize: 11,
    fontFamily: 'Inter_700Bold',
    color: COLORS.lime[400],
    letterSpacing: 1.2,
  },
  alertBody: {
    gap: 8,
  },
  alertWarningBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: withAlpha(COLORS.amber[500], 0.15),
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 6,
  },
  alertWarningText: {
    fontSize: 11,
    fontFamily: 'Inter_700Bold',
    color: COLORS.amber[500],
  },
  alertText: {
    fontSize: 13,
    fontFamily: 'Inter_500Medium',
    color: withAlpha(COLORS.cardLight, 0.8),
    lineHeight: 19,
  },
  errorCard: {
    flexDirection: 'row',
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.red[500], 0.25),
    marginBottom: 20,
    gap: 12,
    overflow: 'hidden',
  },
  errorTitle: {
    fontSize: 12,
    fontFamily: 'Inter_700Bold',
    color: COLORS.red[500],
    marginBottom: 4,
  },
  errorText: {
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
    color: withAlpha(COLORS.cardLight, 0.7),
    lineHeight: 16,
  },
  demoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.lime[400], 0.2),
    marginBottom: 24,
    overflow: 'hidden',
  },
  demoText: {
    fontSize: 11,
    fontFamily: 'Inter_600SemiBold',
    color: withAlpha(COLORS.cardLight, 0.65),
  },
  unavailableText: {
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
    color: withAlpha(COLORS.cardLight, 0.65),
    lineHeight: 18,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    gap: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontFamily: 'InstrumentSerif_400Regular',
    color: COLORS.cardLight,
    letterSpacing: -0.3,
  },
  sectionLine: {
    flex: 1,
    height: 1,
    backgroundColor: withAlpha(COLORS.cardLight, 0.1),
  },
  loadingContainer: {
    paddingVertical: 32,
    alignItems: 'center',
  },
  forecastList: {
    gap: 10,
  },
  dayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.cardLight, 0.08),
    overflow: 'hidden',
  },
  dayMain: {
    width: 90,
  },
  dayName: {
    fontSize: 14,
    fontFamily: 'Inter_700Bold',
    color: COLORS.cardLight,
  },
  dayDate: {
    fontSize: 11,
    fontFamily: 'Inter_500Medium',
    color: withAlpha(COLORS.cardLight, 0.4),
    marginTop: 2,
  },
  dayIconSection: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dayIconBg: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: withAlpha(COLORS.cardLight, 0.06),
    justifyContent: 'center',
    alignItems: 'center',
  },
  popBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: withAlpha(COLORS.lime[400], 0.08),
  },
  popText: {
    fontSize: 9,
    fontFamily: 'Inter_700Bold',
    color: COLORS.lime[400],
  },
  dayTempRange: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dayHighTemp: {
    fontSize: 13,
    fontFamily: 'Inter_700Bold',
    color: COLORS.cardLight,
    width: 24,
    textAlign: 'right',
  },
  dayLowTemp: {
    fontSize: 13,
    fontFamily: 'Inter_500Medium',
    color: withAlpha(COLORS.cardLight, 0.4),
    width: 24,
    textAlign: 'left',
  },
  dayTempBarBg: {
    width: 50,
    height: 4,
    borderRadius: 2,
    backgroundColor: withAlpha(COLORS.cardLight, 0.1),
    overflow: 'hidden',
  },
  dayTempBarFill: {
    height: '100%',
    borderRadius: 2,
  },
});
