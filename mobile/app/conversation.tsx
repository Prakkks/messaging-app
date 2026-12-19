/**
 * Full-Screen Conversation Thread (Universal for Customer, Admin & Super Admin).
 *
 * Requirements:
 *  - Strict message length limit (max 2000 chars) with live counter badge.
 *  - Smooth media handling (photos, videos, voice notes) — files stored on server storage, never in DB.
 *  - Reverse pagination: 20 messages per batch with cursor beforeCreatedAt.
 *  - Real-time Socket.IO synchronization: new messages, live typing, read receipts.
 *  - In-conversation search with match counter.
 *  - Native WhatsApp/iOS glass aesthetic.
 */

import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Modal,
  Image,
  Alert,
  Animated,
  PanResponder,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as Clipboard from 'expo-clipboard';
import { AudioHelper } from '../src/utils/audio';
import { useTheme, colors as themeColors } from '../src/theme/index';
import { useAuthStore } from '../src/store/auth.store';
import { useConversation } from '../src/hooks/useConversation';
import {
  Avatar,
  ImagePreviewModal,
  VideoPlayerModal,
  CustomerPointsCard,
  NetworkStatusBar,
  MovingStripeBanner,
  useToast,
} from '../src/components/common/index';
import { useVideoPlayer, VideoView } from 'expo-video';
import { VoiceNoteBubble } from '../src/components/conversation/VoiceNoteBubble';
import { ActiveVoiceRecorderBar } from '../src/components/conversation/ActiveVoiceRecorderBar';
import { useCompanyTickerItems } from '../src/hooks/useCompanyTickerItems';
import {
  resolveMediaUrl,
  formatChatBubbleTimestamp,
  formatDateSeparatorLabel,
  formatSeenStatusTimestamp,
  isDifferentCalendarDay,
} from '../src/utils/formatters';
import { uploadMediaApi, type MediaCropNormRect } from '../src/api/conversation.api';
import { updateCustomerApi, fetchCustomerByIdApi, adjustCustomerPointsApi } from '../src/api/customer.api';
import { getCustomerRank } from '../src/utils/customerRank';
import { AppRoutes } from '../src/constants/routes';
import { CUSTOMER_SUPPORT_CONFIG } from '../src/config/env';
import { setActiveConversation } from '../src/services/device-notification.service';

const MAX_MESSAGE_LENGTH = 2000;
const MAX_WORDS_PER_MESSAGE = 150;

function countWords(str: string): number {
  const trimmed = str.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

interface VideoMessageCardProps {
  url: string;
  onPress: () => void;
  onLongPress?: () => void;
  isMediaOnly?: boolean;
  isPinned?: boolean;
  time?: string;
  isMe?: boolean;
  isOptimistic?: boolean;
  isFailed?: boolean;
  isRead?: boolean;
  isDelivered?: boolean;
  isPartnerOnline?: boolean;
}

function getTickIconInfo(
  msg: { isOptimistic?: boolean; isFailed?: boolean; isRead?: boolean; isDelivered?: boolean },
  partnerOnline: boolean,
) {
  if (msg.isFailed) {
    return { name: 'alert-circle' as const, color: themeColors.red[400] };
  }
  if (msg.isOptimistic) {
    return { name: 'time-outline' as const, color: 'rgba(255,255,255,0.5)' };
  }
  if (msg.isRead) {
    return { name: 'checkmark-done' as const, color: themeColors.cyan[300] };
  }
  if (msg.isDelivered || partnerOnline) {
    return { name: 'checkmark-done' as const, color: 'rgba(255,255,255,0.7)' };
  }
  return { name: 'checkmark' as const, color: 'rgba(255,255,255,0.7)' };
}

function VideoMessageCard({
  url,
  onPress,
  onLongPress,
  isMediaOnly,
  isPinned,
  time,
  isMe,
  isOptimistic,
  isFailed,
  isRead,
  isDelivered,
  isPartnerOnline,
}: VideoMessageCardProps) {
  const player = useVideoPlayer(url, (p) => {
    p.pause();
    p.muted = true;
    p.loop = false;
  });

  const tick = getTickIconInfo({ isOptimistic, isFailed, isRead, isDelivered }, Boolean(isPartnerOnline));

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={240}
      style={[
        styles.videoCardAttach,
        isFailed && {
          borderWidth: 1.5,
          borderColor: themeColors.red[500],
        },
      ]}
    >
      {/* 1st frame video surface */}
      {Boolean(url) && (
        <VideoView
          style={StyleSheet.absoluteFill}
          player={player}
          nativeControls={false}
          contentFit="cover"
        />
      )}

      {/* Translucent overlay so play button & text are crisp over the video frame */}
      <View style={styles.videoCardBackdrop} pointerEvents="none">
        <View style={styles.videoPlayBtn}>
          <Ionicons name="play" size={24} color={themeColors.white} style={{ marginLeft: 2 }} />
        </View>
        <View style={styles.videoInfoOverlay}>
          <Text numberOfLines={1} style={styles.videoCardTitle}>
            Video
          </Text>
          <Text style={styles.videoCardSub}>Tap to watch video</Text>
        </View>
      </View>

      {isMediaOnly && time && (
        <View style={styles.floatingMediaBadge}>
          {isPinned && (
            <Ionicons
              name="pin"
              size={11}
              color={themeColors.blue[300]}
              style={{ marginRight: 3 }}
            />
          )}
          <Text style={styles.floatingMediaTime}>{time}</Text>
          {isMe && (
            <Ionicons
              name={tick.name}
              size={13}
              color={tick.color}
              style={{ marginLeft: 3 }}
            />
          )}
        </View>
      )}
    </Pressable>
  );
}

// ── Live Animated Typing Bubble ──────────────────────────────────────────────
interface TypingBubbleProps {
  displayName: string;
  isDark: boolean;
}

function TypingBubble({ displayName }: TypingBubbleProps) {
  const { colors } = useTheme();
  const dot1 = useRef(new Animated.Value(0)).current;
  const dot2 = useRef(new Animated.Value(0)).current;
  const dot3 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const createAnimation = (dot: Animated.Value, delay: number) => {
      return Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(dot, {
            toValue: -5,
            duration: 260,
            useNativeDriver: true,
          }),
          Animated.timing(dot, {
            toValue: 0,
            duration: 260,
            useNativeDriver: true,
          }),
          Animated.delay(Math.max(0, 520 - delay)),
        ]),
      );
    };

    const a1 = createAnimation(dot1, 0);
    const a2 = createAnimation(dot2, 160);
    const a3 = createAnimation(dot3, 320);

    a1.start();
    a2.start();
    a3.start();

    return () => {
      a1.stop();
      a2.stop();
      a3.stop();
    };
  }, [dot1, dot2, dot3]);

  return (
    <View style={styles.typingBubbleRow}>
      <View
        style={[
          styles.typingBubble,
          {
            backgroundColor: colors.background.card,
            borderColor: colors.border.default,
          },
        ]}
      >
        <Animated.View
          style={[
            styles.typingDot,
            {
              backgroundColor: colors.text.muted,
              transform: [{ translateY: dot1 }],
            },
          ]}
        />
        <Animated.View
          style={[
            styles.typingDot,
            {
              backgroundColor: colors.text.muted,
              transform: [{ translateY: dot2 }],
            },
          ]}
        />
        <Animated.View
          style={[
            styles.typingDot,
            {
              backgroundColor: colors.text.muted,
              transform: [{ translateY: dot3 }],
            },
          ]}
        />
      </View>
      <Text style={[styles.typingBubbleLabel, { color: colors.text.muted }]}>
        {displayName} is typing...
      </Text>
    </View>
  );
}

