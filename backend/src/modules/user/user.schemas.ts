import { z } from 'zod';
import { DevicePlatform } from '../../models/types/enums.js';

// ── Update Own Profile ─────────────────────────────────────────────────────

export const updateOwnProfileSchema = z.object({
  body: z.object({
    name: z.string().min(2).max(80).trim().optional(),
    displayName: z.string().min(2).max(80).trim().optional(),
    email: z.string().email('Invalid email address').toLowerCase().trim().optional(),
    avatarKey: z.string().nullable().optional(),
  }),
});

// ── Update Own Avatar ───────────────────────────────────────────────────────

export const updateAvatarSchema = z.object({
  body: z.object({
    avatar: z.string().min(1, 'Avatar image is required'),
  }),
});

// ── Change Own Password ────────────────────────────────────────────────────

export const changeOwnPasswordSchema = z.object({
  body: z.object({
    oldPassword: z.string().min(1, 'Current password is required'),
    newPassword: z.string().min(10, 'New password must be at least 10 characters'),
  }),
});

// ── List Users Directory (Admin & Super Admin only) ────────────────────────

export const listUsersDirectoryQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(25),
    role: z.string().trim().optional(),
    search: z.string().trim().optional(),
    accountStatus: z.string().trim().optional(),
    minPoints: z.coerce.number().int().min(0).optional(),
    maxPoints: z.coerce.number().int().min(0).optional(),
  }),
});

// ── Register Push Token ──────────────────────────────────────────────────────
export const registerPushTokenSchema = z.object({
  body: z.object({
    deviceId:  z.string().min(1, 'deviceId is required'),
    pushToken: z.string().min(1, 'pushToken is required'),
    platform:  z.nativeEnum(DevicePlatform).default(DevicePlatform.ANDROID),
  }),
});

// ── Inferred Types ─────────────────────────────────────────────────────────

export type UpdateOwnProfileInput      = z.infer<typeof updateOwnProfileSchema>['body'];
export type UpdateAvatarInput          = z.infer<typeof updateAvatarSchema>['body'];
export type ChangeOwnPasswordInput     = z.infer<typeof changeOwnPasswordSchema>['body'];
export type ListUsersDirectoryQuery    = z.infer<typeof listUsersDirectoryQuerySchema>['query'];
export type RegisterPushTokenInput     = z.infer<typeof registerPushTokenSchema>['body'];


