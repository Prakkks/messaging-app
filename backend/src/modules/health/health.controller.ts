import type { Request, Response } from 'express';
import { HttpStatus } from '../../utils/HttpStatus.js';
import { apiResponse } from '../../utils/ApiResponse.js';
import { env } from '../../config/env.js';

/**
 * GET /api/v1/health
 * Liveness probe — returns server uptime, timestamp, and environment.
 */
export function getHealth(_req: Request, res: Response): void {
  res.status(HttpStatus.OK).json(
    apiResponse(HttpStatus.OK, 'Server is healthy', {
      status: 'ok',
      uptime: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      environment: env.NODE_ENV,
    }),
  );
}