export default function UniversalConversationScreen() {
  const { colors, typography, radius, mode } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const isDark = mode === 'dark';
  const currentUser = useAuthStore((s) => s.user);
  const initData = useAuthStore((s) => s.initData);
  const authStatus = useAuthStore((s) => s.status);

  // If session is terminated or tokens are expired, immediately exit to login
  useEffect(() => {
    if (authStatus === 'unauthenticated' || !currentUser) {
      router.replace(AppRoutes.AUTH.LOGIN as any);
    }
  }, [authStatus, currentUser, router]);

  const params = useLocalSearchParams<{
    conversationId?: string;
    customerId?: string;
    userId?: string;
    userName?: string;
    partnerRole?: string;
    initialMessage?: string;
  }>();

  const {
    conversation,
    messages,
    isLoading,
    isLoadingEarlier,
    hasMoreEarlier,
    error,
    typingUsers,
    partnerUser,
    sendMessage,
    sendMediaUploadMessage,
    retryMessage,
    dismissFailedMessage,
    loadEarlierMessages,
    loadEarlierUntilMessage,
    handleInputTyping,
    pinMessage,
    unpinMessage,
    deleteMessage,
  } = useConversation({
    conversationId: params.conversationId,
    customerId: params.customerId,
    userId: params.userId,
    userName: params.userName,
  });

  const [activePinIndex, setActivePinIndex] = useState(0);
  const pinnedItems = conversation?.pins || [];
  const currentPin = pinnedItems.length > 0 ? pinnedItems[activePinIndex % pinnedItems.length] : null;

  const [inputText, setInputText] = useState(params.initialMessage ? String(params.initialMessage) : '');

  useEffect(() => {
    if (params.initialMessage && typeof params.initialMessage === 'string') {
      setInputText(params.initialMessage);
    }
  }, [params.initialMessage]);

  // Track active conversation to silence duplicate pop-up banners while in-thread
  useEffect(() => {
    const activeId = conversation?.id || params.conversationId;
    if (activeId) {
      setActiveConversation(activeId);
    }
    return () => {
      setActiveConversation(null);
    };
  }, [conversation?.id, params.conversationId]);
  const [inputHeight, setInputHeight] = useState(40);
  const scrollViewRef = useRef<any>(null);
  const messageOffsetsRef = useRef<Record<string, number>>({});
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);

  // Message reply & action context menu states
  const [replyingTo, setReplyingTo] = useState<any | null>(null);
  const [actionMenuMessage, setActionMenuMessage] = useState<any | null>(null);
  const [copySuccessToast, setCopySuccessToast] = useState(false);

  const wordCount = useMemo(() => countWords(inputText), [inputText]);

  // In-conversation message search
  const [isSearching, setIsSearching] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeMatchIndex, setActiveMatchIndex] = useState(0);

  // Media attachment picker modal
  const [showAttachMenu, setShowAttachMenu] = useState(false);

  // Image & Video preview modals
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [previewVideoUrl, setPreviewVideoUrl] = useState<{ url: string; title?: string } | null>(null);
  const [partnerPhotoModalVisible, setPartnerPhotoModalVisible] = useState(false);

  // Pending photo and video confirmation modals (preview first, optional in-place crop, caption before send)
  const [pendingPhoto, setPendingPhoto] = useState<{
    uri: string;
    filename: string;
    mimeType: string;
    caption: string;
    width?: number;
    height?: number;
    cropRect?: MediaCropNormRect;
  } | null>(null);

  const [pendingVideo, setPendingVideo] = useState<{
    uri: string;
    filename: string;
    mimeType: string;
  } | null>(null);

  const [isSendingMedia, setIsSendingMedia] = useState(false);

  // Voice recording state
  const [recording, setRecording] = useState<any>(null);
  const recordingRef = useRef<any>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const recordingStartTimeRef = useRef<number>(0);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Thin announcement / communication slider items
  const companyTickerItems = useCompanyTickerItems();

  const isCustomer = currentUser?.role === 'CUSTOMER';
  const isAdminOrSuperAdmin = currentUser?.role === 'ADMIN' || currentUser?.role === 'SUPER_ADMIN';

  // 3-Dot Customer Scoring & Admin Notes Modal State (Admin / Super Admin only)
  const [showAdminActions, setShowAdminActions] = useState(false);
  const [customerPoints, setCustomerPoints] = useState<number>(0);
  const [pointsInput, setPointsInput] = useState('');
  const [pointsReason, setPointsReason] = useState('');
  const [isAdjustingPoints, setIsAdjustingPoints] = useState(false);
  const [adminNoteText, setAdminNoteText] = useState('');
  const [isSavingAdminActions, setIsSavingAdminActions] = useState(false);

  const handleMessageLongPress = (msg: any, isLastMsg?: boolean) => {
    setActionMenuMessage((prev: any) => {
      const next = prev?.id === msg.id ? null : msg;
      if (next && isLastMsg) {
        setTimeout(() => {
          scrollViewRef.current?.scrollToEnd({ animated: true });
        }, 60);
      }
      return next;
    });
  };

  const handleConfirmUnpin = async () => {
    if (!currentPin) return;
    try {
      const pinId =
        currentPin.messageId && currentPin.messageId !== '[object Object]'
          ? currentPin.messageId
          : 'all';
      await unpinMessage(pinId);
    } catch {
      // Ignore unpin failure
    }
  };

  const handleScrollToSpecificMessage = async (rawTargetId: string, fallbackContent?: string) => {
    let targetId = rawTargetId && rawTargetId !== '[object Object]' ? rawTargetId : '';

    if (!targetId && fallbackContent) {
      const matched = messages.find((m) => m.content === fallbackContent);
      if (matched?.id) {
        targetId = matched.id;
      }
    }

    if (!targetId) return;

    const activateHighlight = (id: string) => {
      setHighlightedMessageId(id);
      setTimeout(() => {
        setHighlightedMessageId((curr) => (curr === id ? null : curr));
      }, 3000);
    };

    // 1. If message offset is already recorded, scroll directly and highlight
    const knownOffset = messageOffsetsRef.current[targetId];
    if (typeof knownOffset === 'number' && scrollViewRef.current) {
      scrollViewRef.current.scrollTo({ y: Math.max(0, knownOffset - 60), animated: true });
      activateHighlight(targetId);
      return;
    }

    // 2. If message is not loaded in current messages, load earlier batches until found
    const isLoaded = messages.some((m) => m.id === targetId);
    if (!isLoaded && hasMoreEarlier) {
      const found = await loadEarlierUntilMessage(targetId);
      if (found) {
        setTimeout(() => {
          const newlyMeasuredOffset = messageOffsetsRef.current[targetId];
          if (typeof newlyMeasuredOffset === 'number' && scrollViewRef.current) {
            scrollViewRef.current.scrollTo({ y: Math.max(0, newlyMeasuredOffset - 60), animated: true });
          }
          activateHighlight(targetId);
        }, 320);
        return;
      }
    }

    // 3. If loaded in messages array, scroll by index fallback if layout offset isn't ready yet
    if (isLoaded) {
      const idx = messages.findIndex((m) => m.id === targetId);
      if (idx >= 0 && scrollViewRef.current) {
        const approxY = Math.max(0, idx * 72 - 40);
        scrollViewRef.current.scrollTo({ y: approxY, animated: true });
      }
      activateHighlight(targetId);
    }
  };

  const handleScrollToMessage = () => {
    if (!currentPin) return;
    void handleScrollToSpecificMessage(currentPin.messageId, currentPin.content);
  };

  // Sync initial points from partnerUser when conversation loads
  useEffect(() => {
    if (typeof partnerUser?.customerPoints === 'number') {
      setCustomerPoints(partnerUser.customerPoints);
    }
  }, [partnerUser?.customerPoints]);

  const handleOpenAdminActions = async () => {
    if (isInternalAdminChat || !isCustomerConversation) return;
    setShowAdminActions(true);
    setPointsInput('');
    setPointsReason('');
    const targetCustId =
      params.customerId ||
      params.userId ||
      partnerUser?.id ||
      conversation?.customer?.id ||
      (conversation?.customer as any)?._id ||
      (typeof conversation?.customerId === 'string'
        ? conversation.customerId
        : (conversation?.customerId as any)?._id || (conversation?.customerId as any)?.id);

    if (targetCustId && !targetCustId.startsWith('conv-mock') && !targetCustId.startsWith('CUST-mock')) {
      try {
        const custData = await fetchCustomerByIdApi(targetCustId);
        if (typeof custData.customerPoints === 'number') {
          setCustomerPoints(custData.customerPoints);
        }
        if (custData.adminNotes) setAdminNoteText(custData.adminNotes);
      } catch {
        // Non-blocking fallback
      }
    }
  };

  const handleAdjustPoints = async (action: 'ADD' | 'SUBTRACT') => {
    // CustomerPointsCard handles Add Points and Subtract Points
    const pts = parseInt(pointsInput.trim(), 10);
    if (isNaN(pts) || pts <= 0) {
      toast.show({
        type: 'warning',
        message: 'Please enter a valid positive number of points.',
      });
      return;
    }

    if (action === 'SUBTRACT' && pts > customerPoints) {
      toast.show({
        type: 'warning',
        message: `Cannot subtract ${pts} points. Customer only has ${customerPoints} points.`,
      });
      return;
    }

    const targetCustId =
      params.customerId ||
      params.userId ||
      partnerUser?.id ||
      conversation?.customer?.id ||
      (conversation?.customer as any)?._id ||
      (typeof conversation?.customerId === 'string'
        ? conversation.customerId
        : (conversation?.customerId as any)?._id || (conversation?.customerId as any)?.id);

    const isMock = !targetCustId || targetCustId.startsWith('conv-mock') || targetCustId.startsWith('mock') || targetCustId.startsWith('u-');
    const delta = action === 'ADD' ? pts : -pts;
    const newLocalBalance = Math.max(0, customerPoints + delta);

    if (isMock) {
      setCustomerPoints(newLocalBalance);
      setPointsInput('');
      setPointsReason('');
      toast.show({
        type: 'success',
        message: `Successfully ${action === 'ADD' ? 'added' : 'subtracted'} ${pts} points. New Score: ${newLocalBalance} pts`,
      });
      return;
    }

    setIsAdjustingPoints(true);
    try {
      const res = await adjustCustomerPointsApi(targetCustId, {
        action,
        points: pts,
        reason: pointsReason.trim() || undefined,
      });
      setCustomerPoints(res.customerPoints);
      setPointsInput('');
      setPointsReason('');
      toast.show({
        type: 'success',
        message: `Successfully ${action === 'ADD' ? 'added' : 'subtracted'} ${pts} points. New Score: ${res.customerPoints} pts`,
      });
    } catch (err: any) {
      // Backend failed: DO NOT update points in frontend, notify via global toast
      const errorMsg =
        err?.response?.data?.message ||
        err?.message ||
        `Failed to ${action === 'ADD' ? 'add' : 'subtract'} points. Please check network/backend connection.`;
      toast.show({
        type: 'error',
        message: `Points not ${action === 'ADD' ? 'added' : 'subtracted'}: ${errorMsg}`,
      });
    } finally {
      setIsAdjustingPoints(false);
    }
  };

  const handleSaveAdminActions = async () => {
    setIsSavingAdminActions(true);
    try {
      const targetCustId =
        params.customerId ||
        params.userId ||
        partnerUser?.id ||
        conversation?.customer?.id ||
        (conversation?.customer as any)?._id ||
        (typeof conversation?.customerId === 'string'
          ? conversation.customerId
          : (conversation?.customerId as any)?._id || (conversation?.customerId as any)?.id);

      if (targetCustId && !targetCustId.startsWith('conv-mock') && !targetCustId.startsWith('mock')) {
        await updateCustomerApi(targetCustId, {
          adminNotes: adminNoteText,
        }).catch(() => {});
      }

      Alert.alert('Saved', 'Admin notes updated successfully.');
      setShowAdminActions(false);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not save notes.');
    } finally {
      setIsSavingAdminActions(false);
    }
  };

  const isInternalAdminChat =
    conversation?.type === 'INTERNAL' ||
    (conversation?.type as any) === 'ADMIN_INTERNAL' ||
    partnerUser?.role === 'ADMIN' ||
    partnerUser?.role === 'SUPER_ADMIN' ||
    params.partnerRole === 'ADMIN' ||
    params.partnerRole === 'SUPER_ADMIN';

  const isCustomerConversation =
    Boolean(conversation) &&
    !isCustomer &&
    !isInternalAdminChat &&
    (conversation?.type === 'SUPPORT' ||
      (conversation?.type as any) === 'CUSTOMER_SUPPORT' ||
      partnerUser?.role === 'CUSTOMER');

  const myUserId = currentUser?.userId || currentUser?.id || '';
  const supportDisplayName = initData?.appConfig?.supportDisplayName || CUSTOMER_SUPPORT_CONFIG.supportDisplayName;
  const isSelfChat =
    (Boolean(myUserId) && partnerUser?.id === myUserId) ||
    (Boolean(currentUser?.username) && partnerUser?.username === currentUser?.username);
  const basePartnerName = isCustomer
    ? supportDisplayName
    : (partnerUser?.displayName && partnerUser.displayName !== 'Customer'
        ? partnerUser.displayName
        : (params.userName && params.userName !== 'Customer'
            ? params.userName
            : (partnerUser?.username ? `@${partnerUser.username}` : (partnerUser?.displayName || 'Chat Partner'))));
  const partnerName = isSelfChat ? `${basePartnerName} (You)` : basePartnerName;
  const partnerUsername =
    partnerUser?.username ||
    (params.userName?.startsWith('@') ? params.userName.slice(1) : undefined) ||
    (params as any).username ||
    '';
  const isPartnerOnline = Boolean(partnerUser?.isOnline);

  const isNearBottomRef = useRef(true);
  const initialScrollDoneRef = useRef(false);

  // Auto scroll to bottom on initial load or when user is already near the bottom
  useEffect(() => {
    if (messages.length > 0 && !isLoadingEarlier) {
      const lastMsg = messages[messages.length - 1];
      const isLastFromMe =
        lastMsg?.senderId === currentUser?.userId || Boolean(lastMsg?.isOptimistic);

      if (!initialScrollDoneRef.current || isLastFromMe || isNearBottomRef.current) {
        const isFirstScroll = !initialScrollDoneRef.current;
        initialScrollDoneRef.current = true;
        setTimeout(() => {
          scrollViewRef.current?.scrollToEnd({ animated: !isFirstScroll });
        }, 80);
      }
    }
  }, [messages.length, isLoadingEarlier, currentUser?.userId]);

  // Auto scroll to bottom when partner starts typing if user is near the bottom
  useEffect(() => {
    if (typingUsers.length > 0 && isNearBottomRef.current) {
      setTimeout(() => {
        scrollViewRef.current?.scrollToEnd({ animated: true });
      }, 60);
    }
  }, [typingUsers.length]);

  // Cleanup audio recording on unmount
  useEffect(() => {
    return () => {
      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
        recordingTimerRef.current = null;
      }
      if (recordingRef.current) {
        recordingRef.current.stop().catch(() => {});
        recordingRef.current = null;
      }
    };
  }, []);

  // Filter & match indices for in-thread search
  const matchingIndices = useMemo(() => {
    if (!searchQuery.trim()) return [];
    return messages
      .map((m, idx) => (m.content.toLowerCase().includes(searchQuery.toLowerCase()) ? idx : -1))
      .filter((idx) => idx !== -1);
  }, [messages, searchQuery]);

  const handleNextMatch = () => {
    if (matchingIndices.length === 0) return;
    setActiveMatchIndex((prev) => (prev + 1) % matchingIndices.length);
  };

  const handlePrevMatch = () => {
    if (matchingIndices.length === 0) return;
    setActiveMatchIndex((prev) => (prev - 1 + matchingIndices.length) % matchingIndices.length);
  };

  // Scroll to active search match
  useEffect(() => {
    if (!isSearching || matchingIndices.length === 0) return;
    const matchIdx = matchingIndices[activeMatchIndex];
    if (matchIdx !== undefined && messages[matchIdx]) {
      const matchMsg = messages[matchIdx];
      const yOffset = messageOffsetsRef.current[matchMsg.id];
      if (typeof yOffset === 'number' && scrollViewRef.current) {
        scrollViewRef.current.scrollTo({ y: Math.max(0, yOffset - 50), animated: true });
      }
    }
  }, [activeMatchIndex, matchingIndices, isSearching, messages]);

  const handleSendText = () => {
    const trimmed = inputText.trim();
    if (!trimmed) return;
    if (countWords(trimmed) > MAX_WORDS_PER_MESSAGE) {
      Alert.alert('Word Limit Exceeded', `Messages cannot exceed ${MAX_WORDS_PER_MESSAGE} words.`);
      return;
    }
    const currentReply = replyingTo;
    sendMessage(trimmed, 'TEXT', undefined, undefined, currentReply);
    setInputText('');
    setReplyingTo(null);
    setInputHeight(40); // Immediately reset expanded message bar back to compact single-line size
  };

  const handleTextChange = (text: string) => {
    // 1. Prevent more than 2 consecutive newlines with no letter gap
    let cleanText = text.replace(/(\r?\n\s*){3,}/g, '\n\n');
    cleanText = cleanText.replace(/^\n+/, '');

    // 2. Prevent exceeding MAX_WORDS_PER_MESSAGE (150 words)
    const words = countWords(cleanText);
    if (words > MAX_WORDS_PER_MESSAGE) {
      const wordsArray = cleanText.trim().split(/\s+/).slice(0, MAX_WORDS_PER_MESSAGE);
      cleanText = wordsArray.join(' ');
    }

    if (cleanText.length <= MAX_MESSAGE_LENGTH) {
      setInputText(cleanText);
      if (!cleanText) {
        setInputHeight(40);
      }
      handleInputTyping(cleanText);
    }
  };

  // ── Media Upload Flow (Optimistic In-Bubble Delivery — Zero Ugly Upload Banner) ──
  const processAndUploadFile = async (
    uri: string,
    filename: string,
    mimeType: string,
    mediaCategory: 'IMAGE' | 'VIDEO' | 'VOICE' | 'DOCUMENT',
    captionText?: string,
    cropRect?: MediaCropNormRect,
  ) => {
    setShowAttachMenu(false);
    const textToSend =
      captionText !== undefined ? captionText.trim() : inputText.trim() || undefined;
    const replySnapshot = replyingTo;

    if (captionText === undefined && textToSend) {
      setInputText('');
      setInputHeight(40);
    }
    if (replySnapshot) {
      setReplyingTo(null);
    }

    setTimeout(() => {
      scrollViewRef.current?.scrollToEnd?.({ animated: true });
    }, 60);

    await sendMediaUploadMessage(
      {
        uri,
        filename,
        mimeType,
        mediaCategory,
        captionText: textToSend,
        cropRect,
      },
      replySnapshot,
    );
  };

  const handlePickImage = async (useCamera = false) => {
    try {
      setShowAttachMenu(false);
      await new Promise((resolve) => setTimeout(resolve, 180));

      const { status } = useCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Camera / Media Library permission is required to send photos.');
        return;
      }

      const result = useCamera
        ? await ImagePicker.launchCameraAsync({
            mediaTypes: ['images'],
            allowsEditing: false,
            quality: 1,
          })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            allowsEditing: false,
            quality: 1,
          });

      if (!result.canceled && result.assets?.[0]) {
        const asset = result.assets[0];
        const rawExt = asset.uri?.split('.').pop()?.split('?')[0]?.toLowerCase();
        const ext = rawExt && ['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic'].includes(rawExt) ? rawExt : 'jpg';
        const filename = asset.fileName || `photo-${Date.now()}.${ext}`;
        const mimeType =
          asset.mimeType && asset.mimeType.startsWith('image/')
            ? asset.mimeType
            : ext === 'png'
            ? 'image/png'
            : ext === 'webp'
            ? 'image/webp'
            : 'image/jpeg';
        setPendingPhoto({
          uri: asset.uri,
          filename,
          mimeType,
          caption: '',
          width: asset.width,
          height: asset.height,
        });
      }
    } catch {
      // Ignore image picker error
    }
  };

  const handlePickVideo = async () => {
    try {
      setShowAttachMenu(false);
      await new Promise((resolve) => setTimeout(resolve, 180));

      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Media Library permission is required to send videos.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['videos'],
        videoMaxDuration: 180,
        allowsEditing: false,
        videoQuality: ImagePicker.UIImagePickerControllerQualityType.Medium,
        videoExportPreset: ImagePicker.VideoExportPreset.MediumQuality,
      });

      if (!result.canceled && result.assets?.[0]) {
        const asset = result.assets[0];
        const rawExt = asset.uri?.split('.').pop()?.split('?')[0]?.toLowerCase();
        const ext = rawExt && ['mp4', 'mov', 'webm', '3gp', 'm4v'].includes(rawExt) ? rawExt : 'mp4';
        const filename = asset.fileName || `video-${Date.now()}.${ext}`;
        const mimeType =
          asset.mimeType && asset.mimeType.startsWith('video/')
            ? asset.mimeType
            : ext === 'mov'
            ? 'video/quicktime'
            : 'video/mp4';
        setPendingVideo({
          uri: asset.uri,
          filename,
          mimeType,
        });
      }
    } catch {
      // Ignore video picker error
    }
  };

  const handleConfirmSendPhoto = async (overrideCropRect?: MediaCropNormRect) => {
    if (!pendingPhoto) return;
    const snap = pendingPhoto;
    const activeCrop = overrideCropRect ?? snap.cropRect;
    setPendingPhoto(null);
    setIsSendingMedia(false);
    void processAndUploadFile(
      snap.uri,
      snap.filename,
      snap.mimeType,
      'IMAGE',
      snap.caption,
      activeCrop,
    );
  };

  const handleConfirmSendVideo = async () => {
    if (!pendingVideo) return;
    const snap = pendingVideo;
    setPendingVideo(null);
    setIsSendingMedia(false);
    void processAndUploadFile(
      snap.uri,
      snap.filename,
      snap.mimeType,
      'VIDEO',
    );
  };

  // ── Voice Recording Flow ───────────────────────────────────────────────────
  const startVoiceRecording = async () => {
    try {
      setShowAttachMenu(false);
      if (!AudioHelper.isAvailable()) {
        Alert.alert(
          'Feature Unavailable',
          'Voice messaging requires a standalone or development build (not available in Expo Go).'
        );
        return;
      }

      const perm = await AudioHelper.requestPermissionsAsync();
      if (perm.status !== 'granted') {
        Alert.alert('Permission Required', 'Microphone permission is needed to record voice messages.');
        return;
      }

      await AudioHelper.setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });

      const { recording: newRecording } = await AudioHelper.createRecordingAsync();

      recordingRef.current = newRecording;
      setRecording(newRecording);
      setIsRecording(true);
      setRecordingDuration(0);
      recordingStartTimeRef.current = Date.now();

      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
      }
      recordingTimerRef.current = setInterval(() => {
        const elapsed = Math.floor((Date.now() - recordingStartTimeRef.current) / 1000);
        setRecordingDuration(elapsed);
      }, 500);
    } catch {
      Alert.alert('Recording Failed', 'Could not start audio recording.');
    }
  };

  const cancelVoiceRecording = async () => {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    setIsRecording(false);
    setRecordingDuration(0);
    const rec = recordingRef.current || recording;
    recordingRef.current = null;
    setRecording(null);
    if (rec) {
      try {
        await rec.stop();
      } catch {}
    }
  };

  const stopAndSendVoiceRecording = async () => {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    const rec = recordingRef.current || recording;
    recordingRef.current = null;
    setRecording(null);
    setIsRecording(false);

    if (!rec) return;

    try {
      await rec.stop();
      const uri = rec.uri;
      if (uri) {
        await processAndUploadFile(uri, `voice-note-${Date.now()}.m4a`, 'audio/m4a', 'VOICE');
      }
    } catch {
      // Ignore stop recording error
    }
  };

  const formatSeconds = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const formatMessageTime = (dateStr?: string) => {
    if (!dateStr) return '';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return '';
      return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    } catch {
      return '';
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background.primary }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      {/* Header — WhatsApp / iOS Glass with NO calling buttons and NO verified badge */}
      <SafeAreaView
        edges={['top']}
        style={{ backgroundColor: colors.glass.background }}
        onTouchStart={() => {
          if (actionMenuMessage) setActionMenuMessage(null);
        }}
      >
        <View
          style={[
            styles.header,
            {
              borderBottomColor: colors.border.default,
              backgroundColor: colors.glass.background,
            },
          ]}
        >
          {/* Back Button */}
          <Pressable
            onPress={() => router.back()}
            style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.7 }]}
            accessibilityLabel="Go back"
          >
            <Ionicons name="arrow-back" size={24} color={colors.text.primary} />
          </Pressable>

          {/* User / Partner Avatar with online indicator (Click to view full photo) */}
          <Pressable
            onPress={() => setPartnerPhotoModalVisible(true)}
            style={({ pressed }) => [styles.avatarWrap, pressed && { opacity: 0.8 }]}
            accessibilityLabel={`View ${partnerName}'s photo`}
          >
            <Avatar
              avatarKey={partnerUser?.avatarKey}
              name={partnerName}
              size="sm"
            />
            <View
              style={[
                styles.onlineDot,
                {
                  backgroundColor: isPartnerOnline ? colors.status.online : colors.status.offline,
                  borderColor: colors.background.primary,
                },
              ]}
            />
          </Pressable>

          {/* Header Info — Tapping header opens the 3-dot customer info & notes settings */}
          <Pressable
            style={({ pressed }) => [styles.headerInfo, pressed && { opacity: 0.85 }]}
            onPress={() => {
              if (isAdminOrSuperAdmin && isCustomerConversation) {
                handleOpenAdminActions();
              }
            }}
            accessibilityRole="button"
            accessibilityLabel="Open customer settings and admin notes"
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'nowrap' }}>
              <Text
                numberOfLines={1}
                style={[
                  styles.companyName,
                  {
                    color: colors.text.primary,
                    fontFamily: typography.fontFamily.bold,
                    maxWidth: isCustomerConversation ? '65%' : '100%',
                  },
                ]}
              >
                {partnerName}
              </Text>
              {Boolean(partnerUsername && !isCustomer) && (
                <Text
                  numberOfLines={1}
                  style={{
                    fontSize: 12,
                    color: colors.text.muted,
                    fontFamily: typography.fontFamily.regular,
                  }}
                >
                  @{partnerUsername}
                </Text>
              )}
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'nowrap' }}>
              {isCustomerConversation && typingUsers.length === 0 && (() => {
                const rank = getCustomerRank(customerPoints, isDark);
                return (
                  <View
                    style={[
                      styles.headerRankBadge,
                      {
                        backgroundColor: rank.bgColor,
                        borderColor: rank.borderColor,
                      },
                    ]}
                  >
                    <Text style={[styles.headerRankBadgeText, { color: rank.color }]}>
                      {customerPoints} pts
                    </Text>
                  </View>
                );
              })()}
              <Text
                numberOfLines={1}
                style={[
                  styles.statusText,
                  {
                    color:
                      typingUsers.length > 0
                        ? colors.primary.default
                        : isPartnerOnline
                        ? colors.status.online
                        : colors.text.muted,
                    fontFamily: typography.fontFamily.medium,
                    fontStyle: typingUsers.length > 0 ? 'italic' : 'normal',
                  },
                ]}
              >
                {typingUsers.length > 0
                  ? isCustomer
                    ? `${supportDisplayName} is typing...`
                    : `${typingUsers[0].displayName} is typing...`
                  : isPartnerOnline
                  ? 'Active now'
                  : 'Offline'}
              </Text>
            </View>
          </Pressable>

          {/* Header Actions (Search Toggle & 3-Dot Admin Controls) */}
          <View style={styles.headerRight}>
            <Pressable
              onPress={() => {
                setIsSearching((prev) => !prev);
                setSearchQuery('');
              }}
              style={({ pressed }) => [styles.headerIconBtn, pressed && { opacity: 0.7 }]}
              accessibilityLabel="Search messages"
            >
              <Ionicons
                name={isSearching ? 'close' : 'search'}
                size={21}
                color={isSearching ? colors.primary.default : colors.text.primary}
              />
            </Pressable>

            {isAdminOrSuperAdmin && isCustomerConversation && (
              <Pressable
                onPress={handleOpenAdminActions}
                style={({ pressed }) => [styles.headerIconBtn, pressed && { opacity: 0.7 }, { marginLeft: 2 }]}
                accessibilityLabel="Customer management and admin notes"
              >
                <Ionicons name="ellipsis-vertical" size={20} color={colors.text.primary} />
              </Pressable>
            )}
          </View>
        </View>

        {/* WhatsApp / FB Messenger-style Offline & Reconnecting Top Status Header */}
        <NetworkStatusBar />

        {/* In-Conversation Search Floating Ribbon */}
        {isSearching && (
          <View
            style={[
              styles.searchBarRibbon,
              {
                backgroundColor: colors.background.muted,
                borderBottomColor: colors.border.default,
              },
            ]}
          >
            <Ionicons name="search" size={16} color={colors.text.muted} style={{ marginRight: 8 }} />
            <TextInput
              style={[
                styles.searchTextInput,
                {
                  color: colors.text.primary,
                  fontFamily: typography.fontFamily.regular,
                },
              ]}
              placeholder="Search in this conversation..."
              placeholderTextColor={colors.text.muted}
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoFocus
            />

            {matchingIndices.length > 0 && (
              <View style={styles.matchCounter}>
                <Text style={[styles.matchText, { color: colors.text.muted, fontFamily: typography.fontFamily.medium }]}>
                  {activeMatchIndex + 1} of {matchingIndices.length}
                </Text>
                <Pressable onPress={handlePrevMatch} style={styles.arrowBtn}>
                  <Ionicons name="chevron-up" size={16} color={colors.text.primary} />
                </Pressable>
                <Pressable onPress={handleNextMatch} style={styles.arrowBtn}>
                  <Ionicons name="chevron-down" size={16} color={colors.text.primary} />
                </Pressable>
                {hasMoreEarlier && (
                  <Pressable
                    onPress={loadEarlierMessages}
                    disabled={isLoadingEarlier}
                    style={[styles.searchLoadMoreBtn, { backgroundColor: colors.background.secondary }]}
                  >
                    {isLoadingEarlier ? (
                      <ActivityIndicator size="small" color={colors.primary.default} />
                    ) : (
                      <Text style={[styles.searchLoadMoreText, { color: colors.primary.default, fontFamily: typography.fontFamily.semiBold }]}>
                        + Older
                      </Text>
                    )}
                  </Pressable>
                )}
              </View>
            )}

            {searchQuery.trim().length > 0 && matchingIndices.length === 0 && (
              <View style={styles.matchCounter}>
                <Text style={[styles.matchText, { color: colors.text.muted, fontFamily: typography.fontFamily.medium }]}>
                  0 matches
                </Text>
                {hasMoreEarlier && (
                  <Pressable
                    onPress={loadEarlierMessages}
                    disabled={isLoadingEarlier}
                    style={[styles.searchLoadMoreBtn, { backgroundColor: colors.background.secondary }]}
                  >
                    {isLoadingEarlier ? (
                      <ActivityIndicator size="small" color={colors.primary.default} />
                    ) : (
                      <Text style={[styles.searchLoadMoreText, { color: colors.primary.default, fontFamily: typography.fontFamily.semiBold }]}>
                        Search older
                      </Text>
                    )}
                  </Pressable>
                )}
              </View>
            )}
          </View>
        )}

        {/* Pinned Message Ribbon */}
        {Boolean(currentPin) && (
          <View
            style={[
              styles.pinnedRibbon,
              {
                backgroundColor: colors.background.card,
                borderBottomColor: colors.border.default,
              },
            ]}
          >
            <View style={[styles.pinnedAccentBar, { backgroundColor: colors.primary.default }]} />
            <Pressable onPress={handleScrollToMessage} style={styles.pinnedContentWrap}>
              <View style={styles.pinnedHeaderRow}>
                <Ionicons name="pin" size={13} color={colors.primary.default} style={{ marginRight: 4 }} />
                <Text style={[styles.pinnedTitleText, { color: colors.primary.default, fontFamily: typography.fontFamily.semiBold }]}>
                  Pinned Message
                </Text>
              </View>
              <Text numberOfLines={1} style={[styles.pinnedBodyText, { color: colors.text.secondary, fontFamily: typography.fontFamily.regular }]}>
                {currentPin?.content || 'Attached media'}
              </Text>
            </Pressable>

            <Pressable
              onPress={handleConfirmUnpin}
              hitSlop={8}
              style={styles.pinnedCloseBtn}
              accessibilityLabel="Unpin message"
            >
              <Ionicons name="close" size={16} color={colors.text.muted} />
            </Pressable>
          </View>
        )}
      </SafeAreaView>

      {/* Thin Announcement / Update Slider Banner */}
      {companyTickerItems.length > 0 && (
        <View style={{ paddingHorizontal: 10, paddingVertical: 3 }}>
          <MovingStripeBanner
            items={companyTickerItems}
            badgeLabel="UPDATES"
            badgeIcon="flash"
            durationMs={38000}
          />
        </View>
      )}

      {/* Messages Scroll Area */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        {isLoading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.primary.default} />
            <Text style={[styles.loadingText, { color: colors.text.muted, fontFamily: typography.fontFamily.medium }]}>
              Loading conversation...
            </Text>
          </View>
        ) : error ? (
          <View style={styles.loadingContainer}>
            <Ionicons name="alert-circle-outline" size={36} color={colors.status.error} />
            <Text style={[styles.loadingText, { color: colors.status.error, fontFamily: typography.fontFamily.medium }]}>
              {error}
            </Text>
          </View>
        ) : (
          <ScrollView
            ref={scrollViewRef}
            style={{ flex: 1 }}
            contentContainerStyle={styles.chatScroll}
            keyboardShouldPersistTaps="always"
            showsVerticalScrollIndicator={false}
            scrollEventThrottle={16}
            onScroll={(e) => {
              const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
              const distanceFromBottom =
                contentSize.height - (layoutMeasurement.height + contentOffset.y);
              isNearBottomRef.current = distanceFromBottom < 140;
            }}
            onScrollBeginDrag={() => {
              if (actionMenuMessage) setActionMenuMessage(null);
            }}
          >
            {/* Invisible full-area backdrop inside ScrollView to dismiss message options when tapping anywhere else */}
            {Boolean(actionMenuMessage) && (
              <Pressable
                style={[StyleSheet.absoluteFill, { zIndex: 1 }]}
                onPress={() => setActionMenuMessage(null)}
              />
            )}

            {/* Reverse Pagination: Load Earlier Messages */}
            {hasMoreEarlier && (
              <View style={styles.loadEarlierWrap}>
                {isLoadingEarlier ? (
                  <ActivityIndicator size="small" color={colors.primary.default} />
                ) : (
                  <Pressable
                    onPress={loadEarlierMessages}
                    style={[styles.loadEarlierBtn, { backgroundColor: colors.background.muted }]}
                  >
                    <Ionicons name="arrow-up" size={14} color={colors.text.primary} style={{ marginRight: 4 }} />
                    <Text style={[styles.loadEarlierText, { color: colors.text.primary, fontFamily: typography.fontFamily.semiBold }]}>
                      Load earlier messages (20)
                    </Text>
                  </Pressable>
                )}
              </View>
            )}

            {/* Encryption Notice */}
            <View
              style={[
                styles.securityNotice,
                {
                  backgroundColor: colors.glass.background,
                  borderColor: colors.border.default,
                },
              ]}
            >
              <Ionicons name="lock-closed" size={12} color={colors.status.online} />
              <Text
                style={[
                  styles.securityText,
                  {
                    color: colors.text.secondary,
                    fontFamily: typography.fontFamily.medium,
                  },
                ]}
              >
                End-to-end encrypted direct company support communication.
              </Text>
            </View>

            {/* Messages list */}
            {messages.length === 0 ? (
              <View style={styles.emptyWrap}>
                <Ionicons name="chatbubbles-outline" size={40} color={colors.text.muted} />
                <Text style={[styles.emptyText, { color: colors.text.muted, fontFamily: typography.fontFamily.medium }]}>
                  No messages yet. Send a message to start the conversation!
                </Text>
              </View>
            ) : (
              messages.map((msg, idx) => {
                if (!msg) return null;
                const msgSenderId =
                  typeof msg.senderId === 'object' && msg.senderId !== null
                    ? (msg.senderId as any)._id || (msg.senderId as any).id
                    : msg.senderId;
                const isMe =
                  (Boolean(myUserId) && msgSenderId === myUserId) ||
                  (Boolean(currentUser?.username) && msg.senderUsername === currentUser?.username);

                // Determine bubble alignment and sender label based on chat context:
                let isBubbleRight = false;
                let showSenderName = false;
                let senderDisplayName = msg.senderName || 'User';

                if (isCustomer) {
                  // Case 1: Customer View — Clean 1-on-1 feel with NO name labels above bubbles
                  isBubbleRight = isMe || msg.senderRole === 'CUSTOMER';
                  showSenderName = false;
                } else if (isInternalAdminChat) {
                  // Case 2: Admin <-> Admin 1-on-1 (WhatsApp style)
                  // My messages on the right, other admin's on the left
                  isBubbleRight = isMe;
                  showSenderName = !isBubbleRight;
                  senderDisplayName = msg.senderName || 'Admin Staff';
                } else {
                  // Case 3: Admin/SuperAdmin <-> Customer View
                  // All Admin/SuperAdmin messages on the RIGHT with name of who wrote it
                  // Customer messages on the LEFT with customer name
                  const isStaff = msg.senderRole === 'ADMIN' || msg.senderRole === 'SUPER_ADMIN' || isMe;
                  if (isStaff) {
                    isBubbleRight = true;
                    showSenderName = true;
                    senderDisplayName = isMe ? `${msg.senderName || 'Admin'} (You)` : (msg.senderName || 'Admin');
                  } else {
                    isBubbleRight = false;
                    showSenderName = true;
                    senderDisplayName = msg.senderName || (partnerName !== 'Customer' ? partnerName : 'Customer');
                  }
                }

                const hasMedia = Array.isArray(msg.mediaAssets) && msg.mediaAssets.length > 0;
                const imageAsset = hasMedia ? msg.mediaAssets?.find((a) => a && a.type === 'IMAGE') : undefined;
                const voiceAsset = hasMedia
                  ? (msg.mediaAssets?.find((a) => a && a.type === 'VOICE') || (msg.type === 'VOICE' ? msg.mediaAssets?.[0] : undefined))
                  : undefined;
                const videoAsset = hasMedia ? msg.mediaAssets?.find((a) => a && a.type === 'VIDEO') : undefined;

                const rawMsgContent = typeof msg.content === 'string' ? msg.content : '';
                const trimmedRawContent = rawMsgContent.trim();
                const isAutoMediaCaption =
                  hasMedia &&
                  ['📷 Photo', '🎥 Video', '🎙️ Voice note', '📄 Document'].includes(trimmedRawContent);
                const msgContent = isAutoMediaCaption ? '' : rawMsgContent;

                const isMatched =
                  searchQuery.trim().length > 0 &&
                  msgContent.toLowerCase().includes(searchQuery.toLowerCase());
                const isCurrentMatch = matchingIndices[activeMatchIndex] === idx;

                const isVisualMedia = Boolean(imageAsset || videoAsset);
                const isMediaOnly = Boolean(isVisualMedia && !voiceAsset);
                const isPinned = Array.isArray(pinnedItems) && pinnedItems.some((p) => p && p.messageId === msg.id);
                const prevMsg = idx > 0 ? messages[idx - 1] : null;
                const showDateHeader = isDifferentCalendarDay(prevMsg?.createdAt, msg.createdAt);
                const isLastMessageInThread = idx === messages.length - 1;

                return (
                  <React.Fragment key={msg.id || msg.idempotencyKey || idx}>
                    {showDateHeader && (
                      <View style={styles.dateSeparatorRow}>
                        <View style={[styles.dateSeparatorLine, { backgroundColor: colors.border.default }]} />
                        <Text
                          style={[
                            styles.dateSeparatorText,
                            { color: colors.text.muted, fontFamily: typography.fontFamily.semiBold },
                          ]}
                        >
                          {formatDateSeparatorLabel(msg.createdAt)}
                        </Text>
                        <View style={[styles.dateSeparatorLine, { backgroundColor: colors.border.default }]} />
                      </View>
                    )}

                    <View
                      pointerEvents="box-none"
                      onLayout={(event) => {
                        if (msg?.id && messageOffsetsRef.current && event?.nativeEvent?.layout) {
                          messageOffsetsRef.current[msg.id] = event.nativeEvent.layout.y;
                        }
                      }}
                      style={[
                        styles.bubbleWrap,
                        isBubbleRight ? styles.bubbleWrapRight : styles.bubbleWrapLeft,
                        actionMenuMessage?.id === msg.id && { zIndex: 10 },
                      ]}
                    >
                    {/* Sender name above frameless visual media (Photo / Video) */}
                    {showSenderName && isMediaOnly && (
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.senderLabel,
                          {
                            color: colors.text.muted,
                            fontFamily: typography.fontFamily.semiBold,
                            alignSelf: isBubbleRight ? 'flex-end' : 'flex-start',
                            marginBottom: 4,
                            paddingHorizontal: 4,
                          },
                        ]}
                      >
                        {senderDisplayName}
                      </Text>
                    )}

                    <View style={[styles.bubbleRowWrap, isBubbleRight ? { justifyContent: 'flex-end' } : { justifyContent: 'flex-start' }]}>
                      {isBubbleRight && msg.isFailed && (
                        <Pressable
                          onPress={() => void retryMessage(msg.id)}
                          hitSlop={8}
                          style={styles.redoSideBtn}
                          accessibilityLabel="Retry sending message"
                        >
                          <Ionicons name="refresh-circle" size={28} color={colors.status.error} />
                        </Pressable>
                      )}

                      <Pressable
                        onPress={() => {
                          if (msg.isFailed) {
                            void retryMessage(msg.id);
                            return;
                          }
                          if (actionMenuMessage) setActionMenuMessage(null);
                        }}
                        onLongPress={() => handleMessageLongPress(msg, isLastMessageInThread)}
                        delayLongPress={240}
                        style={[
                          styles.bubble,
                          isMediaOnly
                            ? styles.bubbleMediaOnly
                            : isBubbleRight
                            ? [
                                styles.bubbleRight,
                                {
                                  backgroundColor: colors.primary.default,
                                },
                              ]
                            : [
                                styles.bubbleLeft,
                                {
                                  backgroundColor: colors.background.secondary,
                                  borderColor: colors.border.default,
                                },
                              ],
                          !isMediaOnly &&
                            actionMenuMessage?.id === msg.id && {
                              borderWidth: 1.5,
                              borderColor: isBubbleRight ? themeColors.blue[300] : colors.primary.default,
                            },
                          msg.isFailed && {
                            borderWidth: 1.5,
                            borderColor: colors.status.error,
                          },
                          isMatched && {
                            borderWidth: 2,
                          borderColor: isCurrentMatch ? colors.status.warning : colors.primary.hover,
                        },
                        highlightedMessageId === msg.id && {
                          borderWidth: 2,
                          borderColor: colors.status.warning,
                          shadowColor: colors.status.warning,
                          shadowOpacity: 0.5,
                          shadowRadius: 8,
                          elevation: 6,
                        },
                      ]}
                    >
                      {showSenderName && !isMediaOnly && (
                        <Text
                          style={[
                            styles.senderLabel,
                            isBubbleRight
                              ? {
                                  color: 'rgba(255, 255, 255, 0.9)',
                                  fontFamily: typography.fontFamily.semiBold,
                                  alignSelf: 'flex-end',
                                  marginBottom: 3,
                                }
                              : {
                                  color: isDark ? themeColors.blue[300] : themeColors.blue[700],
                                  fontFamily: typography.fontFamily.semiBold,
                                  marginBottom: 3,
                                },
                          ]}
                        >
                          {senderDisplayName}
                        </Text>
                      )}

                      {/* Quoted Message Box (Reply) */}
                      {(msg.replyTo || (msg.replyToMessageId && messages.some((m) => m.id === msg.replyToMessageId))) && (() => {
                        const rep = msg.replyTo || (() => {
                          const found = messages.find((m) => m.id === msg.replyToMessageId);
                          return found ? { id: found.id, senderName: found.senderName, content: found.content } : null;
                        })();
                        if (!rep) return null;

                        return (
                          <Pressable
                            onPress={() => {
                              if (actionMenuMessage) {
                                setActionMenuMessage(null);
                                return;
                              }
                              if (rep.id) void handleScrollToSpecificMessage(rep.id);
                            }}
                            onLongPress={() => handleMessageLongPress(msg, isLastMessageInThread)}
                            delayLongPress={240}
                            style={[
                              styles.quoteBox,
                              {
                                backgroundColor: isMediaOnly
                                  ? isDark
                                    ? 'rgba(30, 41, 59, 0.9)'
                                    : 'rgba(241, 245, 249, 0.95)'
                                  : isBubbleRight
                                  ? 'rgba(0, 0, 0, 0.16)'
                                  : isDark
                                  ? 'rgba(255, 255, 255, 0.08)'
                                  : 'rgba(0, 0, 0, 0.05)',
                                borderLeftColor: isMediaOnly
                                  ? colors.primary.default
                                  : isBubbleRight
                                  ? themeColors.white
                                  : colors.primary.default,
                                marginBottom: 6,
                              },
                            ]}
                          >
                            <Text
                              numberOfLines={1}
                              style={[
                                styles.quoteSender,
                                {
                                  color: isMediaOnly
                                    ? colors.primary.default
                                    : isBubbleRight
                                    ? themeColors.white
                                    : colors.primary.default,
                                  fontFamily: typography.fontFamily.semiBold,
                                },
                              ]}
                            >
                              {rep.senderName || 'Replied Message'}
                            </Text>
                            <Text
                              numberOfLines={1}
                              style={[
                                styles.quoteText,
                                {
                                  color: isMediaOnly
                                    ? colors.text.secondary
                                    : isBubbleRight
                                    ? 'rgba(255, 255, 255, 0.85)'
                                    : colors.text.secondary,
                                  fontFamily: typography.fontFamily.regular,
                                },
                              ]}
                            >
                              {rep.content || '[Attached Media]'}
                            </Text>
                          </Pressable>
                        );
                      })()}

                      {/* Deleted Message Placeholder */}
                      {msg.isDeleted ? (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4, paddingHorizontal: 2 }}>
                          <Ionicons
                            name="ban-outline"
                            size={14}
                            color={isBubbleRight ? 'rgba(255, 255, 255, 0.7)' : colors.text.muted}
                          />
                          <Text
                            style={{
                              fontStyle: 'italic',
                              fontSize: 13,
                              color: isBubbleRight ? 'rgba(255, 255, 255, 0.8)' : colors.text.muted,
                              fontFamily: typography.fontFamily.regular,
                            }}
                          >
                            This message was deleted
                          </Text>
                        </View>
                      ) : (
                        <>
                          {/* 1. Image Attachment Render (Frameless edge-to-edge, no blue/border box) */}
                      {imageAsset && (
                        <Pressable
                          onPress={() => {
                            if (actionMenuMessage) {
                              setActionMenuMessage(null);
                              return;
                            }
                            setPreviewImageUrl(resolveMediaUrl(imageAsset.url));
                          }}
                          onLongPress={() => handleMessageLongPress(msg, isLastMessageInThread)}
                          delayLongPress={240}
                          style={[
                            styles.imageAttachWrap,
                            msg.isFailed && {
                              borderWidth: 1.5,
                              borderColor: colors.status.error,
                            },
                          ]}
                        >
                          <Image
                            source={{ uri: resolveMediaUrl(imageAsset.url) || '' }}
                            style={styles.imageAttach}
                            resizeMode="cover"
                            resizeMethod="resize"
                            fadeDuration={0}
                          />
                          <View style={styles.floatingMediaBadge}>
                            {isPinned && (
                              <Ionicons
                                name="pin"
                                size={11}
                                color={themeColors.blue[300]}
                                style={{ marginRight: 3 }}
                              />
                            )}
                            <Text style={styles.floatingMediaTime}>
                              {formatMessageTime(msg.createdAt)}
                            </Text>
                            {isBubbleRight && (() => {
                              const tick = getTickIconInfo(msg, isPartnerOnline);
                              return (
                                <Ionicons
                                  name={tick.name}
                                  size={13}
                                  color={tick.color}
                                  style={{ marginLeft: 3 }}
                                />
                              );
                            })()}
                          </View>
                        </Pressable>
                      )}

                      {/* 2. Video Attachment Render (Frameless Interactive Card with 1st Frame) */}
                      {videoAsset && (
                        <VideoMessageCard
                          url={resolveMediaUrl(videoAsset.url) || ''}
                          onPress={() => {
                            if (actionMenuMessage) {
                              setActionMenuMessage(null);
                              return;
                            }
                            setPreviewVideoUrl({
                              url: resolveMediaUrl(videoAsset.url) || '',
                              title: 'Video',
                            });
                          }}
                          onLongPress={() => handleMessageLongPress(msg, isLastMessageInThread)}
                          isMediaOnly={isMediaOnly}
                          isPinned={isPinned}
                          time={formatMessageTime(msg.createdAt)}
                          isMe={isBubbleRight}
                          isOptimistic={msg.isOptimistic}
                          isFailed={msg.isFailed}
                          isRead={msg.isRead}
                          isDelivered={msg.isDelivered}
                          isPartnerOnline={isPartnerOnline}
                        />
                      )}

                      {/* 3. Voice Note Audio Player */}
                      {voiceAsset && (
                        <VoiceNoteBubble
                          url={resolveMediaUrl(voiceAsset.url) || ''}
                          isMe={isBubbleRight}
                          onLongPress={() => handleMessageLongPress(msg, isLastMessageInThread)}
                        />
                      )}

                      {/* 4. Text or Caption Content */}
                      {Boolean(msgContent.trim()) && (
                        <View
                          style={
                            isMediaOnly
                              ? [
                                  styles.mediaCaptionBubble,
                                  isBubbleRight
                                    ? { backgroundColor: colors.primary.default, alignSelf: 'flex-end' }
                                    : {
                                        backgroundColor: colors.background.secondary,
                                        borderColor: colors.border.default,
                                        borderWidth: StyleSheet.hairlineWidth,
                                        alignSelf: 'flex-start',
                                      },
                                ]
                              : undefined
                          }
                        >
                          <Text
                            style={[
                              styles.bubbleText,
                              {
                                color: isBubbleRight ? themeColors.white : colors.text.primary,
                                fontFamily: typography.fontFamily.regular,
                                marginTop: !isMediaOnly && hasMedia ? 6 : 0,
                              },
                            ]}
                          >
                            {msgContent}
                          </Text>
                        </View>
                      )}
                      </>
                    )}

                      {!isMediaOnly && (
                        <View style={styles.bubbleFooter}>
                          {isPinned && (
                            <Ionicons
                              name="pin"
                              size={11}
                              color={isBubbleRight ? themeColors.blue[300] : colors.primary.default}
                              style={{ marginRight: 4 }}
                            />
                          )}
                          <Text
                            style={[
                              styles.timestamp,
                              {
                                color: isBubbleRight ? 'rgba(255,255,255,0.7)' : colors.text.muted,
                                fontFamily: typography.fontFamily.regular,
                              },
                            ]}
                          >
                            {formatMessageTime(msg.createdAt)}
                          </Text>
                          {isBubbleRight && (() => {
                            const tick = getTickIconInfo(msg, isPartnerOnline);
                            return (
                              <Ionicons
                                name={tick.name}
                                size={14}
                                color={tick.color}
                                style={{ marginLeft: 3 }}
                              />
                            );
                          })()}
                        </View>
                      )}
                    </Pressable>
                    </View>

                    {/* Compact Vertical One-Line-Per-Option Action Menu (Reply / Pin / Copy) rendered cleanly below the bubble without shifting message position */}
                    {actionMenuMessage?.id === msg.id && (
                      <View
                        style={[
                          styles.compactActionMenu,
                          {
                            backgroundColor: isDark ? themeColors.slate[800] : themeColors.slate[900],
                            borderColor: isDark ? themeColors.slate[700] : themeColors.slate[800],
                            alignSelf: isBubbleRight ? 'flex-end' : 'flex-start',
                          },
                        ]}
                      >
                        <Pressable
                          onPress={() => {
                            setActionMenuMessage(null);
                            setReplyingTo(msg);
                          }}
                          style={({ pressed }) => [styles.compactActionRow, pressed && { opacity: 0.7 }]}
                        >
                          <Ionicons name="arrow-undo-outline" size={14} color={themeColors.white} />
                          <Text
                            numberOfLines={1}
                            style={[styles.compactActionText, { fontFamily: typography.fontFamily.medium }]}
                          >
                            Reply
                          </Text>
                        </Pressable>

                        <View style={styles.compactActionRowDivider} />

                        <Pressable
                          onPress={async () => {
                            setActionMenuMessage(null);
                            try {
                              if (isPinned) {
                                await unpinMessage(msg.id);
                              } else {
                                await pinMessage(msg.id);
                              }
                            } catch {
                              // Ignore pin toggle failure
                            }
                          }}
                          style={({ pressed }) => [styles.compactActionRow, pressed && { opacity: 0.7 }]}
                        >
                          <Ionicons
                            name={isPinned ? 'pin' : 'pin-outline'}
                            size={14}
                            color={isPinned ? colors.status.warning : themeColors.white}
                          />
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.compactActionText,
                              {
                                fontFamily: typography.fontFamily.medium,
                                color: isPinned ? colors.status.warning : themeColors.white,
                              },
                            ]}
                          >
                            {isPinned ? 'Unpin' : 'Pin'}
                          </Text>
                        </Pressable>

                        {Boolean(msgContent.trim()) && (
                          <>
                            <View style={styles.compactActionRowDivider} />
                            <Pressable
                              onPress={async () => {
                                setActionMenuMessage(null);
                                await Clipboard.setStringAsync(msgContent);
                                setCopySuccessToast(true);
                                setTimeout(() => setCopySuccessToast(false), 2000);
                              }}
                              style={({ pressed }) => [styles.compactActionRow, pressed && { opacity: 0.7 }]}
                            >
                              <Ionicons name="copy-outline" size={14} color={themeColors.white} />
                              <Text
                                numberOfLines={1}
                                style={[styles.compactActionText, { fontFamily: typography.fontFamily.medium }]}
                              >
                                Copy
                              </Text>
                            </Pressable>
                          </>
                        )}

                        {/* Delete for Everyone option (Self or Admin) */}
                        {Boolean((isBubbleRight || isAdminOrSuperAdmin) && !msg.isDeleted) && (
                          <>
                            <View style={styles.compactActionRowDivider} />
                            <Pressable
                              onPress={() => {
                                setActionMenuMessage(null);
                                Alert.alert(
                                  'Delete Message',
                                  'Are you sure you want to delete this message? It will be deleted for everyone in this conversation.',
                                  [
                                    { text: 'Cancel', style: 'cancel' },
                                    {
                                      text: 'Delete for Everyone',
                                      style: 'destructive',
                                      onPress: () => void deleteMessage(msg.id),
                                    },
                                  ]
                                );
                              }}
                              style={({ pressed }) => [styles.compactActionRow, pressed && { opacity: 0.7 }]}
                            >
                              <Ionicons name="trash-outline" size={14} color={colors.status.error} />
                              <Text
                                numberOfLines={1}
                                style={[
                                  styles.compactActionText,
                                  {
                                    fontFamily: typography.fontFamily.medium,
                                    color: colors.status.error,
                                  },
                                ]}
                              >
                                Delete
                              </Text>
                            </Pressable>
                          </>
                        )}
                      </View>
                    )}

                    {/* Failed Message Row: Red Status + Manual Resend (Redo) Button */}
                    {isBubbleRight && msg.isFailed && (
                      <View style={styles.failedActionRow}>
                        <Ionicons name="alert-circle" size={13} color={colors.status.error} />
                        <Text
                          style={[
                            styles.failedStatusText,
                            {
                              color: colors.status.error,
                              fontFamily: typography.fontFamily.medium,
                            },
                          ]}
                        >
                          Not sent
                        </Text>

                        <Pressable
                          onPress={() => void retryMessage(msg.id)}
                          hitSlop={6}
                          style={({ pressed }) => [
                            styles.resendBtn,
                            {
                              borderColor: colors.status.error,
                              backgroundColor: isDark
                                ? 'rgba(239, 68, 68, 0.14)'
                                : 'rgba(239, 68, 68, 0.08)',
                            },
                            pressed && { opacity: 0.7 },
                          ]}
                        >
                          <Ionicons name="refresh" size={12} color={colors.status.error} />
                          <Text
                            style={[
                              styles.resendBtnText,
                              {
                                color: colors.status.error,
                                fontFamily: typography.fontFamily.semiBold,
                              },
                            ]}
                          >
                            Resend
                          </Text>
                        </Pressable>

                        <Pressable
                          onPress={() => dismissFailedMessage(msg.id)}
                          hitSlop={6}
                          style={({ pressed }) => [
                            styles.dismissFailedBtn,
                            pressed && { opacity: 0.7 },
                          ]}
                          accessibilityLabel="Discard failed message"
                        >
                          <Ionicons name="close" size={13} color={colors.text.muted} />
                        </Pressable>
                      </View>
                    )}

                    {/* Messenger / WhatsApp / Instagram-style Delivery & Seen Status below latest outgoing message */}
                    {isBubbleRight && isLastMessageInThread && !msg.isFailed && !msg.isOptimistic && (
                      <View style={styles.deliveryStatusRow}>
                        <Ionicons
                          name={
                            msg.isRead
                              ? 'checkmark-done'
                              : msg.isDelivered || isPartnerOnline
                              ? 'checkmark-done'
                              : 'checkmark'
                          }
                          size={13}
                          color={msg.isRead ? colors.primary.default : colors.text.muted}
                        />
                        <Text
                          style={[
                            styles.deliveryStatusText,
                            {
                              color: msg.isRead ? colors.primary.default : colors.text.muted,
                              fontFamily: msg.isRead
                                ? typography.fontFamily.semiBold
                                : typography.fontFamily.medium,
                            },
                          ]}
                        >
                          {msg.isRead
                            ? 'Seen'
                            : msg.isDelivered || isPartnerOnline
                            ? 'Delivered'
                            : 'Sent'}
                        </Text>
                      </View>
                    )}
                    </View>
                  </React.Fragment>
                );
              })
            )}

            {/* Live In-Thread Animated Typing Bubble */}
            {typingUsers.length > 0 && (
              <TypingBubble
                displayName={
                  isCustomer
                    ? supportDisplayName
                    : typingUsers[0]?.displayName || partnerName
                }
                isDark={isDark}
              />
            )}
          </ScrollView>
        )}

        {/* Message Input Bar (Pinned cleanly above device bottom safe area / keyboard) */}
        <SafeAreaView
          edges={['bottom']}
          style={{ backgroundColor: colors.glass.background }}
          onTouchStart={() => {
            if (actionMenuMessage) setActionMenuMessage(null);
          }}
        >
          {isRecording ? (
            /* Voice Recording Active Mode with Animated Soundwave & Stopwatch */
            <ActiveVoiceRecorderBar
              durationSeconds={recordingDuration}
              onCancel={cancelVoiceRecording}
              onSend={stopAndSendVoiceRecording}
            />
          ) : (
            /* Normal Message Input Mode */
            (() => {
              const isMultiLineActive = Boolean(inputText.includes('\n')) || inputHeight > 44;
              return (
                <View>
                  {/* Docked Reply Preview Bar */}
                  {replyingTo && (
                    <View
                      style={[
                        styles.replyPreviewBar,
                        {
                          backgroundColor: colors.background.secondary,
                          borderTopColor: colors.border.default,
                          borderLeftColor: colors.primary.default,
                        },
                      ]}
                    >
                      <View style={styles.replyPreviewLeft}>
                        <View style={styles.replyPreviewHeaderRow}>
                          <Ionicons name="arrow-undo" size={13} color={colors.primary.default} style={{ marginRight: 4 }} />
                          <Text style={[styles.replyPreviewSender, { color: colors.primary.default, fontFamily: typography.fontFamily.semiBold }]}>
                            Replying to {replyingTo.senderName || (replyingTo.senderRole === 'CUSTOMER' ? 'Customer' : 'Support')}
                          </Text>
                        </View>
                        <Text numberOfLines={1} style={[styles.replyPreviewContent, { color: colors.text.secondary, fontFamily: typography.fontFamily.regular }]}>
                          {replyingTo.content || (replyingTo.mediaAssets?.length ? '📷 [Attached Media]' : 'Message')}
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => setReplyingTo(null)}
                        hitSlop={10}
                        style={styles.replyPreviewCloseBtn}
                        accessibilityLabel="Cancel reply"
                      >
                        <Ionicons name="close-circle" size={20} color={colors.text.muted} />
                      </Pressable>
                    </View>
                  )}

                  <View
                    style={[
                      styles.inputBar,
                      {
                        backgroundColor: colors.glass.background,
                        borderTopColor: colors.border.default,
                        alignItems: isMultiLineActive ? 'flex-end' : 'center',
                      },
                    ]}
                  >
                    {/* Media Attachment Button (+) */}
                    <Pressable
                      onPress={() => setShowAttachMenu(true)}
                      style={({ pressed }) => [
                        styles.attachBtn,
                        isMultiLineActive && { marginBottom: 4 },
                        pressed && { opacity: 0.7 },
                      ]}
                      accessibilityLabel="Attach media"
                    >
                      <Ionicons name="add-circle" size={28} color={colors.primary.default} />
                    </Pressable>

                    <View
                      style={[
                        styles.inputBox,
                        {
                          backgroundColor: colors.background.muted,
                          borderColor: colors.border.default,
                          borderRadius: 20,
                          height: isMultiLineActive ? inputHeight : 42,
                          justifyContent: 'center',
                          alignItems: isMultiLineActive ? 'flex-end' : 'center',
                        },
                      ]}
                    >
                      <TextInput
                        style={[
                          styles.textInput,
                          {
                            color: colors.text.primary,
                            fontFamily: typography.fontFamily.regular,
                            textAlignVertical: isMultiLineActive ? 'top' : 'center',
                            paddingTop: isMultiLineActive ? (Platform.OS === 'ios' ? 4 : 2) : 0,
                            paddingBottom: isMultiLineActive ? (Platform.OS === 'ios' ? 4 : 2) : 0,
                          },
                        ]}
                        placeholder={`Message ${partnerName}...`}
                        placeholderTextColor={colors.text.muted}
                        value={inputText}
                        onChangeText={handleTextChange}
                        onContentSizeChange={(e) => {
                          const h = e.nativeEvent.contentSize.height;
                          if (inputText.length > 0) {
                            setInputHeight(Math.max(40, Math.min(120, h + (Platform.OS === 'ios' ? 12 : 6))));
                          } else {
                            setInputHeight(40);
                          }
                        }}
                        multiline={true}
                        blurOnSubmit={false}
                        maxLength={MAX_MESSAGE_LENGTH}
                      />

                      {/* Word limit badge indicator when approaching 150 words */}
                      {wordCount >= 100 && (
                        <View
                          style={[
                            styles.wordCountBadge,
                            {
                              backgroundColor:
                                wordCount >= MAX_WORDS_PER_MESSAGE
                                  ? colors.status.errorSubtle
                                  : wordCount >= 130
                                  ? colors.status.warningSubtle
                                  : isDark
                                  ? 'rgba(255, 255, 255, 0.08)'
                                  : 'rgba(0, 0, 0, 0.05)',
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.wordCountText,
                              {
                                color:
                                  wordCount >= MAX_WORDS_PER_MESSAGE
                                    ? colors.status.error
                                    : wordCount >= 130
                                    ? colors.status.warning
                                    : colors.text.muted,
                                fontFamily: typography.fontFamily.medium,
                              },
                            ]}
                          >
                            {wordCount}/{MAX_WORDS_PER_MESSAGE}w
                          </Text>
                        </View>
                      )}
                    </View>

                    {/* Send or Voice Note Button */}
                    {inputText.trim().length > 0 ? (
                      <Pressable
                        onPress={handleSendText}
                        style={({ pressed }) => [
                          styles.sendBtn,
                          isMultiLineActive && { marginBottom: 2 },
                          {
                            backgroundColor: colors.primary.default,
                            borderRadius: radius.full,
                            opacity: pressed ? 0.8 : 1,
                          },
                        ]}
                        accessibilityLabel="Send message"
                      >
                        <Ionicons name="send" size={18} color={themeColors.white} />
                      </Pressable>
                    ) : (
                      <Pressable
                        onPress={startVoiceRecording}
                        style={({ pressed }) => [
                          styles.sendBtn,
                          isMultiLineActive && { marginBottom: 2 },
                          {
                            backgroundColor: colors.primary.subtle,
                            borderRadius: radius.full,
                            opacity: pressed ? 0.8 : 1,
                          },
                        ]}
                        accessibilityLabel="Record voice message"
                      >
                        <Ionicons name="mic" size={20} color={colors.primary.default} />
                      </Pressable>
                    )}
                  </View>
                </View>
              );
            })()
          )}
        </SafeAreaView>
      </KeyboardAvoidingView>

      {/* Attachment Options Action Modal */}
      <Modal
        visible={showAttachMenu}
        transparent
        animationType="fade"
        onRequestClose={() => setShowAttachMenu(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setShowAttachMenu(false)}>
          <View
            style={[
              styles.attachSheet,
              {
                backgroundColor: colors.background.card,
                borderTopColor: colors.border.default,
              },
            ]}
          >
            <View style={styles.attachSheetHandle} />
            <Text
              style={[
                styles.attachSheetTitle,
                { color: colors.text.primary, fontFamily: typography.fontFamily.bold },
              ]}
            >
              Share Media
            </Text>

            <View style={styles.attachGrid}>
              <Pressable onPress={() => handlePickImage(true)} style={styles.attachGridItem}>
                <View style={[styles.attachIconBox, { backgroundColor: themeColors.blue[500] }]}>
                  <Ionicons name="camera" size={24} color={themeColors.white} />
                </View>
                <Text style={[styles.attachLabel, { color: colors.text.primary, fontFamily: typography.fontFamily.medium }]}>
                  Camera
                </Text>
              </Pressable>

              <Pressable onPress={() => handlePickImage(false)} style={styles.attachGridItem}>
                <View style={[styles.attachIconBox, { backgroundColor: themeColors.purple[500] }]}>
                  <Ionicons name="images" size={24} color={themeColors.white} />
                </View>
                <Text style={[styles.attachLabel, { color: colors.text.primary, fontFamily: typography.fontFamily.medium }]}>
                  Photos
                </Text>
              </Pressable>

              <Pressable onPress={handlePickVideo} style={styles.attachGridItem}>
                <View style={[styles.attachIconBox, { backgroundColor: themeColors.pink[500] }]}>
                  <Ionicons name="videocam" size={24} color={themeColors.white} />
                </View>
                <Text style={[styles.attachLabel, { color: colors.text.primary, fontFamily: typography.fontFamily.medium }]}>
                  Video
                </Text>
              </Pressable>

              <Pressable onPress={startVoiceRecording} style={styles.attachGridItem}>
                <View style={[styles.attachIconBox, { backgroundColor: colors.status.success }]}>
                  <Ionicons name="mic" size={24} color={themeColors.white} />
                </View>
                <Text style={[styles.attachLabel, { color: colors.text.primary, fontFamily: typography.fontFamily.medium }]}>
                  Voice Note
                </Text>
              </Pressable>
            </View>
          </View>
        </Pressable>
      </Modal>

      {/* Full-Screen Image Viewer Modal */}
      <ImagePreviewModal
        visible={Boolean(previewImageUrl)}
        imageUrl={previewImageUrl}
        name="Photo"
        onClose={() => setPreviewImageUrl(null)}
      />

      {/* Partner Avatar Full-Screen Preview Modal */}
      <ImagePreviewModal
        visible={partnerPhotoModalVisible}
        avatarKey={partnerUser?.avatarKey || (conversation?.customer as any)?.avatarKey}
        name={partnerName}
        subtitle={partnerUsername ? `@${partnerUsername}` : undefined}
        onClose={() => setPartnerPhotoModalVisible(false)}
      />

      {/* Full-Screen Video Player Modal */}
      <VideoPlayerModal
        visible={Boolean(previewVideoUrl)}
        videoUrl={previewVideoUrl?.url}
        title="Video"
        onClose={() => setPreviewVideoUrl(null)}
      />

      {/* 3-Dot Customer Status & Admin Notes Modal (Admin / Super Admin on Customer threads only) */}
      <Modal
        visible={showAdminActions && isCustomerConversation}
        animationType="fade"
        transparent
        statusBarTranslucent
        onRequestClose={() => setShowAdminActions(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.adminModalBackdrop}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setShowAdminActions(false)} />
          <View
            style={[
              styles.adminModalCard,
              {
                backgroundColor: colors.background.card,
                borderColor: colors.border.default,
              },
            ]}
          >
            {/* Modal Header */}
            <View style={styles.adminModalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.adminModalTitle, { color: colors.text.primary, fontFamily: typography.fontFamily.bold }]}>
                  Customer Information & Notes
                </Text>
                <Text style={[styles.adminModalSub, { color: colors.text.muted, fontFamily: typography.fontFamily.regular }]}>
                  {partnerName} {partnerUsername ? `(@${partnerUsername})` : ''}
                </Text>
              </View>
              <Pressable onPress={() => setShowAdminActions(false)} hitSlop={10}>
                <Ionicons name="close" size={22} color={colors.text.muted} />
              </Pressable>
            </View>

            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              style={{ maxHeight: 460 }}
            >
              {/* Customer Details Summary */}
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  padding: 12,
                  borderRadius: 14,
                  backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.03)',
                  marginBottom: 12,
                  borderWidth: StyleSheet.hairlineWidth,
                  borderColor: colors.border.default,
                }}
              >
                <Avatar avatarKey={partnerUser?.avatarKey} name={partnerName} size={40} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 15, fontFamily: typography.fontFamily.bold, color: colors.text.primary }}>
                    {partnerName}
                  </Text>
                  {Boolean(partnerUsername) && (
                    <Text style={{ fontSize: 13, fontFamily: typography.fontFamily.medium, color: colors.primary.default }}>
                      @{partnerUsername}
                    </Text>
                  )}
                  {Boolean((partnerUser as any)?.email) && (
                    <Text style={{ fontSize: 11, fontFamily: typography.fontFamily.regular, color: colors.text.muted }}>
                      {(partnerUser as any)?.email}
                    </Text>
                  )}
                </View>
                <View
                  style={{
                    paddingHorizontal: 8,
                 paddingVertical: 3,
                    borderRadius: 8,
                    backgroundColor: isPartnerOnline ? `${colors.status.online}20` : `${colors.text.muted}20`,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 11,
                      fontFamily: typography.fontFamily.semiBold,
                      color: isPartnerOnline ? colors.status.online : colors.text.muted,
                    }}
                  >
                    {isPartnerOnline ? 'Active' : 'Offline'}
                  </Text>
                </View>
              </View>

              {/* Customer Transaction Score Card & Points Adjustment */}
              {/* CustomerPointsCard handles Add Points and Subtract Points */}
              <CustomerPointsCard
                customerId={
                  params.customerId ||
                  params.userId ||
                  partnerUser?.id ||
                  conversation?.customer?.id ||
                  (conversation?.customer as any)?._id ||
                  (typeof conversation?.customerId === 'string'
                    ? conversation.customerId
                    : (conversation?.customerId as any)?._id || (conversation?.customerId as any)?.id)
                }
                customerPoints={customerPoints}
                customerName={partnerName}
                onPointsUpdated={(newPts) => setCustomerPoints(newPts)}
              />

              {/* Admin Internal Notes */}
              <Text style={[styles.sectionHeading, { color: colors.text.primary, fontFamily: typography.fontFamily.semiBold, marginTop: 4 }]}>
                Admin Notes for Customer
              </Text>
              <TextInput
                style={[
                  styles.adminNotesInput,
                  {
                    backgroundColor: colors.background.card,
                    color: colors.text.primary,
                    borderColor: colors.border.default,
                    fontFamily: typography.fontFamily.regular,
                  },
                ]}
                placeholder="Write notes or instructions for this customer (visible to customer on their home page)..."
                placeholderTextColor={colors.text.muted}
                value={adminNoteText}
                onChangeText={setAdminNoteText}
                multiline
                numberOfLines={4}
                textAlignVertical="top"
                maxLength={2000}
              />

              {/* Save Action */}
              <Pressable
                onPress={handleSaveAdminActions}
                disabled={isSavingAdminActions}
                style={[
                  styles.saveAdminBtn,
                  {
                    backgroundColor: colors.primary.default,
                    opacity: isSavingAdminActions ? 0.7 : 1,
                    borderRadius: radius.lg,
                  },
                ]}
              >
                {isSavingAdminActions ? (
                  <ActivityIndicator size="small" color={themeColors.white} />
                ) : (
                  <Text style={[styles.saveAdminBtnText, { fontFamily: typography.fontFamily.bold }]}>
                    Save Admin Notes
                  </Text>
                )}
              </Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Pending Photo Preview & In-Place Optional Crop Confirmation Modal */}
      {Boolean(pendingPhoto) && (
        <PendingPhotoModal
          visible={Boolean(pendingPhoto)}
          uri={pendingPhoto?.uri || ''}
          naturalWidth={pendingPhoto?.width}
          naturalHeight={pendingPhoto?.height}
          cropRect={pendingPhoto?.cropRect}
          caption={pendingPhoto?.caption || ''}
          onChangeCaption={(c) =>
            setPendingPhoto((prev) => (prev ? { ...prev, caption: c } : null))
          }
          onChangeCropRect={(rect) =>
            setPendingPhoto((prev) => (prev ? { ...prev, cropRect: rect } : null))
          }
          onClose={() => setPendingPhoto(null)}
          onSend={(finalCrop) => void handleConfirmSendPhoto(finalCrop)}
          isSending={isSendingMedia}
        />
      )}

      {/* Pending Video Watch & Preview Confirmation Modal */}
      {Boolean(pendingVideo) && (
        <PendingVideoModal
          visible={Boolean(pendingVideo)}
          uri={pendingVideo?.uri || ''}
          onClose={() => setPendingVideo(null)}
          onSend={handleConfirmSendVideo}
          isSending={isSendingMedia}
        />
      )}
      {/* Copy Success Toast */}
      {copySuccessToast && (
        <View style={[styles.toastContainer, { backgroundColor: isDark ? themeColors.slate[800] : themeColors.slate[900] }]}>
          <Ionicons name="checkmark-circle" size={16} color={colors.status.online} style={{ marginRight: 6 }} />
          <Text style={[styles.toastText, { color: themeColors.white, fontFamily: typography.fontFamily.medium }]}>
            Message copied to clipboard
          </Text>
        </View>
      )}
    </View>
  );
}

