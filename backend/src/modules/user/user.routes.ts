import { Router, type Router as ExpressRouter } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.js';
import { Role } from '../../models/types/enums.js';
import {
  updateOwnProfileSchema,
  updateAvatarSchema,
  changeOwnPasswordSchema,
  listUsersDirectoryQuerySchema,
  registerPushTokenSchema,
} from './user.schemas.js';
import {
  getOwnProfileHandler,
  updateOwnProfileHandler,
  updateOwnAvatarHandler,
  deleteOwnAvatarHandler,
  changeOwnPasswordHandler,
  getActiveUsersHandler,
  listUsersDirectoryHandler,
  registerPushTokenHandler,
} from './user.controller.js';

export const userRouter: ExpressRouter = Router();

// All self-service endpoints require authentication
userRouter.use(requireAuth);

// GET /api/v1/users — Unified directory listing (Admin & Super Admin only)
userRouter.get(
  '/',
  requireRole(Role.ADMIN, Role.SUPER_ADMIN),
  validate(listUsersDirectoryQuerySchema),
  listUsersDirectoryHandler,
);

// GET /api/v1/users/presence/active — Retrieve currently online active users
userRouter.get('/presence/active', getActiveUsersHandler);

// GET /api/v1/users/me — Get own profile
userRouter.get('/me', getOwnProfileHandler);

// PATCH /api/v1/users/me — Update own profile
userRouter.patch(
  '/me',
  validate(updateOwnProfileSchema),
  updateOwnProfileHandler,
);

// POST /api/v1/users/me/avatar — Upload / set own avatar
userRouter.post(
  '/me/avatar',
  validate(updateAvatarSchema),
  updateOwnAvatarHandler,
);

// DELETE /api/v1/users/me/avatar — Delete own avatar
userRouter.delete(
  '/me/avatar',
  deleteOwnAvatarHandler,
);

// POST /api/v1/users/me/change-password — Change own password
userRouter.post(
  '/me/change-password',
  validate(changeOwnPasswordSchema),
  changeOwnPasswordHandler,
);

// POST /api/v1/users/me/device/push-token — Register or update device push token
userRouter.post(
  '/me/device/push-token',
  validate(registerPushTokenSchema),
  registerPushTokenHandler,
);


