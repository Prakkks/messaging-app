import { z } from 'zod';
import 'dotenv/config';

const envSchema = z.object({
  // ── Runtime ──────────────────────────────────────────────────────────────
  NODE_ENV: z
    .enum(['development', 'staging', 'production', 'test'])
    .default('development'),
  PORT: z.coerce.number().int().positive().default(3000),

  // ── Database ─────────────────────────────────────────────────────────────
  MONGODB_URI: z
    .string()
    .min(1, 'MONGODB_URI is required')
    .url('MONGODB_URI must be a valid URL'),

  // ── CORS ─────────────────────────────────────────────────────────────────
  ALLOWED_ORIGINS: z
    .string()
    .default('http://localhost:3000')
    .transform((val) => val.split(',').map((o) => o.trim())),

  // ── JWT ───────────────────────────────────────────────────────────────────
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  JWT_ACCESS_EXPIRES_IN:  z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),

  // ── Object Storage ────────────────────────────────────────────────────────
  STORAGE_PROVIDER: z
    .enum(['S3', 'R2', 'LOCAL'])
    .default('LOCAL'),
  STORAGE_BUCKET: z.string().min(1, 'STORAGE_BUCKET is required'),
  STORAGE_REGION: z.string().default('auto'),
  STORAGE_ACCESS_KEY_ID: z.string().optional(),
  STORAGE_SECRET_ACCESS_KEY: z.string().optional(),
  STORAGE_ENDPOINT: z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
    z.string().url().optional(),
  ), // R2 / MinIO endpoint
  STORAGE_PRESIGNED_URL_EXPIRES: z.coerce.number().int().positive().default(900), // 15 min

  // ── Cleanup / Scheduler ───────────────────────────────────────────────────
  CLEANUP_CRON: z.string().default('0 2 * * *'), // daily at 02:00 UTC
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables:');
  console.error(parsed.error.flatten().fieldErrors);
  process.exit(1);
}

console.log('✅ Environment variables validated');

export const env = parsed.data;
export type Env = typeof env;