function PendingPhotoModal({
  visible,
  uri,
  naturalWidth,
  naturalHeight,
  cropRect,
  caption,
  onChangeCaption,
  onChangeCropRect,
  onClose,
  onSend,
  isSending,
}: {
  visible: boolean;
  uri: string;
  naturalWidth?: number;
  naturalHeight?: number;
  cropRect?: MediaCropNormRect;
  caption: string;
  onChangeCaption: (c: string) => void;
  onChangeCropRect: (rect?: MediaCropNormRect) => void;
  onClose: () => void;
  onSend: (finalCrop?: MediaCropNormRect) => void;
  isSending: boolean;
}) {
  const [imgSize, setImgSize] = useState<{ w: number; h: number }>({
    w: naturalWidth || 0,
    h: naturalHeight || 0,
  });
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [isCropping, setIsCropping] = useState(false);
  const [draftCrop, setDraftCrop] = useState<MediaCropNormRect>({
    left: 0.08,
    top: 0.08,
    width: 0.84,
    height: 0.84,
  });

  const draftCropRef = useRef<MediaCropNormRect>(draftCrop);
  draftCropRef.current = draftCrop;
  const dragStartCropRef = useRef<MediaCropNormRect>(draftCrop);

  useEffect(() => {
    if (!uri) return;
    setIsCropping(false);
    if (naturalWidth && naturalHeight) {
      setImgSize({ w: naturalWidth, h: naturalHeight });
    } else {
      Image.getSize(
        uri,
        (w, h) => setImgSize({ w, h }),
        () => setImgSize({ w: 1000, h: 1000 }),
      );
    }
  }, [uri, naturalWidth, naturalHeight]);

  const fittedRect = useMemo(() => {
    if (stageSize.w <= 0 || stageSize.h <= 0) {
      return { x: 0, y: 0, w: 0, h: 0 };
    }
    const iw = imgSize.w > 0 ? imgSize.w : 1000;
    const ih = imgSize.h > 0 ? imgSize.h : 1000;
    const scale = Math.min(stageSize.w / iw, stageSize.h / ih);
    const w = iw * scale;
    const h = ih * scale;
    return {
      x: (stageSize.w - w) / 2,
      y: (stageSize.h - h) / 2,
      w,
      h,
    };
  }, [stageSize, imgSize]);

  const fittedRef = useRef(fittedRect);
  fittedRef.current = fittedRect;

  const makeCornerResponder = (corner: 'TL' | 'TR' | 'BL' | 'BR' | 'MOVE') =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        dragStartCropRef.current = { ...draftCropRef.current };
      },
      onPanResponderMove: (_, g) => {
        const fit = fittedRef.current;
        if (fit.w <= 10 || fit.h <= 10) return;
        const dx = g.dx / fit.w;
        const dy = g.dy / fit.h;
        const start = dragStartCropRef.current;
        const minSize = 0.14;

        if (corner === 'MOVE') {
          const nextLeft = Math.max(0, Math.min(1 - start.width, start.left + dx));
          const nextTop = Math.max(0, Math.min(1 - start.height, start.top + dy));
          setDraftCrop({
            left: nextLeft,
            top: nextTop,
            width: start.width,
            height: start.height,
          });
          return;
        }

        let left = start.left;
        let top = start.top;
        let right = start.left + start.width;
        let bottom = start.top + start.height;

        if (corner === 'TL' || corner === 'BL') {
          left = Math.max(0, Math.min(right - minSize, start.left + dx));
        } else {
          right = Math.min(1, Math.max(left + minSize, right + dx));
        }

        if (corner === 'TL' || corner === 'TR') {
          top = Math.max(0, Math.min(bottom - minSize, start.top + dy));
        } else {
          bottom = Math.min(1, Math.max(top + minSize, bottom + dy));
        }

        setDraftCrop({
          left,
          top,
          width: right - left,
          height: bottom - top,
        });
      },
    });

  const moveResponder = useRef(makeCornerResponder('MOVE')).current;
  const tlResponder = useRef(makeCornerResponder('TL')).current;
  const trResponder = useRef(makeCornerResponder('TR')).current;
  const blResponder = useRef(makeCornerResponder('BL')).current;
  const brResponder = useRef(makeCornerResponder('BR')).current;

  if (!visible || !uri) return null;

  const handleToggleCropMode = () => {
    if (!isCropping) {
      setDraftCrop(
        cropRect || {
          left: 0.08,
          top: 0.08,
          width: 0.84,
          height: 0.84,
        },
      );
      setIsCropping(true);
    } else {
      onChangeCropRect(draftCrop);
      setIsCropping(false);
    }
  };

  const handleSendPress = () => {
    const effectiveCrop = isCropping ? draftCrop : cropRect;
    if (isCropping) {
      onChangeCropRect(draftCrop);
      setIsCropping(false);
    }
    onSend(effectiveCrop);
  };

  const activeBox = isCropping ? draftCrop : cropRect;

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: themeColors.black }}>
        {/* Top Bar: Close | Title | Optional In-Place Crop / Reset */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12 }}>
          <Pressable
            onPress={() => {
              if (isCropping) {
                setIsCropping(false);
              } else {
                onClose();
              }
            }}
            hitSlop={12}
            style={{ padding: 6 }}
          >
            <Ionicons name={isCropping ? 'arrow-back' : 'close'} size={26} color={themeColors.white} />
          </Pressable>

          <Text style={{ color: themeColors.white, fontSize: 16, fontWeight: '700' }}>
            {isCropping ? 'Adjust Crop Area' : 'Preview Photo'}
          </Text>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {!isCropping && cropRect && (
              <Pressable
                onPress={() => onChangeCropRect(undefined)}
                hitSlop={8}
                style={{
                  backgroundColor: 'rgba(255,255,255,0.14)',
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: 16,
                }}
              >
                <Text style={{ color: themeColors.slate[200], fontSize: 12, fontWeight: '600' }}>Reset</Text>
              </Pressable>
            )}

            <Pressable
              onPress={handleToggleCropMode}
              hitSlop={8}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                backgroundColor: isCropping ? themeColors.blue[600] : 'rgba(255,255,255,0.18)',
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 16,
              }}
            >
              <Ionicons name={isCropping ? 'checkmark' : 'crop'} size={15} color={themeColors.white} />
              <Text style={{ color: themeColors.white, fontSize: 13, fontWeight: '600' }}>
                {isCropping ? 'Done' : 'Crop'}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Center Image Stage (Shows cropped preview cleanly, or interactive crop handles when cropping) */}
        <View
          style={{ flex: 1, justifyContent: 'center', alignItems: 'center', marginHorizontal: 12, marginVertical: 6 }}
          onLayout={(e) => {
            const { width, height } = e.nativeEvent.layout;
            setStageSize({ w: width, h: height });
          }}
        >
          {!isCropping && cropRect && fittedRect.w > 0 && fittedRect.h > 0 ? (
            (() => {
              const cropAspect = (cropRect.width * fittedRect.w) / Math.max(1, cropRect.height * fittedRect.h);
              let dispW = stageSize.w;
              let dispH = dispW / cropAspect;
              if (dispH > stageSize.h) {
                dispH = stageSize.h;
                dispW = dispH * cropAspect;
              }
              const fullW = dispW / cropRect.width;
              const fullH = dispH / cropRect.height;
              return (
                <View
                  style={{
                    width: dispW,
                    height: dispH,
                    overflow: 'hidden',
                    borderRadius: 12,
                    backgroundColor: '#000',
                  }}
                >
                  <Image
                    source={{ uri }}
                    style={{
                      width: fullW,
                      height: fullH,
                      transform: [
                        { translateX: -cropRect.left * fullW },
                        { translateY: -cropRect.top * fullH },
                      ],
                    }}
                    resizeMode="stretch"
                  />
                </View>
              );
            })()
          ) : (
            <View style={{ width: '100%', height: '100%', justifyContent: 'center', alignItems: 'center' }}>
              <Image
                source={{ uri }}
                style={{ width: '100%', height: '100%', borderRadius: isCropping ? 0 : 12 }}
                resizeMode="contain"
              />

              {/* Interactive In-Place Crop Overlay */}
              {isCropping && fittedRect.w > 0 && fittedRect.h > 0 && activeBox && (() => {
                const boxLeft = fittedRect.x + activeBox.left * fittedRect.w;
                const boxTop = fittedRect.y + activeBox.top * fittedRect.h;
                const boxW = activeBox.width * fittedRect.w;
                const boxH = activeBox.height * fittedRect.h;

                return (
                  <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
                    {/* Dimmed outer masks */}
                    <View pointerEvents="none" style={{ position: 'absolute', left: fittedRect.x, top: fittedRect.y, width: fittedRect.w, height: Math.max(0, boxTop - fittedRect.y), backgroundColor: 'rgba(0,0,0,0.58)' }} />
                    <View pointerEvents="none" style={{ position: 'absolute', left: fittedRect.x, top: boxTop + boxH, width: fittedRect.w, height: Math.max(0, fittedRect.y + fittedRect.h - (boxTop + boxH)), backgroundColor: 'rgba(0,0,0,0.58)' }} />
                    <View pointerEvents="none" style={{ position: 'absolute', left: fittedRect.x, top: boxTop, width: Math.max(0, boxLeft - fittedRect.x), height: boxH, backgroundColor: 'rgba(0,0,0,0.58)' }} />
                    <View pointerEvents="none" style={{ position: 'absolute', left: boxLeft + boxW, top: boxTop, width: Math.max(0, fittedRect.x + fittedRect.w - (boxLeft + boxW)), height: boxH, backgroundColor: 'rgba(0,0,0,0.58)' }} />

                    {/* Draggable Crop Frame */}
                    <View
                      {...moveResponder.panHandlers}
                      style={{
                        position: 'absolute',
                        left: boxLeft,
                        top: boxTop,
                        width: boxW,
                        height: boxH,
                        borderWidth: 2,
                        borderColor: '#FFFFFF',
                      }}
                    >
                      {/* Rule-of-thirds grid lines */}
                      <View pointerEvents="none" style={{ position: 'absolute', left: '33.33%', top: 0, bottom: 0, width: 1, backgroundColor: 'rgba(255,255,255,0.35)' }} />
                      <View pointerEvents="none" style={{ position: 'absolute', left: '66.66%', top: 0, bottom: 0, width: 1, backgroundColor: 'rgba(255,255,255,0.35)' }} />
                      <View pointerEvents="none" style={{ position: 'absolute', top: '33.33%', left: 0, right: 0, height: 1, backgroundColor: 'rgba(255,255,255,0.35)' }} />
                      <View pointerEvents="none" style={{ position: 'absolute', top: '66.66%', left: 0, right: 0, height: 1, backgroundColor: 'rgba(255,255,255,0.35)' }} />
                    </View>

                    {/* 4 Corner Handles */}
                    <View
                      {...tlResponder.panHandlers}
                      style={{ position: 'absolute', left: boxLeft - 16, top: boxTop - 16, width: 34, height: 34, justifyContent: 'center', alignItems: 'center' }}
                    >
                      <View style={{ width: 18, height: 18, borderTopWidth: 4, borderLeftWidth: 4, borderColor: '#FFFFFF' }} />
                    </View>
                    <View
                      {...trResponder.panHandlers}
                      style={{ position: 'absolute', left: boxLeft + boxW - 18, top: boxTop - 16, width: 34, height: 34, justifyContent: 'center', alignItems: 'center' }}
                    >
                      <View style={{ width: 18, height: 18, borderTopWidth: 4, borderRightWidth: 4, borderColor: '#FFFFFF' }} />
                    </View>
                    <View
                      {...blResponder.panHandlers}
                      style={{ position: 'absolute', left: boxLeft - 16, top: boxTop + boxH - 18, width: 34, height: 34, justifyContent: 'center', alignItems: 'center' }}
                    >
                      <View style={{ width: 18, height: 18, borderBottomWidth: 4, borderLeftWidth: 4, borderColor: '#FFFFFF' }} />
                    </View>
                    <View
                      {...brResponder.panHandlers}
                      style={{ position: 'absolute', left: boxLeft + boxW - 18, top: boxTop + boxH - 18, width: 34, height: 34, justifyContent: 'center', alignItems: 'center' }}
                    >
                      <View style={{ width: 18, height: 18, borderBottomWidth: 4, borderRightWidth: 4, borderColor: '#FFFFFF' }} />
                    </View>
                  </View>
                );
              })()}
            </View>
          )}
        </View>

        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView
            scrollEnabled={false}
            keyboardShouldPersistTaps="always"
            bounces={false}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16, paddingTop: 8 }}
          >
            <TextInput
              style={{
                backgroundColor: themeColors.slate[800],
                color: themeColors.white,
                borderRadius: 20,
                paddingHorizontal: 16,
                paddingVertical: 10,
                fontSize: 14,
                marginBottom: 12,
              }}
              placeholder="Add a caption (optional)..."
              placeholderTextColor={themeColors.slate[400]}
              value={caption}
              onChangeText={onChangeCaption}
              returnKeyType="send"
              onSubmitEditing={handleSendPress}
            />

            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Pressable onPress={onClose} style={{ paddingVertical: 10, paddingHorizontal: 16 }}>
                <Text style={{ color: themeColors.slate[200], fontSize: 15, fontWeight: '600' }}>Cancel</Text>
              </Pressable>

              <Pressable
                onPress={handleSendPress}
                disabled={isSending}
                style={{ backgroundColor: themeColors.blue[600], paddingVertical: 12, paddingHorizontal: 24, borderRadius: 24, flexDirection: 'row', alignItems: 'center', opacity: isSending ? 0.7 : 1 }}
              >
                {isSending ? (
                  <ActivityIndicator size="small" color={themeColors.white} />
                ) : (
                  <>
                    <Ionicons name="paper-plane" size={16} color={themeColors.white} style={{ marginRight: 6 }} />
                    <Text style={{ color: themeColors.white, fontSize: 15, fontWeight: '700' }}>Send Photo</Text>
                  </>
                )}
              </Pressable>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

