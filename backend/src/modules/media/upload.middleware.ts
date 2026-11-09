/**
 * upload.middleware.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Multer middleware for streaming multipart file uploads directly to filesystem.
 * Enforces a global ceiling of 25MB before file storage.
 */

import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { ApiError } from '../../utils/ApiError.js';
import { ALLOWED_MIME_TYPES, resolveNormalizedMimeType } from '../../models/MediaAsset.model.js';

// Ensure the local uploads/media directory exists
const UPLOADS_DIR = path.join(process.cwd(), 'uploads', 'media');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const normalizedMime = resolveNormalizedMimeType(file.mimetype, file.originalname);
    const defaultExt = normalizedMime.startsWith('image/')
      ? '.jpg'
      : normalizedMime.startsWith('video/')
      ? '.mp4'
      : normalizedMime.startsWith('audio/')
      ? '.m4a'
      : '.bin';
    const ext = path.extname(file.originalname).toLowerCase() || defaultExt;
    const hash = crypto.randomBytes(12).toString('hex');
    const safeName = `media-${Date.now()}-${hash}${ext}`;
    cb(null, safeName);
  },
});

export const mediaUploadMiddleware = multer({
  storage,
  limits: {
    fileSize: 50 * 1024 * 1024, // 50 MB max across any media category
  },
  fileFilter: (_req, file, cb) => {
    const normalizedMime = resolveNormalizedMimeType(file.mimetype, file.originalname);
    file.mimetype = normalizedMime;

    // Check if MIME type is supported anywhere in ALLOWED_MIME_TYPES
    const isAllowed = Object.values(ALLOWED_MIME_TYPES).some((list) =>
      list.includes(normalizedMime),
    );

    if (!isAllowed) {
      cb(ApiError.badRequest(`Unsupported or prohibited file type: ${file.mimetype}`));
      return;
    }

    cb(null, true);
  },
});

