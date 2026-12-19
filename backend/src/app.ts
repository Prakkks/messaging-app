import path from 'node:path';
import express from 'express';
import cors from 'cors';
import { notFound } from './middleware/notFound.js';
import { errorHandler } from './middleware/errorHandler.js';
import { apiRouter } from './routes/index.js';

export function createApp(): express.Application {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // ── Core middleware ────────────────────────────────────────────────────────
  app.use(
    cors({
      origin: true,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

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
