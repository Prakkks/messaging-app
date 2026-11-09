import path from 'node:path';
import express from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import { requestLogger } from './middleware/requestLogger.js';
import { notFound } from './middleware/notFound.js';
import { errorHandler } from './middleware/errorHandler.js';
import { apiRouter } from './routes/index.js';

export function createApp(): express.Application {
  const app = express();

  // ── Core middleware ────────────────────────────────────────────────────────
  app.use(
    cors({
      origin: true, // Allow any origin (reflects request origin to support credentials)
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  // ── Request logging ────────────────────────────────────────────────────────
  app.use(requestLogger);

  // ── Static file serving for uploads ───────────────────────────────────────
  const uploadsDir = path.join(process.cwd(), 'uploads');
  app.use('/uploads', express.static(uploadsDir, { maxAge: '1d' }));

  // ── API routes ─────────────────────────────────────────────────────────────
  app.use('/api/v1', apiRouter);

  // ── 404 and error handling ─────────────────────────────────────────────────
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
