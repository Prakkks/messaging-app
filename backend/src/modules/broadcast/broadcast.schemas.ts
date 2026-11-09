import { z } from 'zod';

export const createBroadcastGroupSchema = z.object({
  body: z.object({
    name: z.string().trim().min(1, 'Group name is required').max(100),
    description: z.string().trim().max(300).optional(),
    memberIds: z.array(z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid member ID')).optional(),
    isAllCustomers: z.boolean().optional(),
  }),
});

export const updateBroadcastGroupSchema = z.object({
  params: z.object({
    id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid group ID'),
  }),
  body: z.object({
    name: z.string().trim().min(1).max(100).optional(),
    description: z.string().trim().max(300).optional(),
    memberIds: z.array(z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid member ID')).optional(),
    isAllCustomers: z.boolean().optional(),
  }),
});

export const deleteBroadcastGroupSchema = z.object({
  params: z.object({
    id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid group ID'),
  }),
});

export const sendBroadcastMessageSchema = z.object({
  body: z.object({
    title: z.string().trim().min(1, 'Title is required').max(200),
    content: z.string().trim().min(1, 'Content is required').max(4000),
    groupId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid group ID').optional(),
    recipientIds: z.array(z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid recipient ID')).optional(),
    isAllCustomers: z.boolean().optional(),
    targetTier: z
      .enum(['GT_50', 'GT_40', 'GT_10', 'LT_10', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'DIAMOND'])
      .optional(),
    channel: z.enum(['NOTIFICATION', 'MESSAGE', 'BOTH']).optional(),
    scheduledAt: z.string().datetime().or(z.date()).optional(),
    actionType: z.enum(['CHAT_SUPPORT', 'PROMO_CODE', 'INFO_NOTICE', 'CLAIM_OFFER']).optional(),
    promoCode: z.string().trim().max(50).optional(),
  }),
});

