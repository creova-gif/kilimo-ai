import { useColorScheme } from 'react-native';
import { useKilimoStore } from '../store/useKilimoStore';
import { COLORS, withAlpha } from './colors';

export { COLORS, withAlpha };

export const useTheme = () => {
  const systemScheme = useColorScheme();
  const themePreference = useKilimoStore((s) => s.themePreference);

  let isDark: boolean;
  if (themePreference === 'dark') {
    isDark = true;
  } else if (themePreference === 'light') {
    isDark = false;
  } else {
    isDark = systemScheme === 'dark';
  }

  return {
    isDark,
    colors: {
      // Mode-aware so the brand reads with AA contrast on both surfaces.
      primary: isDark ? COLORS.brandPrimaryBright : COLORS.brandPrimary,
      primaryDim: COLORS.brandPrimaryDim,
      primaryLight: isDark
        ? withAlpha(COLORS.brandPrimaryBright, 0.18)
        : withAlpha(COLORS.brandPrimary, 0.1),
      green: COLORS.green,

      background: isDark ? COLORS.bgDark : COLORS.bgLight,
      card: isDark ? COLORS.cardDark : COLORS.cardLight,
      cardSolid: isDark ? COLORS.cardDark : COLORS.cardLight,

      text: isDark ? COLORS.ivory : COLORS.textInk,
      textMute: isDark ? COLORS.slate[400] : COLORS.flint, // slate-400 on dark, flint on light — both AA

      border: isDark ? withAlpha(COLORS.brandPrimaryBright, 0.14) : COLORS.sand,
      borderSolid: isDark ? '#1E2E1E' : COLORS.sand,

      tabBar: isDark ? COLORS.bgDark : COLORS.white,
      glass: isDark ? withAlpha(COLORS.ink[800], 0.8) : withAlpha(COLORS.white, 0.88),
      glow: isDark
        ? withAlpha(COLORS.brandPrimaryBright, 0.14)
        : withAlpha(COLORS.brandPrimary, 0.09),
      slate: COLORS.slate,

      success: COLORS.success,
      warning: COLORS.warning,
      error: COLORS.error,
      info: COLORS.info,
    },
    spacing: {
      xs: 4,
      sm: 8,
      md: 12,
      lg: 16,
      xl: 24,
      xxl: 32,
      huge: 48,
    },
    radius: {
      xs: 6,
      sm: 10,
      md: 16,
      lg: 24,
      xl: 28,
      xxl: 32,
      full: 999,
    },
    shadows: {
      sm: {
        shadowColor: COLORS.brandShadow,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: isDark ? 0.35 : 0.08,
        shadowRadius: 4,
        elevation: 0, // Removed to prevent harsh muddy shadows on Android
      },
      md: {
        shadowColor: COLORS.brandShadow,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: isDark ? 0.45 : 0.12,
        shadowRadius: 8,
        elevation: 1, // Softened for Android
      },
      lg: {
        shadowColor: COLORS.brandShadow,
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: isDark ? 0.55 : 0.16,
        shadowRadius: 16,
        elevation: 2, // Softened for Android
      },
      premium: {
        shadowColor: COLORS.brandShadow,
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: isDark ? 0.65 : 0.2,
        shadowRadius: 24,
        elevation: 4, // Softened for Android
      },
    },
  };
};
