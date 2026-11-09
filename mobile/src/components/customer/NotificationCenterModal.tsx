import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Pressable,
  FlatList,
  ActivityIndicator,
  RefreshControl,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import { useTheme, colors as themeColors } from '../../theme/index';
import {
  fetchNotificationsApi,
  markNotificationReadApi,
  markAllNotificationsReadApi,
  deleteNotificationApi,
  type AppNotificationItem,
} from '../../api/notification.api';
import { socketService } from '../../services/socket.service';
import { formatConversationTimestamp } from '../../utils/formatters';
import { AppRoutes } from '../../constants/routes';

interface NotificationCenterModalProps {
  visible: boolean;
  onClose: () => void;
  onUnreadChange?: (unreadCount: number) => void;
}

export function NotificationCenterModal({
  visible,
  onClose,
  onUnreadChange,
}: NotificationCenterModalProps) {
  const { colors, typography, radius, mode } = useTheme();
  const isDark = mode === 'dark';
  const router = useRouter();

  const [notifications, setNotifications] = useState<AppNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [activeFilter, setActiveFilter] = useState<'ALL' | 'UNREAD'>('ALL');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await fetchNotificationsApi();
      if (res && Array.isArray(res.notifications)) {
        setNotifications(res.notifications);
        setUnreadCount(res.unreadCount || 0);
        onUnreadChange?.(res.unreadCount || 0);
      }
    } catch {
      // Non-blocking fallback
    }
  }, [onUnreadChange]);

  useEffect(() => {
    if (visible) {
      setLoading(true);
      loadNotifications().finally(() => setLoading(false));
    }
  }, [visible, loadNotifications]);

  // Real-time listener for incoming notifications
  useEffect(() => {
    const socket = socketService.getSocket();
    if (!socket) return;

    const handleNewNotification = (notification: AppNotificationItem) => {
      setNotifications((prev) => [notification, ...prev.filter((n) => (n.id || n._id) !== (notification.id || notification._id))]);
      setUnreadCount((c) => {
        const next = c + 1;
        onUnreadChange?.(next);
        return next;
      });
    };

    socket.on('notification:new', handleNewNotification);

    return () => {
      socket.off('notification:new', handleNewNotification);
    };
  }, [onUnreadChange]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadNotifications();
    setRefreshing(false);
  };

  const handleMarkAsRead = async (item: AppNotificationItem) => {
    if (item.read) return;
    const itemId = item.id || item._id;
    if (!itemId) return;

    try {
      setNotifications((prev) =>
        prev.map((n) => ((n.id || n._id) === itemId ? { ...n, read: true } : n))
      );
      setUnreadCount((c) => {
        const next = Math.max(0, c - 1);
        onUnreadChange?.(next);
        return next;
      });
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
      onUnreadChange?.(0);
      await markAllNotificationsReadApi();
    } catch {
      // Fallback
    }
  };

  const handleDelete = async (itemId: string) => {
    try {
      const target = notifications.find((n) => (n.id || n._id) === itemId);
      setNotifications((prev) => prev.filter((n) => (n.id || n._id) !== itemId));
      if (target && !target.read) {
        setUnreadCount((c) => {
          const next = Math.max(0, c - 1);
          onUnreadChange?.(next);
          return next;
        });
      }
      await deleteNotificationApi(itemId);
    } catch {
      // Fallback
    }
  };

  const handleCopyPromo = async (code: string) => {
    try {
      await Clipboard.setStringAsync(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2500);
    } catch {
      // Non-blocking
    }
  };

  const handleClaimOffer = async (item: AppNotificationItem) => {
    const itemId = item.id || item._id;
    if (itemId && !item.read) {
      handleMarkAsRead(item);
    }
    onClose();

    // Compose inquiry message — everything happens directly in chat
    const initialMessage = `Hi! I saw the "${item.title}" offer. Could you please give me more details?`;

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
    const isOffer = item.actionType === 'CLAIM_OFFER' || item.actionType === 'PROMO_CODE' || item.type === 'OFFER';
    const itemId = item.id || item._id || '';

    return (
      <View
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
            borderColor: !item.read
              ? colors.primary.default
              : isDark
              ? colors.border.default
              : colors.border.default,
            borderRadius: radius.lg,
          },
        ]}
      >
        <View style={styles.cardHeader}>
          <View style={styles.badgeRow}>
            {/* Category / Action icon */}
            <View
              style={[
                styles.iconCircle,
                {
                  backgroundColor: isOffer
                    ? themeColors.amber[500] + '22'
                    : colors.primary.default + '22',
                },
              ]}
            >
              <Ionicons
                name={isOffer ? 'gift-outline' : 'notifications-outline'}
                size={16}
                color={isOffer ? themeColors.amber[500] : colors.primary.default}
              />
            </View>

            {/* Target Tier Tag if exclusive */}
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
                  {item.targetTier} EXCLUSIVE
                </Text>
              </View>
            )}

            {!item.read && (
              <View style={[styles.newDot, { backgroundColor: colors.primary.default }]} />
            )}
          </View>

          {/* Time & Delete button */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={[styles.cardTime, { color: colors.text.muted }]}>
              {formatConversationTimestamp(item.createdAt)}
            </Text>
            <TouchableOpacity
              onPress={() => handleDelete(itemId)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="trash-outline" size={14} color={colors.text.muted} />
            </TouchableOpacity>
          </View>
        </View>

        <Text
          style={[
            styles.cardTitle,
            {
              color: colors.text.primary,
              fontFamily: typography.fontFamily.bold,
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

        {/* Action Button: Inquire / Chat in Support */}
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => handleClaimOffer(item)}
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
      </View>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" transparent presentationStyle="overFullScreen">
      <View style={styles.overlay}>
        <View
          style={[
            styles.sheetContainer,
            {
              backgroundColor: colors.background.primary,
              borderTopLeftRadius: radius.xl,
              borderTopRightRadius: radius.xl,
            },
          ]}
        >
          {/* Header */}
          <View
            style={[
              styles.header,
              {
                borderBottomColor: colors.border.default,
              },
            ]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View
                style={[
                  styles.headerIconCircle,
                  { backgroundColor: colors.primary.default + '20' },
                ]}
              >
                <Ionicons name="notifications" size={18} color={colors.primary.default} />
              </View>
              <View>
                <Text
                  style={[
                    styles.headerTitle,
                    { color: colors.text.primary, fontFamily: typography.fontFamily.bold },
                  ]}
                >
                  Notification Hub
                </Text>
                <Text style={[styles.headerSubtitle, { color: colors.text.muted }]}>
                  {unreadCount > 0
                    ? `${unreadCount} unread update${unreadCount > 1 ? 's' : ''}`
                    : 'All caught up'}
                </Text>
              </View>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              {unreadCount > 0 && (
                <TouchableOpacity
                  onPress={handleMarkAllRead}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text
                    style={[
                      styles.markAllText,
                      { color: colors.primary.default, fontFamily: typography.fontFamily.medium },
                    ]}
                  >
                    Mark all read
                  </Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                onPress={onClose}
                style={[
                  styles.closeBtn,
                  {
                    backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
                    borderRadius: radius.full,
                  },
                ]}
              >
                <Ionicons name="close" size={18} color={colors.text.primary} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Filter Pills */}
          <View style={styles.filterRow}>
            {(['ALL', 'UNREAD'] as const).map((filter) => {
              const active = activeFilter === filter;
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
                    {filter === 'ALL' ? `All (${notifications.length})` : `Unread (${unreadCount})`}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* List or Loading */}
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
                <Ionicons name="notifications-off-outline" size={36} color={colors.text.muted} />
              </View>
              <Text
                style={[
                  styles.emptyTitle,
                  { color: colors.text.primary, fontFamily: typography.fontFamily.bold },
                ]}
              >
                No Notifications Found
              </Text>
              <Text style={[styles.emptySubtitle, { color: colors.text.muted }]}>
                {activeFilter === 'UNREAD'
                  ? 'You have read all your notifications.'
                  : 'You have no notifications right now.'}
              </Text>
            </View>
          ) : (
            <FlatList
              data={filteredList}
              keyExtractor={(item) => item.id || item._id || String(Math.random())}
              keyboardShouldPersistTaps="always"
              renderItem={renderItem}
              contentContainerStyle={styles.listContent}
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
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  sheetContainer: {
    height: '84%',
    width: '100%',
    paddingBottom: 24,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
  },
  headerIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 16,
  },
  headerSubtitle: {
    fontSize: 11,
    marginTop: 1,
  },
  markAllText: {
    fontSize: 12,
  },
  closeBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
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
    paddingBottom: 20,
    paddingTop: 6,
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
    width: 26,
    height: 26,
    borderRadius: 13,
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
  newDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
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
    marginBottom: 10,
  },
  promoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderStyle: 'dashed',
    marginBottom: 10,
  },
  promoCodeText: {
    fontSize: 13,
    letterSpacing: 1,
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  copyBtnText: {
    color: themeColors.white,
    fontSize: 11,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    marginTop: 2,
  },
  actionButtonText: {
    color: themeColors.white,
    fontSize: 13,
  },
});

