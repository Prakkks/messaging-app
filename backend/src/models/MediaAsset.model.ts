import { Schema, model, type Document, type Types } from 'mongoose';
import { MediaType, MediaProvider, ScanStatus } from './types/enums.js';
import { messageExpiresAt } from './types/common.js';
import { toJSONPlugin } from './plugins/toJSON.js';

// ── Size limits (bytes) ────────────────────────────────────────────────────

export const MEDIA_LIMITS = {
  [MediaType.IMAGE]:    15 * 1024 * 1024,  // 15 MB
  [MediaType.VIDEO]:    50 * 1024 * 1024,  // 50 MB
  [MediaType.VOICE]:    15 * 1024 * 1024,  // 15 MB
  [MediaType.DOCUMENT]: 20 * 1024 * 1024,  // 20 MB
} as const;

export const ALLOWED_MIME_TYPES: Record<MediaType, string[]> = {
  [MediaType.IMAGE]:    ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif', 'image/bmp', 'image/avif'],
  [MediaType.VIDEO]:    ['video/mp4', 'video/quicktime', 'video/webm', 'video/3gpp', 'video/3gpp2', 'video/x-m4v', 'video/x-matroska', 'video/mpeg', 'video/avi', 'video/x-msvideo'],
  [MediaType.VOICE]:    ['audio/aac', 'audio/x-m4a', 'audio/m4a', 'audio/mp4', 'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/webm', 'audio/ogg', 'audio/3gpp', 'audio/3gpp2', 'audio/amr'],
  [MediaType.DOCUMENT]: [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  ],
};

const EXTENSION_TO_MIME: Record<string, string> = {
  '.jpg':  'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png':  'image/png',
  '.webp': 'image/webp',
  '.gif':  'image/gif',
  '.heic': 'image/heic',
  '.heif': 'image/heif',
  '.bmp':  'image/bmp',
  '.avif': 'image/avif',
  '.mp4':  'video/mp4',
  '.mov':  'video/quicktime',
  '.webm': 'video/webm',
  '.3gp':  'video/3gpp',
  '.m4v':  'video/x-m4v',
  '.mkv':  'video/x-matroska',
  '.avi':  'video/x-msvideo',
  '.m4a':  'audio/m4a',
  '.aac':  'audio/aac',
  '.mp3':  'audio/mpeg',
  '.wav':  'audio/wav',
  '.ogg':  'audio/ogg',
  '.pdf':  'application/pdf',
};

/**
 * Single source of truth for resolving a clean MIME type from Multer's
 * mimetype + originalname (handles Android/iOS 'application/octet-stream' or 'image').
 */
export function resolveNormalizedMimeType(rawMime?: string, originalName?: string): string {
  const cleanMime = (rawMime || '').toLowerCase().trim();
  const isKnown = Object.values(ALLOWED_MIME_TYPES).some((list) => list.includes(cleanMime));
  if (isKnown) {
    return cleanMime;
  }

  if (originalName) {
    const dotIdx = originalName.lastIndexOf('.');
    if (dotIdx !== -1) {
      const ext = originalName.slice(dotIdx).toLowerCase();
      if (EXTENSION_TO_MIME[ext]) {
        return EXTENSION_TO_MIME[ext];
      }
    }
  }

  if (cleanMime === 'image' || cleanMime.startsWith('image/')) return 'image/jpeg';
  if (cleanMime === 'video' || cleanMime.startsWith('video/')) return 'video/mp4';
  if (cleanMime === 'audio' || cleanMime.startsWith('audio/')) return 'audio/m4a';

  return cleanMime || 'application/octet-stream';
}

// ── Interface ──────────────────────────────────────────────────────────────

export interface IMediaAsset extends Document {
  ownerId:       Types.ObjectId;
  messageId?:    Types.ObjectId;   // null until message is saved
  type:          MediaType;
  mimeType:      string;           // validated server-side, not from client
  sizeBytes:     number;
  originalName?: string;           // sanitized; preserved for documents
  storageKey:    string;           // unique object key in bucket
  storageBucket: string;
  provider:      MediaProvider;
  scanStatus:    ScanStatus;
  expiresAt:     Date;             // TTL — mirrors message lifetime
  uploadedAt:    Date;
}

// ── Schema ─────────────────────────────────────────────────────────────────

const mediaAssetSchema = new Schema<IMediaAsset>(
  {
    ownerId: {
      type:      Schema.Types.ObjectId,
      ref:       'User',
      required:  true,
      immutable: true,
    },
    messageId: {
      type: Schema.Types.ObjectId,
      ref:  'Message',
    },
    type: {
      type:      String,
      enum:      Object.values(MediaType),
      required:  true,
      immutable: true,
    },
    mimeType: {
      type:      String,
      required:  true,
      immutable: true,
    },
    sizeBytes: {
      type:     Number,
      required: true,
      min:      1,
    },
    originalName: {
      type:      String,
      maxlength: 255,
    },
    storageKey: {
      type:      String,
      required:  true,
      unique:    true,
      immutable: true,
    },
    storageBucket: {
      type:      String,
      required:  true,
      immutable: true,
    },
    provider: {
      type:     String,
      enum:     Object.values(MediaProvider),
      required: true,
    },
    scanStatus: {
      type:    String,
      enum:    Object.values(ScanStatus),
      default: ScanStatus.PENDING,
    },
    expiresAt: {
      type:    Date,
      default: () => messageExpiresAt(),
    },
    uploadedAt: {
      type:    Date,
      default: () => new Date(),
    },
  },
  { timestamps: false },
);

// ── Plugins & Indexes ──────────────────────────────────────────────────────

mediaAssetSchema.plugin(toJSONPlugin);

// 30-day auto-deletion (cleanup job also deletes from object storage)
mediaAssetSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Lookup by message
mediaAssetSchema.index({ messageId: 1 }, { sparse: true });

// User's upload history
mediaAssetSchema.index({ ownerId: 1 });

// ── Model ──────────────────────────────────────────────────────────────────

export const MediaAsset = model<IMediaAsset>('MediaAsset', mediaAssetSchema);
