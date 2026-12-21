import React from 'react';
import { View, Text, StyleSheet, ViewProps } from 'react-native';
import { useTheme, withAlpha } from '../../constants/Theme';

interface BadgeProps extends ViewProps {
  label: string;
  variant?: 'success' | 'warning' | 'error' | 'info' | 'default';
  icon?: React.ReactNode;
}

export function Badge({ label, variant = 'default', icon, style, ...rest }: BadgeProps) {
  const { colors } = useTheme();
  let bgColor = withAlpha(colors.info, 0.082);
  let textColor = colors.info;

  switch (variant) {
    case 'success':
      bgColor = withAlpha(colors.success, 0.082);
      textColor = colors.success;
      break;
    case 'warning':
      bgColor = withAlpha(colors.warning, 0.082);
      textColor = colors.warning;
      break;
    case 'error':
      bgColor = withAlpha(colors.error, 0.082);
      textColor = colors.error;
      break;
    case 'info':
      bgColor = withAlpha(colors.info, 0.082);
      textColor = colors.info;
      break;
    case 'default':
      bgColor = withAlpha(colors.textMute, 0.082);
      textColor = colors.textMute;
      break;
  }

  return (
    <View
      accessibilityRole="text"
      accessibilityLabel={`Status: ${label}`}
      style={[styles.badge, { backgroundColor: bgColor }, style]}
      {...rest}
    >
      {icon && <View style={styles.iconWrap}>{icon}</View>}
      <Text style={[styles.label, { color: textColor }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  iconWrap: {
    marginRight: 4,
  },
  label: {
    fontSize: 10,
    fontFamily: 'Inter_800ExtraBold',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
});
