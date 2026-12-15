/**
 * FloatingTabBar — iOS Liquid Glass + WhatsApp-inspired Floating Bottom Navigation.
 *
 * Requirements:
 *  - iOS glossy translucent surface with subtle frosted glass and border specular highlight.
 *  - Floating rounded pill elevated above bottom safe area.
 *  - Proper light and dark mode support via centralized theme tokens.
 *  - Active tab highlighting with subtle accent pill behind icon.
 *  - Unread badge counters (supports number or string like '99+').
 *  - Safe-area support for both iOS and Android.
 *  - Perfectly typed using Expo Router's tab bar contract.
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Platform,
  Keyboard,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useTheme, colors as themeColors } from '../../theme/index';
import { getCasinoPalette } from '../../theme/casino';
import { useAuthStore } from '../../store/auth.store';
import { playCasinoChipSfx } from '../../utils/casinoSfx';

export type IoniconsName = keyof typeof Ionicons.glyphMap;

export interface TabBadges {
  [routeName: string]: number | string | undefined;
}

export interface FloatingTabBarProps {
  state: {
    routes: Array<{ key: string; name: string; params?: any }>;
    index: number;
    key?: string;
  };
  descriptors: Record<string, any>;
  navigation?: any;
  emitter?: any;
  navigateToTab?: (routeKey: string) => void;
  badges?: TabBadges;
}

// Fallback icon definitions by route name
const DEFAULT_ROUTE_ICONS: Record<string, { focused: IoniconsName; unfocused: IoniconsName; label: string }> = {
  // Customer tabs
  chat:         { focused: 'chatbubbles',            unfocused: 'chatbubbles-outline',            label: 'Chat' },
  home:         { focused: 'home',                   unfocused: 'home-outline',                   label: 'Home' },
  updates:      { focused: 'information-circle',     unfocused: 'information-circle-outline',     label: 'Information' },
  profile:      { focused: 'person',                 unfocused: 'person-outline',                 label: 'Profile' },
  // Admin tabs
  inbox:        { focused: 'chatbox-ellipses',       unfocused: 'chatbox-ellipses-outline',       label: 'Inbox' },
  customers:    { focused: 'people',                 unfocused: 'people-outline',                 label: 'Customers' },
  broadcast:    { focused: 'megaphone',              unfocused: 'megaphone-outline',              label: 'Broadcast' },
  'admin-chat': { focused: 'shield-half',            unfocused: 'shield-half-outline',            label: 'Team' },
  // Super Admin tabs
  overview:     { focused: 'stats-chart',            unfocused: 'stats-chart-outline',            label: 'Overview' },
  admins:       { focused: 'shield-checkmark',       unfocused: 'shield-checkmark-outline',       label: 'Admins' },
  more:         { focused: 'ellipsis-horizontal-circle', unfocused: 'ellipsis-horizontal-circle-outline', label: 'More' },
};

export function FloatingTabBar({
  state,
  descriptors,
  navigation,
  emitter,
  navigateToTab,
  badges = {},
}: FloatingTabBarProps) {
  const { colors, typography, radius, mode } = useTheme();
  const userRole = useAuthStore((s) => s.user?.role);
  const isCasinoCustomer = userRole === 'CUSTOMER';
  const casino = getCasinoPalette(mode === 'dark');
  const insets = useSafeAreaInsets();
  const [isKeyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  // When keyboard is visible, dismiss the floating navigation bar completely to prevent jitter or layout bleeding
  if (isKeyboardVisible) {
    return null;
  }

  // Floating clearance above the device bottom safe area (accounting for Android 3-button bar / gesture pill & iOS home indicator)
  const bottomOffset = Platform.OS === 'android'
    ? Math.max(insets.bottom, 8) + 6
    : Math.max(insets.bottom, 12) + 6;

  return (
    <View
      style={[
        styles.outerContainer,
        { bottom: bottomOffset },
      ]}
      pointerEvents="box-none"
    >
      <View
        style={[
          styles.glassPill,
          {
            backgroundColor: isCasinoCustomer ? casino.tabBarBg : colors.glass.background,
            borderColor: isCasinoCustomer ? casino.tabBarBorder : colors.glass.border,
            borderRadius: radius['3xl'] ?? 32,
          },
        ]}
      >
        {/* Specular highlight hairline at top edge */}
        <View
          style={[
            styles.specularLine,
            { backgroundColor: isCasinoCustomer ? casino.goldPrimary : colors.glass.highlight, opacity: isCasinoCustomer ? 0.35 : 1 },
          ]}
        />

        {state.routes.map((route, index) => {
          const descriptor = descriptors[route.key];
          if (!descriptor) return null;
          const { options } = descriptor;

          // Skip hidden screens (href: null or display: none)
          if (options?.href === null || options?.tabBarStyle?.display === 'none') {
            return null;
          }

          const isFocused = state.index === index;

          // Compute title/label
          const fallbackInfo = DEFAULT_ROUTE_ICONS[route.name];
          const rawLabel = typeof options?.tabBarLabel === 'string'
            ? options.tabBarLabel
            : (options?.title ?? fallbackInfo?.label ?? route.name);

          // Compute badge count (from badges prop or screen options)
          const badgeVal = badges[route.name] ?? (typeof options?.tabBarBadge !== 'function' ? options?.tabBarBadge : undefined);

          const onPress = () => {
            if (isCasinoCustomer && !isFocused) {
              playCasinoChipSfx();
            }
            if (navigation) {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });

              if (!isFocused && !event?.defaultPrevented) {
                navigation.navigate(route.name, route.params);
              }
            } else if (emitter) {
              const event = emitter.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });

              if (!isFocused && !event?.defaultPrevented) {
                navigateToTab?.(route.key);
              }
            }
          };

          const onLongPress = () => {
            if (navigation) {
              navigation.emit({
                type: 'tabLongPress',
                target: route.key,
              });
            } else if (emitter) {
              emitter.emit({
                type: 'tabLongPress',
                target: route.key,
              });
            }
          };

          const activeColor = isCasinoCustomer ? casino.tabBarActiveColor : colors.primary.default;
          const inactiveColor = isCasinoCustomer ? casino.textMuted : colors.text.muted;
          const activePillBg = isCasinoCustomer ? casino.tabBarActiveBg : colors.glass.activeTab;
          const fallbackIcon = isFocused ? fallbackInfo?.focused ?? 'radio-button-on' : fallbackInfo?.unfocused ?? 'radio-button-off';

          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              onLongPress={onLongPress}
              style={({ pressed }) => [
                styles.tabItem,
                pressed && { opacity: 0.75 },
              ]}
              accessibilityRole="button"
              accessibilityState={isFocused ? { selected: true } : {}}
              accessibilityLabel={options.tabBarAccessibilityLabel ?? String(rawLabel)}
            >
              {/* Active indicator pill behind icon */}
              <View
                style={[
                  styles.iconContainer,
                  isFocused && {
                    backgroundColor: activePillBg,
                  },
                ]}
              >
                {options.tabBarIcon ? (
                  options.tabBarIcon({
                    focused: isFocused,
                    color: isFocused ? activeColor : inactiveColor,
                    size: 21,
                  })
                ) : (
                  <Ionicons
                    name={fallbackIcon}
                    size={21}
                    color={isFocused ? activeColor : inactiveColor}
                  />
                )}

                {/* Unread badge indicator */}
                {badgeVal !== undefined && badgeVal !== 0 && (
                  <View
                    style={[
                      styles.badge,
                      { backgroundColor: colors.status.error },
                    ]}
                  >
                    <Text
                      style={[
                        styles.badgeText,
                        { fontFamily: typography.fontFamily.bold },
                      ]}
                      numberOfLines={1}
                    >
                      {typeof badgeVal === 'number' && badgeVal > 99 ? '99+' : String(badgeVal)}
                    </Text>
                  </View>
                )}
              </View>

              {/* Compact label */}
              <Text
                numberOfLines={1}
                style={[
                  styles.tabLabel,
                  {
                    color: isFocused ? activeColor : inactiveColor,
                    fontFamily: isFocused
                      ? typography.fontFamily.semiBold
                      : typography.fontFamily.medium,
                    fontSize: 10,
                  },
                ]}
              >
                {rawLabel}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outerContainer: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 1000,
    ...Platform.select({
      ios: {
        shadowColor: themeColors.black,
        shadowOpacity: 0.16,
        shadowOffset: { width: 0, height: 10 },
        shadowRadius: 20,
      },
      android: {
        elevation: 12,
      },
    }),
  },
  glassPill: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 7,
    paddingHorizontal: 6,
    borderWidth: 1,
    overflow: 'hidden',
  },
  specularLine: {
    position: 'absolute',
    top: 0,
    left: 20,
    right: 20,
    height: 1,
    borderRadius: 1,
    opacity: 0.9,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
    gap: 3,
  },
  iconContainer: {
    width: 44,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    color: themeColors.white,
    fontSize: 9,
    lineHeight: 11,
  },
  tabLabel: {
    textAlign: 'center',
    letterSpacing: 0.2,
  },
});
