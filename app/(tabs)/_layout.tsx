import React, { useEffect } from 'react';
import { Tabs, router } from 'expo-router';
import { Platform, StyleSheet, View, TouchableOpacity, Text } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Home, User, Bot, Tractor, Plus } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme, COLORS, withAlpha } from '../../constants/Theme';
import { useKilimoStore as _useKilimoStore } from '../../store/useKilimoStore';
import { useSharedValue, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import Animated from 'react-native-reanimated';

// Brand forest green (DESIGN.md) — replaces the generic emerald so the nav
// matches the rest of the product.
const ICON_ACTIVE = COLORS.brandPrimary;

function TabIcon({
  focused,
  label,
  children,
}: {
  focused: boolean;
  label: string;
  children: React.ReactNode;
}) {
  const { colors, isDark } = useTheme();
  const progress = useSharedValue(focused ? 1 : 0);

  useEffect(() => {
    progress.value = withSpring(focused ? 1 : 0, { damping: 16, stiffness: 220 });
  }, [focused]);

  const iconAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + progress.value * 0.06 }] as any,
  }));

  // Soft pill highlight behind the active tab — replaces the old
  // color-only active state, which had nothing to visually anchor the
  // selection at a glance.
  const pillAnimStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ scale: 0.85 + progress.value * 0.15 }] as any,
  }));

  return (
    <View style={styles.tabIconWrap}>
      <Animated.View
        style={[
          styles.activePill,
          pillAnimStyle,
          {
            backgroundColor: isDark ? withAlpha(ICON_ACTIVE, 0.165) : withAlpha(ICON_ACTIVE, 0.078),
          },
        ]}
      />
      <Animated.View style={iconAnimStyle}>{children}</Animated.View>
      <Text
        numberOfLines={1}
        style={[
          styles.tabLabel,
          {
            fontFamily: focused ? 'Inter_700Bold' : 'Inter_500Medium',
            color: focused ? ICON_ACTIVE : colors.textMute,
          },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

export default function TabLayout() {
  const { colors: _colors, isDark } = useTheme();

  const tabBarBg = isDark ? COLORS.slate[900] : COLORS.cardLight;
  const iconInactive = isDark ? COLORS.slate[500] : COLORS.slate[400];
  const borderColor = isDark ? COLORS.slate[800] : COLORS.slate[100];

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: ICON_ACTIVE,
        tabBarInactiveTintColor: iconInactive,
        headerShown: false,
        tabBarShowLabel: false,
        tabBarStyle: {
          position: 'absolute',
          bottom: Platform.OS === 'ios' ? 24 : 16,
          left: 16,
          right: 16,
          height: 80,
          borderRadius: 28,
          paddingBottom: 0,
          borderWidth: 1,
          borderColor: borderColor,
          backgroundColor: tabBarBg,
          elevation: 10,
          shadowColor: COLORS.black,
          shadowOpacity: isDark ? 0.35 : 0.06,
          shadowRadius: 20,
          shadowOffset: { width: 0, height: 10 },
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          tabBarIcon: ({ color, focused }) => (
            <TabIcon focused={focused} label="Mwanzo">
              <Home color={color} size={24} strokeWidth={focused ? 2.5 : 2} />
            </TabIcon>
          ),
        }}
      />
      <Tabs.Screen
        name="fields"
        options={{
          tabBarIcon: ({ color, focused }) => (
            <TabIcon focused={focused} label="Mashamba">
              <Tractor color={color} size={24} strokeWidth={focused ? 2.5 : 2} />
            </TabIcon>
          ),
        }}
      />
      <Tabs.Screen
        name="action"
        options={{
          tabBarLabel: () => null,
          tabBarIcon: () => null,
          tabBarButton: ({ ..._props }: any) => (
            <TouchableOpacity
              activeOpacity={0.9}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
                router.push('/features');
              }}
              style={{
                position: 'relative',
                top: -26,
                width: 60,
                height: 60,
                justifyContent: 'center',
                alignItems: 'center',
              }}
              accessibilityRole="button"
              accessibilityLabel="Ongeza"
            >
              <LinearGradient
                colors={[COLORS.brandPrimaryBright, COLORS.brandPrimary]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 28,
                  alignItems: 'center',
                  justifyContent: 'center',
                  shadowColor: COLORS.brandPrimary,
                  shadowOpacity: 0.35,
                  shadowRadius: 14,
                  shadowOffset: { width: 0, height: 8 },
                  elevation: 8,
                  borderWidth: 3,
                  borderColor: tabBarBg,
                }}
              >
                <Plus color={COLORS.cardLight} size={26} strokeWidth={2.75} />
              </LinearGradient>
            </TouchableOpacity>
          ),
        }}
      />
      <Tabs.Screen
        name="ai"
        options={{
          tabBarIcon: ({ color, focused }) => (
            <TabIcon focused={focused} label="AgroNudge">
              <Bot color={color} size={24} strokeWidth={focused ? 2.5 : 2} />
            </TabIcon>
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          tabBarIcon: ({ color, focused }) => (
            <TabIcon focused={focused} label="Profaili">
              <User color={color} size={24} strokeWidth={focused ? 2.5 : 2} />
            </TabIcon>
          ),
        }}
      />
      <Tabs.Screen name="market" options={{ href: null }} />
      <Tabs.Screen name="video-hub" options={{ href: null }} />
      <Tabs.Screen name="ai-training-hub" options={{ href: null }} />
      <Tabs.Screen name="edit-profile" options={{ href: null }} />
      <Tabs.Screen name="features" options={{ href: null }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabIconWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 68,
    gap: 4,
    paddingTop: 10,
  },
  activePill: {
    position: 'absolute',
    top: 2,
    width: 52,
    height: 34,
    borderRadius: 17,
  },
  tabLabel: {
    fontSize: 11,
    letterSpacing: 0.1,
  },
});
