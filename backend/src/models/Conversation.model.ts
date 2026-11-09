import { Schema, model, type Document, type Types } from 'mongoose';
import { ConversationType, ConversationStatus } from './types/enums.js';
import type { IPin } from './types/common.js';
import { toJSONPlugin } from './plugins/toJSON.js';

// ── Interfaces ─────────────────────────────────────────────────────────────

export interface IConversation extends Document {
  type:             ConversationType;
  customerId?:      Types.ObjectId;    // CUSTOMER_SUPPORT only; null for ADMIN_INTERNAL
  participantIds:   Types.ObjectId[];  // admin participants
  status:           ConversationStatus;
  assignedAdminId?: Types.ObjectId;
  lastMessageId?:   Types.ObjectId;
  lastMessage?:     string;
  lastMessageAt?:   Date;
  unreadByAdmin:    number;            // unread messages from customer; atomically incremented
  unreadByCustomer: number;            // unread messages from admin; atomically incremented
  customerReadAt?:  Date;
  adminReadAt?:     Date;
  pins:             IPin[];
  createdAt:        Date;
  updatedAt:        Date;
}

// ── Sub-schema ─────────────────────────────────────────────────────────────

const pinSchema = new Schema<IPin>(
  {
    messageId: { type: Schema.Types.ObjectId, ref: 'Message', required: true },
    pinnedBy:  { type: Schema.Types.ObjectId, ref: 'User',    required: true },
    pinnedAt:  { type: Date, default: () => new Date() },
    expiresAt: { type: Date, required: true },
  },
  { _id: false },
);

// ── Schema ─────────────────────────────────────────────────────────────────

const conversationSchema = new Schema<IConversation>(
  {
    type: {
      type:     String,
      enum:     Object.values(ConversationType),
      required: true,
      immutable: true,
    },
    customerId: {
      type:     Schema.Types.ObjectId,
      ref:      'User',
      // Required only for CUSTOMER_SUPPORT; validated in service layer
    },
    participantIds: {
      type:    [Schema.Types.ObjectId],
      ref:     'User',
      default: [],
    },
    status: {
      type:    String,
      enum:    Object.values(ConversationStatus),
      default: ConversationStatus.OPEN,
      // Status is informational — does NOT block sending messages
    },
    assignedAdminId: {
      type: Schema.Types.ObjectId,
      ref:  'User',
    },
    lastMessageId: {
      type: Schema.Types.ObjectId,
      ref:  'Message',
    },
    lastMessage:   { type: String, trim: true },
    lastMessageAt: { type: Date },
    unreadByAdmin:    { type: Number, default: 0, min: 0 },
    unreadByCustomer: { type: Number, default: 0, min: 0 },
    customerReadAt:   { type: Date },
    adminReadAt:      { type: Date },
    pins:             { type: [pinSchema], default: [] },
  },
  { timestamps: true },
);

// ── Plugins & Indexes ──────────────────────────────────────────────────────

conversationSchema.plugin(toJSONPlugin);

// One CUSTOMER_SUPPORT conversation per customer (enforced at DB level)
conversationSchema.index(
  { customerId: 1 },
  { unique: true, sparse: true, partialFilterExpression: { type: ConversationType.CUSTOMER_SUPPORT } },
);

// Admin inbox sorted by recency (filtered by type or status, and unfiltered)
conversationSchema.index({ type: 1, lastMessageAt: -1 });
conversationSchema.index({ status: 1, lastMessageAt: -1, updatedAt: -1 });
conversationSchema.index({ lastMessageAt: -1, updatedAt: -1 });

// Filter by assigned admin + status
conversationSchema.index({ assignedAdminId: 1, status: 1 });

// ── Model ──────────────────────────────────────────────────────────────────

export const Conversation = model<IConversation>('Conversation', conversationSchema);
