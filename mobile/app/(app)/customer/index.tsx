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

function InfoCard({ icon, label, value }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string }) {
  const { colors, typography, radius } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.background.card, borderColor: colors.border.default, borderRadius: radius.lg }]}>
      <Ionicons name={icon} size={20} color={colors.primary.default} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 11, color: colors.text.muted, fontFamily: typography.fontFamily.regular, marginBottom: 2 }}>{label}</Text>
        <Text style={{ fontSize: 14, color: colors.text.primary, fontFamily: typography.fontFamily.semiBold }}>{value}</Text>
      </View>
    </View>
  );
}

function ActionButton({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  const { colors, typography, radius } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.actionBtn, { opacity: pressed ? 0.7 : 1, backgroundColor: colors.background.card, borderColor: colors.border.default, borderRadius: radius.xl }]}
    >
      <View style={[styles.actionIcon, { backgroundColor: colors.primary.subtle }]}>
        <Ionicons name={icon} size={22} color={colors.primary.default} />
      </View>
      <Text style={{ color: colors.text.primary, fontFamily: typography.fontFamily.medium, fontSize: 15, flex: 1 }}>{label}</Text>
      <Ionicons name="chevron-forward" size={16} color={colors.text.muted} />
    </Pressable>
  );
}

export default function CustomerHome() {
  const { colors, spacing, typography, mode } = useTheme();
  const { user, logout } = useAuthStore();
  const toast = useToast();

  const handleLogout = async () => { await logout(); };
  const comingSoon   = () => toast.show({ message: 'Coming in Phase 5 🚀', type: 'info' });

  if (!user) return null;

  const bgGradient: [string, string, string] = mode === 'dark'
    ? [colors.palette.brand.darkBg, colors.palette.brand.darkCard, colors.palette.brand.darkBg]
    : [colors.background.secondary, colors.background.primary, colors.background.secondary];

  return (
    <View style={{ flex: 1 }}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <LinearGradient colors={bgGradient} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />
      {mode === 'dark' && <View style={[styles.glow, { backgroundColor: colors.primary.default }]} />}

      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        <ScrollView keyboardShouldPersistTaps="always" contentContainerStyle={[styles.scroll, { paddingHorizontal: spacing[5] }]} showsVerticalScrollIndicator={false}>
          <Animated.View entering={FadeInDown.duration(500)}>
            <HomeHeader displayName={user.displayName} role={user.role} subtitle={`ID: ${user.customerId}`} onLogout={handleLogout} />
          </Animated.View>

          <Animated.View entering={FadeInUp.duration(500).delay(100)} style={{ gap: spacing[3] }}>
            <Text style={[styles.sectionLabel, { fontFamily: typography.fontFamily.semiBold, color: colors.text.muted }]}>YOUR ACCOUNT</Text>
            <InfoCard icon="person-circle-outline"    label="Display Name"    value={user.displayName} />
            <InfoCard icon="shield-checkmark-outline" label="Account Status"  value={user.accountStatus} />
          </Animated.View>

          <Animated.View entering={FadeInUp.duration(500).delay(200)} style={{ gap: spacing[3], marginTop: spacing[6] }}>
            <Text style={[styles.sectionLabel, { fontFamily: typography.fontFamily.semiBold, color: colors.text.muted }]}>SUPPORT</Text>
            <ActionButton icon="chatbubble-ellipses-outline" label="Your Support Chat" onPress={comingSoon} />
            <ActionButton icon="notifications-outline"       label="Notifications"     onPress={comingSoon} />
          </Animated.View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll:      { flexGrow: 1, paddingTop: 24, paddingBottom: 16 },
  glow:        { position: 'absolute', width: 300, height: 300, borderRadius: 150, top: -80, right: -60, opacity: 0.1 },
  sectionLabel:{ fontSize: 11, letterSpacing: 1 },
  card:        { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderWidth: 1 },
  actionBtn:   { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderWidth: 1 },
  actionIcon:  { width: 40, height: 40, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
});
