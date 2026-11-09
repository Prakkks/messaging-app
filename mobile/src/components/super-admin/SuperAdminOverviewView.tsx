import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  FlatList,
  Pressable,
  TextInput,
  RefreshControl,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import { useTheme, colors as themeColors } from '../../theme/index';
import { useAuthStore } from '../../store/auth.store';
import { usePresenceStore } from '../../store/presence.store';
import { AppRoutes } from '../../constants/routes';
import { Avatar } from '../common/Avatar';
import { ActiveNowStoryBar } from '../common/ActiveNowStoryBar';
import { MovingStripeBanner } from '../common/MovingStripeBanner';
import { useCompanyTickerItems } from '../../hooks/useCompanyTickerItems';
import { NewChatModal } from '../conversation/NewChatModal';
import { useSwipeTabs } from '../navigation/SwipeableTabs';
import {
  getInitials,
  formatConversationTimestamp,
  formatName,
  formatSeenStatusTimestamp,
} from '../../utils/formatters';
import {
  getCustomerRank,
  CUSTOMER_POINT_FILTERS,
  matchesCustomerPointFilter,
  type CustomerPointFilterKey,
} from '../../constants/points';
import {
  fetchConversationsListApi,
  fetchConversationStatsApi,
  type ConversationStatsResponse,
} from '../../api/conversation.api';
import { socketService } from '../../services/socket.service';
import type { SuperAdminRoleContext } from '../../types/app.types';
import type { ConversationItem, TicketStatus } from '../../types/message.types';

