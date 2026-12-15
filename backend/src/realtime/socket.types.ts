/**
 * socket.types.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Strongly-typed event definitions and contracts for Socket.IO.
 * Single source of truth for real-time events, client/server payloads, and socket data.
 */

import type { Role, MessageType } from '../models/types/enums.js';

export interface SocketUserMeta {
  userId: string;
  role: Role;
  username: string;
  displayName: string;
  avatarKey?: string;
}

export interface ActiveUserSummary {
  userId: string;
  username: string;
  displayName: string;
  avatarKey?: string;
  role: Role;
  lastActiveAt: string; // ISO-8601 string
}

export interface UserOfflinePayload {
  userId: string;
  lastActiveAt: string;
}

export interface MediaAssetSummary {
  id: string;
  type: string;
  mimeType: string;
  sizeBytes: number;
  originalName?: string;
  url: string;
}

export interface RealtimeMessagePayload {
  id: string;
  conversationId: string;
  senderId: string;
  senderRole: Role;
  senderName: string;
  senderUsername: string;
  senderAvatarKey?: string;
  type: MessageType;
  content: string;
  mediaAssets?: MediaAssetSummary[];
  idempotencyKey: string;
  createdAt: string; // ISO string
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
  recipientRole?: Role | string;
  deliveredAt: string;
}

export interface ConversationReadPayload {
  conversationId: string;
  userId: string;
  readerRole?: Role | string;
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

// ── Client-to-Server Events ──────────────────────────────────────────────────
export interface ClientToServerEvents {
  'presence:subscribe': () => void;
  'presence:heartbeat': () => void;
  'conversation:join': (conversationId: string) => void;
  'conversation:leave': (conversationId: string) => void;
  'typing:start': (conversationId: string) => void;
  'typing:stop': (conversationId: string) => void;
  'conversation:read': (conversationId: string) => void;
}

// ── Server-to-Client Events ──────────────────────────────────────────────────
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
  'user:points_updated': (payload: { customerId: string; customerPoints: number; adjustment: any }) => void;
  'error:auth': (data: { message: string }) => void;
}

// ── Inter-Server Events (future Redis adapter) ───────────────────────────────
export interface InterServerEvents {
  ping: () => void;
}

// ── Socket Data (attached to socket instance) ────────────────────────────────
export interface SocketData {
  user: SocketUserMeta;
}
