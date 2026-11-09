/**
 * conversation.schemas.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Zod validation schemas for conversation & messaging endpoints.
 * Single source of truth for query params, message inputs, and route parameters.
 */

import { z } from 'zod';
import { ConversationStatus, MessageType } from '../../models/types/enums.js';

// ── List Conversations Query (Admin inbox) ───────────────────────────────────
export const listConversationsQuerySchema = z.object({
  query: z.object({
    page:   z.coerce.number().int().min(1).default(1),
    limit:  z.coerce.number().int().min(1).max(50).default(20),
    status: z.nativeEnum(ConversationStatus).optional(),
    search: z.string().trim().optional(),
  }),
});

// ── List Messages Query (Reverse Pagination) ─────────────────────────────────
export const listMessagesQuerySchema = z.object({
  query: z.object({
    page:            z.coerce.number().int().min(1).default(1),
    limit:           z.coerce.number().int().min(1).max(50).default(20),
    before:          z.string().trim().optional(), // ISO date string cursor for older messages
    beforeCreatedAt: z.string().trim().optional(), // Alias used by mobile client
  }),
});

export const MAX_MESSAGE_LENGTH = 2000;
export const MAX_WORDS_PER_MESSAGE = 150;

// ── Send Message Input ───────────────────────────────────────────────────────
export const sendMessageSchema = z.object({
  body: z.object({
    content: z
      .string()
      .max(MAX_MESSAGE_LENGTH, `Message cannot exceed ${MAX_MESSAGE_LENGTH} characters`)
      .refine(
        (val) => {
          if (!val) return true;
          const words = val.trim().split(/\s+/).filter(Boolean).length;
          return words <= MAX_WORDS_PER_MESSAGE;
        },
        { message: `Message cannot exceed ${MAX_WORDS_PER_MESSAGE} words` },
      )
      .optional(),
    idempotencyKey:   z.string().min(1, 'idempotencyKey is required').max(100),
    type:             z.nativeEnum(MessageType).default(MessageType.TEXT),
    mediaAssetIds:    z.array(z.string()).max(5, 'Maximum 5 media attachments allowed').optional(),
    replyToMessageId: z.string().optional(),
  }).refine((data) => {
    if (data.type === MessageType.TEXT) {
      return typeof data.content === 'string' && data.content.trim().length > 0;
    }
    return (data.mediaAssetIds && data.mediaAssetIds.length > 0) || (typeof data.content === 'string' && data.content.trim().length > 0);
  }, {
    message: 'Message content cannot be empty for text messages or valid media attachments required',
    path: ['content'],
  }),
});

// ── Update Conversation Status ───────────────────────────────────────────────
export const updateConversationStatusSchema = z.object({
  body: z.object({
    status: z.nativeEnum(ConversationStatus),
  }),
});

// ── Assign Admin ─────────────────────────────────────────────────────────────
export const assignAdminSchema = z.object({
  body: z.object({
    adminId: z.string().min(1, 'adminId is required'),
  }),
});

// ── Inferred Types ───────────────────────────────────────────────────────────
export type ListConversationsQuery    = z.infer<typeof listConversationsQuerySchema>['query'];
export type ListMessagesQuery         = z.infer<typeof listMessagesQuerySchema>['query'];
export type SendMessageInput          = z.infer<typeof sendMessageSchema>['body'];
export type UpdateConversationStatusInput = z.infer<typeof updateConversationStatusSchema>['body'];
export type AssignAdminInput          = z.infer<typeof assignAdminSchema>['body'];