function PendingVideoModal({
  visible,
  uri,
  onClose,
  onSend,
  isSending,
}: {
  visible: boolean;
  uri: string;
  onClose: () => void;
  onSend: () => void;
  isSending: boolean;
}) {
  const player = useVideoPlayer(uri || '', (p) => {
    p.loop = false;
  });

  if (!visible || !uri) return null;

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: themeColors.black }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12 }}>
          <Pressable onPress={onClose} hitSlop={12} style={{ padding: 6 }}>
            <Ionicons name="close" size={26} color={themeColors.white} />
          </Pressable>
          <Text style={{ color: themeColors.white, fontSize: 16, fontWeight: '700' }}>
            Watch & Preview Video
          </Text>
          <View style={{ width: 38 }} />
        </View>

        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <VideoView
            style={{ width: '100%', height: '100%' }}
            player={player}
            nativeControls={true}
            contentFit="contain"
          />
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 16, borderTopWidth: 1, borderTopColor: themeColors.slate[800] }}>
          <Pressable onPress={onClose} style={{ paddingVertical: 10, paddingHorizontal: 16 }}>
            <Text style={{ color: themeColors.slate[200], fontSize: 15, fontWeight: '600' }}>Cancel</Text>
          </Pressable>

          <Pressable
            onPress={onSend}
            disabled={isSending}
            style={{ backgroundColor: themeColors.blue[600], paddingVertical: 12, paddingHorizontal: 24, borderRadius: 24, flexDirection: 'row', alignItems: 'center', opacity: isSending ? 0.7 : 1 }}
          >
            {isSending ? (
              <ActivityIndicator size="small" color={themeColors.white} />
            ) : (
              <>
                <Ionicons name="paper-plane" size={16} color={themeColors.white} style={{ marginRight: 6 }} />
                <Text style={{ color: themeColors.white, fontSize: 15, fontWeight: '700' }}>Send Video</Text>
              </>
            )}
          </Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: {
    padding: 6,
    marginRight: 4,
  },
  avatarWrap: {
    position: 'relative',
    marginRight: 10,
  },
  onlineDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    position: 'absolute',
    bottom: -1,
    right: -1,
    borderWidth: 2,
  },
  headerInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  companyName: {
    fontSize: 16,
    letterSpacing: -0.2,
  },
  statusText: {
    fontSize: 12,
    marginTop: 1,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerIconBtn: {
    padding: 6,
    marginLeft: 4,
  },
  searchBarRibbon: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  searchTextInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 4,
  },
  matchCounter: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 8,
  },
  matchText: {
    fontSize: 12,
    marginRight: 6,
  },
  arrowBtn: {
    padding: 4,
  },
  pinnedRibbon: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  pinnedAccentBar: {
    width: 3,
    height: 28,
    borderRadius: 2,
    marginRight: 10,
  },
  pinnedContentWrap: {
    flex: 1,
    justifyContent: 'center',
  },
  pinnedHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  pinnedTitleText: {
    fontSize: 12,
    letterSpacing: -0.2,
  },
  pinnedBodyText: {
    fontSize: 12,
    marginTop: 1,
  },
  pinnedCloseBtn: {
    padding: 6,
    marginLeft: 8,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
  },
  chatScroll: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 16,
  },
  loadEarlierWrap: {
    alignItems: 'center',
    marginBottom: 12,
  },
  loadEarlierBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
  },
  loadEarlierText: {
    fontSize: 12,
  },
  securityNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 16,
    gap: 6,
  },
  securityText: {
    fontSize: 11,
    textAlign: 'center',
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    gap: 12,
  },
  emptyText: {
    fontSize: 13,
    textAlign: 'center',
    maxWidth: 240,
  },
  bubbleWrap: {
    flexDirection: 'column',
    marginBottom: 10,
  },
  bubbleWrapLeft: {
    alignItems: 'flex-start',
  },
  bubbleWrapRight: {
    alignItems: 'flex-end',
  },
  bubble: {
    maxWidth: '82%',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 18,
  },
  bubbleLeft: {
    borderBottomLeftRadius: 4,
    borderWidth: StyleSheet.hairlineWidth,
  },
  bubbleRight: {
    borderBottomRightRadius: 4,
  },
  senderLabel: {
    fontSize: 11,
    marginBottom: 2,
  },
  bubbleText: {
    fontSize: 15,
    lineHeight: 21,
  },
  bubbleFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 4,
  },
  timestamp: {
    fontSize: 10,
  },
  bubbleMediaOnly: {
    paddingHorizontal: 0,
    paddingVertical: 0,
    backgroundColor: 'transparent',
    overflow: 'hidden',
    borderRadius: 16,
    borderWidth: 0,
  },
  imageAttachWrap: {
    borderRadius: 16,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: themeColors.slate[900],
  },
  imageAttach: {
    width: 230,
    height: 160,
    borderRadius: 16,
  },
  floatingMediaBadge: {
    position: 'absolute',
    bottom: 6,
    right: 6,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 2,
    flexDirection: 'row',
    alignItems: 'center',
  },
  floatingMediaTime: {
    fontSize: 10,
    color: themeColors.white,
    fontWeight: '500',
  },
  videoCardAttach: {
    width: 230,
    height: 150,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: themeColors.slate[900],
    position: 'relative',
  },
  videoCardBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 12,
  },
  videoPlayBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.75)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  videoInfoOverlay: {
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  videoCardTitle: {
    fontSize: 12,
    color: themeColors.white,
    fontWeight: '600',
    textAlign: 'center',
  },
  videoCardSub: {
    fontSize: 10,
    color: 'rgba(255, 255, 255, 0.70)',
    marginTop: 2,
  },
  videoAttachWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    gap: 10,
    minWidth: 180,
  },
  videoName: {
    fontSize: 13,
    flex: 1,
  },
  uploadBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  uploadBannerText: {
    fontSize: 12,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 6,
  },
  attachBtn: {
    padding: 4,
    marginBottom: 6,
  },
  inputBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingTop: Platform.OS === 'ios' ? 8 : 4,
    paddingBottom: Platform.OS === 'ios' ? 8 : 4,
    minHeight: 40,
    maxHeight: 120,
  },
  textInput: {
    flex: 1,
    fontSize: 15,
    maxHeight: 110,
    lineHeight: 20,
  },
  charCountText: {
    fontSize: 10,
    marginLeft: 6,
    marginBottom: 4,
  },
  wordCountBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    marginLeft: 6,
    alignSelf: 'center',
  },
  wordCountText: {
    fontSize: 10,
    letterSpacing: 0.2,
  },
  sendBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  recordingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    justifyContent: 'space-between',
  },
  recordCancelBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordingTimerWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  recordingDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: themeColors.red[500],
  },
  recordingTimerText: {
    fontSize: 15,
  },
  recordSendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  attachSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 36,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  attachSheetHandle: {
    width: 36,
    height: 4,
    backgroundColor: 'rgba(150, 150, 150, 0.4)',
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 16,
  },
  attachSheetTitle: {
    fontSize: 17,
    marginBottom: 20,
  },
  attachGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
  },
  attachGridItem: {
    alignItems: 'center',
    gap: 8,
  },
  attachIconBox: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
    shadowColor: themeColors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
  },
  attachLabel: {
    fontSize: 12,
  },
  adminModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.38)',
    justifyContent: 'flex-end',
  },
  adminModalCard: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
    borderTopWidth: 1,
  },
  headerRankBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  headerRankBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  pointsScoreCard: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 12,
  },
  pointsInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
  pointsNumInput: {
    flex: 1,
    height: 40,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    fontSize: 14,
  },
  pointsReasonInput: {
    marginTop: 8,
    height: 40,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    fontSize: 13,
  },
  pointsBtnRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  pointsAdjustBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    height: 38,
    borderRadius: 8,
  },
  pointsAdjustBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: 'bold',
  },
  adminModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  adminModalTitle: {
    fontSize: 17,
  },
  adminModalSub: {
    fontSize: 12,
    marginTop: 2,
  },
  sectionHeading: {
    fontSize: 13,
    marginBottom: 8,
    letterSpacing: 0.2,
  },
  statusChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  statusChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
  statusChipText: {
    fontSize: 12,
  },
  adminNotesInput: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    fontSize: 14,
    minHeight: 90,
  },
  saveAdminBtn: {
    marginTop: 18,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveAdminBtnText: {
    color: themeColors.white,
    fontSize: 15,
  },
  typingBubbleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 6,
    paddingLeft: 6,
    gap: 8,
  },
  typingBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 18,
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    gap: 5,
  },
  typingDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  typingBubbleLabel: {
    fontSize: 11,
    fontStyle: 'italic',
  },

  // Quoted reply in bubble
  quoteBox: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderLeftWidth: 3,
    marginBottom: 6,
  },
  quoteSender: {
    fontSize: 12,
    marginBottom: 2,
  },
  quoteText: {
    fontSize: 12,
  },

  // Docked reply preview bar above input
  replyPreviewBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderLeftWidth: 4,
  },
  replyPreviewLeft: {
    flex: 1,
    marginRight: 10,
  },
  replyPreviewHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  replyPreviewSender: {
    fontSize: 12,
  },
  replyPreviewContent: {
    fontSize: 12,
  },
  replyPreviewCloseBtn: {
    padding: 4,
  },

  // Search extra
  searchLoadMoreBtn: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginLeft: 6,
    borderRadius: 8,
  },
  searchLoadMoreText: {
    fontSize: 12,
  },

  // Compact Vertical One-Line-Per-Option Action Menu
  compactActionMenu: {
    minWidth: 124,
    maxWidth: 156,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 6,
    zIndex: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.24,
    shadowRadius: 8,
    elevation: 7,
  },
  compactActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  compactActionText: {
    fontSize: 12.5,
    color: '#FFFFFF',
    flexShrink: 1,
  },
  compactActionRowDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    marginHorizontal: 8,
  },
  mediaCaptionBubble: {
    marginTop: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    maxWidth: 230,
  },

  // Copy toast
  toastContainer: {
    position: 'absolute',
    top: 60,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 24,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 8,
    zIndex: 9999,
  },
  toastText: {
    fontSize: 13,
  },
  dateSeparatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 14,
    paddingHorizontal: 8,
    gap: 10,
  },
  dateSeparatorLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    opacity: 0.85,
  },
  dateSeparatorText: {
    fontSize: 11.5,
    letterSpacing: 0.3,
  },
  deliveryStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-end',
    gap: 4,
    marginTop: 3,
    paddingRight: 4,
  },
  deliveryStatusText: {
    fontSize: 11,
  },
  failedActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-end',
    gap: 6,
    marginTop: 5,
    paddingRight: 2,
  },
  failedStatusText: {
    fontSize: 11,
    marginRight: 2,
  },
  resendBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: 12,
    borderWidth: 1,
  },
  resendBtnText: {
    fontSize: 11,
  },
  dismissFailedBtn: {
    padding: 3,
  },
  bubbleRowWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: '100%',
  },
  redoSideBtn: {
    marginRight: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
