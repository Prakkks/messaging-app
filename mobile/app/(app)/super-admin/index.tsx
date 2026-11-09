import React from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';

import { useTheme } from '../../../src/theme/index';
import { useAuthStore } from '../../../src/store/auth.store';
import { HomeHeader } from '../../../src/components/HomeHeader';
import { useToast } from '../../../src/components/common/Toast';

function ManagementCard({ icon, label, subtitle, onPress, gradient }: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string; subtitle: string;
  onPress: () => void;
  gradient: [string, string];
}) {
  const { typography, radius, colors } = useTheme();
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1, flex: 1 })}>
      <LinearGradient colors={gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.mgmtCard, { borderRadius: radius.xl }]}>
        <Ionicons name={icon} size={26} color={colors.palette.white} style={{ marginBottom: 10 }} />
        <Text style={{ color: colors.palette.white, fontFamily: typography.fontFamily.bold, fontSize: 15, marginBottom: 4 }}>{label}</Text>
        <Text style={{ color: 'rgba(255,255,255,0.65)', fontFamily: typography.fontFamily.regular, fontSize: 12, lineHeight: 17 }}>{subtitle}</Text>
      </LinearGradient>
    </Pressable>
  );
}

function QuickAction({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  const { colors, typography, radius } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.quickAction, { opacity: pressed ? 0.7 : 1, backgroundColor: colors.background.card, borderColor: colors.border.default, borderRadius: radius.xl }]}
    >
      <Ionicons name={icon} size={20} color={colors.primary.default} />
      <Text style={{ color: colors.text.primary, fontFamily: typography.fontFamily.medium, fontSize: 14, flex: 1 }}>{label}</Text>
      <Ionicons name="chevron-forward" size={15} color={colors.text.muted} />
    </Pressable>
  );
}

export default function SuperAdminHome() {
  const { colors, spacing, typography, mode } = useTheme();
  const { user, logout } = useAuthStore();
  const toast = useToast();

  if (!user) return null;

  const comingSoon = () => toast.show({ message: 'Coming in Phase 5 🚀', type: 'info' });

  const bgGradient: [string, string, string] = mode === 'dark'
    ? [colors.palette.brand.darkBg, colors.palette.brand.superAdminDark, colors.palette.brand.darkBg]
    : [colors.background.secondary, colors.background.primary, colors.background.secondary];

  return (
    <View style={{ flex: 1 }}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <LinearGradient colors={bgGradient} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />
      {mode === 'dark' && <View style={[styles.glow, { backgroundColor: colors.role.superAdmin }]} />}

      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        <ScrollView keyboardShouldPersistTaps="always" contentContainerStyle={[styles.scroll, { paddingHorizontal: spacing[5] }]} showsVerticalScrollIndicator={false}>
          <Animated.View entering={FadeInDown.duration(500)}>
            <HomeHeader displayName={user.displayName} role={user.role} subtitle="Platform Overview" onLogout={logout} />
          </Animated.View>

          <Animated.View entering={FadeInUp.duration(500).delay(100)}>
            <Text style={[styles.sectionLabel, { fontFamily: typography.fontFamily.semiBold, color: colors.text.muted, marginBottom: spacing[3] }]}>
              MANAGEMENT
            </Text>
            <View style={{ flexDirection: 'row', gap: spacing[3], marginBottom: spacing[3] }}>
              <ManagementCard icon="shield-half-outline" label="Admins"    subtitle="Manage admin accounts" gradient={[colors.palette.purple[800], colors.palette.purple[600]]} onPress={comingSoon} />
              <ManagementCard icon="people-outline"      label="Customers" subtitle="Browse all customers"  gradient={[colors.palette.teal[600], colors.palette.teal[500]]} onPress={comingSoon} />
            </View>
            <ManagementCard
              icon="settings-outline"
              label="Company Settings"
              subtitle="Business hours, auto-replies, support display name"
              gradient={[colors.palette.brand.adminDark, colors.palette.blue[700]]}
              onPress={comingSoon}
            />
          </Animated.View>

          <Animated.View entering={FadeInUp.duration(500).delay(200)} style={{ marginTop: spacing[6], gap: spacing[3] }}>
            <Text style={[styles.sectionLabel, { fontFamily: typography.fontFamily.semiBold, color: colors.text.muted }]}>QUICK ACTIONS</Text>
            <QuickAction icon="person-add-outline" label="Create Admin Account"   onPress={comingSoon} />
            <QuickAction icon="megaphone-outline"  label="Send Broadcast Message" onPress={comingSoon} />
            <QuickAction icon="bar-chart-outline"  label="Audit Logs"             onPress={comingSoon} />
          </Animated.View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll:      { flexGrow: 1, paddingTop: 24, paddingBottom: 16 },
  glow:        { position: 'absolute', width: 350, height: 350, borderRadius: 175, top: -100, right: -80, opacity: 0.1 },
  sectionLabel:{ fontSize: 11, letterSpacing: 1 },
  mgmtCard:    { padding: 20, minHeight: 130 },
  quickAction: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderWidth: 1 },
});
