/**
 * HomeHeader — shared header component for all role home screens.
 * Fully theme-aware: adapts text/button colours for dark and light modes.
 */

import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme, colors as themeColors } from '../theme/index';
import type { UserRole } from '../types/index';
import { ROLE_LABELS, ROLE_BADGE_META } from '../constants/roles';
import { confirmTwoStepLogout } from '../utils/logout';

interface HomeHeaderProps {
  displayName: string;
  role:        UserRole;
  subtitle?:   string;
  onLogout:    () => void;
}

export function HomeHeader({ displayName, role, subtitle, onLogout }: HomeHeaderProps) {
  const { colors, typography, radius } = useTheme();
  const badgeMeta = ROLE_BADGE_META[role];

  return (
    <View style={styles.wrap}>
      {/* Top row: greeting + logout */}
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.greeting, { fontFamily: typography.fontFamily.regular, color: colors.text.secondary }]}>
            Welcome back
          </Text>
          <Text style={[styles.name, { fontFamily: typography.fontFamily.bold, color: colors.text.primary }]} numberOfLines={1}>
            {displayName}
          </Text>
          {subtitle && (
            <Text style={[styles.subtitle, { fontFamily: typography.fontFamily.regular, color: colors.text.muted }]}>
              {subtitle}
            </Text>
          )}
        </View>

        {/* Logout button */}
        <Pressable
          onPress={() => onLogout && confirmTwoStepLogout(onLogout)}
          style={({ pressed }) => [
            styles.logoutBtn,
            {
              opacity: pressed ? 0.7 : 1,
              borderColor:     colors.border.default,
              backgroundColor: colors.background.secondary,
            },
          ]}
          accessibilityLabel="Logout"
          accessibilityRole="button"
        >
          <Ionicons name="log-out-outline" size={18} color={colors.text.secondary} />
        </Pressable>
      </View>

      {/* Role badge — always coloured, white text */}
      <LinearGradient
        colors={[badgeMeta.primaryColor, badgeMeta.primaryColor]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={[styles.badge, { borderRadius: radius.full }]}
      >
        <Text style={[styles.badgeText, { fontFamily: typography.fontFamily.semiBold }]}>
          {ROLE_LABELS[role]}
        </Text>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap:      { paddingBottom: 20 },
  row:       { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  greeting:  { fontSize: 13, marginBottom: 2 },
  name:      { fontSize: 24, lineHeight: 30 },
  subtitle:  { fontSize: 12, marginTop: 3 },
  logoutBtn: { width: 40, height: 40, borderRadius: 12, borderWidth: 1, justifyContent: 'center', alignItems: 'center' },
  badge:     { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 5, marginTop: 12 },
  badgeText: { fontSize: 11, color: themeColors.white, letterSpacing: 0.8, textTransform: 'uppercase' },
});
