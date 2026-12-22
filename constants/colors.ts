// Pure design tokens — no React Native or store imports, safe for lib/, scripts, and Jest.
// Theme.ts re-exports these; import from here in non-UI modules.

export const COLORS = {
  // Brand Primary — CREOVA "deep forest green" (see DESIGN.md). Canonical token.
  brandPrimary: '#2E6B3C', // verdant-500 — primary in light mode (Rillstone)
  brandPrimaryBright: '#3A8D52', // brighter — primary in dark mode (AA on near-black)
  brandPrimaryDim: '#275A34', // verdant-600 — pressed/hover states
  brandShadow: '#0D2417', // verdant-900 bedrock — deep shadow behind primary elements

  // Forest green ramp (tokenized). Use these instead of raw hex literals.
  green: {
    50: '#EAF3EC',
    100: '#D9E8D6',
    200: '#A9CFA8',
    300: '#7DB583',
    400: '#3A8D52',
    500: '#2E6B3C',
    600: '#275A34',
    700: '#1E4529',
    800: '#13351D',
    900: '#0D2417',
  },

  // Luxury Neutrals
  bgLight: '#F5F3EE', // bone — Rillstone default ground
  bgDark: '#080A08', // Pure luxury dark
  cardLight: '#FCFBF8', // ivory — raised surface on bone
  cardDark: '#121812', // Brighter dark card instead of dim gray

  // Ivory / Charcoal
  ivory: '#FCFBF8',
  charcoalDark: '#080A08',

  // Rillstone neutrals & accents (Paper master file — config/branding/rillstone-labs-tokens.json)
  bone: '#F5F3EE', // default page ground
  limestone: '#EBE8DF', // inset/sunken surfaces
  sand: '#DCD8CB', // hairline borders/dividers
  flint: '#5A6156', // secondary text (AA on bone)
  humus: '#23261E', // secondary-emphasis text
  textInk: '#171A13', // primary text on light surfaces
  verdantTint: '#E3EDDE', // verified/success-tinted fills
  aiTint: '#E4EDE4', // AgroNudge suggestion surfaces
  harvestText: '#8A6414', // harvest-colored text on light (AA)
  waterText: '#1F6875', // water-colored text on light (AA)

  // Slate Gray ladder
  slate: {
    50: '#F9FAFB',
    100: '#F3F4F6',
    200: '#E5E7EB',
    300: '#D1D5DB',
    400: '#9CA3AF',
    500: '#6B7280',
    600: '#4B5563',
    700: '#374151',
    800: '#1F2937',
    900: '#111827',
    950: '#030712',
  },

  // Functional Accent Colors — values aligned to docs/brand/kilimo-tokens.json
  success: '#16A34A',
  successText: '#15803D', // body-size success text (AA on light)
  warning: '#D97706',
  warningText: '#B45309', // body-size warning text (AA on light)
  error: '#B4432F', // Rillstone error — softer rust, matches Paper semantic.error
  info: '#4A6E8A', // Rillstone info — slate blue, matches Paper semantic.info

  // Brand accents (kilimo-tokens.json)
  accentGold: '#D9A441', // Harvest Gold — premium/verified marks only
  accentCool: '#2E8C9E', // water/irrigation accents
  demo: '#B45309', // REQUIRED marker for sample/simulated data

  // Extended ramps — use these instead of raw hex literals.
  amber: {
    50: '#FFFBEB',
    100: '#FEF3C7',
    300: '#FCD34D',
    400: '#FBBF24',
    500: '#F59E0B',
    600: '#D97706',
    700: '#B45309',
    800: '#92400E',
  },
  orange: {
    50: '#FFF7ED',
    100: '#FFEDD5',
    300: '#FDBA74',
    400: '#FB923C',
    500: '#F97316',
    600: '#EA580C',
    700: '#C2410C',
  },
  red: {
    50: '#FEF2F2',
    100: '#FEE2E2',
    200: '#FECACA',
    300: '#FCA5A5',
    400: '#F87171',
    500: '#EF4444',
    600: '#DC2626',
    700: '#B91C1C',
    800: '#991B1B',
    900: '#7F1D1D',
  },
  rose: {
    50: '#FFF1F2',
    100: '#FFE4E6',
    200: '#FECDD3',
    400: '#FB7185',
    500: '#F43F5E',
    600: '#E11D48',
    700: '#BE123C',
    800: '#9F1239',
    900: '#881337',
  },
  violet: {
    50: '#F5F3FF',
    100: '#EDE9FE',
    200: '#DDD6FE',
    300: '#C4B5FD',
    400: '#A78BFA',
    500: '#8B5CF6',
    600: '#7C3AED',
    700: '#6D28D9',
  },
  indigo: {
    100: '#E0E7FF',
    200: '#C7D2FE',
    400: '#818CF8',
    500: '#6366F1',
    600: '#4F46E5',
    700: '#4338CA',
    800: '#3730A3',
  },
  sky: {
    50: '#F0F9FF',
    100: '#E0F2FE',
    200: '#BAE6FD',
    300: '#7DD3FC',
    400: '#38BDF8',
    500: '#0EA5E9',
    600: '#0284C7',
    700: '#0369A1',
    800: '#075985',
  },
  cyan: {
    50: '#ECFEFF',
    100: '#CFFAFE',
    300: '#67E8F9',
    400: '#22D3EE',
    500: '#06B6D4',
    600: '#0891B2',
    700: '#0E7490',
  },
  teal: {
    50: '#F0FDFA',
    100: '#CCFBF1',
    300: '#5EEAD4',
    400: '#2DD4BF',
    500: '#14B8A6',
    600: '#0D9488',
    700: '#0F766E',
    800: '#115E59',
  },
  lime: {
    300: '#BEF264',
    400: '#A3E635',
    500: '#84CC16',
    600: '#65A30D',
  },

  // Warm paper neutrals (ivory/cream surfaces and borders)
  cream: {
    50: '#FCFBF7',
    100: '#F6F2E6',
    200: '#EAE2CE',
    300: '#DCD2B8',
    400: '#C9BC9C',
  },

  // Deep warm-ink surfaces (near-black green/brown tones)
  ink: {
    500: '#263322',
    600: '#1C241E',
    700: '#17231C',
    800: '#101410',
    900: '#0A0F0A',
  },

  // Partner brands — third-party marks kept literal but centralized here.
  whatsapp: '#25D366',
  mpesa: '#00A54F',
  mpesaDark: '#007A3A',

  // Primitives
  white: '#FFFFFF',
  black: '#000000',
};

/**
 * Returns an "rgba(r, g, b, a)" string for a hex token with the given alpha.
 * Use for translucent overlays instead of hardcoding rgba() literals.
 */
export const withAlpha = (color: string, alpha: number): string => {
  let hex = color.trim().replace(/^#/, '');
  if (hex.length === 3 || hex.length === 4) {
    hex = hex
      .slice(0, 3)
      .split('')
      .map((c) => c + c)
      .join('');
  }
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};
