/**
 * socket.service.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Centralized, production-grade Socket.IO client singleton.
 *
 * Responsibilities:
 *  - Secure connection with JWT access token in handshake.
 *  - Automatic reconnect with backoff and heartbeat keep-alive.
 *  - Clean lifecycle management (connect on login, disconnect on logout).
 *  - Strongly typed event dispatching and subscription.
 */

import { io, Socket } from 'socket.io-client';
import { API_CONFIG } from '../config/env';
import { getAccessToken } from './token.service';

export interface ActiveUserSummary {
  userId: string;
  username: string;
  displayName: string;
  avatarKey?: string;
  role: 'CUSTOMER' | 'ADMIN' | 'SUPER_ADMIN';
  lastActiveAt: string;
}

export interface UserOfflinePayload {
  userId: string;
  lastActiveAt: string;
}

export interface RealtimeMessagePayload {
  id: string;
  conversationId: string;
  senderId: string;
  senderRole: 'CUSTOMER' | 'ADMIN' | 'SUPER_ADMIN';
  senderName: string;
  senderUsername: string;
  senderAvatarKey?: string;
  type: 'TEXT' | 'IMAGE' | 'VIDEO' | 'VOICE' | 'DOCUMENT' | 'SYSTEM';
  content: string;
  mediaAssets?: Array<{
    id: string;
    type: string;
    mimeType: string;
    sizeBytes: number;
    originalName?: string;
    url: string;
  }>;
  idempotencyKey: string;
  createdAt: string;
  isDelivered?: boolean;
  deliveredAt?: string;
  isRead?: boolean;
  readAt?: string;
  replyToMessageId?: string;
  replyTo?: {
    id: string;
    senderName: string;
    content: string;
    type?: string;
  };
}

export interface TypingUpdatePayload {
  conversationId: string;
  userId: string;
  username: string;
  displayName: string;
  isTyping: boolean;
}

export interface ConversationDeliveredPayload {
  conversationId: string;
  recipientId: string;
  recipientRole?: string;
  deliveredAt: string;
}

export interface ConversationReadPayload {
  conversationId: string;
  userId: string;
  readerRole?: string;
  readAt: string;
}

export interface ConversationUpdatedPayload {
  conversationId: string;
  lastMessage: string;
  lastMessageAt: string;
  unreadByAdmin: number;
  unreadByCustomer: number;
  lastMessageSenderId?: string;
  lastMessageSenderRole?: string;
  lastMessageIsDelivered?: boolean;
  lastMessageDeliveredAt?: string;
  lastMessageIsRead?: boolean;
  lastMessageReadAt?: string;
  customerReadAt?: string;
  adminReadAt?: string;
}

// ── Event Maps ───────────────────────────────────────────────────────────────
export interface ServerToClientEvents {
  'presence:state': (activeUsers: ActiveUserSummary[]) => void;
  'presence:user_online': (user: ActiveUserSummary) => void;
  'presence:user_offline': (payload: UserOfflinePayload) => void;
  'message:new': (message: RealtimeMessagePayload) => void;
  'message:deleted': (payload: { messageId: string; conversationId: string }) => void;
  'typing:update': (payload: TypingUpdatePayload) => void;
  'conversation:delivered': (payload: ConversationDeliveredPayload) => void;
  'conversation:read': (payload: ConversationReadPayload) => void;
  'conversation:updated': (payload: ConversationUpdatedPayload) => void;
  'conversation:pinned': (payload: { conversationId: string; pins: any[] }) => void;
  'company:updated': (company: any) => void;
  'broadcast:sent': (payload: { broadcast: any; deliveredCount: number }) => void;
  'notification:new': (notification: any) => void;
  'user:points_updated': (payload: { customerId: string; customerPoints: number; adjustment: any }) => void;
  'error:auth': (data: { message: string }) => void;
}

export interface ClientToServerEvents {
  'presence:subscribe': () => void;
  'presence:heartbeat': () => void;
  'conversation:join': (conversationId: string) => void;
  'conversation:leave': (conversationId: string) => void;
  'typing:start': (conversationId: string) => void;
  'typing:stop': (conversationId: string) => void;
  'conversation:read': (conversationId: string) => void;
}

export type TypedSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

