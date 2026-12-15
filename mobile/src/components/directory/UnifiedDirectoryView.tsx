/**
 * UnifiedDirectoryView.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * Shared Directory for Admin & Super Admin connected to the live Backend API.
 *
 * Requirements:
 *  - Real data for customers and team members via useDirectoryData hook.
 *  - Server-side search & role filtering (All, Customers, Admins, Superadmins).
 *  - Pull-to-refresh & smooth loading / empty states.
 *  - Customer creation modal (supports manual or auto-generated Customer IDs).
 *  - Admin creation modal (strictly Super Admin only).
 *  - User details sheet with live status toggle and password reset.
 *  - Strictly preserves existing Liquid Glass styles, colors, tokens, and layouts.
 */

import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  FlatList,
  TextInput,
  Pressable,
  RefreshControl,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTheme, colors as themeColors } from '../../theme/index';
import { useAuthStore } from '../../store/auth.store';
import { useToast } from '../common/Toast';
import { Avatar } from '../common/Avatar';
import { SwipeableTabView } from '../navigation/SwipeableTabView';
import { useSwipeTabs } from '../navigation/NativeSwipeTabs';
import { AppRoutes } from '../../constants/routes';
import { ROLE_BADGE_META } from '../../constants/roles';
import { getInitials } from '../../utils/formatters';
import { getCustomerRank } from '../../utils/customerRank';
import { usePresenceStore } from '../../store/presence.store';
import { useDirectoryData, type DirectoryFilter } from '../../hooks/useDirectoryData';
import { CreateCustomerModal } from './CreateCustomerModal';
import { CreateAdminModal } from './CreateAdminModal';
import { UserDetailsSheet } from './UserDetailsSheet';
import { ResetUserPasswordModal } from './ResetUserPasswordModal';
import { type CustomerItem, type AdminItem, type UserRole, ROLE_TABS, DIRECTORY_TABS } from '../../types/index';
import { FilterPill } from '../common/FilterPill';

interface UnifiedDirectoryViewProps {
  tabs: string[];
  activeTab: string;
  basePath: string;
}

const truncate = (text: string, max = 30) =>
  text.length > max ? `${text.slice(0, max)}...` : text;

interface DirectoryUserRowProps {
  u: CustomerItem | AdminItem;
  index: number;
  isOnline: boolean;
  isLeaderboardMode: boolean;
  mode: string;
  colors: any;
  typography: any;
  radius: any;
  onSelect: (user: CustomerItem | AdminItem) => void;
}

