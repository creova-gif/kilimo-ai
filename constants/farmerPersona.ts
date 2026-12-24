/**
 * RillField — Agricultural Farmer Persona Configurations
 *
 * Defines the three core agricultural operating models:
 *   1. 'smallholder' (Mkulima Mdogo / RillField Grower):
 *      1-5 acres, family farm, cash crops (coffee, tea, maize).
 *      Needs: Swahili/English voice & photo pest doctor, RillBadge identity & mobile delivery receipts,
 *             Soko marketplace to sell directly, localized weather, and micro-credit score.
 *   2. 'commercial' (Mkulima Mkuu / Commercial Estate):
 *      10-500+ acres, manages multiple fields, hired labor, machinery, bulk input supply procurement,
 *      forward delivery contracts, soil testing, IoT sensors/weather stations.
 *   3. 'cooperative_clerk' (Ushirika Field Operations):
 *      Wet mill factory weighing clerk and field extension officers. Rugged mobile app for 8-second
 *      fast tare intake, offline outbox sync, digital member register, and launch link to enterprise ERP.
 */

import type { Href } from 'expo-router';
import { FarmerPersona } from '../store/useKilimoStore';
import { COLORS } from './Theme';
export type { FarmerPersona };

export interface PersonaMeta {
  id: FarmerPersona;
  titleSw: string;
  titleEn: string;
  shortLabelSw: string;
  shortLabelEn: string;
  subtitleSw: string;
  subtitleEn: string;
  heroBadgeSw: string;
  heroBadgeEn: string;
  taglineSw: string;
  taglineEn: string;
  acresRange: string;
  iconName: string;
  primaryColor: string;
  accentColor: string;
}

export interface PersonaQuickAction {
  id: string;
  route: Href;
  labelSw: string;
  labelEn: string;
  descSw: string;
  descEn: string;
  iconName: string;
  color: string;
  badge?: string;
}

export interface TarePresetItem {
  id: string;
  nameEn: string;
  nameSw: string;
  weightKg: number;
}

export const TARE_PRESET_ITEMS: TarePresetItem[] = [
  { id: 'gunny', nameEn: 'Gunny Bag', nameSw: 'Gunia la Katani', weightKg: 1.5 },
  { id: 'crate', nameEn: 'Plastic Crate', nameSw: 'Tenga la Plastiki', weightKg: 2.0 },
  { id: 'bucket', nameEn: 'Bucket (20L)', nameSw: 'Ndoo ya Lita 20', weightKg: 0.5 },
];

export const FARMER_PERSONAS: Record<FarmerPersona, PersonaMeta> = {
  smallholder: {
    id: 'smallholder',
    titleSw: 'Mkulima Mdogo',
    titleEn: 'Smallholder Grower',
    shortLabelSw: 'Mkulima Mdogo',
    shortLabelEn: 'Smallholder',
    subtitleSw: '1–5 Ekari · Mazao ya Familia & Soko',
    subtitleEn: '1–5 Acres · Family Farm & Direct Market',
    heroBadgeSw: 'MKULIMA MDOGO · 1-5 EKARI',
    heroBadgeEn: 'SMALLHOLDER GROWER · 1-5 ACRES',
    taglineSw:
      'Daktari wa sauti, utambuzi wa wadudu, stakabadhi za simu na kuuza sokoni moja kwa moja.',
    taglineEn:
      'Voice ag doctor, camera scan, mobile receipts, direct market sales & micro-credit score.',
    acresRange: '1–5',
    iconName: 'Leaf',
    primaryColor: COLORS.brandPrimary,
    accentColor: COLORS.teal[500],
  },
  commercial: {
    id: 'commercial',
    titleSw: 'Mkulima Mkuu',
    titleEn: 'Commercial Estate',
    shortLabelSw: 'Mkulima Mkuu',
    shortLabelEn: 'Commercial',
    subtitleSw: '10–500+ Ekari · Mashamba Mengine & Mikataba',
    subtitleEn: '10–500+ Acres · Multi-Field & Offtake Contracts',
    heroBadgeSw: 'MKULIMA MKUU · ESTATE FLEET',
    heroBadgeEn: 'COMMERCIAL ESTATE · FLEET',
    taglineSw:
      'Ramani ya vitalu vya mashamba, mikataba ya utoaji, ununuzi wa jumla na pacha wa AI.',
    taglineEn:
      'Multi-field satellite fleet, forward harvest contracts, bulk inputs & digital twin.',
    acresRange: '10–500+',
    iconName: 'Layers',
    primaryColor: COLORS.teal[600],
    accentColor: COLORS.teal[400],
  },
  cooperative_clerk: {
    id: 'cooperative_clerk',
    titleSw: 'Afisa Ushirika',
    titleEn: 'Co-op Field Clerk',
    shortLabelSw: 'Afisa Ushirika',
    shortLabelEn: 'Co-op Clerk',
    subtitleSw: 'Mizani ya Sekunde 8 · Sajili & Mtandao Nje',
    subtitleEn: '8-Sec Fast Tare Intake · Registry & Offline',
    heroBadgeSw: 'AFISA USHIRIKA · WET MILL OPS',
    heroBadgeEn: 'CO-OP FIELD CLERK · WET MILL OPS',
    taglineSw: 'Kipimo cha haraka sekunde 8, makato ya tare, stakabadhi za SMS na ERP ya ushirika.',
    taglineEn:
      '8-second high-speed cherry intake, tare deduction presets, SMS receipts & B2B ERP hub.',
    acresRange: 'Factory / Multi-Farmer',
    iconName: 'Scale',
    primaryColor: COLORS.sky[600],
    accentColor: COLORS.sky[400],
  },
};

