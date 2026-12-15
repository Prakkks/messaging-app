import { Schema, model, type Document, type Types } from 'mongoose';
import { MessageType, Role } from './types/enums.js';
import type { IAdminReadReceipt } from './types/common.js';
import { messageExpiresAt, MAX_ATTACHMENTS } from './types/common.js';
import { toJSONPlugin } from './plugins/toJSON.js';

// ── Interfaces ─────────────────────────────────────────────────────────────

export interface IMessage extends Document {
  idempotencyKey:    string;          // client UUID — dedup compound index
  conversationId:    Types.ObjectId;
  senderId:          Types.ObjectId;
  senderRole:        Role;            // snapshot at send time
  type:              MessageType;
  content?:          string;          // text body (required for TEXT type)
  mediaAssetIds:     Types.ObjectId[];
  replyToMessageId?: Types.ObjectId;
  forwardedFromId?:  Types.ObjectId;
  adminReadReceipts: IAdminReadReceipt[];
  broadcastId?:      Types.ObjectId;
  isDelivered?:      boolean;
  deliveredAt?:      Date;
  isRead?:           boolean;
  readAt?:           Date;
  isDeleted?:        boolean;
  deletedAt?:        Date;
  deletedBy?:        Types.ObjectId;
  expiresAt:         Date;            // TTL field — auto-deleted after 30 days
  createdAt:         Date;
  // No updatedAt — messages are immutable
}

// ── Sub-schema ─────────────────────────────────────────────────────────────

const adminReadReceiptSchema = new Schema<IAdminReadReceipt>(
  {
    adminId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    readAt:  { type: Date, default: () => new Date() },
  },
  { _id: false },
);

// ── Schema ─────────────────────────────────────────────────────────────────

const messageSchema = new Schema<IMessage>(
  {
    idempotencyKey: {
      type:     String,
      required: true,
      // Unique enforced by compound index (conversationId + idempotencyKey)
    },
    conversationId: {
      type:      Schema.Types.ObjectId,
      ref:       'Conversation',
      required:  true,
      immutable: true,
    },
    senderId: {
      type:      Schema.Types.ObjectId,
      ref:       'User',
      required:  true,
      immutable: true,
    },
    senderRole: {
      type:      String,
      enum:      Object.values(Role),
      required:  true,
      immutable: true,
    },
    type: {
      type:      String,
      enum:      Object.values(MessageType),
      required:  true,
      immutable: true,
    },
    content: {
      type:      String,
      maxlength: 4000,
      trim:      true,
    },
    mediaAssetIds: {
      type:     [Schema.Types.ObjectId],
      ref:      'MediaAsset',
      default:  [],
      validate: {
        validator: (v: Types.ObjectId[]) => v.length <= MAX_ATTACHMENTS,
        message:   `Max ${MAX_ATTACHMENTS} attachments per message`,
      },
    },
    replyToMessageId: {
      type: Schema.Types.ObjectId,
      ref:  'Message',
    },
    forwardedFromId: {
      type: Schema.Types.ObjectId,
      ref:  'Message',
    },
    adminReadReceipts: {
      type:    [adminReadReceiptSchema],
      default: [],
    },
    broadcastId: {
      type: Schema.Types.ObjectId,
      ref:  'Broadcast',
    },
    isDelivered: {
      type:    Boolean,
      default: false,
    },
    deliveredAt: {
      type: Date,
    },
    isRead: {
      type:    Boolean,
      default: false,
    },
    readAt: {
      type: Date,
    },
    isDeleted: {
      type:    Boolean,
      default: false,
    },
    deletedAt: {
      type: Date,
    },
    deletedBy: {
      type: Schema.Types.ObjectId,
      ref:  'User',
    },
    expiresAt: {
      type:    Date,
      default: () => messageExpiresAt(),
    },
  },
  {
    timestamps:  { createdAt: true, updatedAt: false }, // immutable messages
    strict:      true,
  },
);

// ── Plugins & Indexes ──────────────────────────────────────────────────────

messageSchema.plugin(toJSONPlugin);

// Cursor-based history — primary query pattern
messageSchema.index({ conversationId: 1, createdAt: -1 });

// Read-receipt & delivery batch updates (eliminates collection/thread scans on markConversationRead & online delivery sync)
messageSchema.index({ conversationId: 1, isRead: 1, senderRole: 1 });
messageSchema.index({ isDelivered: 1, senderRole: 1, conversationId: 1 });

// Idempotency — prevents duplicate messages from retries
messageSchema.index(
  { conversationId: 1, idempotencyKey: 1 },
  { unique: true },
);

// 30-day TTL auto-deletion (expireAfterSeconds: 0 uses the expiresAt field value)
messageSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Broadcast delivery lookup
messageSchema.index({ broadcastId: 1 }, { sparse: true });

// ── Model ──────────────────────────────────────────────────────────────────

export const Message = model<IMessage>('Message', messageSchema);
