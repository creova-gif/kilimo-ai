import type { ViewStyle } from 'react-native';

/**
 * Web-only CSS properties that react-native's ViewStyle doesn't model.
 * Use with Platform.OS === 'web' guards; native ignores the result.
 */
export type WebViewStyle = ViewStyle & { filter?: string };

/** CSS blur() for decorative glow/orb layers on web exports. */
export const webBlur = (px: number): WebViewStyle => ({ filter: `blur(${px}px)` });
