/**
 * useConversation.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Real-time 1-on-1 Conversation Hook.
 *
 * Capabilities:
 *  - Automated conversation resolution:
 *      * By conversationId (direct link or notification tap)
 *      * By userId / customerId (from directory or admin customer tap)
 *      * Active support thread (default for Customer role)
 *  - Reverse pagination: 20 messages per batch with cursor beforeCreatedAt.
 *  - Optimistic message delivery with idempotency deduplication.
 *  - Real-time Socket.IO synchronization:
 *      * Dynamic room join/leave (conv:${id})
 *      * Live message arrival (message:new)
 *      * Real-time typing indicators with auto-clearing debounce
 *      * Read receipt synchronization
 *  - Presence integration for partner online / offline status indicator.
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import * as Crypto from 'expo-crypto';
import { useAuthStore } from '../store/auth.store';
import { usePresenceStore } from '../store/presence.store';
import { socketService } from '../services/socket.service';
import { networkService } from '../services/network.service';
import {
  fetchActiveConversationApi,
  fetchConversationByIdApi,
  fetchConversationWithUserApi,
  fetchMessagesApi,
  sendMessageApi,
  uploadMediaApi,
  markConversationReadApi,
  pinMessageApi,
  unpinMessageApi,
  deleteMessageApi,
} from '../api/conversation.api';
import type {
  ConversationItem,
  ChatMessageItem,
  MessageItemType,
} from '../types/message.types';
import type { RealtimeMessagePayload, TypingUpdatePayload, ConversationReadPayload } from '../services/socket.service';

interface UseConversationOptions {
  conversationId?: string;
  customerId?: string;
  userId?: string;
  userName?: string;
}

export function useConversation(options?: UseConversationOptions) {
  const currentUser = useAuthStore((s) => s.user);
  const onlineUserIds = usePresenceStore((s) => s.onlineUserIds);
  const activeUsers = usePresenceStore((s) => s.activeUsers);

  const [conversation, setConversation] = useState<ConversationItem | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingEarlier, setIsLoadingEarlier] = useState(false);
  const [hasMoreEarlier, setHasMoreEarlier] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [typingUsers, setTypingUsers] = useState<{ userId: string; displayName: string }[]>([]);

  const activeConversationIdRef = useRef<string | null>(
    options?.conversationId && options.conversationId !== 'undefined'
      ? options.conversationId
      : null,
  );
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingEmitRef = useRef<number>(0);
  const typingUserTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  // ── 1. Resolve & Load Conversation Metadata + Initial 20 Messages ─────────
  const initConversation = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      let resolvedConv: ConversationItem;

      if (options?.conversationId && options.conversationId !== 'undefined') {
        resolvedConv = await fetchConversationByIdApi(options.conversationId);
      } else if (
        (options?.userId && options.userId !== 'undefined') ||
        (options?.customerId && options.customerId !== 'undefined')
      ) {
        const targetId = (options?.userId && options.userId !== 'undefined') ? options.userId : options?.customerId;
        resolvedConv = await fetchConversationWithUserApi(targetId!);
      } else {
        // Default: active support conversation for customer or self
        resolvedConv = await fetchActiveConversationApi();
      }

      setConversation({
        ...resolvedConv,
        unreadByCustomer: currentUser?.role === 'CUSTOMER' ? 0 : resolvedConv.unreadByCustomer,
        unreadByAdmin: currentUser?.role !== 'CUSTOMER' ? 0 : resolvedConv.unreadByAdmin,
      });
      activeConversationIdRef.current = resolvedConv.id;

      // Join socket room and mark read immediately so both DB and partner socket update
      socketService.joinConversation(resolvedConv.id);
      await markConversationReadApi(resolvedConv.id).catch(() => {});

      // Fetch initial batch of 20 messages
      const msgsData = await fetchMessagesApi(resolvedConv.id, { limit: 20 });
      setMessages(msgsData.messages);
      setHasMoreEarlier(msgsData.hasMoreEarlier);
    } catch (err: any) {
      // Graceful fallback for mock demo threads in development
      const isMock =
        options?.conversationId?.startsWith('conv-mock') ||
        options?.customerId?.startsWith('CUST-') ||
        options?.customerId?.startsWith('mock-');

      if (isMock) {
        const fallbackConv: ConversationItem = {
          id: options?.conversationId || 'conv-mock-1',
          type: 'SUPPORT',
          status: 'OPEN',
          customerId: options?.customerId || 'cust-1',
          customer: {
            id: options?.customerId || 'cust-1',
            displayName: options?.customerId ? `@${options.customerId}` : 'Customer',
            username: options?.customerId || 'customer',
          },
          unreadByAdmin: 0,
          unreadByCustomer: 0,
          lastMessage: 'Conversation started',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        setConversation(fallbackConv);
        activeConversationIdRef.current = fallbackConv.id;
        setMessages([]);
        setHasMoreEarlier(false);
        setError(null);
        return;
      }
      setError(err?.response?.data?.message || err?.message || 'Failed to load conversation');
    } finally {
      setIsLoading(false);
    }
  }, [options?.conversationId, options?.customerId, options?.userId]);

  useEffect(() => {
    initConversation();

    return () => {
      if (activeConversationIdRef.current) {
        socketService.leaveConversation(activeConversationIdRef.current);
        activeConversationIdRef.current = null;
      }
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
    };
  }, [initConversation]);

  // ── 2. Socket Event Listeners ──────────────────────────────────────────────
  useEffect(() => {
    let isMounted = true;
    let activeSocket: ReturnType<typeof socketService.getSocket> = null;

    const handleNewMessage = (payload: RealtimeMessagePayload) => {
      if (payload.conversationId !== activeConversationIdRef.current) return;

      setMessages((prev) => {
        // Prevent duplicate append if message matches idempotencyKey or id
        const exists = prev.some(
          (m) => m.id === payload.id || m.idempotencyKey === payload.idempotencyKey,
        );
        if (exists) {
          // Replace optimistic placeholder with real confirmed payload
          return prev.map((m) =>
            m.idempotencyKey === payload.idempotencyKey
              ? {
                  ...payload,
                  isOptimistic: false,
                }
              : m,
          );
        }

        const newMsg: ChatMessageItem = {
          id: payload.id,
          conversationId: payload.conversationId,
          senderId: payload.senderId,
          senderRole: payload.senderRole,
          senderName: payload.senderName,
          senderUsername: payload.senderUsername,
          senderAvatarKey: payload.senderAvatarKey,
          type: payload.type,
          content: payload.content,
          mediaAssets: payload.mediaAssets,
          idempotencyKey: payload.idempotencyKey,
          createdAt: payload.createdAt,
          isOptimistic: false,
          isDelivered: Boolean(payload.isDelivered || payload.isRead),
          isRead: Boolean(payload.isRead),
          readAt: payload.readAt,
          replyToMessageId: payload.replyToMessageId,
          replyTo: payload.replyTo,
        };

        return [...prev, newMsg];
      });

      // Clear typing user when their message arrives
      setTypingUsers((prev) => prev.filter((u) => u.userId !== payload.senderId));

      // Mark read if incoming from other user
      if (payload.senderId !== currentUser?.userId && activeConversationIdRef.current) {
        void markConversationReadApi(activeConversationIdRef.current).catch(() => {});
      }
    };

    const handleConversationRead = (payload: ConversationReadPayload) => {
      if (payload.conversationId !== activeConversationIdRef.current) return;
      if (payload.userId === currentUser?.userId) return;

      const isCallerCustomer = currentUser?.role === 'CUSTOMER';

      // If Customer is viewing and Admin read, mark Customer's messages as read.
      // If Admin is viewing and Customer read, mark all Staff messages as read.
      // If Admin-to-Admin internal chat, mark caller's messages as read.
      setMessages((prev) =>
        prev.map((m) => {
          const mSenderId =
            typeof m.senderId === 'object' && m.senderId !== null
              ? (m.senderId as any)._id || (m.senderId as any).id
              : m.senderId;
          const isSenderMe = mSenderId === currentUser?.userId;

          const shouldMarkRead = isCallerCustomer
            ? payload.readerRole !== 'CUSTOMER' && (isSenderMe || m.senderRole === 'CUSTOMER')
            : payload.readerRole === 'CUSTOMER'
            ? m.senderRole === 'ADMIN' || m.senderRole === 'SUPER_ADMIN' || isSenderMe
            : isSenderMe;

          if (shouldMarkRead) {
            return {
              ...m,
              isDelivered: true,
              isRead: true,
              readAt: m.readAt || payload.readAt,
            };
          }
          return m;
        }),
      );
    };

    const handleConversationDelivered = (payload: {
      conversationId: string;
      recipientId: string;
      recipientRole?: string;
      deliveredAt: string;
    }) => {
      if (payload.conversationId !== activeConversationIdRef.current) return;
      if (payload.recipientId === currentUser?.userId) return;

      const isCallerCustomer = currentUser?.role === 'CUSTOMER';
      setMessages((prev) =>
        prev.map((m) => {
          const mSenderId =
            typeof m.senderId === 'object' && m.senderId !== null
              ? (m.senderId as any)._id || (m.senderId as any).id
              : m.senderId;
          const isSenderMe = mSenderId === currentUser?.userId;

          const shouldMarkDelivered = isCallerCustomer
            ? payload.recipientRole !== 'CUSTOMER' && (isSenderMe || m.senderRole === 'CUSTOMER')
            : payload.recipientRole === 'CUSTOMER'
            ? m.senderRole === 'ADMIN' || m.senderRole === 'SUPER_ADMIN' || isSenderMe
            : isSenderMe;

          if (shouldMarkDelivered && !m.isDelivered) {
            return { ...m, isDelivered: true };
          }
          return m;
        }),
      );
    };

    const handleTypingUpdate = (payload: TypingUpdatePayload) => {
      const currentConvId = activeConversationIdRef.current;
      if (currentConvId && String(payload.conversationId) !== String(currentConvId)) return;
      const myId = currentUser?.userId || currentUser?.id;
      if (myId && String(payload.userId) === String(myId)) return;

      if (typingUserTimersRef.current[payload.userId]) {
        clearTimeout(typingUserTimersRef.current[payload.userId]);
        delete typingUserTimersRef.current[payload.userId];
      }

      if (payload.isTyping) {
        typingUserTimersRef.current[payload.userId] = setTimeout(() => {
          setTypingUsers((prev) => prev.filter((u) => u.userId !== payload.userId));
          delete typingUserTimersRef.current[payload.userId];
        }, 5000);
      }

      setTypingUsers((prev) => {
        if (payload.isTyping) {
          const alreadyTyping = prev.some((u) => u.userId === payload.userId);
          if (alreadyTyping) return prev;
          return [...prev, { userId: payload.userId, displayName: payload.displayName || 'User' }];
        } else {
          return prev.filter((u) => u.userId !== payload.userId);
        }
      });
    };

    const handlePinnedUpdate = (payload: { conversationId: string; pins: any[] }) => {
      if (payload.conversationId !== activeConversationIdRef.current) return;
      setConversation((prev) => (prev ? { ...prev, pins: payload.pins } : null));
    };

    const handleMessageDeleted = (payload: { messageId: string; conversationId: string }) => {
      if (payload.conversationId !== activeConversationIdRef.current) return;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === payload.messageId
            ? {
                ...m,
                isDeleted: true,
                content: 'This message was deleted',
                mediaAssets: [],
              }
            : m
        )
      );
    };

    const setupSocketListeners = async () => {
      const socket = socketService.getSocket() || (await socketService.connect());
      if (!socket || !isMounted) return;
      activeSocket = socket;
      socket.on('message:new', handleNewMessage);
      socket.on('message:deleted', handleMessageDeleted);
      socket.on('conversation:delivered', handleConversationDelivered);
      socket.on('conversation:read', handleConversationRead);
      socket.on('typing:update', handleTypingUpdate);
      socket.on('conversation:pinned', handlePinnedUpdate);
    };

    void setupSocketListeners();

    return () => {
      isMounted = false;
      Object.values(typingUserTimersRef.current).forEach((timer) => clearTimeout(timer));
      typingUserTimersRef.current = {};
      if (activeSocket) {
        activeSocket.off('message:new', handleNewMessage);
        activeSocket.off('message:deleted', handleMessageDeleted);
        activeSocket.off('conversation:delivered', handleConversationDelivered);
        activeSocket.off('conversation:read', handleConversationRead);
        activeSocket.off('typing:update', handleTypingUpdate);
        activeSocket.off('conversation:pinned', handlePinnedUpdate);
      }
    };
  }, [currentUser?.userId]);

  // ── 3. Reverse Pagination: Load Earlier 20 Messages ────────────────────────
  const loadEarlierMessages = useCallback(async () => {
    if (!conversation || isLoadingEarlier || !hasMoreEarlier || messages.length === 0) {
      return;
    }

    setIsLoadingEarlier(true);
    try {
      const oldestCreatedAt = messages[0].createdAt;
      const data = await fetchMessagesApi(conversation.id, {
        beforeCreatedAt: oldestCreatedAt,
        limit: 20,
      });

      if (data.messages.length > 0) {
        // Prepend earlier messages (which are ascending) to top of list
        setMessages((prev) => [...data.messages, ...prev]);
      }
      setHasMoreEarlier(data.hasMoreEarlier);
    } catch {
      // Ignore pagination failure
    } finally {
      setIsLoadingEarlier(false);
    }
  }, [conversation, isLoadingEarlier, hasMoreEarlier, messages]);

  const loadEarlierUntilMessage = useCallback(
    async (targetMessageId: string): Promise<boolean> => {
      if (!conversation) return false;
      if (messages.some((m) => m.id === targetMessageId)) return true;

      let currentMessages = messages;
      let hasMore = hasMoreEarlier;
      let iterations = 0;
      const maxBatches = 6;

      while (!currentMessages.some((m) => m.id === targetMessageId) && hasMore && iterations < maxBatches) {
        iterations++;
        setIsLoadingEarlier(true);
        try {
          const oldestCreatedAt = currentMessages[0]?.createdAt;
          if (!oldestCreatedAt) break;

          const data = await fetchMessagesApi(conversation.id, {
            beforeCreatedAt: oldestCreatedAt,
            limit: 20,
          });

          if (data.messages.length === 0) {
            setHasMoreEarlier(false);
            break;
          }

          currentMessages = [...data.messages, ...currentMessages];
          setMessages(currentMessages);
          setHasMoreEarlier(data.hasMoreEarlier);
          hasMore = data.hasMoreEarlier;

          if (currentMessages.some((m) => m.id === targetMessageId)) {
            return true;
          }
        } catch {
          break;
        } finally {
          setIsLoadingEarlier(false);
        }
      }

      return currentMessages.some((m) => m.id === targetMessageId);
    },
    [conversation, messages, hasMoreEarlier],
  );

  // ── 4. Send Message (Optimistic Delivery + Deduplication) ───────────────────
  const sendMessage = useCallback(
    async (
      content?: string,
      type: MessageItemType = 'TEXT',
      mediaAssetIds?: string[],
      localMediaPreview?: { url: string; type: string; name?: string },
      replyToItem?: ChatMessageItem | null,
    ) => {
      const hasContent = content && content.trim().length > 0;
      const hasMedia = mediaAssetIds && mediaAssetIds.length > 0;
      if ((!hasContent && !hasMedia) || !conversation) return;

      const trimmed = hasContent ? content!.trim() : '';
      const idempotencyKey = Crypto.randomUUID();
      const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const isCurrentlyOffline = !networkService.getIsConnected();

      const optimisticMsg: ChatMessageItem = {
        id: tempId,
        conversationId: conversation.id,
        senderId: currentUser?.userId || 'me',
        senderRole: (currentUser?.role as any) || 'CUSTOMER',
        senderName: currentUser?.displayName || 'Me',
        senderUsername: currentUser?.username || 'me',
        senderAvatarKey: currentUser?.avatarKey,
        type,
        content: trimmed,
        mediaAssetIds,
        mediaAssets: localMediaPreview
          ? [
              {
                id: 'temp-preview',
                type: localMediaPreview.type,
                mimeType: '',
                sizeBytes: 0,
                originalName: localMediaPreview.name,
                url: localMediaPreview.url,
              },
            ]
          : undefined,
        idempotencyKey,
        createdAt: new Date().toISOString(),
        isOptimistic: !isCurrentlyOffline,
        isFailed: isCurrentlyOffline,
        replyToMessageId: replyToItem?.id,
        replyTo: replyToItem
          ? {
              id: replyToItem.id,
              senderName: replyToItem.senderName,
              content: replyToItem.content,
              type: replyToItem.type,
            }
          : undefined,
      };

      // 1. Optimistic append to UI
      setMessages((prev) => [...prev, optimisticMsg]);

      // Stop typing
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = null;
      }
      lastTypingEmitRef.current = 0;
      if (activeConversationIdRef.current) {
        socketService.stopTyping(activeConversationIdRef.current);
      }

      // If already known offline, mark network status and stop dispatch attempt immediately
      if (isCurrentlyOffline) {
        networkService.markDisconnected();
        return;
      }

      try {
        // 2. Dispatch to backend API
        const confirmed = await sendMessageApi(conversation.id, {
          content: trimmed || undefined,
          type,
          mediaAssetIds,
          idempotencyKey,
          replyToMessageId: replyToItem?.id,
        });

        // 3. Reconcile temporary optimistic entry with confirmed record
        setMessages((prev) =>
          prev.map((m) =>
            m.id === tempId || m.idempotencyKey === idempotencyKey
              ? {
                  ...confirmed,
                  isOptimistic: false,
                  isFailed: false,
                  isDelivered: Boolean(confirmed.isDelivered || partnerUser?.isOnline),
                }
              : m,
          ),
        );

        // Clear local unread status since user has seen and replied
        setConversation((prev) => (prev ? { ...prev, unreadByAdmin: 0, unreadByCustomer: 0 } : null));
        if (conversation.id && !conversation.id.startsWith('conv-mock')) {
          void markConversationReadApi(conversation.id).catch(() => {});
        }
      } catch {
        networkService.markDisconnected();
        // Mark optimistic message as failed (keep original content clean for manual resend)
        setMessages((prev) =>
          prev.map((m) =>
            m.id === tempId ? { ...m, isOptimistic: false, isFailed: true } : m,
          ),
        );
      }
    },
    [conversation, currentUser],
  );

  // Send media message optimistically in-bubble (no ugly external "Uploading voice-note..." banner)
  const sendMediaUploadMessage = useCallback(
    async (
      pendingUpload: {
        uri: string;
        filename: string;
        mimeType: string;
        mediaCategory: 'IMAGE' | 'VIDEO' | 'VOICE' | 'DOCUMENT';
        captionText?: string;
        cropRect?: {
          left: number;
          top: number;
          width: number;
          height: number;
        };
      },
      replyToItem?: ChatMessageItem | null,
    ) => {
      if (!conversation) return;
      const idempotencyKey = Crypto.randomUUID();
      const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const isCurrentlyOffline = !networkService.getIsConnected();
      const trimmedCaption = pendingUpload.captionText?.trim() || '';

      const optimisticMediaMsg: ChatMessageItem = {
        id: tempId,
        conversationId: conversation.id,
        senderId: currentUser?.userId || 'me',
        senderRole: (currentUser?.role as any) || 'CUSTOMER',
        senderName: currentUser?.displayName || 'Me',
        senderUsername: currentUser?.username || 'me',
        senderAvatarKey: currentUser?.avatarKey,
        type: pendingUpload.mediaCategory,
        content: trimmedCaption,
        mediaAssets: [
          {
            id: 'temp-preview',
            type: pendingUpload.mediaCategory,
            mimeType: pendingUpload.mimeType,
            sizeBytes: 0,
            originalName: pendingUpload.filename,
            url: pendingUpload.uri,
          },
        ],
        pendingUpload,
        idempotencyKey,
        createdAt: new Date().toISOString(),
        isOptimistic: !isCurrentlyOffline,
        isFailed: isCurrentlyOffline,
        replyToMessageId: replyToItem?.id,
        replyTo: replyToItem
          ? {
              id: replyToItem.id,
              senderName: replyToItem.senderName,
              content: replyToItem.content,
              type: replyToItem.type,
            }
          : undefined,
      };

      // Immediately place the bubble in the conversation thread
      setMessages((prev) => [...prev, optimisticMediaMsg]);

      if (isCurrentlyOffline) {
        networkService.markDisconnected();
        return;
      }

      try {
        const uploadRes = await uploadMediaApi(
          {
            uri: pendingUpload.uri,
            name: pendingUpload.filename,
            type: pendingUpload.mimeType,
          },
          pendingUpload.mediaCategory,
          undefined,
          pendingUpload.cropRect,
        );

        const confirmed = await sendMessageApi(conversation.id, {
          content: trimmedCaption || undefined,
          type: pendingUpload.mediaCategory,
          mediaAssetIds: [uploadRes.id],
          idempotencyKey,
          replyToMessageId: replyToItem?.id,
        });

        setMessages((prev) =>
          prev.map((m) =>
            m.id === tempId || m.idempotencyKey === idempotencyKey
              ? {
                  ...confirmed,
                  isOptimistic: false,
                  isFailed: false,
                  isDelivered: Boolean(confirmed.isDelivered || partnerUser?.isOnline),
                }
              : m,
          ),
        );

        setConversation((prev) =>
          prev ? { ...prev, unreadByAdmin: 0, unreadByCustomer: 0 } : null,
        );
        if (conversation.id && !conversation.id.startsWith('conv-mock')) {
          void markConversationReadApi(conversation.id).catch(() => {});
        }
      } catch {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === tempId ? { ...m, isOptimistic: false, isFailed: true } : m,
          ),
        );
      }
    },
    [conversation, currentUser],
  );

  // Record a failed media upload in the thread so user can manually Resend it
  const recordFailedMediaUpload = useCallback(
    (
      pendingUpload: {
        uri: string;
        filename: string;
        mimeType: string;
        mediaCategory: 'IMAGE' | 'VIDEO' | 'VOICE' | 'DOCUMENT';
        captionText?: string;
      },
      replyToItem?: ChatMessageItem | null,
    ) => {
      if (!conversation) return;
      const idempotencyKey = Crypto.randomUUID();
      const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      const failedMediaMsg: ChatMessageItem = {
        id: tempId,
        conversationId: conversation.id,
        senderId: currentUser?.userId || 'me',
        senderRole: (currentUser?.role as any) || 'CUSTOMER',
        senderName: currentUser?.displayName || 'Me',
        senderUsername: currentUser?.username || 'me',
        senderAvatarKey: currentUser?.avatarKey,
        type: pendingUpload.mediaCategory,
        content: pendingUpload.captionText?.trim() || '',
        mediaAssets: [
          {
            id: 'temp-preview',
            type: pendingUpload.mediaCategory,
            mimeType: pendingUpload.mimeType,
            sizeBytes: 0,
            originalName: pendingUpload.filename,
            url: pendingUpload.uri,
          },
        ],
        pendingUpload,
        idempotencyKey,
        createdAt: new Date().toISOString(),
        isOptimistic: false,
        isFailed: true,
        replyToMessageId: replyToItem?.id,
        replyTo: replyToItem
          ? {
              id: replyToItem.id,
              senderName: replyToItem.senderName,
              content: replyToItem.content,
              type: replyToItem.type,
            }
          : undefined,
      };

      setMessages((prev) => [...prev, failedMediaMsg]);
    },
    [conversation, currentUser],
  );

  // Manual Resend for a failed message (no automatic retry)
  const retryMessage = useCallback(
    async (messageId: string) => {
      if (!conversation) return;
      const targetMsg = messages.find((m) => m.id === messageId && m.isFailed);
      if (!targetMsg) return;

      // Mark as sending (optimistic) while retrying
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId ? { ...m, isFailed: false, isOptimistic: true } : m,
        ),
      );

      try {
        let assetIds = targetMsg.mediaAssetIds;

        // If the media file itself failed to upload while offline, upload it first
        if ((!assetIds || assetIds.length === 0) && targetMsg.pendingUpload) {
          const { uri, filename, mimeType, mediaCategory, cropRect } = targetMsg.pendingUpload;
          const uploadRes = await uploadMediaApi(
            { uri, name: filename, type: mimeType },
            mediaCategory,
            undefined,
            cropRect,
          );
          assetIds = [uploadRes.id];
        }

        const confirmed = await sendMessageApi(conversation.id, {
          content: targetMsg.content.trim() || undefined,
          type: targetMsg.type,
          mediaAssetIds: assetIds,
          idempotencyKey: targetMsg.idempotencyKey,
          replyToMessageId: targetMsg.replyToMessageId,
        });

        setMessages((prev) =>
          prev.map((m) =>
            m.id === messageId || m.idempotencyKey === targetMsg.idempotencyKey
              ? {
                  ...confirmed,
                  isOptimistic: false,
                  isFailed: false,
                  isDelivered: Boolean(confirmed.isDelivered || partnerUser?.isOnline),
                }
              : m,
          ),
        );
      } catch {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === messageId ? { ...m, isOptimistic: false, isFailed: true } : m,
          ),
        );
      }
    },
    [conversation, messages],
  );

  const dismissFailedMessage = useCallback((messageId: string) => {
    setMessages((prev) => prev.filter((m) => m.id !== messageId));
  }, []);

  // ── 5. Real-Time Typing Emitter (Debounced) ─────────────────────────────────
  const handleInputTyping = useCallback(
    (text: string) => {
      if (!activeConversationIdRef.current) return;
      const convId = activeConversationIdRef.current;

      if (text.length > 0) {
        const now = Date.now();
        if (now - lastTypingEmitRef.current > 1200) {
          lastTypingEmitRef.current = now;
          socketService.startTyping(convId);
        }

        if (typingTimeoutRef.current) {
          clearTimeout(typingTimeoutRef.current);
        }

        typingTimeoutRef.current = setTimeout(() => {
          lastTypingEmitRef.current = 0;
          socketService.stopTyping(convId);
        }, 3000);
      } else {
        if (typingTimeoutRef.current) {
          clearTimeout(typingTimeoutRef.current);
          typingTimeoutRef.current = null;
        }
        lastTypingEmitRef.current = 0;
        socketService.stopTyping(convId);
      }
    },
    [],
  );

  // ── 6. Resolve Partner Details & Presence ──────────────────────────────────
  const myUserId = currentUser?.userId || currentUser?.id || '';
  const myUsername = currentUser?.username || '';
  const isCustomer = currentUser?.role === 'CUSTOMER';
  const isInternalAdminConv =
    conversation?.type === 'INTERNAL' ||
    (conversation?.type as any) === 'ADMIN_INTERNAL';

  // 1. If internal admin conversation, find the other participant (excluding currentUser by both id and username)
  let otherAdminParticipant: any = null;
  if (isInternalAdminConv && conversation) {
    const rawParticipants = conversation.participants || (conversation as any).participantIds || [];
    if (Array.isArray(rawParticipants) && rawParticipants.length > 0) {
      const explicitTargetId = options?.userId || options?.customerId;
      if (explicitTargetId && explicitTargetId !== myUserId) {
        otherAdminParticipant = rawParticipants.find((p: any) => {
          const pid = p?.id || p?._id || (typeof p === 'string' ? p : '');
          return pid === explicitTargetId || p?.username === explicitTargetId;
        });
      }
      if (!otherAdminParticipant) {
        otherAdminParticipant =
          rawParticipants.find((p: any) => {
            const pid = p?.id || p?._id || (typeof p === 'string' ? p : '');
            const pUsername = p?.username || '';
            const isSelfById = Boolean(myUserId && pid && pid === myUserId);
            const isSelfByUsername = Boolean(myUsername && pUsername && pUsername === myUsername);
            return !isSelfById && !isSelfByUsername;
          }) || rawParticipants[0];
      }
    }
  }

  // 2. Resolve partner info accurately based on role & thread type
  let partnerUser: {
    id: string;
    displayName: string;
    username: string;
    avatarKey?: string;
    role?: string;
    customerPoints?: number;
    isOnline?: boolean;
  } | null = null;

  if (conversation) {
    if (isCustomer) {
      // Customer talking to company support
      partnerUser = {
        id: (conversation.assignedAdmin?.id || 'support') as string,
        displayName: conversation.assignedAdmin?.displayName || 'Customer Care',
        username: conversation.assignedAdmin?.username || 'support',
        avatarKey: conversation.assignedAdmin?.avatarKey,
        role: 'ADMIN',
        isOnline: true,
      };
    } else if (isInternalAdminConv) {
      // Admin talking to another Admin/SuperAdmin
      const adminName =
        otherAdminParticipant?.displayName ||
        options?.userName ||
        (otherAdminParticipant?.username ? `@${otherAdminParticipant.username}` : 'Admin Staff');
      partnerUser = {
        id: (otherAdminParticipant?.id || (otherAdminParticipant as any)?._id || options?.userId || '') as string,
        displayName: adminName,
        username: otherAdminParticipant?.username || '',
        avatarKey: otherAdminParticipant?.avatarKey,
        role: otherAdminParticipant?.role || 'ADMIN',
        isOnline: false,
      };
    } else {
      // Admin/SuperAdmin talking to a Customer
      const custObj = conversation.customer || (typeof conversation.customerId === 'object' ? conversation.customerId : null);
      const custName =
        custObj?.displayName ||
        options?.userName ||
        (custObj?.username ? `@${custObj.username}` : (typeof conversation.customerId === 'string' ? `@${conversation.customerId.slice(-6)}` : 'Customer'));
      partnerUser = {
        id: (custObj?.id || (custObj as any)?._id || (typeof conversation.customerId === 'string' ? conversation.customerId : (conversation.customerId as any)?.id) || options?.customerId || '') as string,
        displayName: custName,
        username: custObj?.username || '',
        avatarKey: custObj?.avatarKey,
        role: custObj?.role || 'CUSTOMER',
        customerPoints: typeof (custObj as any)?.customerPoints === 'number' ? (custObj as any).customerPoints : undefined,
        isOnline: false,
      };
    }
  }

  const partnerIdStr = partnerUser?.id || options?.customerId || options?.userId || '';
  const partnerUsername = partnerUser?.username || '';

  const isPartnerOnline = isCustomer
    ? activeUsers.some((u) => u.role === 'ADMIN' || u.role === 'SUPER_ADMIN')
    : Boolean(
        (partnerIdStr && onlineUserIds[partnerIdStr]) ||
        (partnerUsername && onlineUserIds[partnerUsername]) ||
        activeUsers.some((u) => u.userId === partnerIdStr || u.username === partnerUsername),
      );

  if (partnerUser) {
    partnerUser.isOnline = isPartnerOnline;
  }

  const pinMessage = useCallback(async (messageId: string) => {
    if (!conversation?.id) return;
    const targetMsg = messages.find((m) => m.id === messageId);
    const newPin = {
      messageId,
      pinnedBy: currentUser?.userId || 'me',
      pinnedAt: new Date().toISOString(),
      content: targetMsg?.content || 'Attached media',
      type: targetMsg?.type || 'TEXT',
    };
    // Optimistic update
    setConversation((prev) => (prev ? { ...prev, pins: [newPin] } : null));

    if (conversation.id.startsWith('conv-mock')) {
      return;
    }

    try {
      const updated = await pinMessageApi(conversation.id, messageId);
      if (updated) {
        setConversation(updated);
      }
    } catch {
      // Ignore pin API failure
    }
  }, [conversation?.id, messages, currentUser?.userId]);

  const unpinMessage = useCallback(async (messageId?: string) => {
    if (!conversation?.id) return;
    // Optimistic update: immediately clear pinned messages
    setConversation((prev) => (prev ? { ...prev, pins: [] } : null));

    if (conversation.id.startsWith('conv-mock')) {
      return;
    }

    try {
      const rawId = messageId || conversation.pins?.[0]?.messageId || 'all';
      const targetId = rawId === '[object Object]' ? 'all' : rawId;
      const updated = await unpinMessageApi(conversation.id, targetId);
      if (updated) {
        setConversation(updated);
      }
    } catch {
      // Ignore unpin API failure
    }
  }, [conversation?.id, conversation?.pins]);

  const deleteMessage = useCallback(
    async (messageId: string) => {
      if (!conversation?.id) return;
      // Optimistic update
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? {
                ...m,
                isDeleted: true,
                content: 'This message was deleted',
                mediaAssets: [],
              }
            : m
        )
      );

      if (conversation.id.startsWith('conv-mock')) {
        return;
      }

      try {
        await deleteMessageApi(conversation.id, messageId);
      } catch {
        // Ignore delete API failure
      }
    },
    [conversation?.id]
  );

  return {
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
    recordFailedMediaUpload,
    loadEarlierMessages,
    loadEarlierUntilMessage,
    handleInputTyping,
    pinMessage,
    unpinMessage,
    deleteMessage,
    refresh: initConversation,
  };
}

