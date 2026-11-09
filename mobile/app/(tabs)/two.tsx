/**
 * two.tsx — Prototype Settings / Account screen.
 * Logout button lives here temporarily; will move to a proper
 * settings sidebar once internal pages are designed.
 */

import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';

import { useTheme } from '../../src/theme/index';
import { useAuthStore } from '../../src/store/auth.store';

export default function SettingsScreen() {
  const { colors, typography, spacing, radius, shadows } = useTheme();
  const { user, logout } = useAuthStore();
  const [loading, setLoading] = useState(false);

  const handleLogout = () => {
    Alert.alert(
      'Sign Out',
      'Are you sure you want to sign out?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: async () => {
            setLoading(true);
            await logout();
            // auth store sets status → 'unauthenticated' → layout redirects
          },
        },
      ],
    );
  };

  return (
    <View style={{ flex: 1 }}>
      <StatusBar style="light" />
      <LinearGradient
        colors={[colors.palette.brand.darkBg, colors.palette.brand.darkCard, colors.palette.brand.darkBg]}
        locations={[0, 0.5, 1]}
        style={StyleSheet.absoluteFill}
      />

      <SafeAreaView style={{ flex: 1 }}>
        <View style={[styles.container, { paddingHorizontal: spacing[5] }]}>

          {/* Header */}
          <Text style={[styles.title, { fontFamily: typography.fontFamily.bold, color: colors.palette.white, marginBottom: spacing[1] }]}>
            Settings
          </Text>
          <Text style={[styles.subtitle, { fontFamily: typography.fontFamily.regular, color: 'rgba(255,255,255,0.4)', marginBottom: spacing[8] }]}>
            Prototype — logout lives here for now
          </Text>

          {/* User info card */}
          {user && (
            <View style={[styles.userCard, { backgroundColor: 'rgba(255,255,255,0.05)', borderColor: 'rgba(255,255,255,0.1)', borderRadius: radius.xl, marginBottom: spacing[6] }]}>
              <View style={[styles.avatar, { backgroundColor: `${colors.primary.default}30`, borderRadius: radius.full }]}>
                <Text style={{ color: colors.primary.default, fontFamily: typography.fontFamily.bold, fontSize: 20 }}>
                  {user.displayName?.charAt(0).toUpperCase() ?? '?'}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.palette.white, fontFamily: typography.fontFamily.semiBold, fontSize: 16 }}>
                  {user.displayName}
                </Text>
                <Text style={{ color: 'rgba(255,255,255,0.4)', fontFamily: typography.fontFamily.regular, fontSize: 13, marginTop: 2 }}>
                  {user.username}  ·  {user.role.replace('_', ' ')}
                </Text>
              </View>
            </View>
          )}

          {/* Logout button */}
          <Pressable
            onPress={handleLogout}
            disabled={loading}
            style={({ pressed }) => [
              styles.logoutBtn,
              {
                opacity: pressed || loading ? 0.7 : 1,
                backgroundColor: 'rgba(239,68,68,0.12)',
                borderColor: 'rgba(239,68,68,0.35)',
                borderRadius: radius.xl,
                ...shadows.sm,
              },
            ]}
          >
            <Ionicons name="log-out-outline" size={22} color={colors.palette.red[400]} />
            <Text style={{ color: colors.palette.red[400], fontFamily: typography.fontFamily.semiBold, fontSize: 16 }}>
              {loading ? 'Signing out…' : 'Sign Out'}
            </Text>
          </Pressable>

          {/* Placeholder note */}
          <Text style={[styles.note, { color: 'rgba(255,255,255,0.2)', fontFamily: typography.fontFamily.regular, marginTop: spacing[6] }]}>
            More settings will appear here once internal pages are designed.
          </Text>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container:  { flex: 1, paddingTop: 24 },
  title:      { fontSize: 28 },
  subtitle:   { fontSize: 13 },
  userCard:   { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderWidth: 1 },
  avatar:     { width: 48, height: 48, justifyContent: 'center', alignItems: 'center' },
  logoutBtn:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 16, borderWidth: 1 },
  note:       { textAlign: 'center', fontSize: 12 },
});
