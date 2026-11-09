import { Schema, model, type Document, type Types } from 'mongoose';
import { NotificationType } from './types/enums.js';
import { messageExpiresAt } from './types/common.js';
import { toJSONPlugin } from './plugins/toJSON.js';

// ── Interface ──────────────────────────────────────────────────────────────

export interface INotification extends Document {
  userId:    Types.ObjectId;
  type:      NotificationType;
  title:     string;
  body:      string;
  data?:     Record<string, unknown>;   // mobile deep-link payload
  isRead:    boolean;
  readAt?:   Date;
  expiresAt: Date;
  createdAt: Date;
}

// ── Schema ─────────────────────────────────────────────────────────────────

const notificationSchema = new Schema<INotification>(
  {
    userId: {
      type:      Schema.Types.ObjectId,
      ref:       'User',
      required:  true,
      immutable: true,
    },
    type: {
      type:     String,
      enum:     Object.values(NotificationType),
      required: true,
    },
    title: { type: String, required: true, maxlength: 200 },
    body:  { type: String, required: true, maxlength: 500 },
    data:  { type: Schema.Types.Mixed },
    isRead:    { type: Boolean, default: false },
    readAt:    { type: Date },
    expiresAt: {
      type:    Date,
      default: () => messageExpiresAt(),   // same 30-day window
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// ── Plugins & Indexes ──────────────────────────────────────────────────────

notificationSchema.plugin(toJSONPlugin);

// Primary query: user's unread notifications count
notificationSchema.index({ userId: 1, isRead: 1 });

// Paginated notification feed (10 at a time sorted by newest)
notificationSchema.index({ userId: 1, createdAt: -1, _id: -1 });

// 30-day TTL
notificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// ── Model ──────────────────────────────────────────────────────────────────

export const Notification = model<INotification>('Notification', notificationSchema);
