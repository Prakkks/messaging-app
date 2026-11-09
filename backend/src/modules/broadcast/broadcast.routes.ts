import { Router } from 'express';
import type { Router as ExpressRouter } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.js';
import { Role } from '../../models/types/enums.js';
import {
  createBroadcastGroupSchema,
  updateBroadcastGroupSchema,
  deleteBroadcastGroupSchema,
  sendBroadcastMessageSchema,
} from './broadcast.schemas.js';
import {
  listBroadcastGroupsHandler,
  createBroadcastGroupHandler,
  updateBroadcastGroupHandler,
  deleteBroadcastGroupHandler,
  listBroadcastHistoryHandler,
  deleteBroadcastHistoryHandler,
  sendBroadcastMessageHandler,
} from './broadcast.controller.js';

export const broadcastRouter: ExpressRouter = Router();

// All broadcast operations are guarded: ADMIN & SUPER_ADMIN only
broadcastRouter.use(requireAuth, requireRole(Role.ADMIN, Role.SUPER_ADMIN));

// Groups CRUD
broadcastRouter.get('/groups', listBroadcastGroupsHandler);
broadcastRouter.post('/groups', validate(createBroadcastGroupSchema), createBroadcastGroupHandler);
broadcastRouter.patch('/groups/:id', validate(updateBroadcastGroupSchema), updateBroadcastGroupHandler);
broadcastRouter.delete('/groups/:id', validate(deleteBroadcastGroupSchema), deleteBroadcastGroupHandler);

// Send Broadcast & History
broadcastRouter.get('/history', listBroadcastHistoryHandler);
broadcastRouter.get('/', listBroadcastHistoryHandler);
broadcastRouter.delete('/history/:id', deleteBroadcastHistoryHandler);
broadcastRouter.delete('/:id', deleteBroadcastHistoryHandler);
broadcastRouter.post('/send', validate(sendBroadcastMessageSchema), sendBroadcastMessageHandler);