const DirectoryUserRow = React.memo(
  function DirectoryUserRow({
    u,
    index,
    isOnline,
    isLeaderboardMode,
    mode,
    colors,
    typography,
    radius,
    onSelect,
  }: DirectoryUserRowProps) {
    const isSuspended = u.accountStatus === 'SUSPENDED';
    const isDeactivated = u.accountStatus === 'DEACTIVATED';
    const roleMeta = ROLE_BADGE_META[u.role as UserRole] ?? ROLE_BADGE_META.CUSTOMER;
    const pts = (u as CustomerItem).customerPoints ?? 0;
    const rank = isLeaderboardMode && u.role === 'CUSTOMER' ? getCustomerRank(pts, mode === 'dark') : null;

    return (
      <Pressable
        onPress={() => onSelect(u)}
        style={({ pressed }) => [
          styles.userCard,
          {
            backgroundColor: colors.background.card,
            borderColor: colors.border.default,
            borderWidth: isLeaderboardMode && index <= 2 ? 1.5 : 1,
            borderRadius: radius.xl,
            opacity: pressed ? 0.8 : isSuspended || isDeactivated ? 0.6 : 1,
          },
        ]}
      >
        {/* Avatar */}
        <View style={styles.avatarWrap}>
          <Avatar
            avatarKey={u.avatarKey}
            name={u.displayName || u.username}
            size={44}
            backgroundColor={isSuspended || isDeactivated ? colors.status.offline : roleMeta.primaryColor}
            textColor={colors.text.inverse}
            borderRadius={radius.lg}
          />
          {isOnline && (
            <View
              style={[
                styles.listPresenceDot,
                {
                  backgroundColor: colors.status.online,
                  borderColor: colors.background.card,
                },
              ]}
            />
          )}
        </View>

        {/* User Details */}
        <View style={{ flex: 1, marginLeft: 12 }}>
          <View style={styles.nameRow}>
            <Text
              style={[
                styles.userName,
                {
                  color: colors.text.primary,
                  fontFamily: typography.fontFamily.semiBold,
                  textDecorationLine: isSuspended || isDeactivated ? 'line-through' : 'none',
                },
              ]}
            >
              {u.displayName}
            </Text>

            {rank && (
              <View
                style={[
                  styles.rankTag,
                  {
                    backgroundColor: rank.bgColor,
                    borderColor: rank.borderColor,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.rankTagText,
                    {
                      color: rank.color,
                      fontFamily: typography.fontFamily.bold,
                    },
                  ]}
                >
                  {pts} pts
                </Text>
              </View>
            )}

            {/* Distinct Account Status Pill (Pending / Suspended) */}
            {isSuspended && (
              <View style={[styles.statusTag, { backgroundColor: colors.status.errorSubtle }]}>
                <Text style={[styles.statusTagText, { color: colors.status.error, fontFamily: typography.fontFamily.bold }]}>
                  SUSPENDED
                </Text>
              </View>
            )}
            {isDeactivated && (
              <View style={[styles.statusTag, { backgroundColor: colors.glass.background }]}>
                <Text style={[styles.statusTagText, { color: colors.text.muted, fontFamily: typography.fontFamily.bold }]}>
                  DEACTIVATED
                </Text>
              </View>
            )}
          </View>

          <Text style={[styles.userEmail, { color: colors.text.muted, fontFamily: typography.fontFamily.regular }]}>
            @{u.username} {u.email ? `• ${truncate(u.email, 30)}` : ''}
          </Text>
        </View>

        {isLeaderboardMode ?
         (
          <View
            style={[
              styles.rankPositionWrap,
              {
                backgroundColor:
                  index === 0
                    ? colors.palette.amber[500]
                    : index === 1
                    ? '#94a3b8'
                    : index === 2
                    ? '#b45309'
                    : colors.background.secondary,
                borderColor: index === 0 ? colors.palette.amber[600] : colors.border.default,
              },
            ]}
          >
            <Text
              style={[
                styles.rankPositionText,
                {
                  color: index <= 2 ? '#fff' : colors.text.secondary,
                  fontFamily: typography.fontFamily.bold,
                },
              ]}
            >
              {`#${index + 1}`}
            </Text>
          </View>
        ) 
      : 
      <Ionicons name="chevron-forward" size={16} color={colors.text.muted} />
      
      }
      </Pressable>
    );
  },
  (prev, next) =>
    prev.u.id === next.u.id &&
    prev.u.displayName === next.u.displayName &&
    prev.u.username === next.u.username &&
    prev.u.email === next.u.email &&
    prev.u.avatarKey === next.u.avatarKey &&
    prev.u.accountStatus === next.u.accountStatus &&
    (prev.u as CustomerItem).customerPoints === (next.u as CustomerItem).customerPoints &&
    prev.index === next.index &&
    prev.isOnline === next.isOnline &&
    prev.isLeaderboardMode === next.isLeaderboardMode &&
    prev.mode === next.mode,
);

export function UnifiedDirectoryView({ tabs, activeTab, basePath }: UnifiedDirectoryViewProps) {
  const { colors, typography, radius, mode } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const { setSwipeEnabled } = useSwipeTabs();
  const user = useAuthStore((s) => s.user);
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const { activeUsers, isUserOnline } = usePresenceStore();

  // Live API directory hook
  const {
    users,
    customers,
    admins,
    activeFilter,
    setActiveFilter,
    searchQuery,
    setSearchQuery,
    loading,
    refreshing,
    loadingMore,
    hasMore,
    loadMore,
    counts,
    onRefresh,
    createCustomer,
    createAdmin,
    toggleCustomerStatus,
    toggleAdminStatus,
    resetCustomerPassword,
    resetAdminPassword,
  } = useDirectoryData();

  // Modal states
  const [selectedUser, setSelectedUser] = useState<CustomerItem | AdminItem | null>(null);
  const [resetTargetUser, setResetTargetUser] = useState<CustomerItem | AdminItem | null>(null);
  const [customerModalVisible, setCustomerModalVisible] = useState(false);
  const [adminModalVisible, setAdminModalVisible] = useState(false);
  const [fabExpanded, setFabExpanded] = useState(false);
  const [isLeaderboardMode, setIsLeaderboardMode] = useState(false);

  const flatListRef = useRef<FlatList>(null);

  // Automatically reset directory scroll to the very top when switching filter tabs
  useEffect(() => {
    flatListRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [activeFilter, isLeaderboardMode]);

  // Floating tab bar clearance
  const bottomBarPadding = Math.max(insets.bottom, 12) + 84;

  // Filtered displayed users from unified directory dataset (strictly 10 items per batch)
  const displayedUsers = useMemo(() => {
    if (isLeaderboardMode) {
      return [...users]
        .filter((u) => u.role === 'CUSTOMER')
        .sort((a, b) => {
          const ptsA = (a as any).customerPoints || 0;
          const ptsB = (b as any).customerPoints || 0;
          if (ptsB !== ptsA) return ptsB - ptsA;
          return (a.username || '').localeCompare(b.username || '');
        });
    }
    return [...users].sort((a, b) => {
      const userA = (a.username || '').toLowerCase();
      const userB = (b.username || '').toLowerCase();
      return userA.localeCompare(userB);
    });
  }, [users, isLeaderboardMode]);

  const handleOpenChat = (targetUser?: CustomerItem | AdminItem) => {
    const userToChat = targetUser || selectedUser;
    setSelectedUser(null);
    if (userToChat) {
      router.push({
        pathname: AppRoutes.CONVERSATION as any,
        params: {
          userId: userToChat.id,
          userName: userToChat.displayName,
          partnerRole: userToChat.role,
        },
      });
    } else {
      router.push(AppRoutes.CONVERSATION);
    }
  };

  const keyExtractor = useCallback((item: CustomerItem | AdminItem) => item.id, []);

  const renderDirectoryItem = useCallback(
    ({ item: u, index }: { item: CustomerItem | AdminItem; index: number }) => (
      <DirectoryUserRow
        u={u}
        index={index}
        isOnline={isUserOnline(u.id)}
        isLeaderboardMode={isLeaderboardMode}
        mode={mode}
        colors={colors}
        typography={typography}
        radius={radius}
        onSelect={setSelectedUser}
      />
    ),
    [isUserOnline, isLeaderboardMode, mode, colors, typography, radius],
  );

  const handleEndReached = useCallback(() => {
    if (hasMore && !loading && !loadingMore) {
      loadMore();
    }
  }, [hasMore, loading, loadingMore, loadMore]);

  return (
    <SwipeableTabView
      tabs={tabs}
      activeTab={activeTab}
      basePath={basePath}
      ignoreYRange={{ min: 80, max: 215 }}
      style={[styles.container, { backgroundColor: colors.background.primary }]}
    >
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />

      <SafeAreaView edges={['top']} style={{ flex: 1 }}>
        {/* Top Header */}
        <View style={[styles.header, styles.headerRow]}>
          <View>
            <Text style={[styles.title, { color: colors.text.primary, fontFamily: typography.fontFamily.bold }]}>
              User Directory
            </Text>
          </View>

          <Pressable
            onPress={() => router.push(AppRoutes.BULK_POINTS as any)}
            style={({ pressed }) => [
              styles.bulkPointsBtn,
              {
                backgroundColor:
                  mode === 'dark' ? 'rgba(245, 158, 11, 0.16)' : 'rgba(245, 158, 11, 0.12)',
                borderColor: 'rgba(245, 158, 11, 0.45)',
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <Ionicons name="sparkles" size={14} color={themeColors.amber[500]} />
            <Text
              style={{
                fontSize: 12.5,
                fontFamily: typography.fontFamily.bold,
                color: mode === 'dark' ? themeColors.amber[400] : themeColors.amber[600],
              }}
            >
              Bulk Points
            </Text>
          </Pressable>
        </View>

        {/* Global Search Bar */}
        <View style={styles.searchBarWrap}>
          <View
            style={[
              styles.searchBar,
              {
                backgroundColor: colors.background.muted,
                borderColor: colors.border.default,
                borderRadius: radius.full,
              },
            ]}
          >
            <Ionicons name="search" size={17} color={colors.text.muted} style={{ marginRight: 8 }} />
            <TextInput
              style={[
                styles.searchInput,
                {
                  color: colors.text.primary,
                  fontFamily: typography.fontFamily.regular,
                },
              ]}
              placeholder="Search people by name, ID, or email..."
              placeholderTextColor={colors.text.muted}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery.length > 0 && (
              <Pressable onPress={() => setSearchQuery('')} style={{ padding: 4 }}>
                <Ionicons name="close-circle" size={16} color={colors.text.muted} />
              </Pressable>
            )}
          </View>
        </View>

        {/* Platform Directory Stats Bar */}
        <View style={styles.statsBarRow}>
          <View
            style={[
              styles.statCard,
              {
                backgroundColor: colors.background.card,
                borderColor: colors.border.default,
                borderRadius: radius.lg,
              },
            ]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Ionicons name="layers" size={13} color={themeColors.amber[500]} />
              <Text style={[styles.statNum, { color: themeColors.amber[500], fontFamily: typography.fontFamily.bold }]}>
                {counts.all}
              </Text>
            </View>
            <Text style={[styles.statLabel, { color: colors.text.muted, fontFamily: typography.fontFamily.regular }]}>
              Total Users
            </Text>
          </View>

          <View
            style={[
              styles.statCard,
              {
                backgroundColor: colors.background.card,
                borderColor: colors.border.default,
                borderRadius: radius.lg,
              },
            ]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Ionicons name="people" size={13} color={colors.primary.default} />
              <Text style={[styles.statNum, { color: colors.text.primary, fontFamily: typography.fontFamily.bold }]}>
                {counts.customers}
              </Text>
            </View>
            <Text style={[styles.statLabel, { color: colors.text.muted, fontFamily: typography.fontFamily.regular }]}>
              Customers
            </Text>
          </View>

          <View
            style={[
              styles.statCard,
              {
                backgroundColor: colors.background.card,
                borderColor: colors.border.default,
                borderRadius: radius.lg,
              },
            ]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Ionicons name="shield-checkmark" size={13} color={colors.role.superAdmin} />
              <Text style={[styles.statNum, { color: colors.role.superAdmin, fontFamily: typography.fontFamily.bold }]}>
                {counts.admins + (counts.superadmins || 0)}
              </Text>
            </View>
            <Text style={[styles.statLabel, { color: colors.text.muted, fontFamily: typography.fontFamily.regular }]}>
              Admins
            </Text>
          </View>

          <View
            style={[
              styles.statCard,
              {
                backgroundColor: colors.background.card,
                borderColor: colors.border.default,
                borderRadius: radius.lg,
              },
            ]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Ionicons name="radio" size={13} color={colors.status.online} />
              <Text style={[styles.statNum, { color: colors.status.online, fontFamily: typography.fontFamily.bold }]}>
                {activeUsers.length}
              </Text>
            </View>
            <Text style={[styles.statLabel, { color: colors.text.muted, fontFamily: typography.fontFamily.regular }]}>
              Online Now
            </Text>
          </View>
        </View>

        {/* Directory 4 Segmented Filters with Count Badges & Leaderboard */}
        <View
          onTouchStart={() => setSwipeEnabled?.(false)}
          onTouchEnd={() => setSwipeEnabled?.(true)}
          onTouchCancel={() => setSwipeEnabled?.(true)}
        >
          <ScrollView
            horizontal
            nestedScrollEnabled
            directionalLockEnabled
            keyboardShouldPersistTaps="always"
            showsHorizontalScrollIndicator={false}
            bounces={false}
            alwaysBounceHorizontal={false}
            overScrollMode="never"
            style={styles.filterScrollView}
            contentContainerStyle={styles.filterPillsRow}
            onTouchStart={() => setSwipeEnabled?.(false)}
            onTouchEnd={() => setSwipeEnabled?.(true)}
            onTouchCancel={() => setSwipeEnabled?.(true)}
            onScrollBeginDrag={() => setSwipeEnabled?.(false)}
            onScrollEndDrag={() => setSwipeEnabled?.(true)}
            onMomentumScrollEnd={() => setSwipeEnabled?.(true)}
          >
            {DIRECTORY_TABS.map(({ key, label }) => (
              <FilterPill
                key={key}
                label={label}
                count={counts[key] ?? 0}
                active={activeFilter === key && !isLeaderboardMode}
                onPress={() => {
                  setIsLeaderboardMode(false);
                  setActiveFilter(key);
                  flatListRef.current?.scrollToOffset({ offset: 0, animated: false });
                }}
              />
            ))}

            <Pressable
              onPress={() => {
                setIsLeaderboardMode((prev) => !prev);
                if (!isLeaderboardMode) {
                  setActiveFilter('customers');
                }
                flatListRef.current?.scrollToOffset({ offset: 0, animated: false });
              }}
              style={[
                styles.leaderboardPill,
                {
                  backgroundColor: isLeaderboardMode
                    ? colors.palette.amber[500]
                    : colors.background.card,
                  borderColor: isLeaderboardMode
                    ? colors.palette.amber[600]
                    : colors.border.default,
                },
              ]}
            >
              <Text
                style={[
                  styles.leaderboardPillText,
                  {
                    color: isLeaderboardMode ? '#fff' : colors.text.secondary,
                    fontFamily: isLeaderboardMode
                      ? typography.fontFamily.bold
                      : typography.fontFamily.medium,
                  },
                ]}
              >
                Leaderboard
              </Text>
            </Pressable>
          </ScrollView>
        </View>

        {/* Users FlatList with Automatic Indefinite Scroll */}
        <FlatList
          ref={flatListRef}
          style={{ flex: 1 }}
          contentContainerStyle={[styles.listScroll, { paddingBottom: bottomBarPadding + 40 }]}
          keyboardShouldPersistTaps="always"
          showsVerticalScrollIndicator={false}
          data={displayedUsers}
          keyExtractor={keyExtractor}
          renderItem={renderDirectoryItem}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={5}
          removeClippedSubviews={Platform.OS === 'android'}
          onEndReached={handleEndReached}
          onEndReachedThreshold={0.4}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.primary.default}
            />
          }
          ListEmptyComponent={
            loading && !refreshing && users.length === 0 ? (
              <View style={styles.loadingWrap}>
                <ActivityIndicator size="small" color={colors.primary.default} />
                <Text style={[styles.loadingText, { color: colors.text.muted, fontFamily: typography.fontFamily.medium }]}>
                  Loading directory...
                </Text>
              </View>
            ) : (
              <View style={styles.emptyWrap}>
                <Ionicons name="people-outline" size={36} color={colors.text.muted} />
                <Text style={[styles.emptyText, { color: colors.text.muted, fontFamily: typography.fontFamily.medium }]}>
                  No users found matching your criteria.
                </Text>
              </View>
            )
          }
          ListFooterComponent={
            loadingMore ? (
              <View style={styles.loadingMoreFooter}>
                <ActivityIndicator size="small" color={colors.primary.default} />
                <Text style={[styles.loadingMoreText, { color: colors.text.muted, fontFamily: typography.fontFamily.regular }]}>
                  Loading more users...
                </Text>
              </View>
            ) : undefined
          }
        />
      </SafeAreaView>

      {/* FAB Backdrop */}
      {fabExpanded && (
        <Pressable
          style={styles.fabBackdrop}
          onPress={() => setFabExpanded(false)}
        />
      )}

      {/* Expandable Floating Action Button (+ FAB) */}
      <View
        style={[
          styles.fabContainer,
          { bottom: bottomBarPadding + 14 },
        ]}
      >
        {fabExpanded && (
          <View style={styles.fabOptionsList}>
            {/* Option 1: Add Customer (Visible to Admin & Super Admin) */}
            <Pressable
              onPress={() => {
                setFabExpanded(false);
                setCustomerModalVisible(true);
              }}
              style={[
                styles.fabOptionItem,
                {
                  backgroundColor: colors.background.card,
                  borderColor: colors.border.default,
                  borderRadius: radius.full,
                },
              ]}
            >
              <View style={[styles.fabOptionIcon, { backgroundColor: colors.primary.subtle }]}>
                <Ionicons name="person-add" size={16} color={colors.primary.default} />
              </View>
              <Text style={[styles.fabOptionText, { color: colors.text.primary, fontFamily: typography.fontFamily.semiBold }]}>
                Add Customer
              </Text>
            </Pressable>

            {/* Option 2: Add Team Member (Strictly Super Admin only) */}
            {isSuperAdmin && (
              <Pressable
                onPress={() => {
                  setFabExpanded(false);
                  setAdminModalVisible(true);
                }}
                style={[
                  styles.fabOptionItem,
                  {
                    backgroundColor: colors.background.card,
                    borderColor: colors.border.default,
                    borderRadius: radius.full,
                  },
                ]}
              >
                <View style={[styles.fabOptionIcon, { backgroundColor: colors.role.superAdminSubtle }]}>
                  <Ionicons name="shield-checkmark" size={16} color={colors.role.superAdmin} />
                </View>
                <Text style={[styles.fabOptionText, { color: colors.text.primary, fontFamily: typography.fontFamily.semiBold }]}>
                  Add Team Member
                </Text>
              </Pressable>
            )}
          </View>
        )}

        {/* Main Floating Trigger Button */}
        <Pressable
          onPress={() => setFabExpanded((prev) => !prev)}
          style={[
            styles.mainFab,
            {
              backgroundColor: colors.primary.default,
              borderRadius: 26,
            },
          ]}
          accessibilityLabel="Add contact options"
        >
          <Ionicons
            name={fabExpanded ? 'close' : 'add'}
            size={28}
            color={colors.text.inverse}
          />
        </Pressable>
      </View>

      {/* User Details Action Sheet */}
      <UserDetailsSheet
        visible={Boolean(selectedUser)}
        user={selectedUser}
        callerRole={user?.role}
        currentUserId={user?.id || (user as any)?.userId}
        onClose={() => setSelectedUser(null)}
        onOpenChat={handleOpenChat}
        onToggleStatus={async (id, newStatus) => {
          if (selectedUser?.role === 'CUSTOMER') {
            const updated = await toggleCustomerStatus(id, newStatus);
            setSelectedUser(updated);
          } else {
            const updated = await toggleAdminStatus(id, newStatus);
            setSelectedUser(updated);
          }
        }}
        onRequestResetPassword={(u) => {
          setSelectedUser(null);
          // 120ms buffer allows the UserDetailsSheet to dismiss before mounting Reset modal
          setTimeout(() => {
            setResetTargetUser(u);
          }, 120);
        }}
        onAccountDeleted={(id, name) => {
          setSelectedUser(null);
          onRefresh();
          toast.show({
            message: `Account @${name} was deleted successfully`,
            type: 'info',
          });
        }}
      />

      {/* Super Admin Dedicated Password Reset Modal */}
      <ResetUserPasswordModal
        visible={Boolean(resetTargetUser)}
        user={resetTargetUser}
        onClose={() => setResetTargetUser(null)}
        onSubmit={async (id, newPass) => {
          if (resetTargetUser?.role === 'CUSTOMER') {
            await resetCustomerPassword(id, newPass);
          } else {
            await resetAdminPassword(id, newPass);
          }
        }}
        onSuccess={(targetName) => {
          toast.show({
            message: `Password reset successfully for ${targetName}`,
            type: 'success',
          });
        }}
      />

      {/* Create Customer Modal */}
      <CreateCustomerModal
        visible={customerModalVisible}
        onClose={() => setCustomerModalVisible(false)}
        onSubmit={createCustomer}
        onSuccess={(cust) => {
          toast.show({
            message: `Customer "${cust.displayName}" created successfully!`,
            type: 'success',
          });
        }}
      />

      {/* Create Admin Modal (Super Admin only) */}
      <CreateAdminModal
        visible={adminModalVisible}
        onClose={() => setAdminModalVisible(false)}
        onSubmit={createAdmin}
        onSuccess={(adm) => {
          toast.show({
            message: `Admin "${adm.displayName}" created successfully!`,
            type: 'success',
          });
        }}
      />
    </SwipeableTabView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 6 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  bulkPointsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  superTitle: { fontSize: 11, letterSpacing: 1 },
  title: { fontSize: 20, marginTop: 2 },
  searchBarWrap: { paddingHorizontal: 16, marginVertical: 8 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    height: 40,
    borderWidth: StyleSheet.hairlineWidth,
  },
  searchInput: { flex: 1, fontSize: 13, padding: 0 },
  statsBarRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  statCard: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statNum: { fontSize: 15 },
  statLabel: { fontSize: 10, marginTop: 2 },
  activeUsersSection: { paddingVertical: 8 },
  sectionSubtitle: { fontSize: 11, letterSpacing: 0.8, paddingHorizontal: 16, marginBottom: 8 },
  storyScroll: { paddingHorizontal: 16, gap: 14 },
  storyItem: { alignItems: 'center', width: 56 },
  storyAvatarWrap: { position: 'relative' },
  storyAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
  storyInitials: { color: themeColors.white, fontSize: 14 },
  presenceDot: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
  },
  listPresenceDot: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
  },
  noActiveWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 4,
  },
  noActiveText: {
    fontSize: 12,
  },
  storyName: { fontSize: 11, marginTop: 4, textAlign: 'center' },
  filterScrollView: {
    flexGrow: 0,
    maxHeight: 40,
    marginVertical: 4,
  },
  filterPillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    paddingRight: 28,
    gap: 8,
  },
  leaderboardPill: {
    height: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 12,
    borderRadius: 15,
    borderWidth: 1,
  },
  leaderboardPillText: {
    fontSize: 12,
    lineHeight: 16,
  },
  leaderboardBanner: {
    marginHorizontal: 16,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  rankPositionWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
    borderWidth: 1,
  },
  rankPositionText: {
    fontSize: 12,
  },
 
  loadMoreWrap: {
    alignItems: 'center',
    paddingVertical: 16,
  },
  loadingMoreFooter: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 18,
    gap: 8,
  },
  loadingMoreText: {
    fontSize: 13,
  },
  loadMoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderWidth: 1,
  },
  loadMoreText: {
    fontSize: 12,
  },
  listScroll: { paddingHorizontal: 16, paddingTop: 4 },
  loadingWrap: { alignItems: 'center', paddingVertical: 30, gap: 8 },
  loadingText: { fontSize: 12 },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 13,
    borderWidth: 1,
    marginBottom: 8,
  },
  avatarWrap: { position: 'relative' },
  avatar: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: themeColors.white, fontSize: 14 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  userName: { fontSize: 15 },
  statusTag: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  statusTagText: { fontSize: 9 },
  rankTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
  },
  rankTagText: {
    fontSize: 9,
  },
  userEmail: { fontSize: 12, marginTop: 1 },
  cardFooterRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  roleBadgeSmall: { paddingHorizontal: 6, paddingVertical: 1.5, borderRadius: 3 },
  roleBadgeSmallText: { fontSize: 9 },
  customerIdTag: { fontSize: 10 },
  notePill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
    borderWidth: 0.5,
  },
  notePillText: {
    fontSize: 10,
    flex: 1,
  },
  emptyWrap: { alignItems: 'center', paddingVertical: 40, gap: 8 },
  emptyText: { fontSize: 13 },
  fabBackdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.3)', zIndex: 998 },
  fabContainer: { position: 'absolute', right: 20, zIndex: 999, alignItems: 'flex-end' },
  mainFab: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
    shadowColor: themeColors.black,
    shadowOpacity: 0.25,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 8,
  },
  fabOptionsList: { marginBottom: 12, gap: 10, alignItems: 'flex-end' },
  fabOptionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingLeft: 14,
    paddingRight: 8,
    borderWidth: 1,
    gap: 8,
    elevation: 4,
  },
  fabOptionText: { fontSize: 13 },
  fabOptionIcon: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
