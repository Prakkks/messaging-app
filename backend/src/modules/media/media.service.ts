/**
 * media.service.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Media Upload & Storage Service.
 *
 * Responsibilities:
 *  - Stores media files safely on the server filesystem (never as raw binaries in MongoDB).
 *  - Enforces strict size limits & MIME type validation per media category (IMAGE, VIDEO, VOICE, DOCUMENT).
 *  - Stores structured metadata in MongoDB (MediaAsset collection).
 *  - Assigns 30-day TTL expiration to media assets (matching message retention).
 */

import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { Types } from 'mongoose';
import { MediaAsset, MEDIA_LIMITS, ALLOWED_MIME_TYPES, resolveNormalizedMimeType } from '../../models/MediaAsset.model.js';
import { MediaType, MediaProvider, ScanStatus } from '../../models/types/enums.js';
import { messageExpiresAt } from '../../models/types/common.js';
import { ApiError } from '../../utils/ApiError.js';

export interface MediaUploadResult {
  id: string;
  type: MediaType;
  mimeType: string;
  sizeBytes: number;
  originalName?: string;
  storageKey: string;
  url: string;
}

export function inferMediaType(mimetype: string): MediaType {
  if (mimetype.startsWith('image/')) return MediaType.IMAGE;
  if (mimetype.startsWith('video/')) return MediaType.VIDEO;
  if (mimetype.startsWith('audio/')) return MediaType.VOICE;
  return MediaType.DOCUMENT;
}

/**
 * Validates uploaded file and persists metadata record in MongoDB.
 */
export interface CropNormRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export async function createMediaAsset(
  ownerId: string,
  file: Express.Multer.File,
  requestedType?: MediaType,
  cropRect?: CropNormRect,
): Promise<MediaUploadResult> {
  if (!file) {
    throw ApiError.badRequest('No file provided for upload');
  }

  const normalizedMime = resolveNormalizedMimeType(file.mimetype, file.originalname);

  // 1. Resolve media category
  const type = requestedType && Object.values(MediaType).includes(requestedType)
    ? requestedType
    : inferMediaType(normalizedMime);

  // 2. Validate category size limits
  const maxBytes = MEDIA_LIMITS[type];
  if (file.size > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    throw ApiError.badRequest(
      `File exceeds maximum permitted size of ${maxMb}MB for ${type.toLowerCase()} media`,
    );
  }

  // 3. Validate MIME type
  const allowed = ALLOWED_MIME_TYPES[type] || [];
  if (!allowed.includes(normalizedMime)) {
    throw ApiError.badRequest(
      `MIME type "${normalizedMime}" is not permitted for ${type.toLowerCase()} media`,
    );
  }

  // 3b. Dual-quality image optimization:
  //     - Preserve original full-resolution "-hd" copy (auto-oriented, up to 3840px, quality 95 / lossless PNG) for crisp zooming & saving
  //     - Save high-clarity display file (up to 1600px, quality 90) for crisp chat bubble rendering
  let finalSizeBytes = file.size;
  if (type === MediaType.IMAGE && normalizedMime !== 'image/gif' && file.path) {
    try {
      const ext = path.extname(file.filename);
      const stem = file.filename.slice(0, file.filename.length - ext.length);
      const hdPath = path.join(path.dirname(file.path), `${stem}-hd${ext}`);
      const isPng = normalizedMime === 'image/png';
      const isWebp = normalizedMime === 'image/webp';

      const rawBuf = await fs.promises.readFile(file.path);
      let workingBuf: Buffer = rawBuf;

      // Apply optional user-selected crop rectangle (normalized 0..1 on oriented image) before generating std & HD files
      if (
        cropRect &&
        Number.isFinite(cropRect.left) &&
        Number.isFinite(cropRect.top) &&
        Number.isFinite(cropRect.width) &&
        Number.isFinite(cropRect.height) &&
        cropRect.width > 0.02 &&
        cropRect.height > 0.02
      ) {
        const orientedBuf = await sharp(rawBuf).rotate().toBuffer();
        const meta = await sharp(orientedBuf).metadata();
        if (meta.width && meta.height) {
          const left = Math.max(0, Math.min(meta.width - 2, Math.round(cropRect.left * meta.width)));
          const top = Math.max(0, Math.min(meta.height - 2, Math.round(cropRect.top * meta.height)));
          const width = Math.max(2, Math.min(meta.width - left, Math.round(cropRect.width * meta.width)));
          const height = Math.max(2, Math.min(meta.height - top, Math.round(cropRect.height * meta.height)));
          workingBuf = await sharp(orientedBuf)
            .extract({ left, top, width, height })
            .toBuffer();
        }
      }

      const stdPipeline = sharp(workingBuf)
        .rotate()
        .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true });
      const hdPipeline = sharp(workingBuf)
        .rotate()
        .resize(3840, 3840, { fit: 'inside', withoutEnlargement: true });

      const [stdBuf, hdBuf] = await Promise.all([
        isPng
          ? stdPipeline.png({ compressionLevel: 6 }).toBuffer()
          : isWebp
          ? stdPipeline.webp({ quality: 90 }).toBuffer()
          : stdPipeline.jpeg({ quality: 90, mozjpeg: true }).toBuffer(),
        isPng
          ? hdPipeline.png({ compressionLevel: 4 }).toBuffer()
          : isWebp
          ? hdPipeline.webp({ quality: 96 }).toBuffer()
          : hdPipeline.jpeg({ quality: 96, mozjpeg: true }).toBuffer(),
      ]);

      await Promise.all([
        fs.promises.writeFile(file.path, stdBuf),
        fs.promises.writeFile(hdPath, hdBuf),
      ]);
      finalSizeBytes = hdBuf.length;
    } catch {
      // Keep original uploaded file if sharp cannot process the format (e.g. HEIC without codec)
    }
  }

  // 4. Persist metadata in MongoDB
  const asset = await MediaAsset.create({
    ownerId: new Types.ObjectId(ownerId),
    type,
    mimeType: normalizedMime,
    sizeBytes: finalSizeBytes,
    originalName: file.originalname,
    storageKey: file.filename,
    storageBucket: 'local-uploads',
    provider: MediaProvider.LOCAL,
    scanStatus: ScanStatus.CLEAN,
    expiresAt: messageExpiresAt(),
  });

  return {
    id: asset._id.toString(),
    type: asset.type,
    mimeType: asset.mimeType,
    sizeBytes: asset.sizeBytes,
    originalName: asset.originalName,
    storageKey: asset.storageKey,
    url: `/uploads/media/${asset.storageKey}`,
  };
}

/**
 * Retrieves media asset metadata by ID.
 */
export async function getMediaAssetById(id: string): Promise<MediaUploadResult> {
  const asset = await MediaAsset.findById(id);
  if (!asset) {
    throw ApiError.notFound('Media asset not found');
  }

  return {
    id: asset._id.toString(),
    type: asset.type,
    mimeType: asset.mimeType,
    sizeBytes: asset.sizeBytes,
    originalName: asset.originalName,
    storageKey: asset.storageKey,
    url: `/uploads/media/${asset.storageKey}`,
  };
}

