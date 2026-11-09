import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  FlatList,
  ActivityIndicator,
  RefreshControl,
  TouchableOpacity,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTheme, colors as themeColors } from '../src/theme/index';
import {
  fetchNotificationsApi,
  markNotificationReadApi,
  markAllNotificationsReadApi,
  deleteNotificationApi,
  type AppNotificationItem,
} from '../src/api/notification.api';
import { socketService } from '../src/services/socket.service';
import { formatConversationTimestamp } from '../src/utils/formatters';
import { AppRoutes } from '../src/constants/routes';
import { useToast } from '../src/components/common/index';
import { DeviceNotificationService } from '../src/services/device-notification.service';

const PAGE_SIZE = 10;

export default function NotificationsScreen() {
  const { colors, typography, radius, mode } = useTheme();
  const insets = useSafeAreaInsets();
  const isDark = mode === 'dark';
  const router = useRouter();
  const toast = useToast();

  const [notifications, setNotifications] = useState<AppNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [page, setPage] = useState<number>(1);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [activeFilter, setActiveFilter] = useState<'ALL' | 'UNREAD'>('ALL');
  const [isTestingPopUp, setIsTestingPopUp] = useState(false);

  const handleTestDeviceNotification = async () => {
    if (isTestingPopUp) return;
    setIsTestingPopUp(true);
    try {
      const success = await DeviceNotificationService.triggerTestNotification();
      if (success) {
        toast.show({
          type: 'success',
          message: 'Pop-up sent! Check the top banner on your phone.',
        });
      } else {
        toast.show({
          type: 'error',
          message: 'Permission denied. Please allow notifications in device settings.',
        });
      }
    } catch {
      toast.show({
        type: 'error',
        message: 'Could not send test notification.',
      });
    } finally {
      setIsTestingPopUp(false);
    }
  };

  const loadNotifications = useCallback(async (targetPage = 1, append = false) => {
    try {
      const res = await fetchNotificationsApi({
        page: targetPage,
        limit: PAGE_SIZE,
      });
      if (res && Array.isArray(res.notifications)) {
        setNotifications((prev) => {
          if (!append) return res.notifications;
          const seen = new Set(prev.map((n) => n.id || n._id));
          const nextItems = res.notifications.filter((n) => !seen.has(n.id || n._id));
          return [...prev, ...nextItems];
        });
        setUnreadCount(res.unreadCount || 0);
        setTotalCount(
          typeof res.totalCount === 'number' ? res.totalCount : res.notifications.length,
        );
        setPage(targetPage);
        setHasMore(
          typeof res.hasMore === 'boolean'
            ? res.hasMore
            : res.notifications.length === PAGE_SIZE,
        );
      }
    } catch {
      // Non-blocking fallback
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    loadNotifications(1, false).finally(() => setLoading(false));
  }, [loadNotifications]);

  const handleLoadMore = useCallback(async () => {
    if (loading || loadingMore || refreshing || !hasMore) return;
    setLoadingMore(true);
    try {
      await loadNotifications(page + 1, true);
    } finally {
      setLoadingMore(false);
    }
  }, [loading, loadingMore, refreshing, hasMore, page, loadNotifications]);

  // Real-time listener for incoming notifications
  useEffect(() => {
    let isMounted = true;
    let activeSocket: ReturnType<typeof socketService.getSocket> = null;

    const handleNewNotification = (notification: AppNotificationItem) => {
      setNotifications((prev) => [
        notification,
        ...prev.filter((n) => (n.id || n._id) !== (notification.id || notification._id)),
      ]);
      setUnreadCount((c) => c + 1);
      setTotalCount((t) => t + 1);
    };

    const setupSocket = async () => {
      const socket = socketService.getSocket() || (await socketService.connect());
      if (!socket || !isMounted) return;
      activeSocket = socket;
      socket.on('notification:new', handleNewNotification);
    };

    void setupSocket();

    return () => {
      isMounted = false;
      if (activeSocket) {
        activeSocket.off('notification:new', handleNewNotification);
      }
    };
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadNotifications(1, false);
    setRefreshing(false);
  };

  const handleMarkAsRead = async (item: AppNotificationItem) => {
    if (item.read) return;
    const itemId = item.id || item._id;
    if (!itemId) return;

    try {
      setNotifications((prev) =>
        prev.map((n) => ((n.id || n._id) === itemId ? { ...n, read: true } : n)),
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      await markNotificationReadApi(itemId);
    } catch {
      // Fallback
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0) return;
    try {
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
      await markAllNotificationsReadApi();
    } catch {
      // Fallback
    }
  };

  const handleDelete = async (itemId: string) => {
    try {
      const target = notifications.find((n) => (n.id || n._id) === itemId);
      setNotifications((prev) => prev.filter((n) => (n.id || n._id) !== itemId));
      setTotalCount((t) => Math.max(0, t - 1));
      if (target && !target.read) {
        setUnreadCount((c) => Math.max(0, c - 1));
      }
      await deleteNotificationApi(itemId);
    } catch {
      // Fallback
    }
  };

  const lastChatSupportPress = useRef(0);

  const handleChatSupport = async (item: AppNotificationItem) => {
    const now = Date.now();
    if (now - lastChatSupportPress.current < 1000) return;
    lastChatSupportPress.current = now;

    const itemId = item.id || item._id;
    if (itemId && !item.read) {
      handleMarkAsRead(item);
    }

    const initialMessage = `Hi! I saw the "${item.title}" notification. Could you please give me more details?`;

    router.push({
      pathname: AppRoutes.CONVERSATION as any,
      params: { initialMessage },
    });
  };

  const filteredList = useMemo(() => {
    return notifications.filter((n) => {
      if (activeFilter === 'UNREAD') {
        return !n.read;
      }
      return true;
    });
  }, [notifications, activeFilter]);

  const renderItem = ({ item }: { item: AppNotificationItem }) => {
    const itemId = item.id || item._id || '';

    return (
      <Pressable
        onPress={() => handleMarkAsRead(item)}
        style={[
          styles.card,
          {
            backgroundColor: isDark
              ? item.read
                ? colors.background.card
                : '#142036'
              : item.read
              ? colors.background.card
              : '#F0F7FF',
            borderColor: !item.read ? colors.primary.default : colors.border.default,
            borderRadius: radius.lg,
          },
        ]}
      >
        <View style={styles.cardHeader}>
          <View style={styles.badgeRow}>
            <View
              style={[
                styles.iconCircle,
                {
                  backgroundColor: !item.read
                    ? colors.primary.default + '22'
                    : isDark
                    ? 'rgba(255,255,255,0.06)'
                    : 'rgba(0,0,0,0.05)',
                },
              ]}
            >
              <Ionicons
                name={!item.read ? 'notifications' : 'notifications-outline'}
                size={16}
                color={!item.read ? colors.primary.default : colors.text.muted}
              />
            </View>

            {Boolean(item.targetTier) && (
              <View
                style={[
                  styles.tierBadge,
                  {
                    backgroundColor:
                      item.targetTier === 'DIAMOND'
                        ? themeColors.cyan[500] + '22'
                        : item.targetTier === 'PLATINUM'
                        ? '#A855F722'
                        : item.targetTier === 'GOLD'
                        ? themeColors.amber[500] + '22'
                        : colors.primary.default + '22',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.tierText,
                    {
                      color:
                        item.targetTier === 'DIAMOND'
                          ? themeColors.cyan[400]
                          : item.targetTier === 'PLATINUM'
                          ? '#C084FC'
                          : item.targetTier === 'GOLD'
                          ? themeColors.amber[400]
                          : colors.primary.default,
                      fontFamily: typography.fontFamily.bold,
                    },
                  ]}
                >
                  {item.targetTier}
                </Text>
              </View>
            )}

            {!item.read && (
              <View style={[styles.unreadTag, { backgroundColor: colors.primary.default + '20' }]}>
                <View style={[styles.newDot, { backgroundColor: colors.primary.default }]} />
                <Text
                  style={[
                    styles.unreadTagText,
                    { color: colors.primary.default, fontFamily: typography.fontFamily.bold },
                  ]}
                >
                  NEW
                </Text>
              </View>
            )}
          </View>

          {/* Time & Delete button */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={[styles.cardTime, { color: colors.text.muted }]}>
              {formatConversationTimestamp(item.createdAt)}
            </Text>
            <TouchableOpacity
              onPress={() => handleDelete(itemId)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="trash-outline" size={15} color={colors.text.muted} />
            </TouchableOpacity>
          </View>
        </View>

        <Text
          style={[
            styles.cardTitle,
            {
              color: colors.text.primary,
              fontFamily: !item.read ? typography.fontFamily.bold : typography.fontFamily.semiBold,
            },
          ]}
        >
          {item.title}
        </Text>

        <Text
          style={[
            styles.cardContent,
            {
              color: colors.text.secondary,
              fontFamily: typography.fontFamily.regular,
            },
          ]}
        >
          {item.content}
        </Text>

        {/* Action Row: Chat with Support */}
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => handleChatSupport(item)}
          style={[
            styles.actionButton,
            {
              backgroundColor: colors.primary.default,
              borderRadius: radius.md,
            },
          ]}
        >
          <Ionicons name="chatbubbles-outline" size={15} color={themeColors.white} />
          <Text
            style={[
              styles.actionButtonText,
              { fontFamily: typography.fontFamily.semiBold },
            ]}
          >
            Chat with Support
          </Text>
        </TouchableOpacity>
      </Pressable>
    );
  };

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.container, { backgroundColor: colors.background.primary }]}
    >
      <StatusBar style={isDark ? 'light' : 'dark'} />

      {/* Top Page Header */}
      <View
        style={[
          styles.header,
          {
            borderBottomColor: colors.border.default,
          },
        ]}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={12}
            style={[
              styles.backBtn,
              {
                backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)',
                borderRadius: radius.full,
              },
            ]}
          >
            <Ionicons name="arrow-back" size={20} color={colors.text.primary} />
          </Pressable>

          <View style={{ flex: 1 }}>
            <Text
              style={[
                styles.headerTitle,
                { color: colors.text.primary, fontFamily: typography.fontFamily.bold },
              ]}
            >
              Notifications
            </Text>
            <Text style={[styles.headerSubtitle, { color: colors.text.muted }]}>
              {unreadCount > 0
                ? `${unreadCount} unread notification${unreadCount > 1 ? 's' : ''}`
                : 'All caught up'}
            </Text>
          </View>
        </View>

        <TouchableOpacity
          onPress={handleMarkAllRead}
          disabled={unreadCount === 0}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          style={[
            styles.markAllBtn,
            {
              backgroundColor:
                unreadCount > 0
                  ? colors.primary.default + '18'
                  : isDark
                  ? 'rgba(255,255,255,0.04)'
                  : 'rgba(0,0,0,0.03)',
              borderRadius: radius.full,
              opacity: unreadCount > 0 ? 1 : 0.5,
            },
          ]}
        >
          <Ionicons
            name="checkmark-done"
            size={15}
            color={unreadCount > 0 ? colors.primary.default : colors.text.muted}
          />
          <Text
            style={[
              styles.markAllText,
              {
                color: unreadCount > 0 ? colors.primary.default : colors.text.muted,
                fontFamily: typography.fontFamily.semiBold,
              },
            ]}
          >
            Mark all as read
          </Text>
        </TouchableOpacity>
      </View>

      {/* Filter Tabs: All & Unread */}
      <View style={[styles.filterRow, { borderBottomColor: colors.border.default }]}>
        {(['ALL', 'UNREAD'] as const).map((filter) => {
          const active = activeFilter === filter;
          const allCount = Math.max(totalCount, notifications.length);
          const label =
            filter === 'ALL'
              ? `All (${allCount})`
              : `Unread (${unreadCount})`;

          return (
            <Pressable
              key={filter}
              onPress={() => setActiveFilter(filter)}
              style={[
                styles.filterPill,
                {
                  backgroundColor: active
                    ? colors.primary.default
                    : isDark
                    ? 'rgba(255,255,255,0.06)'
                    : 'rgba(0,0,0,0.04)',
                  borderRadius: radius.full,
                },
              ]}
            >
              <Text
                style={[
                  styles.filterText,
                  {
                    color: active ? themeColors.white : colors.text.secondary,
                    fontFamily: active
                      ? typography.fontFamily.bold
                      : typography.fontFamily.medium,
                  },
                ]}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Interactive Expo Go Pop-Up Banner Tester */}
      <Pressable
        onPress={handleTestDeviceNotification}
        disabled={isTestingPopUp}
        style={({ pressed }) => [
          styles.testBanner,
          {
            backgroundColor: isDark ? 'rgba(37, 99, 235, 0.14)' : 'rgba(37, 99, 235, 0.08)',
            borderColor: colors.primary.default + '55',
            borderRadius: radius.lg,
            opacity: pressed || isTestingPopUp ? 0.75 : 1,
          },
        ]}
        accessibilityLabel="Test device pop up notification banner"
      >
        <View style={styles.testBannerLeft}>
          <View style={[styles.testIconBadge, { backgroundColor: colors.primary.default + '25' }]}>
            <Ionicons name="notifications" size={18} color={colors.primary.default} />
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={[styles.testBannerTitle, { color: colors.text.primary, fontFamily: typography.fontFamily.bold }]}>
                Test Device Pop-Up Alert
              </Text>
              <View style={[styles.livePill, { backgroundColor: colors.status.online }]}>
                <Text style={styles.livePillText}>EXPO GO</Text>
              </View>
            </View>
            <Text style={[styles.testBannerSub, { color: colors.text.secondary, fontFamily: typography.fontFamily.regular }]}>
              Tap to fire a live native top banner, vibration & sound on your phone
            </Text>
          </View>
        </View>
        <Ionicons name="play-circle" size={24} color={colors.primary.default} />
      </Pressable>

      {/* List or Empty State */}
      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="small" color={colors.primary.default} />
          <Text style={[styles.loadingText, { color: colors.text.muted }]}>
            Loading notifications...
          </Text>
        </View>
      ) : filteredList.length === 0 ? (
        <View style={styles.centerContainer}>
          <View
            style={[
              styles.emptyIconCircle,
              { backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)' },
            ]}
          >
            <Ionicons
              name={
                activeFilter === 'UNREAD'
                  ? 'checkmark-done-circle-outline'
                  : 'notifications-off-outline'
              }
              size={38}
              color={colors.text.muted}
            />
          </View>
          <Text
            style={[
              styles.emptyTitle,
              { color: colors.text.primary, fontFamily: typography.fontFamily.bold },
            ]}
          >
            {activeFilter === 'UNREAD'
              ? 'No Unread Notifications'
              : 'No Notifications Yet'}
          </Text>
          <Text style={[styles.emptySubtitle, { color: colors.text.muted }]}>
            {activeFilter === 'UNREAD'
              ? 'You have read all your notifications.'
              : 'Important updates and notifications will appear here.'}
          </Text>
        </View>
      ) : (
        <FlatList
          data={filteredList}
          keyExtractor={(item, idx) => item.id || item._id || `notif-${idx}`}
          keyboardShouldPersistTaps="always"
          renderItem={renderItem}
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.35}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={7}
          ListFooterComponent={
            loadingMore ? (
              <View style={{ paddingVertical: 16, alignItems: 'center' }}>
                <ActivityIndicator size="small" color={colors.primary.default} />
              </View>
            ) : undefined
          }
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: Math.max(insets.bottom, 20) + 16 },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.primary.default}
            />
          }
          showsVerticalScrollIndicator={false}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
    borderBottomWidth: 1,
  },
  backBtn: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
  },
  headerSubtitle: {
    fontSize: 12,
    marginTop: 1,
  },
  markAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  markAllText: {
    fontSize: 12,
  },
  filterRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 8,
    borderBottomWidth: 1,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  filterText: {
    fontSize: 12,
  },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  loadingText: {
    fontSize: 13,
    marginTop: 10,
  },
  emptyIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  emptyTitle: {
    fontSize: 16,
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    gap: 12,
  },
  card: {
    padding: 14,
    borderWidth: 1,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tierBadge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  tierText: {
    fontSize: 9.5,
    letterSpacing: 0.5,
  },
  unreadTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  unreadTagText: {
    fontSize: 9.5,
    letterSpacing: 0.4,
  },
  newDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  cardTime: {
    fontSize: 11,
  },
  cardTitle: {
    fontSize: 15,
    marginBottom: 4,
  },
  cardContent: {
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 12,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
  },
  actionButtonText: {
    color: themeColors.white,
    fontSize: 13,
  },
  testBanner: {
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 4,
    padding: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  testBannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  testIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  testBannerTitle: {
    fontSize: 13.5,
  },
  livePill: {
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  livePillText: {
    color: '#FFFFFF',
    fontSize: 8.5,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  testBannerSub: {
    fontSize: 11,
    marginTop: 2,
    lineHeight: 15,
  },
});