export function SuperAdminOverviewView() {
  const { colors, typography, radius, mode } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const isDark = mode === 'dark';
  const { setSwipeEnabled } = useSwipeTabs();

  const currentUser = useAuthStore((s) => s.user);
  const initData = useAuthStore((s) => s.initData);
  const tickerItems = useCompanyTickerItems();
  const activeUsers = usePresenceStore((s) => s.activeUsers);
  const roleContext = initData?.roleContext as SuperAdminRoleContext | undefined;

  const [filter, setFilter] = useState<CustomerPointFilterKey>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [totalThreads, setTotalThreads] = useState(0);
  const [stats, setStats] = useState<ConversationStatsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [typingStatus, setTypingStatus] = useState<Record<string, boolean>>({});
  const typingTimeoutsRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const [newChatModalVisible, setNewChatModalVisible] = useState(false);

  const bottomBarPadding = Math.max(insets.bottom, 12) + 84;
  const INBOX_PAGE_SIZE = 10;

  const loadData = useCallback(async (targetPage = 1, append = false) => {
    try {
      const [convsRes, statsRes] = await Promise.all([
        fetchConversationsListApi({ page: targetPage, limit: INBOX_PAGE_SIZE }),
        targetPage === 1 ? fetchConversationStatsApi().catch(() => null) : Promise.resolve(null),
      ]);
      const incoming = convsRes.conversations || [];
      setConversations((prev) => {
        if (!append) return incoming;
        const seen = new Set(prev.map((c) => c.id || (c as any)._id));
        const nextItems = incoming.filter((c) => !seen.has(c.id || (c as any)._id));
        return [...prev, ...nextItems];
      });
      setPage(targetPage);
      const total = typeof convsRes.total === 'number' ? convsRes.total : incoming.length;
      setTotalThreads(total);
      setHasMore(targetPage * INBOX_PAGE_SIZE < total && incoming.length === INBOX_PAGE_SIZE);
      if (statsRes) setStats(statsRes);
    } catch (err: any) {
      console.warn('[SuperAdminOverviewView] Failed to load data:', err?.message);
    }
  }, []);

  const handleLoadMore = useCallback(async () => {
    if (isLoading || loadingMore || isRefreshing || !hasMore) return;
    setLoadingMore(true);
    try {
      await loadData(page + 1, true);
    } finally {
      setLoadingMore(false);
    }
  }, [isLoading, loadingMore, isRefreshing, hasMore, page, loadData]);

  const isInitialFocusRef = useRef(true);

  useEffect(() => {
    setIsLoading(true);
    loadData(1, false).finally(() => setIsLoading(false));
  }, [loadData]);

  // Reload when returning from conversation screen so read/seen state is fresh
  useFocusEffect(
    useCallback(() => {
      if (isInitialFocusRef.current) {
        isInitialFocusRef.current = false;
        return;
      }
      loadData(1, false);
    }, [loadData])
  );

  // Real-time socket event subscription for live communications
  useEffect(() => {
    let isMounted = true;
    let activeSocket: ReturnType<typeof socketService.getSocket> = null;
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleRefresh = () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => {
        if (isMounted) loadData(1, false);
      }, 300);
    };

    const handleUpdate = (payload?: any) => {
      if (payload?.conversationId) {
        let foundInList = false;
        setConversations((prev) =>
          prev.map((c) => {
            if (c.id !== payload.conversationId && (c as any)._id !== payload.conversationId) {
              return c;
            }
            foundInList = true;
            const isCustomerReadEvent = payload.readAt && payload.readerRole === 'CUSTOMER';
            const isCustomerDeliveredEvent =
              payload.deliveredAt && payload.recipientRole === 'CUSTOMER';
            const isAdminReadEvent =
              payload.readAt &&
              (payload.readerRole === 'ADMIN' || payload.readerRole === 'SUPER_ADMIN');
            const newContent = payload.lastMessage ?? payload.content;
            const newAt = payload.lastMessageAt ?? payload.createdAt;
            return {
              ...c,
              ...(typeof payload.unreadByAdmin === 'number'
                ? { unreadByAdmin: payload.unreadByAdmin }
                : isAdminReadEvent
                ? { unreadByAdmin: 0 }
                : payload.senderRole === 'CUSTOMER'
                ? { unreadByAdmin: (c.unreadByAdmin || 0) + 1 }
                : {}),
              ...(newContent ? { lastMessage: newContent } : {}),
              ...(newAt ? { lastMessageAt: newAt } : {}),
              ...(payload.senderId ? { lastMessageSenderId: payload.senderId } : {}),
              ...(payload.senderRole ? { lastMessageSenderRole: payload.senderRole } : {}),
              ...(typeof payload.lastMessageIsDelivered === 'boolean'
                ? { lastMessageIsDelivered: payload.lastMessageIsDelivered }
                : isCustomerDeliveredEvent || isCustomerReadEvent
                ? { lastMessageIsDelivered: true }
                : {}),
              ...(typeof payload.lastMessageIsRead === 'boolean'
                ? { lastMessageIsRead: payload.lastMessageIsRead }
                : isCustomerReadEvent
                ? { lastMessageIsRead: true }
                : {}),
              ...(payload.lastMessageReadAt
                ? { lastMessageReadAt: payload.lastMessageReadAt }
                : isCustomerReadEvent
                ? { lastMessageReadAt: payload.readAt, customerReadAt: payload.readAt }
                : {}),
            };
          })
        );
        if (!foundInList) {
          scheduleRefresh();
        }
        return;
      }
      scheduleRefresh();
    };

    const handleTypingUpdate = (payload: { conversationId: string; userId: string; isTyping: boolean }) => {
      if (payload.userId === currentUser?.userId) return;
      const convId = payload.conversationId;

      if (typingTimeoutsRef.current[convId]) {
        clearTimeout(typingTimeoutsRef.current[convId]);
        delete typingTimeoutsRef.current[convId];
      }

      if (payload.isTyping) {
        setTypingStatus((prev) => ({ ...prev, [convId]: true }));
        typingTimeoutsRef.current[convId] = setTimeout(() => {
          setTypingStatus((prev) => {
            const next = { ...prev };
            delete next[convId];
            return next;
          });
        }, 5000);
      } else {
        setTypingStatus((prev) => {
          const next = { ...prev };
          delete next[convId];
          return next;
        });
      }
    };

    const setupSocketListeners = async () => {
      const socket = socketService.getSocket() || (await socketService.connect());
      if (!socket || !isMounted) return;
      activeSocket = socket;
      socket.on('conversation:updated', handleUpdate);
      socket.on('conversation:delivered', handleUpdate);
      socket.on('conversation:read', handleUpdate);
      socket.on('message:new', handleUpdate);
      socket.on('broadcast:sent', handleUpdate);
      socket.on('typing:update', handleTypingUpdate);
    };

    void setupSocketListeners();

    return () => {
      isMounted = false;
      if (refreshTimer) clearTimeout(refreshTimer);
      if (activeSocket) {
        activeSocket.off('conversation:updated', handleUpdate);
        activeSocket.off('conversation:delivered', handleUpdate);
        activeSocket.off('conversation:read', handleUpdate);
        activeSocket.off('message:new', handleUpdate);
        activeSocket.off('broadcast:sent', handleUpdate);
        activeSocket.off('typing:update', handleTypingUpdate);
      }
      Object.values(typingTimeoutsRef.current).forEach((t) => clearTimeout(t));
    };
  }, [loadData, currentUser?.userId]);

  const onRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await loadData();
    setIsRefreshing(false);
  }, [loadData]);

  // Map real conversations from backend
  const displayThreads = useMemo(() => {
    if (conversations.length > 0) {
      return conversations.map((c: any) => {
        const isInternalAdminConv = c.type === 'INTERNAL' || c.type === 'ADMIN_INTERNAL';

        const myUserId = currentUser?.userId || currentUser?.id || '';
        const myUsername = currentUser?.username || '';

        let partner: any = null;
        if (isInternalAdminConv && Array.isArray(c.participants) && c.participants.length > 0) {
          partner =
            c.participants.find((p: any) => {
              const pid = p?.id || p?._id || '';
              const isSelfById = Boolean(myUserId && pid && pid === myUserId);
              const isSelfByUsername = Boolean(myUsername && p?.username && p.username === myUsername);
              return !isSelfById && !isSelfByUsername;
            }) || c.participants[0];
        }

        if (!partner) {
          partner = c.customer || (typeof c.customerId === 'object' && c.customerId !== null ? c.customerId : null);
        }

        const isMe =
          (Boolean(myUserId) && (partner?.id === myUserId || partner?._id === myUserId)) ||
          (Boolean(myUsername) && partner?.username === myUsername);
        const isSuperAdmin = partner?.role === 'SUPER_ADMIN';
        const isAdmin = partner?.role === 'ADMIN' || isSuperAdmin || isInternalAdminConv;

        let custName = partner?.displayName || (isSuperAdmin ? 'Super Admin' : isAdmin ? 'Admin Staff' : 'Customer');
        if (isMe) {
          custName = `${custName} (You)`;
        }

        const custHandle = partner?.username
          ? `@${partner.username}`
          : typeof c.customerId === 'string'
          ? `@${c.customerId.slice(-6)}`
          : isSuperAdmin ? '@superadmin' : isAdmin ? '@staff' : '@customer';

        const rawCustId = typeof c.customerId === 'string'
          ? c.customerId
          : (partner?.id || partner?._id || '');

        const customerPoints =
          (partner as any)?.customerPoints ??
          (c.customer as any)?.customerPoints ??
          (typeof c.customerId === 'object' && c.customerId !== null ? (c.customerId as any).customerPoints : 0) ??
          0;
        const rank = getCustomerRank(customerPoints, isDark);

        const senderRole = c.lastMessageSenderRole || c.lastMessageId?.senderRole;
        const senderId = c.lastMessageSenderId || c.lastMessageId?.senderId;
        const lastMessageFromStaff = isInternalAdminConv
          ? senderId === currentUser?.userId
          : senderRole === 'ADMIN' || senderRole === 'SUPER_ADMIN';
        const isPartnerOnline = activeUsers.some((u) => u.userId === rawCustId);
        const lastMessageIsRead = Boolean(
          c.lastMessageIsRead ?? c.lastMessageId?.isRead ?? false
        );
        const lastMessageIsDelivered = Boolean(
          c.lastMessageIsDelivered ?? c.lastMessageId?.isDelivered ?? lastMessageIsRead ?? isPartnerOnline
        );
        const lastMessageReadAt =
          c.lastMessageReadAt || c.lastMessageId?.readAt || c.customerReadAt || c.lastMessageAt;

        return {
          id: c.id || c._id,
          customerName: custName,
          customerId: custHandle,
          lastMessage: c.lastMessage || c.lastMessageId?.content || 'Conversation started',
          timestamp: formatConversationTimestamp(c.lastMessageAt || c.createdAt),
          unreadCount: c.unreadByAdmin ?? 0,
          lastMessageFromStaff,
          lastMessageIsDelivered,
          lastMessageIsRead,
          lastMessageReadAt,
          customerPoints,
          rank,
          status: ((c.status || 'open').toLowerCase() as TicketStatus) || 'open',
          avatarKey: partner?.avatarKey,
          rawCustomerId: rawCustId,
          isSuperAdmin,
          isAdmin,
          isMe,
        };
      });
    }

    return [];
  }, [conversations, currentUser, activeUsers, isDark]);

  const filteredThreads = useMemo(() => {
    return displayThreads.filter((t) => {
      if (filter !== 'all') {
        if (t.isAdmin || t.isSuperAdmin) return false;
        if (!matchesCustomerPointFilter(t.customerPoints, filter)) {
          return false;
        }
      }

      if (searchQuery.trim().length > 0) {
        const q = searchQuery.toLowerCase();
        return (
          t.customerName.toLowerCase().includes(q) ||
          t.customerId.toLowerCase().includes(q) ||
          t.lastMessage.toLowerCase().includes(q)
        );
      }

      return true;
    });
  }, [displayThreads, filter, searchQuery]);

  const handleOpenThread = (thread: typeof displayThreads[0]) => {
    setConversations((prev) =>
      prev.map((c) =>
        c.id === thread.id || (c as any)._id === thread.id
          ? { ...c, unreadByAdmin: 0 }
          : c
      )
    );
    router.push({
      pathname: AppRoutes.CONVERSATION as any,
      params: {
        conversationId: thread.id,
        customerId: thread.rawCustomerId,
        userName: thread.customerName,
        partnerRole: thread.isSuperAdmin ? 'SUPER_ADMIN' : thread.isAdmin ? 'ADMIN' : 'CUSTOMER',
      },
    });
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background.primary }]}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />

      <SafeAreaView edges={['top']} style={{ flex: 1 }}>
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={[styles.superTitle, { color: colors.text.muted, fontFamily: typography.fontFamily.medium }]}>
              ADMIN PANEL
            </Text>
            <Text style={[styles.title, { color: colors.text.primary, fontFamily: typography.fontFamily.bold }]}>
              All Communications
            </Text>
          </View>
        </View>

        {/* Thin Live Updates Slider Banner */}
        {tickerItems.length > 0 && (
          <View style={{ paddingHorizontal: 16, marginBottom: 8 }}>
            <MovingStripeBanner
              items={tickerItems}
              badgeLabel="UPDATES"
              badgeIcon="megaphone"
              durationMs={34000}
            />
          </View>
        )}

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
              placeholder="Search conversations, customers across platform..."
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

        {/* Quick Customer Points Filter Pills */}
        {/* <View
          style={{ marginVertical: 4 }}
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
            style={{ flexGrow: 0 }}
            contentContainerStyle={styles.filterRow}
            onTouchStart={() => setSwipeEnabled?.(false)}
            onTouchEnd={() => setSwipeEnabled?.(true)}
            onTouchCancel={() => setSwipeEnabled?.(true)}
            onScrollBeginDrag={() => setSwipeEnabled?.(false)}
            onScrollEndDrag={() => setSwipeEnabled?.(true)}
            onMomentumScrollEnd={() => setSwipeEnabled?.(true)}
          >
            {CUSTOMER_POINT_FILTERS.map((tab) => {
              const active = filter === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => setFilter(tab.key)}
                  style={[
                    styles.filterPill,
                    {
                      backgroundColor: active ? colors.primary.default : colors.background.muted,
                      borderColor: active ? colors.primary.default : colors.border.default,
                      borderRadius: radius.full,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.filterText,
                      {
                        color: active ? colors.text.inverse : colors.text.secondary,
                        fontFamily: active ? typography.fontFamily.bold : typography.fontFamily.medium,
                      },
                    ]}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View> */}

          {/* Instagram-Inspired Active Now Story Reel */}
          <ActiveNowStoryBar />
  <Text style={[styles.sectionTitle, { color: colors.text.muted, fontFamily: typography.fontFamily.semiBold }]}>
            LIVE CHATS ({filter === 'all' && !searchQuery.trim() ? Math.max(totalThreads, filteredThreads.length) : filteredThreads.length})
          </Text>

        {/* Live Conversation Stream — Virtualized 10-at-a-time FlatList */}
        {isLoading && !isRefreshing ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="small" color={colors.primary.default} />
            <Text style={[styles.emptyText, { color: colors.text.muted, fontFamily: typography.fontFamily.medium }]}>
              Loading live inquiries...
            </Text>
          </View>
        ) : (
          <FlatList
            style={{ flex: 1 }}
            data={filteredThreads}
            keyExtractor={(thread) => thread.id}
            keyboardShouldPersistTaps="always"
            contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomBarPadding }]}
            showsVerticalScrollIndicator={false}
            initialNumToRender={10}
            maxToRenderPerBatch={10}
            windowSize={5}
            removeClippedSubviews={Platform.OS === 'android'}
            onEndReached={handleLoadMore}
            onEndReachedThreshold={0.35}
            refreshControl={
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={onRefresh}
                tintColor={colors.primary.default}
              />
            }
            ListEmptyComponent={
              <View style={styles.emptyWrap}>
                <Ionicons name="chatbubbles-outline" size={36} color={colors.text.muted} />
                <Text style={[styles.emptyText, { color: colors.text.muted, fontFamily: typography.fontFamily.medium }]}>
                  No conversations found.
                </Text>
              </View>
            }
            ListFooterComponent={
              loadingMore ? (
                <View style={{ paddingVertical: 14, alignItems: 'center' }}>
                  <ActivityIndicator size="small" color={colors.primary.default} />
                </View>
              ) : undefined
            }
            renderItem={({ item: thread }) => (
              <Pressable
                onPress={() => handleOpenThread(thread)}
                style={({ pressed }) => [
                  styles.threadCard,
                  {
                    backgroundColor: colors.background.card,
                    borderColor: colors.border.default,
                    borderRadius: radius.xl,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <View
                  style={[
                    styles.avatarBox,
                    (thread.isSuperAdmin || thread.isAdmin) && [
                      styles.adminAvatarWrapper,
                      { borderColor: thread.isSuperAdmin ? colors.badge.amber : colors.badge.purple },
                    ],
                  ]}
                >
                  <Avatar
                    avatarKey={thread.avatarKey}
                    name={thread.customerName}
                    size={44}
                    borderRadius={14}
                  />
                  {thread.unreadCount > 0 && <View style={[styles.unreadDot, { backgroundColor: colors.status.unread }]} />}
                </View>

                <View style={{ flex: 1, marginLeft: 12 }}>
                  <View style={styles.topRow}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, marginRight: 8 }}>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.customerName,
                          {
                            color: colors.text.primary,
                            fontFamily: thread.unreadCount > 0 ? typography.fontFamily.bold : typography.fontFamily.semiBold,
                          },
                        ]}
                      >
                        {formatName(thread.customerName)}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.timestamp,
                        {
                          color: thread.unreadCount > 0 ? colors.status.unread : colors.text.muted,
                          fontFamily: thread.unreadCount > 0 ? typography.fontFamily.bold : typography.fontFamily.regular,
                        },
                      ]}
                    >
                      {thread.timestamp}
                    </Text>
                  </View>

                  {typingStatus[thread.id] ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2 }}>
                      <Ionicons name="chatbubble-ellipses" size={13} color={colors.status.online} style={{ marginRight: 4 }} />
                      <Text
                        style={[
                          styles.lastMsg,
                          {
                            color: colors.status.online,
                            fontFamily: typography.fontFamily.semiBold,
                          },
                        ]}
                      >
                        typing...
                      </Text>
                    </View>
                  ) : (
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2 }}>
                      {thread.lastMessageFromStaff && (
                        <Ionicons
                          name={
                            thread.lastMessageIsRead || thread.lastMessageIsDelivered
                              ? 'checkmark-done'
                              : 'checkmark'
                          }
                          size={14}
                          color={thread.lastMessageIsRead ? colors.primary.default : colors.text.muted}
                          style={{ marginRight: 4 }}
                        />
                      )}
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.lastMsg,
                          {
                            flex: 1,
                            marginTop: 0,
                            color: thread.unreadCount > 0 ? colors.text.primary : colors.text.secondary,
                            fontFamily: thread.unreadCount > 0 ? typography.fontFamily.bold : typography.fontFamily.regular,
                          },
                        ]}
                      >
                        {thread.lastMessageFromStaff ? `You: ${thread.lastMessage}` : thread.lastMessage}
                      </Text>
                      {thread.lastMessageFromStaff && (
                        <Text
                          style={{
                            fontSize: 10.5,
                            marginLeft: 6,
                            color: thread.lastMessageIsRead ? colors.primary.default : colors.text.muted,
                            fontFamily: thread.lastMessageIsRead
                              ? typography.fontFamily.semiBold
                              : typography.fontFamily.regular,
                          }}
                        >
                          {thread.lastMessageIsRead
                            ? 'Seen'
                            : thread.lastMessageIsDelivered
                            ? 'Delivered'
                            : 'Sent'}
                        </Text>
                      )}
                    </View>
                  )}
                </View>

                <View style={{ alignItems: 'flex-end', justifyContent: 'center', marginLeft: 8 }}>
                  {thread.unreadCount > 0 ? (
                    <View style={[styles.unreadBadge, { backgroundColor: colors.status.unread }]}>
                      <Text style={[styles.unreadBadgeText, { fontFamily: typography.fontFamily.bold }]}>
                        {thread.unreadCount}
                      </Text>
                    </View>
                  ) : (
                    <Ionicons name="chevron-forward" size={16} color={colors.text.muted} />
                  )}
                </View>
              </Pressable>
            )}
          />
        )}
      </SafeAreaView>

      {/* Start New Conversation Floating Action Button (+ FAB) */}
      <View
        style={[
          styles.fabContainer,
          { bottom: bottomBarPadding + 14 },
        ]}
      >
        <Pressable
          onPress={() => setNewChatModalVisible(true)}
          style={[
            styles.mainFab,
            {
              backgroundColor: colors.primary.default,
              borderRadius: 26,
            },
          ]}
          accessibilityLabel="Start new conversation"
        >
          <Ionicons name="chatbubble-ellipses" size={22} color={colors.text.inverse} />
        </Pressable>
      </View>

      {/* New Conversation Member Picker Modal */}
      <NewChatModal
        visible={newChatModalVisible}
        onClose={() => setNewChatModalVisible(false)}
        onSelectUser={(member) => {
          setNewChatModalVisible(false);
          router.push({
            pathname: AppRoutes.CONVERSATION as any,
            params: {
              userId: member.id,
              userName: member.displayName || member.username,
              customerId: member.role === 'CUSTOMER' ? ((member as any).customerId || member.id) : undefined,
              partnerRole: member.role,
            },
          });
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 6,
  },
  superTitle: { fontSize: 11, letterSpacing: 0.8 },
  title: { fontSize: 22, marginTop: 2 },
  searchBarWrap: { paddingHorizontal: 16, marginVertical: 8 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    height: 42,
    borderWidth: 1,
  },
  searchInput: { flex: 1, fontSize: 13, padding: 0 },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    paddingRight: 28,
    marginBottom: 8,
    gap: 8,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderWidth: 1,
  },
  filterText: {
    fontSize: 11,
    letterSpacing: 0.3,
  },
  rankBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
    borderWidth: 1,
  },
  rankBadgeText: {
    fontSize: 10,
  },
  scrollContent: { paddingHorizontal: 16, paddingTop: 4 },
  metricsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
    marginTop: 4,
  },
  metricCard: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderWidth: 1,
    alignItems: 'center',
  },
  metricIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  metricVal: {
    fontSize: 16,
    marginBottom: 1,
  },
  metricLabel: {
    fontSize: 10,
  },
  sectionTitle: { fontSize: 11, letterSpacing: 0.8, marginBottom: 10, marginTop: 6 , marginHorizontal:18},
  loadingWrap: {
    paddingVertical: 40,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  emptyWrap: {
    paddingVertical: 60,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  emptyText: {
    fontSize: 13,
  },
  threadCard: {
    flexDirection: 'row',
    padding: 12,
    borderWidth: 1,
    marginBottom: 10,
    alignItems: 'center',
  },
  avatarBox: {
    position: 'relative',
  },
  adminAvatarWrapper: {
    borderWidth: 1.5,
    borderRadius: 16,
    padding: 1.5,
  },
  adminMiniBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    backgroundColor: themeColors.purple[500],
    borderRadius: 7,
    width: 15,
    height: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: themeColors.white,
  },
  superAdminPill: {
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    borderColor: 'rgba(245, 158, 11, 0.35)',
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  superAdminPillText: {
    color: themeColors.amber[600],
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  unreadDot: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: themeColors.white,
  },
  adminPill: {
    backgroundColor: 'rgba(139, 92, 246, 0.14)',
    borderColor: 'rgba(139, 92, 246, 0.35)',
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  adminPillText: {
    color: themeColors.purple[500],
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  customerName: { fontSize: 15 },
  timestamp: { fontSize: 11 },
  customerId: { fontSize: 11, marginTop: 1 },
  lastMsg: { fontSize: 13, marginTop: 3 },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  unreadBadgeText: {
    color: themeColors.white,
    fontSize: 10,
  },
  fabContainer: {
    position: 'absolute',
    right: 20,
    zIndex: 999,
    alignItems: 'flex-end',
  },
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
});

