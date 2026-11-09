import type { Types, Document } from 'mongoose';

/** MongoDB ObjectId reference — used for type annotations on ref fields */
export type ObjectIdLike = Types.ObjectId;

/** 30 days in milliseconds */
export const MESSAGE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/** 1 year in seconds (for MongoDB TTL index on audit_logs) */
export const AUDIT_LOG_TTL_SECONDS = 365 * 24 * 60 * 60;

/** Max attachments per message */
export const MAX_ATTACHMENTS = 5;

/** Max pinned messages per conversation */
export const MAX_PINS = 20;

/** Max bookmarks per user */
export const MAX_BOOKMARKS = 200;

/** Compute message expiresAt from creation time */
export function messageExpiresAt(createdAt = new Date()): Date {
  return new Date(createdAt.getTime() + MESSAGE_TTL_MS);
}

/** Shared sub-document interfaces (not full models — used inside schemas) */

export interface IDevice {
  deviceId:     string;
  pushToken?:   string;
  platform:     string;   // DevicePlatform enum value
  lastSeenAt:   Date;
  tokenVersion?: number;
}

export interface IBookmark {
  messageId:    Types.ObjectId;
  bookmarkedAt: Date;
}

export interface IPin {
  messageId: Types.ObjectId;
  pinnedBy:  Types.ObjectId;
  pinnedAt:  Date;
  expiresAt: Date;
}

export interface IAdminReadReceipt {
  adminId: Types.ObjectId;
  readAt:  Date;
}
