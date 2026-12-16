import { z } from 'zod';
import { DevicePlatform } from '../../models/types/enums.js';

// ── Login ──────────────────────────────────────────────────────────────────

export const loginSchema = z.object({
  body: z.object({
    username: z.string().min(3).max(30).toLowerCase().trim(),
    password: z.string().min(10, 'Password must be at least 10 characters'),
    deviceId: z.string().uuid('deviceId must be a valid UUID'),
    platform: z.nativeEnum(DevicePlatform),
    pushToken: z.string().optional(),
  }),
});

// ── Refresh ────────────────────────────────────────────────────────────────

export const refreshSchema = z.object({
  body: z.object({
    refreshToken: z.string().min(1),
  }),
});

// ── Logout ────────────────────────────────────────────────────────────────

export const logoutSchema = z.object({
  body: z.object({
    deviceId: z.string().uuid().optional(),
  }),
});

// ── Create admin (SUPER_ADMIN only) ───────────────────────────────────────

export const createAdminSchema = z.object({
  body: z.object({
    username: z
      .string()
      .min(3)
      .max(30)
      .toLowerCase()
      .trim()
      .regex(/^[a-z0-9_.-]+$/, 'Username may only contain letters, numbers, _ . -'),
    password: z.string().min(10, 'Admin password must be at least 10 characters'),
    displayName: z.string().min(2).max(80).trim(),
    email: z.string().email().toLowerCase().trim().optional(),
    avatarKey: z.string().optional(),
  }),
});

// ── Create customer (ADMIN / SUPER_ADMIN) ─────────────────────────────────

export const createCustomerSchema = z.object({
  body: z.object({
    username: z
      .string()
      .min(3)
      .max(30)
      .toLowerCase()
      .trim()
      .regex(/^[a-z0-9_.-]+$/, 'Username may only contain letters, numbers, _ . -'),
    password: z.string().min(10, 'Password must be at least 10 characters'),
    displayName: z.string().min(2).max(80).trim(),
    email: z.string().email().toLowerCase().trim().optional(),
    avatarKey: z.string().optional(),
  }),
});

// ── Inferred types ─────────────────────────────────────────────────────────

export type LoginInput          = z.infer<typeof loginSchema>['body'];
export type RefreshInput        = z.infer<typeof refreshSchema>['body'];
export type LogoutInput         = z.infer<typeof logoutSchema>['body'];
export type CreateAdminInput    = z.infer<typeof createAdminSchema>['body'];
export type CreateCustomerInput = z.infer<typeof createCustomerSchema>['body'];
