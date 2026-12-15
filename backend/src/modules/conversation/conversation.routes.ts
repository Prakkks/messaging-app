/**
 * conversation.routes.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Route declarations for conversations and messaging.
 * Enforces requireAuth on all endpoints and specific RBAC guards on management actions.
 */

import { Router, type Router as ExpressRouter } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.js';
import { Role } from '../../models/types/enums.js';
import {
  listConversationsQuerySchema,
  listMessagesQuerySchema,
  sendMessageSchema,
  updateConversationStatusSchema,
  assignAdminSchema,
} from './conversation.schemas.js';
import {
  getActiveConversationHandler,
  getConversationWithUserHandler,
  getConversationByIdHandler,
  listConversationsHandler,
  listMessagesHandler,
  sendMessageHandler,
  markConversationReadHandler,
  assignAdminHandler,
  updateConversationStatusHandler,
  getConversationStatsHandler,
  pinMessageHandler,
  unpinMessageHandler,
  deleteMessageHandler,
} from './conversation.controller.js';

export const conversationRouter: ExpressRouter = Router();

// All endpoints require authentication
conversationRouter.use(requireAuth);

// GET /api/v1/conversations/stats — Operational metrics for Admin Inbox
conversationRouter.get(
  '/stats',
  requireRole(Role.ADMIN, Role.SUPER_ADMIN),
  getConversationStatsHandler,
);

// GET /api/v1/conversations/active — Active support conversation (Customer)
conversationRouter.get('/active', getActiveConversationHandler);

// GET /api/v1/conversations/user/:userId and /with-user/:userId — Open or get conversation with target user
conversationRouter.get(['/user/:userId', '/with-user/:userId'], getConversationWithUserHandler);

// GET /api/v1/conversations — List conversations (Admin inbox / Customer single thread)
conversationRouter.get('/', validate(listConversationsQuerySchema), listConversationsHandler);

// GET /api/v1/conversations/:id — Get conversation details
conversationRouter.get('/:id', getConversationByIdHandler);

// GET /api/v1/conversations/:id/messages — Reverse paginated messages (limit=20)
conversationRouter.get('/:id/messages', validate(listMessagesQuerySchema), listMessagesHandler);

// POST /api/v1/conversations/:id/messages — Send message (Idempotent, Real-time, Push)
conversationRouter.post('/:id/messages', validate(sendMessageSchema), sendMessageHandler);

// POST /api/v1/conversations/:id/read — Mark conversation as read
conversationRouter.post('/:id/read', markConversationReadHandler);

// POST /api/v1/conversations/:id/assign — Assign admin to thread (Admin/Super Admin only)
conversationRouter.post(
  '/:id/assign',
  requireRole(Role.ADMIN, Role.SUPER_ADMIN),
  validate(assignAdminSchema),
  assignAdminHandler,
);

// PATCH /api/v1/conversations/:id/status — Update status (Admin/Super Admin only)
conversationRouter.patch(
  '/:id/status',
  requireRole(Role.ADMIN, Role.SUPER_ADMIN),
  validate(updateConversationStatusSchema),
  updateConversationStatusHandler,
);

// POST /api/v1/conversations/:id/pins/:messageId — Pin a message
conversationRouter.post('/:id/pins/:messageId', pinMessageHandler);

// DELETE /api/v1/conversations/:id/pins/:messageId or /:id/pins — Unpin a message
conversationRouter.delete(['/:id/pins/:messageId', '/:id/pins'], unpinMessageHandler);

// DELETE /api/v1/conversations/:id/messages/:messageId — Delete individual message (Soft delete)
conversationRouter.delete('/:id/messages/:messageId', deleteMessageHandler);


