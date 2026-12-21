/**
 * Demo mode sample data.
 *
 * RillField has an explicit anti-fabrication standard: real screens must never show
 * invented farm data. Demo mode is the only place sample data is allowed, and it is
 * opt-in (a visible "Try the demo" entry), clearly labelled on every screen via the
 * persistent DemoBanner, and never written to a backend (see useSyncEngine).
 *
 * Pure module: no React, no store access, so it is trivially testable.
 */

import type { AgroID, FarmProfile, FarmVitals } from '../../store/useKilimoStore';
import type { CurrentWeather, ForecastDay, WeatherCondition } from '../weather';

/** Prefix on every demo identity so it can never be mistaken for a minted RillBadge. */
export const DEMO_ID_PREFIX = 'DEMO-';

export const DEMO_LABELS = {
  banner: {
    sw: 'ONYESHO — data ya mfano, si shamba lako',
    en: 'DEMO — sample data, not your farm',
  },
  exit: { sw: 'Toka', en: 'Exit' },
  enter: { sw: 'Jaribu Onyesho (bila akaunti)', en: 'Try the demo (no account)' },
  enterHint: {
    sw: 'Data ya mfano tu. Hakuna kinachotumwa kwenye seva.',
    en: 'Sample data only. Nothing is sent to a server.',
  },
  sampleTag: { sw: 'MFANO', en: 'SAMPLE' },
} as const;

export function isDemoId(id: string | null | undefined): boolean {
  return typeof id === 'string' && id.startsWith(DEMO_ID_PREFIX);
}

export const DEMO_AGRO_ID: AgroID = {
  id: `${DEMO_ID_PREFIX}0000-0001`,
  name: 'Juma (Onyesho)',
  role: 'Mkulima',
  location: 'Arusha, Tanzania',
  tier: 'Free',
  joinDate: '2026-01-01',
  mpesaLinked: false,
  biometricEnabled: false,
  verificationStatus: 'unverified',
};

export const DEMO_FARM_PROFILE: FarmProfile = {
  primaryCrops: ['Nyanya', 'Mahindi', 'Vitunguu'],
  region: 'Arusha',
  district: 'Arumeru',
  farmSizeAcres: 37,
  mainActivity: 'mazao',
  hasLivestock: false,
  hasIrrigation: true,
};

/** Sample IoT devices for the Features Hub preview. Never shown outside demo mode. */
export const DEMO_IOT_DEVICES: ReadonlyArray<{ name: string; bat: number }> = [
  { name: 'RIFT AD-40', bat: 84 },
  { name: 'RIFT SA6', bat: 92 },
  { name: 'VaultSense', bat: 68 },
];

export function buildDemoVitals(now: Date = new Date()): FarmVitals {
  return {
    soilHealth: 84,
    moisture: 42,
    temperature: 24,
    yieldEstimate: 1.2,
    soilPh: 6.8,
    lastUpdated: now.toISOString(),
  };
}

export function buildDemoWeather(language: 'sw' | 'en'): CurrentWeather {
  return {
    location: 'Arusha',
    temp: 24,
    feelsLike: 25,
    humidity: 78,
    windKph: 12,
    condition: 'cloud',
    conditionLabel: language === 'sw' ? 'Mawingu' : 'Partly cloudy',
    pop: 20,
  };
}

const SW_DAYS = ['Jumapili', 'Jumatatu', 'Jumanne', 'Jumatano', 'Alhamisi', 'Ijumaa', 'Jumamosi'];
const EN_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SW_MONTHS = [
  'Jan',
  'Feb',
  'Mac',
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
const EN_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const DEMO_FORECAST_PATTERN: ReadonlyArray<{
  high: number;
  low: number;
  condition: WeatherCondition;
  pop: number;
  sw: string;
  en: string;
}> = [
  {
    high: 26,
    low: 19,
    condition: 'cloud',
    pop: 20,
    sw: 'Hali nzuri kwa kupanda.',
    en: 'Good planting conditions.',
  },
  {
    high: 24,
    low: 18,
    condition: 'rain',
    pop: 70,
    sw: 'Mvua — ahirisha kunyunyizia.',
    en: 'Rain — delay spraying.',
  },
  {
    high: 23,
    low: 17,
    condition: 'rain',
    pop: 60,
    sw: 'Mvua kidogo — hakuna haja ya kumwagilia.',
    en: 'Light rain — skip irrigation.',
  },
  {
    high: 25,
    low: 18,
    condition: 'cloud',
    pop: 30,
    sw: 'Mawingu — kagua mazao.',
    en: 'Overcast — scout the crops.',
  },
  {
    high: 27,
    low: 19,
    condition: 'sun',
    pop: 10,
    sw: 'Jua — mwagilia asubuhi mapema.',
    en: 'Sunny — irrigate early morning.',
  },
];

/** Five-day sample forecast starting from `now`. Deterministic for a given date. */
export function buildDemoForecast(language: 'sw' | 'en', now: Date = new Date()): ForecastDay[] {
  const days = language === 'sw' ? SW_DAYS : EN_DAYS;
  const months = language === 'sw' ? SW_MONTHS : EN_MONTHS;
  return DEMO_FORECAST_PATTERN.map((p, i) => {
    const d = new Date(now.getTime() + i * 24 * 60 * 60 * 1000);
    return {
      day: days[d.getDay()],
      date: `${d.getDate()} ${months[d.getMonth()]}`,
      high: p.high,
      low: p.low,
      condition: p.condition,
      pop: `${p.pop}%`,
      desc: language === 'sw' ? p.sw : p.en,
    };
  });
}
