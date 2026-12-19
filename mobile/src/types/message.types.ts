/**
 * message.types.ts — Message, Thread, and Communication Types (Single Source of Truth).
 */

export type MessageSenderType = 'agent' | 'customer' | 'system';

export interface ChatMessage {
  id: string;
  text: string;
  sender: MessageSenderType;
  timestamp: string;
  isRead?: boolean;
}

export interface CustomerChatThread {
  id: string;
  companyName: string;
  isOnline: boolean;
  unreadCount: number;
  lastMessage: ChatMessage;
  messages: ChatMessage[];
}

export type TicketStatus = 'open' | 'pending' | 'resolved';

export interface AdminInboxThread {
  id: string;
  customerName: string;
  customerId: string;
  lastMessage: string;
  timestamp: string;
  unreadCount: number;
  status: TicketStatus;
}

export type BroadcastStatus = 'SENT' | 'DRAFT' | 'CANCELLED';

export type BroadcastItem = {
  id: string;
  title: string;
  recipients?: string;
  target?: string;
  sentAt?: string;
  date?: string;
  author?: string;
  status?: BroadcastStatus;
};

// ── Production Backend Realtime & Conversation Types ─────────────────────────

export type ConversationStatus = 'OPEN' | 'PENDING' | 'RESOLVED' | 'CLOSED';
export type ConversationType = 'SUPPORT' | 'INTERNAL';
export type MessageItemType = 'TEXT' | 'IMAGE' | 'VIDEO' | 'VOICE' | 'DOCUMENT' | 'SYSTEM';

export interface MediaAssetSummary {
  id: string;
  type: string;
  mimeType: string;
  sizeBytes: number;
  originalName?: string;
  url: string;
}

export interface MediaUploadResponse {
  id: string;
  type: string;
  mimeType: string;
  sizeBytes: number;
  originalName?: string;
  storageKey: string;
  url: string;
}

export interface ConversationParticipantMeta {
  id: string;
  displayName: string;
  username: string;
  avatarKey?: string;
  role?: string;
}

export interface ConversationItem {
  id: string;
  type: ConversationType;
  customerId?: string;
  assignedAdminId?: string;
  status: ConversationStatus;
  unreadByAdmin: number;
  unreadByCustomer: number;
  lastMessage?: string;
  lastMessageAt?: string;
  createdAt: string;
  updatedAt: string;
  customer?: ConversationParticipantMeta;
  assignedAdmin?: ConversationParticipantMeta;
  participants?: ConversationParticipantMeta[];
  pins?: Array<{
    messageId: string;
    pinnedBy: string;
    pinnedAt: string;
    content?: string;
    type?: string;
  }>;
}

export interface ChatMessageItem {
  id: string;
  conversationId: string;
  senderId: string;
  senderRole: 'CUSTOMER' | 'ADMIN' | 'SUPER_ADMIN';
  senderName: string;
  senderUsername: string;
  senderAvatarKey?: string;
  type: MessageItemType;
  content: string;
  mediaAssets?: MediaAssetSummary[];
  idempotencyKey: string;
  createdAt: string;
  isOptimistic?: boolean;
  isFailed?: boolean;
  mediaAssetIds?: string[];
  pendingUpload?: {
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
  };
  isDelivered?: boolean;
  isRead?: boolean;
  readAt?: string;
  isDeleted?: boolean;
  deletedAt?: string;
  replyToMessageId?: string;
  replyTo?: {
    id: string;
    senderName: string;
    content: string;
    type?: string;
  };
}

export interface MessagesPaginationResponse {
  messages: ChatMessageItem[];
  hasMoreEarlier: boolean;
  oldestCreatedAt: string | null;
  newestCreatedAt: string | null;
}

export interface SendMessagePayload {
  content?: string;
  type?: MessageItemType;
  mediaAssetIds?: string[];
  idempotencyKey?: string;
  replyToMessageId?: string;
}


