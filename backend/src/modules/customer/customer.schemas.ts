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
    password: z.string().min(10, 'Password must be at least 10 characters'),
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
    newPassword: z.string().min(10, 'New password must be at least 10 characters'),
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

export const bulkAdjustCustomerPointsSchema = z.object({
  body: z
    .object({
      action: z.enum(['ADD', 'SUBTRACT']),
      points: z.number().int().positive('Points must be a positive integer').max(100000),
      reason: z.string().trim().max(500).optional(),
      negativePolicy: z.enum(['SKIP', 'CLAMP_TO_ZERO']).default('SKIP'),
      isAllCustomers: z.boolean().optional(),
      groupId: z.string().trim().optional(),
      targetTier: z
        .enum(['GT_50', 'GT_40', 'GT_10', 'LT_10', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'DIAMOND'])
        .optional(),
      minPoints: z.coerce.number().int().min(0).optional(),
      maxPoints: z.coerce.number().int().min(0).optional(),
      recipientIds: z.array(z.string().trim()).optional(),
    })
    .refine(
      (d) =>
        Boolean(d.isAllCustomers) ||
        Boolean(d.groupId) ||
        Boolean(d.targetTier) ||
        d.minPoints !== undefined ||
        d.maxPoints !== undefined ||
        (Array.isArray(d.recipientIds) && d.recipientIds.length > 0),
      { message: 'Please select at least one target audience.' },
    )
    .refine(
      (d) => d.minPoints === undefined || d.maxPoints === undefined || d.minPoints <= d.maxPoints,
      { message: 'Lower points limit cannot be greater than upper points limit.' },
    ),
});

// ── Inferred Types ─────────────────────────────────────────────────────────

export type CreateCustomerInput             = z.infer<typeof createCustomerSchema>['body'];
export type UpdateCustomerInput             = z.infer<typeof updateCustomerSchema>['body'];
export type UpdateCustomerStatusInput       = z.infer<typeof updateCustomerStatusSchema>['body'];
export type ResetCustomerPasswordInput      = z.infer<typeof resetCustomerPasswordSchema>['body'];
export type AdjustCustomerPointsInput       = z.infer<typeof adjustCustomerPointsSchema>['body'];
export type BulkAdjustCustomerPointsInput   = z.infer<typeof bulkAdjustCustomerPointsSchema>['body'];
export type ListCustomersQuery              = z.infer<typeof listCustomersQuerySchema>['query'];

