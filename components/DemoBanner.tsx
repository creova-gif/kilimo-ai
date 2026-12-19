/**
 * Persistent, unmissable label shown on every screen while demo mode is active.
 * It sits in normal layout flow (never overlays content) and offers a one-tap exit.
 */
import React from 'react';
import { Text, TouchableOpacity, View, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKilimoStore } from '../store/useKilimoStore';
import { DEMO_LABELS } from '../lib/demo/demoData';
import { COLORS } from '../constants/Theme';

export function DemoBanner() {
  const isDemoMode = useKilimoStore((s) => s.isDemoMode);
  const language = useKilimoStore((s) => s.language);
  const exitDemoMode = useKilimoStore((s) => s.exitDemoMode);
  const insets = useSafeAreaInsets();

  if (!isDemoMode) return null;

  return (
    <View
      accessibilityRole="alert"
      accessibilityLabel={DEMO_LABELS.banner[language]}
      style={[styles.bar, { paddingTop: insets.top + 4 }]}
    >
      <Text style={styles.text} numberOfLines={2}>
        {DEMO_LABELS.banner[language]}
      </Text>
      <TouchableOpacity
        onPress={exitDemoMode}
        accessibilityRole="button"
        accessibilityLabel={DEMO_LABELS.exit[language]}
        style={styles.exit}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      >
        <Text style={styles.exitText}>{DEMO_LABELS.exit[language]}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: COLORS.warningText,
    paddingBottom: 6,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  text: {
    color: COLORS.cardLight,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.3,
    textAlign: 'center',
    flexShrink: 1,
  },
  exit: {
    minHeight: 28,
    minWidth: 44,
    paddingHorizontal: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.cardLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exitText: { color: COLORS.cardLight, fontSize: 12, fontWeight: '700' },
});
