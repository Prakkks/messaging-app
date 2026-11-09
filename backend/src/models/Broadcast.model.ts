import { Schema, model, type Document, type Types } from 'mongoose';
import { BroadcastStatus, AccountStatus, BusinessStatus } from './types/enums.js';
import { messageExpiresAt } from './types/common.js';
import { toJSONPlugin } from './plugins/toJSON.js';

// ── Interfaces ─────────────────────────────────────────────────────────────

export interface IBroadcastTargetFilters {
  businessStatuses?: BusinessStatus[];
  accountStatuses?:  AccountStatus[];
  customerIds?:      Types.ObjectId[];  // explicit list overrides dynamic filters
}

export interface IBroadcast extends Document {
  createdBy:       Types.ObjectId;
  title:           string;
  content:         string;
  mediaAssetIds:   Types.ObjectId[];
  targetFilters:   IBroadcastTargetFilters;
  targetTier?:     'GT_50' | 'GT_40' | 'GT_10' | 'LT_10' | 'BRONZE' | 'SILVER' | 'GOLD' | 'PLATINUM' | 'DIAMOND';
  targetGroupId?:  Types.ObjectId;
  channel?:        'NOTIFICATION' | 'MESSAGE' | 'BOTH';
  recipientCount:  number;            // resolved at send time
  status:          BroadcastStatus;
  scheduledAt?:    Date;
  actionType?:     'CHAT_SUPPORT' | 'PROMO_CODE' | 'INFO_NOTICE' | 'CLAIM_OFFER';
  promoCode?:      string;
  sentAt?:         Date;
  expiresAt:       Date;              // TTL field — auto-deleted after 30 days
  createdAt:       Date;
  updatedAt:       Date;
}

// ── Schema ─────────────────────────────────────────────────────────────────

const targetFiltersSchema = new Schema<IBroadcastTargetFilters>(
  {
    businessStatuses: { type: [String], enum: Object.values(BusinessStatus) },
    accountStatuses:  { type: [String], enum: Object.values(AccountStatus) },
    customerIds:      { type: [Schema.Types.ObjectId], ref: 'User' },
  },
  { _id: false },
);

const broadcastSchema = new Schema<IBroadcast>(
  {
    createdBy: {
      type:      Schema.Types.ObjectId,
      ref:       'User',
      required:  true,
      immutable: true,
    },
    title: {
      type:      String,
      required:  true,
      trim:      true,
      maxlength: 200,
    },
    content: {
      type:      String,
      required:  true,
      maxlength: 4000,
    },
    mediaAssetIds: {
      type:    [Schema.Types.ObjectId],
      ref:     'MediaAsset',
      default: [],
    },
    targetFilters: {
      type:    targetFiltersSchema,
      default: {},
    },
    targetTier: {
      type: String,
      enum: ['GT_50', 'GT_40', 'GT_10', 'LT_10', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'DIAMOND'],
    },
    targetGroupId: {
      type: Schema.Types.ObjectId,
      ref:  'BroadcastGroup',
    },
    channel: {
      type:    String,
      enum:    ['NOTIFICATION', 'MESSAGE', 'BOTH'],
      default: 'NOTIFICATION',
    },
    recipientCount: {
      type:    Number,
      default: 0,
      min:     0,
    },
    status: {
      type:    String,
      enum:    Object.values(BroadcastStatus),
      default: BroadcastStatus.DRAFT,
    },
    scheduledAt: { type: Date },
    actionType: {
      type:    String,
      enum:    ['CHAT_SUPPORT', 'PROMO_CODE', 'INFO_NOTICE', 'CLAIM_OFFER'],
      default: 'CHAT_SUPPORT',
    },
    promoCode: { type: String, trim: true },
    sentAt: { type: Date },
    expiresAt: {
      type:    Date,
      default: () => messageExpiresAt(), // 30-day auto-retention
    },
  },
  { timestamps: true },
);

// ── Plugins & Indexes ──────────────────────────────────────────────────────

broadcastSchema.plugin(toJSONPlugin);
broadcastSchema.index({ status: 1, createdAt: -1 });
broadcastSchema.index({ createdBy: 1 });

// 30-day TTL auto-deletion index (expireAfterSeconds: 0 uses the expiresAt field value)
broadcastSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// ── Model ──────────────────────────────────────────────────────────────────

export const Broadcast = model<IBroadcast>('Broadcast', broadcastSchema);