class SocketService {
  private static instance: SocketService | null = null;
  private socket: TypedSocket | null = null;
  private heartbeatInterval: ReturnType<typeof setInterval> | null = null;
  private connectPromise: Promise<TypedSocket | null> | null = null;
  private joinedConversations: Set<string> = new Set();
  private connectionListeners: Set<(connected: boolean) => void> = new Set();

  private constructor() {}

  public static getInstance(): SocketService {
    if (!SocketService.instance) {
      SocketService.instance = new SocketService();
    }
    return SocketService.instance;
  }

  public onConnectionChange(listener: (connected: boolean) => void): () => void {
    this.connectionListeners.add(listener);
    listener(this.isConnected());
    return () => {
      this.connectionListeners.delete(listener);
    };
  }

  private notifyConnectionChange(connected: boolean): void {
    this.connectionListeners.forEach((listener) => {
      try {
        listener(connected);
      } catch {
        // non-blocking
      }
    });
  }

  /**
   * Initializes or returns the current Socket instance with the latest JWT token.
   */
  public async connect(): Promise<TypedSocket | null> {
    if (this.socket?.connected) {
      return this.socket;
    }

    if (this.connectPromise) {
      return this.connectPromise;
    }

    this.connectPromise = (async () => {
      try {
        const token = await getAccessToken();
        if (!token) {
          return null;
        }

        // If socket already exists but disconnected, update token and reconnect
        if (this.socket) {
          this.socket.auth = { token };
          if (!this.socket.connected) {
            this.socket.connect();
          }
          return this.socket;
        }

        // Create new typed socket connection
        this.socket = io(API_CONFIG.socketUrl, {
          auth: { token },
          transports: ['websocket', 'polling'],
          reconnection: true,
          reconnectionAttempts: 10,
          reconnectionDelay: 1000,
          reconnectionDelayMax: 5000,
          timeout: 15000,
          autoConnect: false,
        }) as TypedSocket;

        this.setupListeners();
        this.socket.connect();
        return this.socket;
      } catch (err: any) {
        console.warn('[SocketService] Connect error:', err?.message);
        return null;
      } finally {
        this.connectPromise = null;
      }
    })();

    return this.connectPromise;
  }

