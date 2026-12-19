/**
 * media.controller.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * HTTP Controller for Media Uploads and Metadata Retrieval.
 */

import type { Request, Response, NextFunction } from 'express';
import { HttpStatus } from '../../utils/HttpStatus.js';
import { apiResponse } from '../../utils/ApiResponse.js';
import { ApiError } from '../../utils/ApiError.js';
import { createMediaAsset, getMediaAssetById, type CropNormRect } from './media.service.js';
import { MediaType } from '../../models/types/enums.js';

export async function uploadMediaHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.file) {
      throw ApiError.badRequest('No file provided in "file" field');
    }

    const userId = req.user!.sub;
    const requestedType = req.body?.type as MediaType | undefined;

    let cropRect: CropNormRect | undefined;
    if (typeof req.body?.crop === 'string' && req.body.crop.trim()) {
      try {
        const parsed = JSON.parse(req.body.crop);
        if (parsed && typeof parsed === 'object') {
          cropRect = {
            left: Number(parsed.left),
            top: Number(parsed.top),
            width: Number(parsed.width),
            height: Number(parsed.height),
          };
        }
      } catch {
        // Ignore malformed crop JSON
      }
    }

    const result = await createMediaAsset(userId, req.file, requestedType, cropRect);
    res.status(HttpStatus.CREATED).json(
      apiResponse(HttpStatus.CREATED, 'Media uploaded successfully', result),
    );
  } catch (err) {
    next(err);
  }
}

export async function getMediaMetadataHandler(
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const id = req.params.id;
    const result = await getMediaAssetById(id);
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Media metadata retrieved successfully', result),
    );
  } catch (err) {
    next(err);
  }
}
