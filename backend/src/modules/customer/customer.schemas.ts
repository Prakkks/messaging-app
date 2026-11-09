import { z } from 'zod';
import { AccountStatus, BusinessStatus } from '../../models/types/enums.js';

// ── Create Customer ────────────────────────────────────────────────────────

export const createCustomerSchema = z.object({
  body: z.object({
    name: z.string().min(2, 'Name must be at least 2 characters').max(80).trim().optional(),
    displayName: z.string().min(2).max(80).trim().optional(),
    customerId: z
      .string()
      .min(3, 'Customer ID must be at least 3 characters')
      .max(50)
      .trim()
      .regex(/^[A-Za-z0-9_-]+$/, 'Customer ID may only contain letters, numbers, _, -')
      .optional(),
    username: z
      .string()
      .min(3)
      .max(30)
      .toLowerCase()
      .trim()
      .regex(/^[a-z0-9_.-]+$/, 'Username may only contain letters, numbers, _, ., -')
      .optional(),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    email: z.string().email('Invalid email address').toLowerCase().trim().optional(),
    avatarKey: z.string().optional(),
    businessStatus: z.nativeEnum(BusinessStatus).optional(),
    adminNotes: z.string().max(2000).optional(),
  }).refine((data) => Boolean(data.name || data.displayName), {
    message: 'Name or displayName is required',
    path: ['name'],
  }),
});

// ── Update Customer Administrative Info ────────────────────────────────────

export const updateCustomerSchema = z.object({
  body: z.object({
    name: z.string().min(2).max(80).trim().optional(),
    displayName: z.string().min(2).max(80).trim().optional(),
    email: z.string().email('Invalid email address').toLowerCase().trim().optional(),
    avatarKey: z.string().optional(),
    businessStatus: z.nativeEnum(BusinessStatus).optional(),
    adminNotes: z.string().max(2000).optional(),
  }),
});

// ── Update Customer Account Status (Activate/Deactivate) ───────────────────

export const updateCustomerStatusSchema = z.object({
  body: z.object({
    accountStatus: z.nativeEnum(AccountStatus),
  }),
});

// ── Reset Customer Password (SUPER_ADMIN only) ────────────────────────────

export const resetCustomerPasswordSchema = z.object({
  body: z.object({
    newPassword: z.string().min(8, 'New password must be at least 8 characters'),
  }),
});

// ── List Customers Query ───────────────────────────────────────────────────

export const listCustomersQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(25),
    search: z.string().trim().optional(),
    accountStatus: z.nativeEnum(AccountStatus).optional(),
    businessStatus: z.nativeEnum(BusinessStatus).optional(),
  }),
});

// ── Adjust Customer Transaction Points (ADMIN / SUPER_ADMIN only) ─────────

export const adjustCustomerPointsSchema = z.object({
  body: z.object({
    action: z.enum(['ADD', 'SUBTRACT']),
    points: z.number().int().positive('Points must be a positive integer'),
    reason: z.string().trim().max(500).optional(),
  }),
});

// ── Inferred Types ─────────────────────────────────────────────────────────

export type CreateCustomerInput        = z.infer<typeof createCustomerSchema>['body'];
export type UpdateCustomerInput        = z.infer<typeof updateCustomerSchema>['body'];
export type UpdateCustomerStatusInput  = z.infer<typeof updateCustomerStatusSchema>['body'];
export type ResetCustomerPasswordInput = z.infer<typeof resetCustomerPasswordSchema>['body'];
export type AdjustCustomerPointsInput  = z.infer<typeof adjustCustomerPointsSchema>['body'];
export type ListCustomersQuery         = z.infer<typeof listCustomersQuerySchema>['query'];

