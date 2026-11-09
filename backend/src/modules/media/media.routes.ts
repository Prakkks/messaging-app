/**
 * media.routes.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Media Upload API endpoints.
 */

import { Router } from 'express';
import type { Router as ExpressRouter } from 'express';
import { requireAuth } from '../../middleware/auth.middleware.js';
import { mediaUploadMiddleware } from './upload.middleware.js';
import { uploadMediaHandler, getMediaMetadataHandler } from './media.controller.js';

export const mediaRouter: ExpressRouter = Router();

// Upload media file (multipart/form-data with field name "file")
mediaRouter.post(
  '/upload',
  requireAuth,
  mediaUploadMiddleware.single('file'),
  uploadMediaHandler,
);

// Get media asset metadata by ID
mediaRouter.get('/:id', requireAuth, getMediaMetadataHandler);
