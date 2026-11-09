import { z } from 'zod';
import { AccountStatus } from '../../models/types/enums.js';

// ── Create Admin (SUPER_ADMIN only) ───────────────────────────────────────

export const createAdminSchema = z.object({
  body: z.object({
    name: z.string().min(2, 'Name must be at least 2 characters').max(80).trim().optional(),
    displayName: z.string().min(2).max(80).trim().optional(),
    username: z
      .string()
      .min(3, 'Username must be at least 3 characters')
      .max(30)
      .toLowerCase()
      .trim()
      .regex(/^[a-z0-9_.-]+$/, 'Username may only contain letters, numbers, _, ., -'),
    password: z.string().min(10, 'Admin password must be at least 10 characters'),
    email: z.string().email('Invalid email address').toLowerCase().trim().optional(),
    avatarKey: z.string().optional(),
  }).refine((data) => Boolean(data.name || data.displayName), {
    message: 'Name or displayName is required',
    path: ['name'],
  }),
});

// ── Update Admin Profile (SUPER_ADMIN only) ───────────────────────────────

export const updateAdminSchema = z.object({
  body: z.object({
    name: z.string().min(2).max(80).trim().optional(),
    displayName: z.string().min(2).max(80).trim().optional(),
    email: z.string().email('Invalid email address').toLowerCase().trim().optional(),
    avatarKey: z.string().optional(),
  }),
});

// ── Update Admin Account Status (SUPER_ADMIN only) ────────────────────────

export const updateAdminStatusSchema = z.object({
  body: z.object({
    accountStatus: z.nativeEnum(AccountStatus),
  }),
});

// ── Reset Admin Password (SUPER_ADMIN only) ───────────────────────────────

export const resetAdminPasswordSchema = z.object({
  body: z.object({
    newPassword: z.string().min(10, 'New password must be at least 10 characters'),
  }),
});

// ── List Admins Query (ADMIN or SUPER_ADMIN) ──────────────────────────────

export const listAdminsQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(25),
    search: z.string().trim().optional(),
    accountStatus: z.nativeEnum(AccountStatus).optional(),
  }),
});

// ── Inferred Types ─────────────────────────────────────────────────────────

export type CreateAdminInput        = z.infer<typeof createAdminSchema>['body'];
export type UpdateAdminInput        = z.infer<typeof updateAdminSchema>['body'];
export type UpdateAdminStatusInput  = z.infer<typeof updateAdminStatusSchema>['body'];
export type ResetAdminPasswordInput = z.infer<typeof resetAdminPasswordSchema>['body'];
export type ListAdminsQuery         = z.infer<typeof listAdminsQuerySchema>['query'];