  private setupListeners(): void {
    if (!this.socket) return;

    this.socket.on('connect', () => {
      this.startHeartbeat();
      this.notifyConnectionChange(true);
      // Re-join any active conversation rooms on connect / reconnect
      this.joinedConversations.forEach((convId) => {
        this.socket?.emit('conversation:join', convId);
      });
    });

    // ── Points Updates: Internal sync only, NEVER notify customers (strictly confidential to staff) ──
    this.socket.on('user:points_updated', (payload: any) => {
      try {
        const { useAuthStore } = require('../store/auth.store');
        const currentUser = useAuthStore.getState().user;
        // Only update local state if user is Admin / Super Admin inspecting customer data
        if (
          currentUser &&
          (currentUser.role === 'ADMIN' || currentUser.role === 'SUPER_ADMIN') &&
          payload?.customerPoints !== undefined
        ) {
          // Internal silent data sync for admin screens — zero device pop-ups to customers
        }
      } catch {
        // Non-blocking
      }
    });

    // ── Real-time Inbound Message Notification (Text / Media Chat) ──────────
    this.socket.on('message:new', (payload: any) => {
      try {
        const { getActiveConversation, DeviceNotificationService } = require('./device-notification.service');
        const activeConvId = getActiveConversation();
        const convId = payload?.conversationId || (payload as any)?._id;

        // If the user is NOT actively inside this conversation thread, trigger native device pop-up banner!
        if (convId && convId !== activeConvId) {
          const { useAuthStore } = require('../store/auth.store');
          const currentUserId = useAuthStore.getState().user?.userId || useAuthStore.getState().user?.id;
          const senderId = payload?.senderId;

          // Do not notify for self-sent messages
          if (senderId && senderId === currentUserId) return;

          let previewText = payload?.content || '';
          if (payload?.type === 'IMAGE') previewText = '📷 Photo';
          else if (payload?.type === 'VIDEO') previewText = '🎥 Video';
          else if (payload?.type === 'VOICE') previewText = '🎤 Voice note';
          else if (payload?.type === 'DOCUMENT') previewText = '📎 Document';

          void DeviceNotificationService.triggerLocalNotification({
            title: payload?.senderName || 'New Message',
            body: previewText || 'You have received a new message',
            data: {
              conversationId: convId,
              senderName: payload?.senderName,
            },
            channelId: 'messages',
          });
        }
      } catch (err: any) {
        console.warn('[SocketService] message:new notification trigger error:', err?.message);
      }
    });

    // ── Real-time Inbound Company Broadcast Notification ───────────────────
    this.socket.on('notification:new', (payload: any) => {
      try {
        const { DeviceNotificationService } = require('./device-notification.service');
        void DeviceNotificationService.triggerLocalNotification({
          title: payload?.title ? `📢 ${payload.title}` : '📢 Broadcast Announcement',
          body: payload?.body || payload?.content || 'New company broadcast received',
          data: {
            route: '/notifications',
            broadcastId: payload?.broadcastId,
          },
          channelId: 'default',
        });
      } catch {
        // Non-blocking
      }
    });

    this.socket.on('disconnect', (_reason) => {
      this.stopHeartbeat();
      this.notifyConnectionChange(false);
    });

    this.socket.on('connect_error', async (err) => {
      console.warn('[SocketService] Connection error:', err.message);
      this.stopHeartbeat();
      this.notifyConnectionChange(false);

      const isAuthError =
        err.message.includes('Authentication failed') ||
        err.message.includes('expired token') ||
        err.message.includes('Authentication required');

      if (isAuthError) {
        try {
          console.info('[SocketService] Access token expired or invalid; re-requesting access token via refresh token...');
          const { refreshSessionTokens } = require('../api/client');
          const newToken = await refreshSessionTokens();
          if (newToken && this.socket) {
            console.info('[SocketService] Access token refreshed; reconnecting socket with new token.');
            this.socket.auth = { token: newToken };
            this.socket.connect();
          }
        } catch (refreshErr: any) {
          console.warn('[SocketService] Refresh token is also expired or invalid; terminating session.');
          const { terminateSession } = require('../api/client');
          await terminateSession();
        }
      }
    });
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    // Send heartbeat every 25 seconds to keep connection active and sync last seen
    this.heartbeatInterval = setInterval(() => {
      if (this.socket?.connected) {
        this.socket.emit('presence:heartbeat');
      }
    }, 25_000);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  }

  /**
   * Disconnect and clear the socket on user logout.
   */
  public disconnect(): void {
    this.stopHeartbeat();
    this.joinedConversations.clear();
    if (this.socket) {
      this.socket.disconnect();
      this.socket.removeAllListeners();
      this.socket = null;
    }
    this.connectPromise = null;
  }

  /**
   * Returns current socket instance if active.
   */
  public getSocket(): TypedSocket | null {
    return this.socket;
  }

  /**
   * Returns whether the socket is currently connected.
   */
  public isConnected(): boolean {
    return Boolean(this.socket?.connected);
  }

  /**
   * Updates authentication token on existing socket instance after token rotation.
   */
  public updateToken(token: string): void {
    if (this.socket) {
      this.socket.auth = { token };
    }
  }

  // ── Conversation Real-Time Methods ─────────────────────────────────────────

  public joinConversation(conversationId: string): void {
    if (!conversationId) return;
    this.joinedConversations.add(conversationId);
    if (this.socket?.connected) {
      this.socket.emit('conversation:join', conversationId);
    } else {
      void this.connect();
    }
  }

  public leaveConversation(conversationId: string): void {
    if (!conversationId) return;
    this.joinedConversations.delete(conversationId);
    if (this.socket?.connected) {
      this.socket.emit('conversation:leave', conversationId);
    }
  }

  public startTyping(conversationId: string): void {
    if (!conversationId) return;
    if (this.socket?.connected) {
      this.socket.emit('typing:start', conversationId);
    } else {
      void this.connect().then((s) => {
        if (s?.connected) {
          s.emit('typing:start', conversationId);
        }
      });
    }
  }

  public stopTyping(conversationId: string): void {
    if (!conversationId) return;
    if (this.socket?.connected) {
      this.socket.emit('typing:stop', conversationId);
    }
  }

  public emitConversationRead(conversationId: string): void {
    if (this.socket?.connected && conversationId) {
      this.socket.emit('conversation:read', conversationId);
    }
  }
}

export const socketService = SocketService.getInstance();