export const PERSONA_QUICK_ACTIONS: Record<FarmerPersona, PersonaQuickAction[]> = {
  smallholder: [
    {
      id: 'ai-voice',
      route: '/ai-voice',
      labelSw: 'Daktari Sauti',
      labelEn: 'Voice Doctor',
      descSw: 'Ushauri wa Kilimo kwa Kiswahili',
      descEn: 'Swahili/English Voice Doctor',
      iconName: 'Mic',
      color: COLORS.brandPrimary,
      badge: 'AI',
    },
    {
      id: 'scan',
      route: '/scan',
      labelSw: 'Piga Picha',
      labelEn: 'Camera Scan',
      descSw: 'Chunguza Magonjwa & Wadudu',
      descEn: 'Photo Crop Pest Doctor',
      iconName: 'Camera',
      color: COLORS.teal[500],
      badge: 'SCAN',
    },
    {
      id: 'market',
      route: '/market',
      labelSw: 'Uza Sokoni',
      labelEn: 'CropStall',
      descSw: 'Uza Mazao Moja kwa Moja',
      descEn: 'Sell Harvest Directly',
      iconName: 'TrendingUp',
      color: COLORS.successText,
    },
    {
      id: 'forecast',
      route: '/forecast',
      labelSw: 'Hali ya Hewa',
      labelEn: 'Weather Alert',
      descSw: 'Mvua na Tahadhari za Hewa',
      descEn: 'Localized Hyperlocal Rain',
      iconName: 'Sun',
      color: COLORS.amber[500],
    },
    {
      id: 'agro-id',
      route: '/agro-id',
      labelSw: 'RillBadge',
      labelEn: 'RillBadge',
      descSw: 'Pasipoti ya Kidijitali & Risiti',
      descEn: 'Digital Passport & Receipts',
      iconName: 'Fingerprint',
      color: COLORS.info,
    },
    {
      id: 'finance',
      route: '/finance',
      labelSw: 'Alama ya Mkopo',
      labelEn: 'Credit Score',
      descSw: 'Alama ya Mikopo ya Kilimo',
      descEn: 'Farm Micro-Credit Score',
      iconName: 'DollarSign',
      color: COLORS.violet[500],
    },
  ],
  commercial: [
    {
      id: 'fields',
      route: '/fields',
      labelSw: 'Mashamba Yote',
      labelEn: 'Field Mapping',
      descSw: 'Ramani ya Vitalu & Eka',
      descEn: 'Multi-Field Satellite Mapping',
      iconName: 'Layers',
      color: COLORS.brandPrimary,
      badge: 'FLEET',
    },
    {
      id: 'contracts',
      route: '/contracts',
      labelSw: 'Mikataba',
      labelEn: 'Harvest Contracts',
      descSw: 'Mikataba ya Utoaji Mazao',
      descEn: 'Forward Delivery Contracts',
      iconName: 'BarChart3',
      color: COLORS.teal[500],
    },
    {
      id: 'input-supply',
      route: '/input-supply',
      labelSw: 'Pembejeo Jumla',
      labelEn: 'Bulk Inputs',
      descSw: 'Ununuzi wa Mbolea & Mbegu',
      descEn: 'Bulk Input Supply Procurement',
      iconName: 'Package',
      color: COLORS.teal[600],
      badge: 'B2B',
    },
    {
      id: 'irrigation-pilot',
      route: '/irrigation-pilot',
      labelSw: 'Umwagiliaji IoT',
      labelEn: 'IoT Irrigation',
      descSw: 'Sensor za Udongo & Vali',
      descEn: 'Telemetry & Auto Valves Pilot',
      iconName: 'Waves',
      color: COLORS.sky[600],
    },
    {
      id: 'farm-twin',
      route: '/farm-twin',
      labelSw: 'Pacha Shamba',
      labelEn: 'Farm Twin',
      descSw: 'Uigaji wa Mazao wa Kidijitali',
      descEn: 'AI Digital Twin Simulation',
      iconName: 'BrainCircuit',
      color: COLORS.violet[500],
      badge: '3D',
    },
    {
      id: 'soil-analysis',
      route: '/soil-analysis',
      labelSw: 'Pima Udongo',
      labelEn: 'Soil Testing',
      descSw: 'Uchunguzi wa pH na Rutuba',
      descEn: 'Lab Soil & Nutrient Analysis',
      iconName: 'Microscope',
      color: COLORS.warning,
    },
  ],
  cooperative_clerk: [
    {
      id: 'fast-intake',
      route: '/enterprise/fast-intake',
      labelSw: 'Mizani Sek 8',
      labelEn: '8-Sec Intake',
      descSw: 'Mizani ya Haraka ya Wet Mill',
      descEn: '8-Second Fast Tare Intake',
      iconName: 'Zap',
      color: COLORS.brandPrimary,
      badge: 'FAST',
    },
    {
      id: 'tare-presets',
      route: '/enterprise/fast-intake',
      labelSw: 'Vipimo Tare',
      labelEn: 'Tare Presets',
      descSw: 'Gunia 1.5kg, Tenga 2.0kg',
      descEn: 'Standard Container Deductions',
      iconName: 'Scale',
      color: COLORS.teal[500],
    },
    {
      id: 'member-registry',
      route: '/enterprise',
      labelSw: 'Sajili Wakulima',
      labelEn: 'Member Registry',
      descSw: 'Wanachama wa Ushirika & Eka',
      descEn: 'Digital Co-op Member Ledger',
      iconName: 'Users',
      color: COLORS.sky[600],
    },
    {
      id: 'enterprise-saas',
      route: '/enterprise',
      labelSw: 'ERP Ushirika',
      labelEn: 'Enterprise SaaS',
      descSw: 'Mfumo Kamili wa Wavuti/Tablet',
      descEn: 'Open Enterprise Web & App',
      iconName: 'Building',
      color: COLORS.teal[700],
      badge: 'ERP',
    },
    {
      id: 'offline-queue',
      route: '/offline-queue',
      labelSw: 'Foleni Nje',
      labelEn: 'Outbox Sync',
      descSw: 'Sawazisha Tiketi za Mizani',
      descEn: 'Offline Outbox Sync Engine',
      iconName: 'WifiOff',
      color: COLORS.amber[500],
    },
    {
      id: 'reconciliation',
      route: '/enterprise/reconciliation',
      labelSw: 'Malipo M-Pesa',
      labelEn: 'Batch Payouts',
      descSw: 'Malipo ya Makundi ya Wakulima',
      descEn: 'Bulk M-Pesa Disbursals',
      iconName: 'DollarSign',
      color: COLORS.violet[500],
    },
  ],
};

/**
 * Returns localized persona meta
 */
export function getPersonaMeta(persona: FarmerPersona, language: 'sw' | 'en' = 'sw') {
  const meta = FARMER_PERSONAS[persona] || FARMER_PERSONAS.smallholder;
  return {
    ...meta,
    title: language === 'sw' ? meta.titleSw : meta.titleEn,
    shortLabel: language === 'sw' ? meta.shortLabelSw : meta.shortLabelEn,
    subtitle: language === 'sw' ? meta.subtitleSw : meta.subtitleEn,
    heroBadge: language === 'sw' ? meta.heroBadgeSw : meta.heroBadgeEn,
    tagline: language === 'sw' ? meta.taglineSw : meta.taglineEn,
  };
}

/**
 * Returns localized quick actions tailored for the specified persona
 */
export function getPersonaQuickActions(persona: FarmerPersona, language: 'sw' | 'en' = 'sw') {
  const actions = PERSONA_QUICK_ACTIONS[persona] || PERSONA_QUICK_ACTIONS.smallholder;
  return actions.map((act) => ({
    ...act,
    label: language === 'sw' ? act.labelSw : act.labelEn,
    desc: language === 'sw' ? act.descSw : act.descEn,
  }));
}
