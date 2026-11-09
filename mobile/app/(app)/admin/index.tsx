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

function StatCard({ icon, label, value, color }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string; color: string }) {
  const { colors, typography, radius } = useTheme();
  return (
    <View style={[styles.statCard, { backgroundColor: colors.background.card, borderColor: colors.border.default, borderRadius: radius.lg, borderLeftColor: color, borderLeftWidth: 3 }]}>
      <Ionicons name={icon} size={22} color={color} />
      <View>
        <Text style={{ fontSize: 22, color: colors.text.primary, fontFamily: typography.fontFamily.bold }}>{value}</Text>
        <Text style={{ fontSize: 12, color: colors.text.muted, fontFamily: typography.fontFamily.regular }}>{label}</Text>
      </View>
    </View>
  );
}

function ActionButton({ icon, label, subtitle, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; subtitle: string; onPress: () => void }) {
  const { colors, typography, radius } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.actionBtn, { opacity: pressed ? 0.7 : 1, backgroundColor: colors.background.card, borderColor: colors.border.default, borderRadius: radius.xl }]}
    >
      <View style={[styles.actionIcon, { backgroundColor: colors.primary.subtle }]}>
        <Ionicons name={icon} size={22} color={colors.primary.default} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.text.primary, fontFamily: typography.fontFamily.medium, fontSize: 15 }}>{label}</Text>
        <Text style={{ color: colors.text.muted, fontFamily: typography.fontFamily.regular, fontSize: 12, marginTop: 2 }}>{subtitle}</Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.text.muted} />
    </Pressable>
  );
}

export default function AdminHome() {
  const { colors, spacing, typography, mode } = useTheme();
  const { user, logout } = useAuthStore();
  const toast = useToast();

  if (!user) return null;

  const comingSoon = () => toast.show({ message: 'Coming in Phase 5 🚀', type: 'info' });

  const bgGradient: [string, string, string] = mode === 'dark'
    ? [colors.palette.brand.darkBg, colors.palette.brand.darkCard, colors.palette.brand.darkBg]
    : [colors.background.secondary, colors.background.primary, colors.background.secondary];

  return (
    <View style={{ flex: 1 }}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <LinearGradient colors={bgGradient} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />
      {mode === 'dark' && <View style={[styles.glow, { backgroundColor: colors.palette.sky[700] }]} />}

      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        <ScrollView keyboardShouldPersistTaps="always" contentContainerStyle={[styles.scroll, { paddingHorizontal: spacing[5] }]} showsVerticalScrollIndicator={false}>
          <Animated.View entering={FadeInDown.duration(500)}>
            <HomeHeader displayName={user.displayName} role={user.role} subtitle="Admin Panel" onLogout={logout} />
          </Animated.View>

          <Animated.View entering={FadeInUp.duration(500).delay(100)} style={{ flexDirection: 'row', gap: spacing[3], marginBottom: spacing[5] }}>
            <StatCard icon="chatbubbles-outline" label="Open"    value="—" color={colors.status.success} />
            <StatCard icon="time-outline"        label="Pending" value="—" color={colors.status.warning} />
          </Animated.View>

          <Animated.View entering={FadeInUp.duration(500).delay(180)} style={{ gap: spacing[3] }}>
            <Text style={[styles.sectionLabel, { fontFamily: typography.fontFamily.semiBold, color: colors.text.muted }]}>
              MANAGE
            </Text>
            <ActionButton icon="chatbubble-ellipses-outline" label="Conversations"  subtitle="View and respond to customer chats" onPress={comingSoon} />
            <ActionButton icon="people-outline"              label="Customers"       subtitle="Browse customer accounts"           onPress={comingSoon} />
            <ActionButton icon="document-text-outline"       label="Internal Notes"  subtitle="Private team notes"                 onPress={comingSoon} />
          </Animated.View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll:      { flexGrow: 1, paddingTop: 24, paddingBottom: 16 },
  glow:        { position: 'absolute', width: 300, height: 300, borderRadius: 150, top: -80, right: -60, opacity: 0.08 },
  sectionLabel:{ fontSize: 11, letterSpacing: 1, marginBottom: 4 },
  statCard:    { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderWidth: 1 },
  actionBtn:   { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderWidth: 1 },
  actionIcon:  { width: 40, height: 40, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
});
