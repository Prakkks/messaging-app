/**
 * UnifiedProfileView.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * Clean, modern profile design shared across Customer, Admin, and Super Admin,
 * connected directly to the live Backend API.
 *
 * Requirements:
 *  - Real profile data via useUserProfile hook.
 *  - Displays Name, @username, Customer ID (if customer), Role badge, and Status.
 *  - Edit Profile modal (updates displayName and email).
 *  - Change Password modal (verifies old password before updating).
 *  - Preferences controls (Dark Mode switch, Notifications).
 *  - Logout action.
 *  - Preserves Liquid Glass styling, colors, and layout.
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Switch,
  ActivityIndicator,
  Image,
  Modal,
  Platform,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useTheme, useThemeControls, colors as themeColors } from '../../theme/index';
import { getCasinoPalette } from '../../theme/casino';
import { useAuthStore } from '../../store/auth.store';
import { useToast } from '../common/Toast';
import { ImagePreviewModal } from '../common/index';
import { SwipeableTabView } from '../navigation/SwipeableTabView';
import { ROLE_BADGE_META } from '../../constants/roles';
import { getInitials, resolveAvatarUrl } from '../../utils/formatters';
import { confirmTwoStepLogout } from '../../utils/logout';
import { useUserProfile } from '../../hooks/useUserProfile';
import { EditProfileModal } from './EditProfileModal';
import { ChangePasswordModal } from './ChangePasswordModal';

interface UnifiedProfileViewProps {
  tabs: string[];
  activeTab: string;
  basePath: string;
}

export function UnifiedProfileView({ tabs, activeTab, basePath }: UnifiedProfileViewProps) {
  const { colors, typography, radius, mode, spacing } = useTheme();
  const { toggleTheme } = useThemeControls();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const router = useRouter();

  const { logout } = useAuthStore();
  const { profile, loading, avatarLoading, updateProfile, uploadAvatar, deleteAvatar, changePassword } = useUserProfile();

  // Modals state
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [changePasswordVisible, setChangePasswordVisible] = useState(false);
  const [avatarOptionsVisible, setAvatarOptionsVisible] = useState(false);
  const [photoViewerVisible, setPhotoViewerVisible] = useState(false);
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    setImageError(false);
  }, [profile?.avatarKey]);

  // Local preferences
  const [pushEnabled, setPushEnabled] = useState(true);
  const [sessionNotifications, setSessionNotifications] = useState(true);

  // Floating tab bar clearance
  const bottomBarPadding = Math.max(insets.bottom, 12) + 84;

  const roleMeta = ROLE_BADGE_META[profile?.role ?? 'CUSTOMER'];
  const isCasinoCustomer = profile?.role === 'CUSTOMER' || basePath.includes('customer');
  const casino = getCasinoPalette(mode === 'dark');

  const pickImageFromLibrary = async () => {
    try {
      const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permissionResult.granted) {
        toast.show({
          message: 'Permission to access gallery was denied.',
          type: 'error',
        });
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.92,
        base64: true,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        const dataUri = asset.base64
          ? `data:image/jpeg;base64,${asset.base64}`
          : asset.uri;
        await uploadAvatar(dataUri);
        toast.show({
          message: 'Profile photo updated successfully!',
          type: 'success',
        });
        setAvatarOptionsVisible(false);
      }
    } catch (err: any) {
      toast.show({
        message: err.message || 'Failed to update profile photo',
        type: 'error',
      });
    }
  };

  const takePhotoWithCamera = async () => {
    try {
      const permissionResult = await ImagePicker.requestCameraPermissionsAsync();
      if (!permissionResult.granted) {
        toast.show({
          message: 'Permission to access camera was denied.',
          type: 'error',
        });
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.92,
        base64: true,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        const dataUri = asset.base64
          ? `data:image/jpeg;base64,${asset.base64}`
          : asset.uri;
        await uploadAvatar(dataUri);
        toast.show({
          message: 'Profile photo updated successfully!',
          type: 'success',
        });
        setAvatarOptionsVisible(false);
      }
    } catch (err: any) {
      toast.show({
        message: err.message || 'Failed to capture photo',
        type: 'error',
      });
    }
  };

  const handleRemovePhoto = async () => {
    try {
      await deleteAvatar();
      toast.show({
        message: 'Profile photo removed',
        type: 'info',
      });
      setAvatarOptionsVisible(false);
    } catch (err: any) {
      toast.show({
        message: err.message || 'Failed to remove photo',
        type: 'error',
      });
    }
  };

  return (
    <SwipeableTabView
      tabs={tabs}
      activeTab={activeTab}
      basePath={basePath}
      style={[
        styles.container,
        { backgroundColor: isCasinoCustomer ? casino.bgGradient[0] : colors.background.primary },
      ]}
    >
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      {isCasinoCustomer && (
        <LinearGradient colors={casino.bgGradient} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />
      )}

      <SafeAreaView edges={['top']} style={{ flex: 1 }}>
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: bottomBarPadding },
          ]}
          keyboardShouldPersistTaps="always"
          showsVerticalScrollIndicator={false}
        >
          {/* Unified Profile Card */}
          <View
            style={[
              styles.profileCard,
              {
                backgroundColor: isCasinoCustomer ? casino.cardBg : colors.glass.background,
                borderColor: isCasinoCustomer ? casino.cardGoldBorder : colors.glass.border,
                borderRadius: radius['2xl'],
                overflow: 'hidden',
              },
            ]}
          >
            {isCasinoCustomer && (
              <LinearGradient
                colors={casino.goldGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2.5 }}
              />
            )}
            {/* Avatar with Camera Edit Badge */}
            <View style={styles.avatarContainer}>
              <Pressable
                onPress={() => {
                  if (profile?.avatarKey) {
                    setPhotoViewerVisible(true);
                  } else {
                    setAvatarOptionsVisible(true);
                  }
                }}
                style={[
                  styles.avatar,
                  {
                    backgroundColor: isCasinoCustomer ? casino.goldPrimary : roleMeta.primaryColor,
                    borderWidth: isCasinoCustomer ? 2 : 0,
                    borderColor: isCasinoCustomer ? casino.goldLight : 'transparent',
                  },
                ]}
                accessibilityLabel="Profile photo"
              >
                {profile?.avatarKey && !imageError && resolveAvatarUrl(profile.avatarKey) ? (
                  <Image
                    source={{ uri: resolveAvatarUrl(profile.avatarKey)! }}
                    style={styles.avatarImage}
                    resizeMode="cover"
                    onError={() => setImageError(true)}
                  />
                ) : (
                  <Text
                    style={[
                      styles.avatarInitials,
                      {
                        fontFamily: typography.fontFamily.bold,
                        color: isCasinoCustomer ? casino.goldTextOnPrimary : undefined,
                      },
                    ]}
                  >
                    {getInitials(profile?.displayName || profile?.username)}
                  </Text>
                )}

                {avatarLoading && (
                  <View style={styles.avatarLoadingOverlay}>
                    <ActivityIndicator size="small" color={colors.text.inverse} />
                  </View>
                )}
              </Pressable>

              <Pressable
                onPress={() => setAvatarOptionsVisible(true)}
                style={[
                  styles.cameraBadge,
                  {
                    backgroundColor: isCasinoCustomer ? casino.goldPrimary : colors.primary.default,
                    borderColor: isCasinoCustomer ? casino.cardBg : colors.background.primary,
                  },
                ]}
                accessibilityLabel="Change profile photo"
              >
                <Ionicons
                  name="camera"
                  size={13}
                  color={isCasinoCustomer ? casino.goldTextOnPrimary : colors.text.inverse}
                />
              </Pressable>
            </View>

            {/* Display Name & Username (Human Focus) */}
            <Text
              style={[
                styles.displayName,
                {
                  color: isCasinoCustomer ? casino.textPrimary : colors.text.primary,
                  fontFamily: typography.fontFamily.bold,
                },
              ]}
            >
              {profile?.displayName ?? 'User'}
            </Text>

            <View style={styles.handleRow}>
              <Text
                style={[
                  styles.usernameText,
                  {
                    color: isCasinoCustomer ? casino.textMuted : colors.text.muted,
                    fontFamily: typography.fontFamily.medium,
                  },
                ]}
              >
                @{profile?.username ?? 'username'}
              </Text>
              <Pressable
                onPress={async () => {
                  if (!profile?.username) return;
                  await Clipboard.setStringAsync(profile.username);
                  toast.show({
                    message: `Copied @${profile.username} to clipboard`,
                    type: 'success',
                  });
                }}
                hitSlop={8}
                style={[
                  styles.copyIconBtn,
                  {
                    backgroundColor: isCasinoCustomer
                      ? casino.goldSoftBg
                      : mode === 'dark'
                      ? 'rgba(255,255,255,0.08)'
                      : 'rgba(0,0,0,0.06)',
                  },
                ]}
                accessibilityLabel="Copy username"
              >
                <Ionicons name="copy-outline" size={13} color={isCasinoCustomer ? casino.goldPrimary : colors.text.muted} />
              </Pressable>
            </View>

            {/* Clean Role Pill */}
            <View style={styles.badgesRow}>
              <View
                style={[
                  styles.roleBadge,
                  {
                    backgroundColor: isCasinoCustomer ? casino.goldSoftBg : roleMeta.bgSubtle,
                    borderWidth: isCasinoCustomer ? 1 : 0,
                    borderColor: isCasinoCustomer ? casino.cardGoldBorder : 'transparent',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.roleBadgeText,
                    {
                      color: isCasinoCustomer ? casino.goldPrimary : roleMeta.primaryColor,
                      fontFamily: typography.fontFamily.bold,
                    },
                  ]}
                >
                  {isCasinoCustomer ? '✦ VIP MEMBER' : roleMeta.label.toUpperCase()}
                </Text>
              </View>
            </View>
          </View>

          {/* Account & Security Section */}
          <View style={{ marginTop: spacing[5] }}>
            <Text
              style={[
                styles.sectionHeader,
                {
                  color: isCasinoCustomer ? casino.goldPrimary : colors.text.muted,
                  fontFamily: isCasinoCustomer ? typography.fontFamily.bold : typography.fontFamily.semiBold,
                },
              ]}
            >
              ACCOUNT & SECURITY
            </Text>

            <View
              style={[
                styles.groupCard,
                {
                  backgroundColor: isCasinoCustomer ? casino.cardBg : colors.background.card,
                  borderColor: isCasinoCustomer ? casino.cardBorder : colors.border.default,
                  borderRadius: radius.xl,
                },
              ]}
            >
              {/* Edit Profile */}
              <Pressable
                onPress={() => setEditModalVisible(true)}
                style={({ pressed }) => [styles.rowItem, pressed && { opacity: 0.7 }]}
              >
                <Ionicons name="person-outline" size={20} color={isCasinoCustomer ? casino.goldPrimary : colors.primary.default} />
                <Text style={[styles.rowLabel, { color: isCasinoCustomer ? casino.textPrimary : colors.text.primary, fontFamily: typography.fontFamily.medium }]}>
                  Edit Profile Information
                </Text>
                <Ionicons name="chevron-forward" size={16} color={isCasinoCustomer ? casino.goldPrimary : colors.text.muted} />
              </Pressable>

              <View style={[styles.rowDivider, { backgroundColor: isCasinoCustomer ? casino.cardBorder : colors.border.default }]} />

              {/* Change Password */}
              <Pressable
                onPress={() => setChangePasswordVisible(true)}
                style={({ pressed }) => [styles.rowItem, pressed && { opacity: 0.7 }]}
              >
                <Ionicons name="key-outline" size={20} color={isCasinoCustomer ? casino.goldPrimary : colors.primary.default} />
                <Text style={[styles.rowLabel, { color: isCasinoCustomer ? casino.textPrimary : colors.text.primary, fontFamily: typography.fontFamily.medium }]}>
                  Change Password
                </Text>
                <Ionicons name="chevron-forward" size={16} color={isCasinoCustomer ? casino.goldPrimary : colors.text.muted} />
              </Pressable>
            </View>
          </View>

          {/* Provider / Platform Settings (Super Admin Only) */}
          {profile?.role === 'SUPER_ADMIN' && (
            <View style={{ marginTop: spacing[5] }}>
              <Text
                style={[
                  styles.sectionHeader,
                  {
                    color: colors.text.muted,
                    fontFamily: typography.fontFamily.semiBold,
                  },
                ]}
              >
                PROVIDER & PLATFORM
              </Text>

              <View
                style={[
                  styles.groupCard,
                  {
                    backgroundColor: colors.background.card,
                    borderColor: colors.border.default,
                    borderRadius: radius.xl,
                  },
                ]}
              >
                <Pressable
                  onPress={() => router.push('/(super-admin)/company-settings' as any)}
                  style={({ pressed }) => [styles.rowItem, pressed && { opacity: 0.7 }]}
                >
                  <Ionicons name="business-outline" size={20} color={colors.primary.default} />
                  
                    <Text style={[styles.rowLabel, { color: colors.text.primary, fontFamily: typography.fontFamily.medium }]}>
                      Provider Info & Announcements
                    </Text>
                    {/* <Text style={{ fontSize: 11, color: colors.text.muted, marginTop: 1, fontFamily: typography.fontFamily.regular }}>
                      Company profile, operating hours, notices & customer offers
                    </Text> */}
                 
                  <Ionicons name="chevron-forward" size={16} color={colors.text.muted} />
                </Pressable>
              </View>
            </View>
          )}

          {/* Preferences & Display */}
          <View style={{ marginTop: spacing[5] }}>
            <Text
              style={[
                styles.sectionHeader,
                {
                  color: isCasinoCustomer ? casino.goldPrimary : colors.text.muted,
                  fontFamily: isCasinoCustomer ? typography.fontFamily.bold : typography.fontFamily.semiBold,
                },
              ]}
            >
              PREFERENCES & DISPLAY
            </Text>

            <View
              style={[
                styles.groupCard,
                {
                  backgroundColor: isCasinoCustomer ? casino.cardBg : colors.background.card,
                  borderColor: isCasinoCustomer ? casino.cardBorder : colors.border.default,
                  borderRadius: radius.xl,
                },
              ]}
            >
              {/* Dark / Light Mode Switch */}
              <View style={styles.rowItem}>
                <Ionicons
                  name={mode === 'dark' ? 'moon' : 'sunny'}
                  size={20}
                  color={isCasinoCustomer ? casino.goldPrimary : colors.primary.default}
                />
                <Text style={[styles.rowLabel, { color: isCasinoCustomer ? casino.textPrimary : colors.text.primary, fontFamily: typography.fontFamily.medium }]}>
                  Dark Mode ({mode === 'dark' ? 'On' : 'Off'})
                </Text>
                <Switch
                  value={mode === 'dark'}
                  onValueChange={toggleTheme}
                  trackColor={{
                    false: isCasinoCustomer ? casino.cardBorder : colors.border.default,
                    true: isCasinoCustomer ? casino.goldPrimary : colors.primary.default,
                  }}
                />
              </View>

              <View style={[styles.rowDivider, { backgroundColor: isCasinoCustomer ? casino.cardBorder : colors.border.default }]} />

              {/* Push Notifications */}
              <View style={styles.rowItem}>
                <Ionicons name="notifications-outline" size={20} color={isCasinoCustomer ? casino.goldPrimary : colors.primary.default} />
                <Text style={[styles.rowLabel, { color: isCasinoCustomer ? casino.textPrimary : colors.text.primary, fontFamily: typography.fontFamily.medium }]}>
                  Push Notifications
                </Text>
                <Switch
                  value={pushEnabled}
                  onValueChange={setPushEnabled}
                  trackColor={{
                    false: isCasinoCustomer ? casino.cardBorder : colors.border.default,
                    true: isCasinoCustomer ? casino.goldPrimary : colors.primary.default,
                  }}
                />
              </View>

              <View style={[styles.rowDivider, { backgroundColor: isCasinoCustomer ? casino.cardBorder : colors.border.default }]} />

              {/* Login Alerts */}
              {/* <View style={styles.rowItem}>
                <Ionicons name="alert-circle-outline" size={20} color={colors.primary.default} />
                <Text style={[styles.rowLabel, { color: colors.text.primary, fontFamily: typography.fontFamily.medium }]}>
                  Login & Security Alerts
                </Text>
                <Switch
                  value={sessionNotifications}
                  onValueChange={setSessionNotifications}
                  trackColor={{ false: colors.border.default, true: colors.primary.default }}
                />
              </View> */}
            </View>
          </View>

          {/* Logout */}
          <View style={{ marginTop: spacing[6] }}>
            <Pressable
              onPress={() => confirmTwoStepLogout(logout)}
              style={({ pressed }) => [
                styles.logoutBtn,
                {
                  backgroundColor: 'rgba(239, 68, 68, 0.08)',
                  borderColor: 'rgba(239, 68, 68, 0.25)',
                  borderRadius: radius.xl,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <Ionicons name="log-out-outline" size={18} color={colors.status.error} style={{ marginRight: 8 }} />
              <Text
                style={[
                  styles.logoutText,
                  {
                    color: colors.status.error,
                    fontFamily: typography.fontFamily.semiBold,
                  },
                ]}
              >
                Log Out
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </SafeAreaView>

      {/* Edit Profile Modal */}
      <EditProfileModal
        visible={editModalVisible}
        profile={profile}
        onClose={() => setEditModalVisible(false)}
        onSubmit={updateProfile}
        onSuccess={(updated) => {
          toast.show({
            message: `Profile updated successfully!`,
            type: 'success',
          });
        }}
      />

      {/* Change Password Modal */}
      <ChangePasswordModal
        visible={changePasswordVisible}
        onClose={() => setChangePasswordVisible(false)}
        onSubmit={changePassword}
        onSuccess={() => {
          toast.show({
            message: 'Password changed successfully!',
            type: 'success',
          });
        }}
      />

      {/* Avatar Options Action Modal */}
      <Modal
        visible={avatarOptionsVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setAvatarOptionsVisible(false)}
        statusBarTranslucent
      >
        <Pressable
          style={styles.actionModalBackdrop}
          onPress={() => setAvatarOptionsVisible(false)}
        >
          <View
            style={[
              styles.actionModalSheet,
              {
                backgroundColor: colors.background.card,
                borderColor: colors.border.default,
                paddingBottom: Math.max(insets.bottom, Platform.OS === 'android' ? 32 : 16) + 14,
              },
            ]}
            onStartShouldSetResponder={() => true}
          >
            <View style={[styles.actionSheetHandle, { backgroundColor: colors.border.default }]} />

            <Text
              style={[
                styles.actionSheetTitle,
                {
                  color: colors.text.primary,
                  fontFamily: typography.fontFamily.bold,
                },
              ]}
            >
              Profile Photo
            </Text>
            <Text
              style={[
                styles.actionSheetSubtitle,
                {
                  color: colors.text.muted,
                  fontFamily: typography.fontFamily.regular,
                },
              ]}
            >
              Choose how you want to update your profile photo
            </Text>

            <View style={styles.actionOptionsList}>
              {/* View Full Photo (if avatar exists) */}
              {Boolean(profile?.avatarKey) && (
                <Pressable
                  onPress={() => {
                    setAvatarOptionsVisible(false);
                    setTimeout(() => {
                      setPhotoViewerVisible(true);
                    }, 120);
                  }}
                  style={({ pressed }) => [
                    styles.actionOptionItem,
                    {
                      backgroundColor: mode === 'dark' ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.03)',
                      borderRadius: radius.xl,
                    },
                    pressed && { opacity: 0.7 },
                  ]}
                >
                  <View
                    style={[
                      styles.actionOptionIcon,
                      { backgroundColor: colors.primary.subtle },
                    ]}
                  >
                    <Ionicons name="eye-outline" size={20} color={colors.primary.default} />
                  </View>
                  <Text
                    style={[
                      styles.actionOptionText,
                      {
                        color: colors.text.primary,
                        fontFamily: typography.fontFamily.semiBold,
                      },
                    ]}
                  >
                    View Profile Photo
                  </Text>
                  <Ionicons name="chevron-forward" size={18} color={colors.text.muted} />
                </Pressable>
              )}

              {/* Take Photo */}
              <Pressable
                onPress={takePhotoWithCamera}
                style={({ pressed }) => [
                  styles.actionOptionItem,
                  {
                    backgroundColor: mode === 'dark' ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.03)',
                    borderRadius: radius.xl,
                  },
                  pressed && { opacity: 0.7 },
                ]}
              >
                <View
                  style={[
                    styles.actionOptionIcon,
                    { backgroundColor: colors.primary.subtle },
                  ]}
                >
                  <Ionicons name="camera" size={20} color={colors.primary.default} />
                </View>
                <Text
                  style={[
                    styles.actionOptionText,
                    {
                      color: colors.text.primary,
                      fontFamily: typography.fontFamily.semiBold,
                    },
                  ]}
                >
                  Take Photo
                </Text>
                <Ionicons name="chevron-forward" size={18} color={colors.text.muted} />
              </Pressable>

              {/* Choose from Library */}
              <Pressable
                onPress={pickImageFromLibrary}
                style={({ pressed }) => [
                  styles.actionOptionItem,
                  {
                    backgroundColor: mode === 'dark' ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.03)',
                    borderRadius: radius.xl,
                  },
                  pressed && { opacity: 0.7 },
                ]}
              >
                <View
                  style={[
                    styles.actionOptionIcon,
                    { backgroundColor: colors.primary.subtle },
                  ]}
                >
                  <Ionicons name="images" size={20} color={colors.primary.default} />
                </View>
                <Text
                  style={[
                    styles.actionOptionText,
                    {
                      color: colors.text.primary,
                      fontFamily: typography.fontFamily.semiBold,
                    },
                  ]}
                >
                  Choose from Library
                </Text>
                <Ionicons name="chevron-forward" size={18} color={colors.text.muted} />
              </Pressable>

              {/* Remove Current Photo (only if avatar exists) */}
              {Boolean(profile?.avatarKey) && (
                <Pressable
                  onPress={handleRemovePhoto}
                  style={({ pressed }) => [
                    styles.actionOptionItem,
                    {
                      backgroundColor: 'rgba(239, 68, 68, 0.08)',
                      borderColor: 'rgba(239, 68, 68, 0.2)',
                      borderWidth: 1,
                      borderRadius: radius.xl,
                    },
                    pressed && { opacity: 0.7 },
                  ]}
                >
                  <View
                    style={[
                      styles.actionOptionIcon,
                      { backgroundColor: 'rgba(239, 68, 68, 0.15)' },
                    ]}
                  >
                    <Ionicons name="trash-outline" size={20} color={colors.status.error} />
                  </View>
                  <Text
                    style={[
                      styles.actionOptionText,
                      {
                        color: colors.status.error,
                        fontFamily: typography.fontFamily.semiBold,
                      },
                    ]}
                  >
                    Remove Current Photo
                  </Text>
                </Pressable>
              )}
            </View>

            {/* Cancel Button */}
            <Pressable
              onPress={() => setAvatarOptionsVisible(false)}
              style={({ pressed }) => [
                styles.actionCancelBtn,
                {
                  borderColor: colors.border.default,
                  borderRadius: radius.xl,
                },
                pressed && { opacity: 0.7 },
              ]}
            >
              <Text
                style={[
                  styles.actionCancelText,
                  {
                    color: colors.text.secondary,
                    fontFamily: typography.fontFamily.medium,
                  },
                ]}
              >
                Cancel
              </Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>

      {/* Profile Photo Full-Size Preview Lightbox */}
      <ImagePreviewModal
        visible={photoViewerVisible}
        avatarKey={profile?.avatarKey}
        name={profile?.displayName || profile?.username}
        subtitle={profile?.username ? `@${profile.username}` : undefined}
        backgroundColor={roleMeta.primaryColor}
        onClose={() => setPhotoViewerVisible(false)}
      />
    </SwipeableTabView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingTop: 12 },
  profileCard: {
    alignItems: 'center',
    paddingVertical: 24,
    paddingHorizontal: 20,
    borderWidth: 1,
  },
  avatarContainer: { position: 'relative', marginBottom: 12 },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: 80,
    height: 80,
    borderRadius: 40,
  },
  avatarLoadingOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    color: themeColors.white,
    fontSize: 28,
  },
  cameraBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
  displayName: { fontSize: 20, textAlign: 'center' },
  handleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
    justifyContent: 'center',
  },
  usernameText: { fontSize: 13, textAlign: 'center' },
  copyIconBtn: {
    padding: 3,
    borderRadius: 4,
  },
  customerIdPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    marginTop: 8,
  },
  customerIdText: { fontSize: 11 },
  badgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  roleBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 14,
  },
  roleBadgeText: { fontSize: 10, letterSpacing: 0.8 },
  sectionHeader: { fontSize: 11, letterSpacing: 1, marginBottom: 8, marginLeft: 4 },
  groupCard: { borderWidth: 1, overflow: 'hidden' },
  rowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  rowLabel: { flex: 1, fontSize: 14, marginLeft: 12 },
  rowDivider: { height: StyleSheet.hairlineWidth, marginLeft: 48 },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderWidth: 1,
  },
  logoutText: { fontSize: 14 },
  actionModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'flex-end',
  },
  actionModalSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  actionSheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 16,
  },
  actionSheetTitle: {
    fontSize: 18,
    textAlign: 'center',
  },
  actionSheetSubtitle: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 20,
    lineHeight: 18,
  },
  actionOptionsList: {
    gap: 10,
    marginBottom: 16,
  },
  actionOptionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  actionOptionIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  actionOptionText: {
    flex: 1,
    fontSize: 15,
  },
  actionCancelBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderWidth: 1,
  },
  actionCancelText: {
    fontSize: 15,
  },
});
