import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  RefreshControl,
  Modal,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import { useTheme, colors as themeColors } from '../../theme/index';
import { getCasinoPalette } from '../../theme/casino';
import { useAuthStore } from '../../store/auth.store';
import { usePresenceStore } from '../../store/presence.store';
import { socketService } from '../../services/socket.service';
import { fetchActiveConversationApi, fetchMessagesApi } from '../../api/conversation.api';
import { fetchCompanyInfoApi, type CompanyInfoData } from '../../api/company.api';
import { fetchNotificationsApi } from '../../api/notification.api';
import { fetchOwnProfileApi } from '../../api/user.api';
import { AppRoutes } from '../../constants/routes';
import { CUSTOMER_SUPPORT_CONFIG } from '../../config/env';
import { Avatar, ImagePreviewModal, MovingStripeBanner } from '../common/index';
import { playCasinoChipSfx } from '../../utils/casinoSfx';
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
  const [customerNote, setCustomerNote] = useState<string>(
    (activeUser as any)?.adminNotes || (initData?.user as any)?.adminNotes || ''
  );
  const [noteModalVisible, setNoteModalVisible] = useState(false);

  useEffect(() => {
    fetchOwnProfileApi().then((profile: any) => {
      if (profile?.adminNotes !== undefined) {
        setCustomerNote(profile.adminNotes || '');
      }
    }).catch(() => {});
  }, []);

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
    await Promise.all([
      loadActiveConversation(),
      loadCompanyInfo(),
      loadNotificationCount(),
      fetchOwnProfileApi()
        .then((p: any) => {
          if (p?.adminNotes !== undefined) setCustomerNote(p.adminNotes || '');
        })
        .catch(() => {}),
    ]);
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
  const casino = useMemo(() => getCasinoPalette(isDark), [isDark]);

  return (
    <View style={[styles.container, { backgroundColor: casino.bgGradient[0] }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <LinearGradient colors={casino.bgGradient} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />
      <View style={[styles.casinoGlowTop, { backgroundColor: casino.goldPrimary, opacity: isDark ? 0.11 : 0.12 }]} pointerEvents="none" />
      <View style={[styles.casinoGlowEmerald, { backgroundColor: casino.emeraldAccent, opacity: isDark ? 0.08 : 0.07 }]} pointerEvents="none" />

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
              tintColor={casino.goldPrimary}
            />
          }
        >
          {/* VIP Member Welcome Header */}
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 }}>
              <View style={[styles.vipAvatarRing, { borderColor: casino.goldPrimary, backgroundColor: casino.goldSoftBg }]}>
                <Avatar
                  avatarKey={activeUser?.avatarKey}
                  name={activeUser?.displayName || 'Customer'}
                  size={40}
                  borderRadius={radius.lg}
                />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={styles.vipBadgeRow}>
                  <Ionicons name="diamond" size={10} color={casino.goldPrimary} />
                  <Text
                    style={[
                      styles.vipEyebrow,
                      { color: casino.goldPrimary, fontFamily: typography.fontFamily.bold },
                    ]}
                  >
                    VIP MEMBER LOUNGE
                  </Text>
                </View>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.welcomeTitle,
                    {
                      color: casino.textPrimary,
                      fontFamily: typography.fontFamily.bold,
                    },
                  ]}
                >
                  @{activeUser?.displayName || 'Customer'}
                </Text>
              </View>
            </View>

            {/* Notification Bell Button — VIP Gold Trim */}
            <Pressable
              onPress={() => {
                playCasinoChipSfx();
                router.push(AppRoutes.NOTIFICATIONS as any);
              }}
              style={[
                styles.bellButton,
                {
                  backgroundColor: casino.cardBg,
                  borderColor: casino.cardGoldBorder,
                  borderRadius: radius.full,
                },
              ]}
              hitSlop={8}
            >
              <Ionicons
                name={unreadNotificationCount > 0 ? 'notifications' : 'notifications-outline'}
                size={21}
                color={unreadNotificationCount > 0 ? casino.goldPrimary : casino.textPrimary}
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

          {/* Moving Stripe Banner for Live Updates (VIP Gold Variant) */}
          {tickerItems.length > 0 && (
            <View style={{ marginBottom: 16 }}>
              <MovingStripeBanner
                items={tickerItems}
                badgeLabel="LIVE UPDATES"
                badgeIcon="megaphone"
                durationMs={32000}
                variant="casino"
                onPressItem={() => {
                  router.push(AppRoutes.CUSTOMER.UPDATES as any);
                }}
              />
            </View>
          )}

          {/* VIP CONCIERGE CONVERSATION CARD (Top) */}
          <View style={styles.chatSectionWrapper}>
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.sectionHeaderTitle, { color: casino.goldPrimary, fontFamily: typography.fontFamily.bold }]}>
                ✦ VIP CONCIERGE DESK
              </Text>
              {isSupportActive && (
                <View style={[styles.liveConciergePill, { backgroundColor: casino.emeraldSoftBg, borderColor: casino.emeraldBorder }]}>
                  <View style={[styles.miniStatusDot, { backgroundColor: casino.emeraldAccent }]} />
                  <Text style={{ fontSize: 10, fontFamily: typography.fontFamily.bold, color: casino.emeraldAccent }}>
                    24/7 LIVE
                  </Text>
                </View>
              )}
            </View>

            <Pressable
              onPress={() => {
                playCasinoChipSfx();
                setUnreadCount(0);
                router.push(AppRoutes.CONVERSATION);
              }}
              style={({ pressed }) => [
                styles.chatCard,
                {
                  backgroundColor: casino.cardBg,
                  borderColor: casino.cardGoldBorder,
                  borderWidth: 1.2,
                  borderRadius: radius.xl,
                  shadowColor: casino.goldPrimary,
                  shadowOpacity: isDark ? 0.16 : 0.10,
                  shadowOffset: { width: 0, height: 6 },
                  shadowRadius: 16,
                  elevation: 4,
                  opacity: pressed ? 0.95 : 1,
                },
              ]}
              accessibilityLabel="Open direct support conversation"
            >
              {/* Emerald-to-Obsidian Header Strip */}
              <LinearGradient
                colors={casino.headerGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={[
                  styles.chatCardHeader,
                  {
                    borderBottomWidth: 1,
                    borderBottomColor: casino.cardBorder,
                  },
                ]}
              >
                <View style={styles.chatAvatarWrapper}>
                  <View style={[styles.supportAvatarRing, { borderColor: casino.goldPrimary }]}>
                    {assignedAdmin?.avatarKey ? (
                      <Avatar
                        avatarKey={assignedAdmin.avatarKey}
                        name={assignedAdmin.displayName}
                        size={38}
                        borderRadius={radius.lg}
                      />
                    ) : (
                      <LinearGradient
                        colors={casino.goldGradient}
                        style={[styles.supportAvatarFallback, { borderRadius: radius.lg }]}
                      >
                        <Ionicons name="headset" size={19} color={casino.goldTextOnPrimary} />
                      </LinearGradient>
                    )}
                  </View>
                  {isSupportActive && (
                    <View
                      style={[
                        styles.liveOnlineDot,
                        {
                          backgroundColor: casino.emeraldAccent,
                          borderColor: casino.headerGradient[0],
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
                        color: casino.textPrimary,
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
                            ? casino.emeraldAccent
                            : isSupportActive
                            ? casino.emeraldAccent
                            : casino.textMuted,
                        },
                      ]}
                    />
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.chatAgentStatus,
                        {
                          color: isSupportTyping
                            ? casino.emeraldAccent
                            : isSupportActive
                            ? casino.emeraldAccent
                            : casino.textMuted,
                          fontFamily: isSupportTyping
                            ? typography.fontFamily.bold
                            : typography.fontFamily.medium,
                        },
                      ]}
                    >
                      {isSupportTyping
                        ? 'typing a message...'
                        : isSupportActive
                        ? 'Host Online'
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
                          color: unreadCount > 0 ? casino.goldPrimary : casino.textMuted,
                          fontFamily: unreadCount > 0 ? typography.fontFamily.bold : typography.fontFamily.regular,
                        },
                      ]}
                    >
                      {formatTime(activeConv?.lastMessageAt || activeConv?.createdAt)}
                    </Text>
                    {unreadCount > 0 && (
                      <View style={[styles.unreadBadge, { backgroundColor: casino.goldPrimary }]}>
                        <Text style={[styles.unreadBadgeText, { color: casino.goldTextOnPrimary, fontFamily: typography.fontFamily.bold }]}>
                          {unreadCount}
                        </Text>
                      </View>
                    )}
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={casino.goldPrimary} style={{ marginLeft: 6 }} />
                </View>
              </LinearGradient>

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
                                <View style={{ flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: casino.cardBorder }} />
                                <Text style={{ fontSize: 10.5, color: casino.textMuted, fontFamily: typography.fontFamily.semiBold }}>
                                  {formatDateSeparatorLabel(msg.createdAt)}
                                </Text>
                                <View style={{ flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: casino.cardBorder }} />
                              </View>
                            )}
                            {isFromSupport ? (
                              <View style={styles.bubbleRowLeft}>
                                <View
                                  style={[
                                    styles.bubbleLeft,
                                    {
                                      backgroundColor: casino.cardSecondaryBg,
                                      borderColor: casino.cardBorder,
                                    },
                                  ]}
                                >
                                  <Text
                                    numberOfLines={3}
                                    style={[
                                      styles.bubbleTextLeft,
                                      {
                                        color: casino.textPrimary,
                                        fontFamily: unreadCount > 0 && idx === visibleMessages.length - 1 ? typography.fontFamily.semiBold : typography.fontFamily.regular,
                                      },
                                    ]}
                                  >
                                    {contentPreview}
                                  </Text>
                                  <Text style={[styles.bubbleTimeLeft, { color: casino.textMuted }]}>
                                    {bubbleTime}
                                  </Text>
                                </View>
                              </View>
                            ) : (
                              <View style={styles.bubbleRowRight}>
                                <LinearGradient
                                  colors={casino.goldGradient}
                                  start={{ x: 0, y: 0 }}
                                  end={{ x: 1, y: 1 }}
                                  style={styles.bubbleRight}
                                >
                                  <Text numberOfLines={3} style={[styles.bubbleTextRight, { color: casino.goldTextOnPrimary, fontFamily: typography.fontFamily.medium }]}>
                                    {contentPreview}
                                  </Text>
                                  <View style={styles.bubbleFooterRight}>
                                    <Text style={[styles.bubbleTimeRight, { color: 'rgba(17, 19, 24, 0.72)' }]}>
                                      {bubbleTime} • {isMsgRead ? 'Seen' : isMsgDelivered ? 'Delivered' : 'Sent'}
                                    </Text>
                                    <Ionicons
                                      name={isMsgRead || isMsgDelivered ? 'checkmark-done' : 'checkmark'}
                                      size={13}
                                      color={isMsgRead ? '#047857' : casino.goldTextOnPrimary}
                                      style={{ marginLeft: 3 }}
                                    />
                                  </View>
                                </LinearGradient>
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
                            backgroundColor: casino.cardSecondaryBg,
                            borderColor: casino.cardBorder,
                          },
                        ]}
                      >
                        <Text
                          numberOfLines={3}
                          style={[
                            styles.bubbleTextLeft,
                            {
                              color: casino.textPrimary,
                              fontFamily: unreadCount > 0 ? typography.fontFamily.semiBold : typography.fontFamily.regular,
                            },
                          ]}
                        >
                          {activeConv.lastMessage}
                        </Text>
                        <Text style={[styles.bubbleTimeLeft, { color: casino.textMuted }]}>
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
                            backgroundColor: casino.cardSecondaryBg,
                            borderColor: casino.cardBorder,
                          },
                        ]}
                      >
                        <Text style={[styles.bubbleTextLeft, { color: casino.textPrimary, fontFamily: typography.fontFamily.regular }]}>
                          {`Welcome ${activeUser?.displayName || 'VIP'}! ✦ How can ${supportDisplayName} assist you today?`}
                        </Text>
                        <Text style={[styles.bubbleTimeLeft, { color: casino.textMuted }]}>
                          Concierge Ready
                        </Text>
                      </View>
                    </View>
                  )}
                </View>

                {/* Quick VIP Tap-To-Chat Input Bar */}
                <View
                  style={[
                    styles.chatInputFauxBar,
                    {
                      backgroundColor: casino.inputBg,
                      borderColor: casino.cardBorder,
                      borderRadius: radius.full,
                    },
                  ]}
                >
                  <Ionicons name="chatbubble-ellipses-outline" size={16} color={casino.goldPrimary} style={{ marginRight: 8 }} />
                  <Text style={[styles.chatInputPlaceholder, { color: casino.textMuted, fontFamily: typography.fontFamily.regular }]}>
                    Message your VIP host...
                  </Text>
                  <LinearGradient
                    colors={casino.goldGradient}
                    style={styles.chatInputSendIcon}
                  >
                    <Ionicons name="arrow-up" size={13} color={casino.goldTextOnPrimary} />
                  </LinearGradient>
                </View>
              </View>
            </Pressable>
          </View>

          {/* STAFF NOTES / NOTICE CARD (Compact preview down below; tap opens larger view) */}
          {Boolean(customerNote && customerNote.trim()) && (
            <View style={{ marginTop: 14 }}>
              <Pressable
                onPress={() => {
                  playCasinoChipSfx();
                  setNoteModalVisible(true);
                }}
                style={({ pressed }) => [
                  styles.staffNoteCardSmall,
                  {
                    backgroundColor: casino.cardBg,
                    borderColor: casino.cardGoldBorder,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <View style={[styles.staffNoteIconBadgeSmall, { backgroundColor: casino.goldSoftBg }]}>
                  <Ionicons name="document-text" size={16} color={casino.goldPrimary} />
                </View>

                <View style={{ flex: 1, marginRight: 4 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                    <Text style={{ fontSize: 11.5, fontFamily: typography.fontFamily.bold, color: casino.goldPrimary, letterSpacing: 0.4 }}>
                      ✦ NOTICE FROM STAFF
                    </Text>
                    <View style={[styles.staffNoteTapBadge, { backgroundColor: casino.goldSoftBg }]}>
                      <Text style={{ fontSize: 9.5, fontFamily: typography.fontFamily.medium, color: casino.goldPrimary }}>
                        Tap to open
                      </Text>
                    </View>
                  </View>
                  <Text
                    numberOfLines={1}
                    style={{ fontSize: 13, color: casino.textPrimary, fontFamily: typography.fontFamily.regular }}
                  >
                    {customerNote.trim()}
                  </Text>
                </View>

                <Ionicons name="chevron-forward" size={16} color={casino.goldPrimary} />
              </Pressable>
            </View>
          )}
        </ScrollView>

        {/* Support Specialist Photo Full-Size Preview Lightbox */}
        <ImagePreviewModal
          visible={adminPhotoPreviewVisible}
          avatarKey={assignedAdmin?.avatarKey}
          name={assignedAdmin?.displayName}
          subtitle="Assigned Support Specialist"
          onClose={() => setAdminPhotoPreviewVisible(false)}
        />

        {/* Staff Notice Larger View Modal */}
        <Modal
          visible={noteModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setNoteModalVisible(false)}
        >
          <Pressable
            style={styles.modalOverlay}
            onPress={() => setNoteModalVisible(false)}
          >
            <Pressable
              style={[
                styles.noteModalContent,
                {
                  backgroundColor: casino.cardBg,
                  borderColor: casino.cardGoldBorder,
                },
              ]}
              onPress={(e) => e.stopPropagation()}
            >
              <View style={[styles.noteModalHeader, { borderBottomColor: casino.cardBorder }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, marginRight: 12 }}>
                  <View style={[styles.staffNoteIconBadge, { backgroundColor: casino.goldSoftBg }]}>
                    <Ionicons name="document-text" size={18} color={casino.goldPrimary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 15, fontFamily: typography.fontFamily.bold, color: casino.textPrimary }}>
                      Notice from Staff
                    </Text>
                    <Text style={{ fontSize: 11, fontFamily: typography.fontFamily.medium, color: casino.textMuted }}>
                      Official VIP account note
                    </Text>
                  </View>
                </View>
                <Pressable
                  onPress={() => setNoteModalVisible(false)}
                  hitSlop={12}
                  style={[styles.noteModalCloseBtn, { backgroundColor: casino.cardSecondaryBg }]}
                >
                  <Ionicons name="close" size={18} color={casino.textPrimary} />
                </Pressable>
              </View>

              <ScrollView
                style={{ maxHeight: 320, marginTop: 14, marginBottom: 8 }}
                contentContainerStyle={{ paddingBottom: 28 }}
                showsVerticalScrollIndicator={true}
              >
                <Text
                  selectable
                  style={{
                    fontSize: 14.5,
                    lineHeight: 23,
                    color: casino.textPrimary,
                    fontFamily: typography.fontFamily.regular,
                  }}
                >
                  {customerNote.trim()}
                </Text>
              </ScrollView>

              {/* Close Button below with divider and generous spacing */}
              <View style={[styles.noteModalFooter, { borderTopColor: casino.cardBorder }]}>
                <Pressable
                  onPress={() => setNoteModalVisible(false)}
                  style={{ borderRadius: 14, overflow: 'hidden' }}
                >
                  <LinearGradient
                    colors={casino.goldGradient}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.noteModalDoneBtn}
                  >
                    <Text style={{ color: casino.goldTextOnPrimary, fontFamily: typography.fontFamily.bold, fontSize: 14 }}>
                      Close
                    </Text>
                  </LinearGradient>
                </Pressable>
              </View>
            </Pressable>
          </Pressable>
        </Modal>

      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  casinoGlowTop: {
    position: 'absolute',
    width: 300,
    height: 300,
    borderRadius: 150,
    top: -120,
    right: -70,
  },
  casinoGlowEmerald: {
    position: 'absolute',
    width: 260,
    height: 260,
    borderRadius: 130,
    bottom: 60,
    left: -90,
  },
  vipAvatarRing: {
    padding: 2,
    borderRadius: 16,
    borderWidth: 1.5,
  },
  vipBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 1,
  },
  vipEyebrow: {
    fontSize: 9.5,
    letterSpacing: 1,
  },
  liveConciergePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  supportAvatarRing: {
    padding: 1.5,
    borderRadius: 15,
    borderWidth: 1.2,
  },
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
  staffNoteCard: {
    borderRadius: 18,
    borderWidth: 1.5,
    padding: 16,
  },
  staffNoteCardSmall: {
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  staffNoteIconBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  staffNoteIconBadgeSmall: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  staffNoteTapBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  noteModalContent: {
    width: '100%',
    maxWidth: 440,
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
  },
  noteModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(150, 150, 150, 0.2)',
  },
  noteModalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteModalFooter: {
    paddingTop: 16,
    marginTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  noteModalDoneBtn: {
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
