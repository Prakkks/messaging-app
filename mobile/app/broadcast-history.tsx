import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Pressable,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTheme, colors as themeColors } from '../src/theme/index';
import { AppRoutes } from '../src/constants/routes';
import { socketService } from '../src/services/socket.service';
import { formatChatBubbleTimestamp } from '../src/utils/formatters';
import {
  fetchBroadcastHistoryApi,
  deleteBroadcastHistoryApi,
  type BroadcastHistoryItem,
  type BroadcastHistoryPagination,
} from '../src/api/broadcast.api';

const PAGE_SIZE = 15;

export default function BroadcastHistoryScreen() {
  const { colors, typography, radius, mode } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const isDark = mode === 'dark';

  const [history, setHistory] = useState<BroadcastHistoryItem[]>([]);
  const [activeFilter, setActiveFilter] = useState<'ALL' | 'NOTIFICATION' | 'MESSAGE'>('ALL');
  const [pagination, setPagination] = useState<BroadcastHistoryPagination>({
    page: 1,
    limit: PAGE_SIZE,
    total: 0,
    totalPages: 1,
    hasMore: false,
  });
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  const loadHistoryPage = useCallback(
    async (pageToLoad = 1, append = false, channelFilter = activeFilter) => {
      if (pageToLoad === 1 && !append) {
        setIsLoading(true);
      } else {
        setIsLoadingMore(true);
      }

      try {
        const res = await fetchBroadcastHistoryApi({
          page: pageToLoad,
          limit: PAGE_SIZE,
          channel: channelFilter === 'ALL' ? undefined : channelFilter,
        });

        setHistory((prev) => {
          if (!append) return res.items;
          const existingIds = new Set(prev.map((i) => i.id || (i as any)._id));
          const fresh = res.items.filter((i) => !existingIds.has(i.id || (i as any)._id));
          return [...prev, ...fresh];
        });
        setPagination(res.pagination);
      } catch {
        if (!append) setHistory([]);
      } finally {
        setIsLoading(false);
        setIsLoadingMore(false);
      }
    },
    [activeFilter]
  );

  useEffect(() => {
    void loadHistoryPage(1, false, activeFilter);
  }, [activeFilter, loadHistoryPage]);

  useEffect(() => {
    let isMounted = true;
    let activeSocket: ReturnType<typeof socketService.getSocket> = null;

    const handleBroadcastSent = () => {
      if (isMounted) void loadHistoryPage(1, false, activeFilter);
    };

    const setupSocket = async () => {
      const socket = socketService.getSocket() || (await socketService.connect());
      if (!socket || !isMounted) return;
      activeSocket = socket;
      socket.on('broadcast:sent', handleBroadcastSent);
    };

    void setupSocket();

    return () => {
      isMounted = false;
      if (activeSocket) {
        activeSocket.off('broadcast:sent', handleBroadcastSent);
      }
    };
  }, [activeFilter, loadHistoryPage]);

  const onRefresh = async () => {
    setIsRefreshing(true);
    await loadHistoryPage(1, false, activeFilter);
    setIsRefreshing(false);
  };

  const handleLoadMore = () => {
    if (isLoading || isLoadingMore || !pagination.hasMore) return;
    void loadHistoryPage(pagination.page + 1, true, activeFilter);
  };

  const handleResendPress = (item: BroadcastHistoryItem) => {
    const rawGroupId =
      typeof item.targetGroupId === 'object' && item.targetGroupId !== null
        ? (item.targetGroupId as any).id || (item.targetGroupId as any)._id
        : item.targetGroupId;

    const rawCustomerIds = Array.isArray(item.targetFilters?.customerIds)
      ? item.targetFilters!.customerIds!
          .map((cid: any) => (typeof cid === 'string' ? cid : cid?.id || cid?._id || ''))
          .filter(Boolean)
          .join(',')
      : undefined;

    router.push({
      pathname: AppRoutes.BROADCAST_COMPOSE as any,
      params: {
        title: item.title,
        content: item.content,
        ...(item.channel ? { channel: item.channel } : {}),
        ...(rawGroupId ? { groupId: String(rawGroupId) } : {}),
        ...(item.targetTier ? { targetTier: String(item.targetTier) } : {}),
        ...(rawCustomerIds ? { recipientIds: rawCustomerIds } : {}),
      },
    });
  };

  const handleDeletePress = (item: BroadcastHistoryItem) => {
    const itemId = item.id || (item as any)._id;
    Alert.alert(
      'Remove from Archive',
      `Delete "${item.title}" from the broadcast archive?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteBroadcastHistoryApi(itemId);
              setHistory((prev) => prev.filter((b) => (b.id || (b as any)._id) !== itemId));
              setPagination((prev) => ({
                ...prev,
                total: Math.max(0, prev.total - 1),
              }));
            } catch {
              Alert.alert('Error', 'Failed to delete archive item. Please try again.');
            }
          },
        },
      ],
    );
  };

  /**
   * Minimalist Status Color System:
   * - SCHEDULED / SENDING -> Blue
   * - SENT                -> Green
   * - CANCELLED / FAILED  -> Red
   */
  const getStatusTheme = (status?: string) => {
    const normalized = (status || 'SENT').toUpperCase();
    if (normalized === 'SCHEDULED' || normalized === 'SENDING') {
      return {
        label: normalized === 'SCHEDULED' ? 'Scheduled' : 'Sending',
        accent: themeColors.blue[500],
        border: isDark ? 'rgba(59, 130, 246, 0.35)' : 'rgba(59, 130, 246, 0.28)',
        surface: isDark ? 'rgba(59, 130, 246, 0.07)' : 'rgba(59, 130, 246, 0.04)',
      };
    }
    if (normalized === 'CANCELLED' || normalized === 'FAILED') {
      return {
        label: normalized === 'CANCELLED' ? 'Cancelled' : 'Failed',
        accent: colors.status.error,
        border: isDark ? 'rgba(239, 68, 68, 0.35)' : 'rgba(239, 68, 68, 0.28)',
        surface: isDark ? 'rgba(239, 68, 68, 0.07)' : 'rgba(239, 68, 68, 0.04)',
      };
    }
    return {
      label: 'Sent',
      accent: colors.status.success,
      border: isDark ? 'rgba(16, 185, 129, 0.32)' : 'rgba(16, 185, 129, 0.25)',
      surface: isDark ? 'rgba(16, 185, 129, 0.06)' : 'rgba(16, 185, 129, 0.03)',
    };
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.container, { backgroundColor: colors.background.primary }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      {/* Top Header Bar */}
      <View style={[styles.headerBar, { borderBottomColor: colors.border.default }]}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={12}
          style={[styles.backBtn, { backgroundColor: colors.background.muted }]}
        >
          <Ionicons name="arrow-back" size={20} color={colors.text.primary} />
        </Pressable>

        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={[styles.headerTitle, { color: colors.text.primary, fontFamily: typography.fontFamily.bold }]}>
            Broadcast Archive
          </Text>
          <Text style={[styles.headerSubtitle, { color: colors.text.muted, fontFamily: typography.fontFamily.regular }]}>
            {pagination.total > 0 ? `${pagination.total} total • 30-day retention` : '30-day campaign history'}
          </Text>
        </View>

        <Pressable
          onPress={() => router.push(AppRoutes.BROADCAST_COMPOSE as any)}
          style={[styles.headerNewBtn, { backgroundColor: colors.primary.default, borderRadius: radius.full }]}
        >
          <Ionicons name="add" size={16} color={colors.text.inverse} style={{ marginRight: 3 }} />
          <Text style={[styles.headerNewBtnText, { fontFamily: typography.fontFamily.semiBold }]}>
            New
          </Text>
        </Pressable>
      </View>

      {/* Filter Bar + Minimal Color Legend */}
      <View style={[styles.filterBar, { borderBottomColor: colors.border.default }]}>
        <View style={styles.filterTabsRow}>
          {(
            [
              { key: 'ALL', label: 'All' },
              { key: 'NOTIFICATION', label: 'Notifications' },
              { key: 'MESSAGE', label: 'Messages' },
            ] as const
          ).map((tab) => {
            const isActive = activeFilter === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => setActiveFilter(tab.key)}
                style={[
                  styles.filterTabPill,
                  {
                    backgroundColor: isActive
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
                    styles.filterTabPillText,
                    {
                      color: isActive ? themeColors.white : colors.text.secondary,
                      fontFamily: isActive ? typography.fontFamily.semiBold : typography.fontFamily.medium,
                    },
                  ]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Minimal Status Color Key: Green = Sent, Blue = Scheduled, Red = Failed */}
        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: colors.status.success }]} />
            <Text style={[styles.legendText, { color: colors.text.muted, fontFamily: typography.fontFamily.regular }]}>
              Sent
            </Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: themeColors.blue[500] }]} />
            <Text style={[styles.legendText, { color: colors.text.muted, fontFamily: typography.fontFamily.regular }]}>
              Scheduled
            </Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: colors.status.error }]} />
            <Text style={[styles.legendText, { color: colors.text.muted, fontFamily: typography.fontFamily.regular }]}>
              Failed
            </Text>
          </View>
        </View>
      </View>

      {/* Broadcast Archive List */}
      {isLoading && !isRefreshing ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="small" color={colors.primary.default} />
          <Text style={[styles.loadingText, { color: colors.text.muted, fontFamily: typography.fontFamily.medium }]}>
            Loading archive...
          </Text>
        </View>
      ) : (
        <FlatList
          data={history}
          keyExtractor={(item) => item.id || (item as any)._id}
          keyboardShouldPersistTaps="always"
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={onRefresh}
              tintColor={colors.primary.default}
            />
          }
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.35}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: Math.max(insets.bottom, 20) + 24 },
          ]}
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <View style={[styles.emptyIconCircle, { backgroundColor: colors.background.muted }]}>
                <Ionicons name="archive-outline" size={34} color={colors.text.muted} />
              </View>
              <Text style={[styles.emptyTitle, { color: colors.text.primary, fontFamily: typography.fontFamily.semiBold }]}>
                No Broadcasts Yet
              </Text>
              <Text style={[styles.emptySubtitle, { color: colors.text.muted, fontFamily: typography.fontFamily.regular }]}>
                Sent and scheduled broadcasts will appear here for 30 days.
              </Text>
            </View>
          }
          ListFooterComponent={
            history.length > 0 ? (
              <View style={styles.paginationFooter}>
                {isLoadingMore ? (
                  <View style={styles.loadingMoreRow}>
                    <ActivityIndicator size="small" color={colors.primary.default} />
                    <Text style={[styles.footerMetaText, { color: colors.text.muted, fontFamily: typography.fontFamily.medium }]}>
                      Loading more...
                    </Text>
                  </View>
                ) : pagination.hasMore ? (
                  <Pressable
                    onPress={handleLoadMore}
                    style={({ pressed }) => [
                      styles.loadMoreBtn,
                      {
                        backgroundColor: colors.background.card,
                        borderColor: colors.border.default,
                        borderRadius: radius.full,
                        opacity: pressed ? 0.75 : 1,
                      },
                    ]}
                  >
                    <Text style={[styles.loadMoreBtnText, { color: colors.primary.default, fontFamily: typography.fontFamily.semiBold }]}>
                      Load More ({history.length} of {pagination.total})
                    </Text>
                    <Ionicons name="chevron-down" size={14} color={colors.primary.default} />
                  </Pressable>
                ) : (
                  <Text style={[styles.footerMetaText, { color: colors.text.muted, fontFamily: typography.fontFamily.regular }]}>
                    Showing all {history.length} broadcast{history.length === 1 ? '' : 's'}
                  </Text>
                )}
              </View>
            ) : undefined
          }
          renderItem={({ item }) => {
            const statusTheme = getStatusTheme(item.status);
            const isMessageChannel = item.channel === 'MESSAGE';
            const isScheduled = item.status === 'SCHEDULED';
            const timestampLabel = isScheduled && item.scheduledAt
              ? `Scheduled • ${formatChatBubbleTimestamp(item.scheduledAt)}`
              : formatChatBubbleTimestamp(item.sentAt || item.createdAt);

            return (
              <View
                style={[
                  styles.card,
                  {
                    backgroundColor: statusTheme.surface,
                    borderColor: statusTheme.border,
                    borderLeftColor: statusTheme.accent,
                    borderRadius: radius.lg,
                  },
                ]}
              >
                {/* Minimal Top Row: Channel Icon + Title on left, Status Dot + Label on right */}
                <View style={styles.cardTopRow}>
                  <View style={styles.titleRow}>
                    <Ionicons
                      name={isMessageChannel ? 'chatbubble-ellipses-outline' : 'notifications-outline'}
                      size={15}
                      color={statusTheme.accent}
                      style={{ marginRight: 6 }}
                    />
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.cardTitle,
                        { color: colors.text.primary, fontFamily: typography.fontFamily.semiBold },
                      ]}
                    >
                      {item.title}
                    </Text>
                  </View>

                  <View style={styles.statusIndicator}>
                    <View style={[styles.statusDot, { backgroundColor: statusTheme.accent }]} />
                    <Text
                      style={[
                        styles.statusLabel,
                        { color: statusTheme.accent, fontFamily: typography.fontFamily.semiBold },
                      ]}
                    >
                      {statusTheme.label}
                    </Text>
                  </View>
                </View>

                {/* Message Content */}
                <Text
                  numberOfLines={2}
                  style={[
                    styles.cardBody,
                    { color: colors.text.secondary, fontFamily: typography.fontFamily.regular },
                  ]}
                >
                  {item.content}
                </Text>

                {/* Minimalist Footer: Plain text metadata on left, compact actions on right */}
                <View style={styles.cardFooter}>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.metaSummaryText,
                      {
                        color: isScheduled ? statusTheme.accent : colors.text.muted,
                        fontFamily: isScheduled ? typography.fontFamily.medium : typography.fontFamily.regular,
                      },
                    ]}
                  >
                    {item.recipientCount} recipient{item.recipientCount === 1 ? '' : 's'} • {timestampLabel}
                    {item.promoCode ? ` • #${item.promoCode}` : ''}
                  </Text>

                  <View style={styles.actionButtonsRow}>
                    <Pressable
                      onPress={() => handleResendPress(item)}
                      hitSlop={8}
                      accessibilityLabel="Reuse broadcast template"
                      style={({ pressed }) => [
                        styles.iconActionBtn,
                        {
                          backgroundColor: colors.background.card,
                          borderColor: colors.border.default,
                          opacity: pressed ? 0.7 : 1,
                        },
                      ]}
                    >
                      <Ionicons name="repeat-outline" size={14} color={colors.text.secondary} />
                      <Text
                        style={[
                          styles.iconActionText,
                          { color: colors.text.secondary, fontFamily: typography.fontFamily.medium },
                        ]}
                      >
                        Reuse
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => handleDeletePress(item)}
                      hitSlop={8}
                      accessibilityLabel="Delete broadcast from archive"
                      style={({ pressed }) => [
                        styles.deleteIconBtn,
                        {
                          backgroundColor: colors.background.card,
                          borderColor: colors.border.default,
                          opacity: pressed ? 0.7 : 1,
                        },
                      ]}
                    >
                      <Ionicons name="trash-outline" size={14} color={colors.status.error} />
                    </Pressable>
                  </View>
                </View>
              </View>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 17,
    letterSpacing: -0.2,
  },
  headerSubtitle: {
    fontSize: 11.5,
    marginTop: 1,
  },
  headerNewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  headerNewBtnText: {
    color: themeColors.white,
    fontSize: 12.5,
  },
  filterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
    paddingVertical: 9,
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  filterTabsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  filterTabPill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  filterTabPillText: {
    fontSize: 12,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  legendText: {
    fontSize: 11,
  },
  listContent: {
    padding: 14,
    gap: 10,
  },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  loadingText: {
    marginTop: 10,
    fontSize: 13,
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 64,
    paddingHorizontal: 24,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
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
    lineHeight: 19,
  },
  card: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderLeftWidth: 3.5,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
    gap: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  cardTitle: {
    fontSize: 14.5,
    flex: 1,
    letterSpacing: -0.1,
  },
  statusIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusLabel: {
    fontSize: 11.5,
  },
  cardBody: {
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 10,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  metaSummaryText: {
    fontSize: 11.5,
    flex: 1,
  },
  actionButtonsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  iconActionText: {
    fontSize: 11.5,
  },
  deleteIconBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paginationFooter: {
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingMoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  loadMoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderWidth: 1,
  },
  loadMoreBtnText: {
    fontSize: 12.5,
  },
  footerMetaText: {
    fontSize: 12,
  },
});
