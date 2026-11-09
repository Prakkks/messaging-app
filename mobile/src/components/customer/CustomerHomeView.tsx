import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  RefreshControl,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import { useTheme, colors as themeColors } from '../../theme/index';
import { useAuthStore } from '../../store/auth.store';
import { usePresenceStore } from '../../store/presence.store';
import { socketService } from '../../services/socket.service';
import { fetchActiveConversationApi, fetchMessagesApi } from '../../api/conversation.api';
import { fetchCompanyInfoApi, type CompanyInfoData } from '../../api/company.api';
import { fetchNotificationsApi } from '../../api/notification.api';
import { AppRoutes } from '../../constants/routes';
import { CUSTOMER_SUPPORT_CONFIG } from '../../config/env';
import { Avatar, ImagePreviewModal, MovingStripeBanner } from '../common/index';
import {
  formatConversationTimestamp,
  formatDateSeparatorLabel,
  isDifferentCalendarDay,
} from '../../utils/formatters';
import type { CustomerRoleContext } from '../../types/app.types';
import type { ConversationItem, ChatMessageItem } from '../../types/message.types';

export function CustomerHomeView() {
  const { colors, typography, radius, mode } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const isDark = mode === 'dark';

  const user = useAuthStore((s) => s.user);
  const initData = useAuthStore((s) => s.initData);
  const activeUser = user;

  const roleContext = initData?.roleContext as CustomerRoleContext | undefined;
  const assignedAdmin = roleContext?.assignedAdmin;
  const [adminPhotoPreviewVisible, setAdminPhotoPreviewVisible] = useState(false);

  // Dynamic Provider & Company Information with safe fallback
  const [companyInfo, setCompanyInfo] = useState<CompanyInfoData>({
    companyName: initData?.appConfig?.companyName || '',
    supportDisplayName: initData?.appConfig?.supportDisplayName || CUSTOMER_SUPPORT_CONFIG.supportDisplayName,
    description: initData?.appConfig?.description ?? '',
    supportHours: initData?.appConfig?.supportHours ?? '',
    hotline: initData?.appConfig?.hotline ?? '',
    email: initData?.appConfig?.email ?? '',
    website: initData?.appConfig?.website ?? '',
    facebook: initData?.appConfig?.facebook ?? '',
    instagram: initData?.appConfig?.instagram ?? '',
    tiktok: initData?.appConfig?.tiktok ?? '',
    telegram: initData?.appConfig?.telegram ?? '',
    whatsapp: initData?.appConfig?.whatsapp ?? '',
    address: initData?.appConfig?.address ?? '',
    announcements: Array.isArray(initData?.appConfig?.announcements)
      ? initData.appConfig.announcements
      : [],
    offers: Array.isArray(initData?.appConfig?.offers)
      ? initData.appConfig.offers
      : [],
  });

  const supportDisplayName = companyInfo.supportDisplayName;

  const tickerItems = useMemo(() => {
    const items: Array<{ id: string; title: string; tag: string }> = [];

    // Service summary
    if (companyInfo.description) {
      items.push({ id: 'srv-desc', title: companyInfo.description, tag: 'Service' });
    }

    // Announcements
    if (Array.isArray(companyInfo.announcements)) {
      companyInfo.announcements.forEach((a) => {
        if (a.title) items.push({ id: a.id, title: a.title, tag: a.tag || 'Notice' });
      });
    }

    // Offers
    if (Array.isArray(companyInfo.offers)) {
      companyInfo.offers.forEach((o) => {
        if (o.title) items.push({ id: o.id, title: `${o.title}: ${o.benefit}`, tag: o.badge || 'Offer' });
      });
    }

    // Hours
    if (companyInfo.supportHours) {
      items.push({ id: 'srv-hours', title: `Support Hours: ${companyInfo.supportHours}`, tag: 'Hours' });
    }

    return items;
  }, [companyInfo.description, companyInfo.announcements, companyInfo.offers, companyInfo.supportHours]);

  // Live support conversation & real-time unread messages state
  const [activeConv, setActiveConv] = useState<ConversationItem | null>(null);
  const activeConvIdRef = useRef<string | null>(null);
  const [recentMessages, setRecentMessages] = useState<ChatMessageItem[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(initData?.badges?.inbox ?? 0);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState<number>(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSupportTyping, setIsSupportTyping] = useState(false);
  const supportTypingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const formatTime = (dateStr?: string) => {
    return formatConversationTimestamp(dateStr);
  };

  const loadNotificationCount = useCallback(async () => {
    try {
      const res = await fetchNotificationsApi();
      if (typeof res?.unreadCount === 'number') {
        setUnreadNotificationCount(res.unreadCount);
      }
    } catch {
      // Non-blocking fallback
    }
  }, []);

  const loadCompanyInfo = useCallback(async () => {
    try {
      const data = await fetchCompanyInfoApi();
      if (data) {
        setCompanyInfo({
          companyName: data.companyName ?? '',
          supportDisplayName: data.supportDisplayName || CUSTOMER_SUPPORT_CONFIG.supportDisplayName,
          description: data.description ?? '',
          supportHours: data.supportHours ?? '',
          hotline: data.hotline ?? '',
          email: data.email ?? '',
          website: data.website ?? '',
          facebook: data.facebook ?? '',
          instagram: data.instagram ?? '',
          tiktok: data.tiktok ?? '',
          telegram: data.telegram ?? '',
          whatsapp: data.whatsapp ?? '',
          address: data.address ?? '',
          announcements: Array.isArray(data.announcements) ? data.announcements : [],
          offers: Array.isArray(data.offers) ? data.offers : [],
        });
      }
    } catch {
      // Non-blocking fallback to preserve existing data
    }
  }, []);

  const loadActiveConversation = useCallback(async () => {
    try {
      const conv = await fetchActiveConversationApi();
      setActiveConv(conv);
      activeConvIdRef.current = conv?.id || null;
      if (typeof conv.unreadByCustomer === 'number') {
        setUnreadCount(conv.unreadByCustomer);
      }
      if (conv?.lastMessage) {
        setRecentMessages([
          {
            id: `last-${conv.id || 'conv'}-${conv.lastMessageAt || ''}`,
            conversationId: conv.id || '',
            senderId: (conv as any).lastMessageSenderId || '',
            senderRole: ((conv as any).lastMessageSenderRole || 'ADMIN') as any,
            senderName: supportDisplayName,
            senderUsername: 'support',
            idempotencyKey: `last-${conv.id || 'conv'}`,
            type: 'TEXT',
            content: conv.lastMessage,
            createdAt: conv.lastMessageAt || conv.updatedAt || new Date().toISOString(),
            isDelivered: Boolean((conv as any).lastMessageIsDelivered),
            isRead: Boolean((conv as any).lastMessageIsRead),
            readAt: (conv as any).lastMessageReadAt,
          },
        ]);
      } else {
        setRecentMessages([]);
      }
    } catch {
      // Non-blocking
    }
  }, []);

  // Single focus-aware effect (runs once on mount and when returning from conversation/notifications)
  useFocusEffect(
    useCallback(() => {
      loadCompanyInfo();
      loadActiveConversation();
      loadNotificationCount();
    }, [loadCompanyInfo, loadActiveConversation, loadNotificationCount])
  );

  // Real-time Socket.IO synchronization for incoming support messages & company updates
  useEffect(() => {
    let isMounted = true;
    let activeSocket: ReturnType<typeof socketService.getSocket> = null;

    const handleNewMessage = (msg: any) => {
      const isFromSupport =
        msg.senderRole === 'ADMIN' ||
        msg.senderRole === 'SUPER_ADMIN' ||
        (msg.senderId && msg.senderId !== user?.userId);

      if (isFromSupport) {
        setIsSupportTyping(false);
        if (supportTypingTimerRef.current) {
          clearTimeout(supportTypingTimerRef.current);
          supportTypingTimerRef.current = null;
        }
        setUnreadCount((prev) => prev + 1);
        setActiveConv((prev: any) =>
          prev
            ? {
                ...prev,
                lastMessage: msg.content,
                lastMessageAt: msg.createdAt,
                unreadByCustomer: (prev.unreadByCustomer || 0) + 1,
              }
            : {
                lastMessage: msg.content,
                lastMessageAt: msg.createdAt,
                unreadByCustomer: 1,
              }
        );
      }

      setRecentMessages([msg]);
    };

    const handleConvUpdated = (payload: any) => {
      if (typeof payload.unreadByCustomer === 'number') {
        setUnreadCount(payload.unreadByCustomer);
      }
      setActiveConv((prev: any) =>
        prev
          ? {
              ...prev,
              ...(payload.lastMessage ? { lastMessage: payload.lastMessage } : {}),
              ...(payload.lastMessageAt ? { lastMessageAt: payload.lastMessageAt } : {}),
              ...(typeof payload.lastMessageIsRead === 'boolean'
                ? { lastMessageIsRead: payload.lastMessageIsRead }
                : {}),
              ...(payload.lastMessageReadAt ? { lastMessageReadAt: payload.lastMessageReadAt } : {}),
              ...(payload.adminReadAt ? { adminReadAt: payload.adminReadAt } : {}),
            }
          : prev
      );
    };

    const handleConversationRead = (payload: {
      conversationId: string;
      readerId?: string;
      readBy?: string;
      readerRole?: string;
      readAt: string;
    }) => {
      const readerId = payload.readerId || payload.readBy;
      if (payload.readerRole === 'CUSTOMER' || readerId === user?.userId) {
        setUnreadCount(0);
      } else {
        // Support staff read the customer's messages
        setRecentMessages((prev) =>
          prev.map((m) =>
            m.senderRole === 'CUSTOMER' || m.senderId === user?.userId
              ? { ...m, isDelivered: true, isRead: true, readAt: m.readAt || payload.readAt }
              : m
          )
        );
        setActiveConv((prev: any) =>
          prev
            ? {
                ...prev,
                lastMessageIsDelivered: true,
                lastMessageIsRead: true,
                lastMessageReadAt: payload.readAt,
                adminReadAt: payload.readAt,
              }
            : prev
        );
      }
    };

    const handleConversationDelivered = (payload: {
      conversationId: string;
      recipientId: string;
      recipientRole?: string;
      deliveredAt: string;
    }) => {
      if (payload.recipientRole !== 'CUSTOMER' && payload.recipientId !== user?.userId) {
        setRecentMessages((prev) =>
          prev.map((m) =>
            m.senderRole === 'CUSTOMER' || m.senderId === user?.userId
              ? { ...m, isDelivered: true }
              : m
          )
        );
        setActiveConv((prev: any) =>
          prev ? { ...prev, lastMessageIsDelivered: true } : prev
        );
      }
    };

    const handleTypingUpdate = (payload: { conversationId: string; userId: string; isTyping: boolean }) => {
      if (payload.userId === user?.userId) return;
      if (activeConvIdRef.current && payload.conversationId !== activeConvIdRef.current) {
        return;
      }
      if (supportTypingTimerRef.current) {
        clearTimeout(supportTypingTimerRef.current);
        supportTypingTimerRef.current = null;
      }
      if (payload.isTyping) {
        setIsSupportTyping(true);
        supportTypingTimerRef.current = setTimeout(() => {
          setIsSupportTyping(false);
        }, 5000);
      } else {
        setIsSupportTyping(false);
      }
    };

    const handleCompanyUpdated = (updatedCompany: any) => {
      if (updatedCompany) {
        setCompanyInfo({
          companyName: updatedCompany.companyName ?? '',
          supportDisplayName: updatedCompany.supportDisplayName || CUSTOMER_SUPPORT_CONFIG.supportDisplayName,
          description: updatedCompany.description ?? '',
          supportHours: updatedCompany.supportHours ?? '',
          hotline: updatedCompany.hotline ?? '',
          email: updatedCompany.email ?? '',
          website: updatedCompany.website ?? '',
          facebook: updatedCompany.facebook ?? '',
          instagram: updatedCompany.instagram ?? '',
          tiktok: updatedCompany.tiktok ?? '',
          telegram: updatedCompany.telegram ?? '',
          whatsapp: updatedCompany.whatsapp ?? '',
          address: updatedCompany.address ?? '',
          announcements: Array.isArray(updatedCompany.announcements) ? updatedCompany.announcements : [],
          offers: Array.isArray(updatedCompany.offers) ? updatedCompany.offers : [],
        });
      }
    };

    const handleNotificationNew = () => {
      setUnreadNotificationCount((prev) => prev + 1);
    };

    const setupSocketListeners = async () => {
      const socket = socketService.getSocket() || (await socketService.connect());
      if (!socket || !isMounted) return;

      activeSocket = socket;
      socket.on('message:new', handleNewMessage);
      socket.on('conversation:updated', handleConvUpdated);
      socket.on('conversation:delivered', handleConversationDelivered);
      socket.on('conversation:read', handleConversationRead);
      socket.on('typing:update', handleTypingUpdate);
      socket.on('company:updated', handleCompanyUpdated);
      socket.on('notification:new', handleNotificationNew);
    };

    void setupSocketListeners();

    return () => {
      isMounted = false;
      if (activeSocket) {
        activeSocket.off('message:new', handleNewMessage);
        activeSocket.off('conversation:updated', handleConvUpdated);
        activeSocket.off('conversation:delivered', handleConversationDelivered);
        activeSocket.off('conversation:read', handleConversationRead);
        activeSocket.off('typing:update', handleTypingUpdate);
        activeSocket.off('company:updated', handleCompanyUpdated);
        activeSocket.off('notification:new', handleNotificationNew);
      }
      if (supportTypingTimerRef.current) clearTimeout(supportTypingTimerRef.current);
    };
  }, [user?.userId]);

  const onRefresh = async () => {
    setIsRefreshing(true);
    await Promise.all([loadActiveConversation(), loadCompanyInfo(), loadNotificationCount()]);
    setIsRefreshing(false);
  };

  // Floating tab bar clearance
  const bottomBarPadding = Math.max(insets.bottom, 12) + 84;
  const activeUsers = usePresenceStore((s) => s.activeUsers);
  const isAnyAdminOnline = useMemo(
    () => activeUsers.some((u) => u.role === 'ADMIN' || u.role === 'SUPER_ADMIN'),
    [activeUsers]
  );
  const isSupportActive = isAnyAdminOnline || roleContext?.supportStatus === 'OPEN';

  return (
    <View style={[styles.container, { backgroundColor: colors.background.primary }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      <SafeAreaView edges={['top']} style={{ flex: 1 }}>
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: bottomBarPadding },
          ]}
          keyboardShouldPersistTaps="always"
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={onRefresh}
              tintColor={colors.primary.default}
            />
          }
        >
          {/* Welcome Header */}
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Avatar
                avatarKey={activeUser?.avatarKey}
                name={activeUser?.displayName || "Customer"}
                size={42}
                borderRadius={radius.lg}
              />
              <View>
                {/* <Text
                  style={[
                    styles.welcomeSubtitle,
                    {
                      color: colors.text.muted,
                      fontFamily: typography.fontFamily.medium,
                    },
                  ]}
                >
                  
                </Text> */}
                <Text
                  style={[
                    styles.welcomeTitle,
                    {
                      color: colors.text.primary,
                      fontFamily: typography.fontFamily.bold,
                    },
                  ]}
                >
                  @{activeUser?.displayName || "Customer"} 
                </Text>
              </View>
            </View>

            {/* Notification Bell Button — opens dedicated Notifications page */}
            <Pressable
              onPress={() => router.push(AppRoutes.NOTIFICATIONS as any)}
              style={[
                styles.bellButton,
                {
                  backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
                  borderColor: colors.border.default,
                  borderRadius: radius.full,
                },
              ]}
              hitSlop={8}
            >
              <Ionicons
                name={unreadNotificationCount > 0 ? 'notifications' : 'notifications-outline'}
                size={22}
                color={unreadNotificationCount > 0 ? colors.primary.default : colors.text.primary}
              />
              {unreadNotificationCount > 0 && (
                <View
                  style={[
                    styles.bellBadge,
                    { backgroundColor: colors.status.error },
                  ]}
                >
                  <Text style={styles.bellBadgeText}>
                    {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
                  </Text>
                </View>
              )}
            </Pressable>
          </View>

          {/* Moving Stripe Banner for Live Updates */}
          {tickerItems.length > 0 && (
            <View style={{ marginBottom: 16 }}>
              <MovingStripeBanner
                items={tickerItems}
                badgeLabel="LIVE UPDATES"
                badgeIcon="megaphone"
                durationMs={32000}
                onPressItem={() => {
                  router.push(AppRoutes.CUSTOMER.UPDATES as any);
                }}
              />
            </View>
          )}

          {/* CUSTOMER SUPPORT CHAT SECTION — Real Messenger Communication UI */}
          <View style={styles.chatSectionWrapper}>
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.sectionHeaderTitle, { color: colors.text.muted, fontFamily: typography.fontFamily.semiBold }]}>
                 CONVERSATION
              </Text>
              {/* <Pressable
                onPress={() => router.push(AppRoutes.CONVERSATION)}
                hitSlop={8}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
              >
                <Text style={[styles.viewAllChatText, { color: colors.primary.default, fontFamily: typography.fontFamily.semiBold }]}>
                  Open Full Chat
                </Text>
                <Ionicons name="arrow-forward" size={12} color={colors.primary.default} />
              </Pressable> */}
            </View>

            <Pressable
              onPress={() => {
                setUnreadCount(0);
                router.push(AppRoutes.CONVERSATION);
              }}
              style={({ pressed }) => [
                styles.chatCard,
                {
                  backgroundColor: colors.background.card,
                  borderColor: colors.border.default,
                  borderRadius: radius.xl,
                  opacity: pressed ? 0.95 : 1,
                },
              ]}
              accessibilityLabel="Open direct support conversation"
            >
              {/* Chat Card Header Section with Authentic Chat-Header Look & Feel */}
              <View
                style={[
                  styles.chatCardHeader,
                  {
                    backgroundColor: isDark ? colors.background.secondary : colors.background.muted,
                    borderBottomWidth: 1,
                    borderBottomColor: colors.border.default,
                  },
                ]}
              >
                <View style={styles.chatAvatarWrapper}>
                  {assignedAdmin?.avatarKey ? (
                    <Avatar
                      avatarKey={assignedAdmin.avatarKey}
                      name={assignedAdmin.displayName}
                      size={40}
                      borderRadius={radius.lg}
                    />
                  ) : (
                    <View style={[styles.supportAvatarFallback, { backgroundColor: colors.primary.default, borderRadius: radius.lg }]}>
                      <Ionicons name="headset" size={20} color={colors.text.inverse} />
                    </View>
                  )}
                  {isSupportActive && (
                    <View
                      style={[
                        styles.liveOnlineDot,
                        {
                          backgroundColor: colors.status.online,
                          borderColor: isDark ? colors.background.secondary : colors.background.muted,
                        },
                      ]}
                    />
                  )}
                </View>

                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.chatAgentName,
                      {
                        color: colors.text.primary,
                        fontFamily: unreadCount > 0 ? typography.fontFamily.bold : typography.fontFamily.semiBold,
                      },
                    ]}
                  >
                    {supportDisplayName}
                  </Text>
                  <View style={styles.chatAgentStatusRow}>
                    <View
                      style={[
                        styles.miniStatusDot,
                        {
                          backgroundColor: isSupportTyping
                            ? colors.status.online
                            : isSupportActive
                            ? colors.status.online
                            : colors.text.muted,
                        },
                      ]}
                    />
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.chatAgentStatus,
                        {
                          color: isSupportTyping
                            ? colors.status.online
                            : isSupportActive
                            ? colors.status.online
                            : colors.text.muted,
                          fontFamily: isSupportTyping
                            ? typography.fontFamily.bold
                            : typography.fontFamily.medium,
                        },
                      ]}
                    >
                      {isSupportTyping
                        ? 'typing a message...'
                        : isSupportActive
                        ? 'Online'
                        : 'Away • Leave a message'}
                    </Text>
                  </View>
                </View>

                <View style={styles.chatHeaderRight}>
                  <View style={{ alignItems: 'flex-end', justifyContent: 'center' }}>
                    <Text
                      style={[
                        styles.chatHeaderTime,
                        {
                          color: unreadCount > 0 ? colors.status.unread : colors.text.muted,
                          fontFamily: unreadCount > 0 ? typography.fontFamily.bold : typography.fontFamily.regular,
                        },
                      ]}
                    >
                      {formatTime(activeConv?.lastMessageAt || activeConv?.createdAt)}
                    </Text>
                    {unreadCount > 0 && (
                      <View style={[styles.unreadBadge, { backgroundColor: colors.status.unread }]}>
                        <Text style={[styles.unreadBadgeText, { color: themeColors.white, fontFamily: typography.fontFamily.bold }]}>
                          {unreadCount}
                        </Text>
                      </View>
                    )}
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={colors.text.muted} style={{ marginLeft: 6 }} />
                </View>
              </View>

              {/* Chat Card Body: Bubbles Feed & Tap-To-Chat Input Bar */}
              <View style={styles.chatCardBody}>
                {/* Chat Conversation Preview Bubbles */}
                <View style={styles.chatBubblesFeed}>
                  {recentMessages.length > 0 ? (
                    (() => {
                      const visibleMessages = recentMessages.slice(-1);
                      return visibleMessages.map((msg, idx) => {
                        const prevMsg = idx > 0 ? visibleMessages[idx - 1] : null;
                        const showDateDivider = isDifferentCalendarDay(prevMsg?.createdAt, msg.createdAt);
                        const isFromSupport = msg.senderRole === 'ADMIN' || msg.senderRole === 'SUPER_ADMIN';
                        const bubbleTime = msg.createdAt
                          ? new Date(msg.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
                          : '';
                        const isMsgRead = Boolean(msg.isRead);
                        const isMsgDelivered = Boolean(msg.isDelivered || isMsgRead || isAnyAdminOnline);
                        const contentPreview = msg.content || (msg.mediaAssets && msg.mediaAssets.length > 0 ? '📷 [Photo attachment]' : 'Message');

                        return (
                          <React.Fragment key={msg.id || idx}>
                            {showDateDivider && (
                              <View style={{ flexDirection: 'row', alignItems: 'center', marginVertical: 6, gap: 8 }}>
                                <View style={{ flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.border.default }} />
                                <Text style={{ fontSize: 10.5, color: colors.text.muted, fontFamily: typography.fontFamily.semiBold }}>
                                  {formatDateSeparatorLabel(msg.createdAt)}
                                </Text>
                                <View style={{ flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.border.default }} />
                              </View>
                            )}
                            {isFromSupport ? (
                              <View style={styles.bubbleRowLeft}>
                                <View
                                  style={[
                                    styles.bubbleLeft,
                                    {
                                      backgroundColor: colors.background.secondary,
                                      borderColor: colors.border.default,
                                    },
                                  ]}
                                >
                                  <Text
                                    numberOfLines={3}
                                    style={[
                                      styles.bubbleTextLeft,
                                      {
                                        color: colors.text.primary,
                                        fontFamily: unreadCount > 0 && idx === visibleMessages.length - 1 ? typography.fontFamily.semiBold : typography.fontFamily.regular,
                                      },
                                    ]}
                                  >
                                    {contentPreview}
                                  </Text>
                                  <Text style={[styles.bubbleTimeLeft, { color: colors.text.muted }]}>
                                    {bubbleTime}
                                  </Text>
                                </View>
                              </View>
                            ) : (
                              <View style={styles.bubbleRowRight}>
                                <View style={[styles.bubbleRight, { backgroundColor: colors.primary.default }]}>
                                  <Text numberOfLines={3} style={styles.bubbleTextRight}>
                                    {contentPreview}
                                  </Text>
                                  <View style={styles.bubbleFooterRight}>
                                    <Text style={styles.bubbleTimeRight}>
                                      {bubbleTime} • {isMsgRead ? 'Seen' : isMsgDelivered ? 'Delivered' : 'Sent'}
                                    </Text>
                                    <Ionicons
                                      name={isMsgRead || isMsgDelivered ? 'checkmark-done' : 'checkmark'}
                                      size={13}
                                      color={isMsgRead ? '#38BDF8' : colors.primary.contrast}
                                      style={{ marginLeft: 3 }}
                                    />
                                  </View>
                                </View>
                              </View>
                            )}
                          </React.Fragment>
                        );
                      });
                    })()
                  ) : activeConv?.lastMessage ? (
                    <View style={styles.bubbleRowLeft}>
                      <View
                        style={[
                          styles.bubbleLeft,
                          {
                            backgroundColor: colors.background.secondary,
                            borderColor: colors.border.default,
                          },
                        ]}
                      >
                        <Text
                          numberOfLines={3}
                          style={[
                            styles.bubbleTextLeft,
                            {
                              color: colors.text.primary,
                              fontFamily: unreadCount > 0 ? typography.fontFamily.semiBold : typography.fontFamily.regular,
                            },
                          ]}
                        >
                          {activeConv.lastMessage}
                        </Text>
                        <Text style={[styles.bubbleTimeLeft, { color: colors.text.muted }]}>
                          {formatTime(activeConv.lastMessageAt || activeConv.createdAt)}
                        </Text>
                      </View>
                    </View>
                  ) : (
                    <View style={styles.bubbleRowLeft}>
                      <View
                        style={[
                          styles.bubbleLeft,
                          {
                            backgroundColor: colors.background.secondary,
                            borderColor: colors.border.default,
                          },
                        ]}
                      >
                        <Text style={[styles.bubbleTextLeft, { color: colors.text.primary, fontFamily: typography.fontFamily.regular }]}>
                          {`Hi ${activeUser?.displayName || 'there'}! 👋 How can ${supportDisplayName} assist you today?`}
                        </Text>
                        <Text style={[styles.bubbleTimeLeft, { color: colors.text.muted }]}>
                          Support Ready
                        </Text>
                      </View>
                    </View>
                  )}
                </View>

                {/* Quick Messenger-Style Tap-To-Chat Input Bar */}
                <View
                  style={[
                    styles.chatInputFauxBar,
                    {
                      backgroundColor: isDark ? colors.background.primary : colors.background.secondary,
                      borderColor: colors.border.default,
                      borderRadius: radius.full,
                    },
                  ]}
                >
                  <Ionicons name="chatbubble-ellipses-outline" size={16} color={colors.text.muted} style={{ marginRight: 8 }} />
                  <Text style={[styles.chatInputPlaceholder, { color: colors.text.muted, fontFamily: typography.fontFamily.regular }]}>
                    Type a message to support...
                  </Text>
                  <View style={[styles.chatInputSendIcon, { backgroundColor: colors.primary.default }]}>
                    <Ionicons name="arrow-up" size={13} color={colors.text.inverse} />
                  </View>
                </View>
              </View>
            </Pressable>
          </View>
        </ScrollView>

        {/* Support Specialist Photo Full-Size Preview Lightbox */}
        <ImagePreviewModal
          visible={adminPhotoPreviewVisible}
          avatarKey={assignedAdmin?.avatarKey}
          name={assignedAdmin?.displayName}
          subtitle="Assigned Support Specialist"
          onClose={() => setAdminPhotoPreviewVisible(false)}
        />

      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingTop: 10 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  bellButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    position: 'relative',
  },
  bellBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  bellBadgeText: {
    color: themeColors.white,
    fontSize: 10,
    fontWeight: '700',
  },
  welcomeSubtitle: { fontSize: 11, letterSpacing: 0.8 },
  welcomeTitle: { fontSize: 22, marginTop: 2 },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
  },
  statusDot: { width: 7, height: 7, borderRadius: 3.5, marginRight: 6 },
  statusBadgeText: { fontSize: 11 },
  chatSectionWrapper: { marginBottom: 20 },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  sectionHeaderTitle: {
    fontSize: 11,
    letterSpacing: 0.8,
  },
  viewAllChatText: {
    fontSize: 12,
  },
  chatCard: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  chatCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  chatCardBody: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 14,
  },
  chatAvatarWrapper: {
    position: 'relative',
  },
  supportAvatarFallback: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  liveOnlineDot: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
  },
  chatAgentName: {
    fontSize: 14.5,
  },
  chatAgentStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  miniStatusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  chatAgentStatus: {
    fontSize: 11.5,
  },
  chatHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 8,
  },
  chatHeaderTime: {
    fontSize: 11,
    marginBottom: 2,
  },
  unreadBadge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  unreadBadgeText: {
    color: themeColors.white,
    fontSize: 10,
  },
  chatBubblesFeed: {
    gap: 8,
    marginVertical: 4,
  },
  bubbleRowLeft: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
  },
  bubbleLeft: {
    maxWidth: '85%',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    borderBottomLeftRadius: 4,
    borderWidth: 1,
  },
  bubbleTextLeft: {
    fontSize: 13,
    lineHeight: 18,
  },
  bubbleTimeLeft: {
    fontSize: 10,
    alignSelf: 'flex-end',
    marginTop: 3,
  },
  bubbleRowRight: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  bubbleRight: {
    maxWidth: '85%',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    borderBottomRightRadius: 4,
  },
  bubbleTextRight: {
    color: themeColors.white,
    fontSize: 13,
    lineHeight: 18,
  },
  bubbleFooterRight: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-end',
    marginTop: 3,
  },
  bubbleTimeRight: {
    color: 'rgba(255, 255, 255, 0.75)',
    fontSize: 10,
  },
  chatInputFauxBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 10,
    borderWidth: 1,
  },
  chatInputPlaceholder: {
    flex: 1,
    fontSize: 12.5,
  },
  chatInputSendIcon: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
