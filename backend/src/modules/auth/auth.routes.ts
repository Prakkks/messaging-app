import { Router, type Router as ExpressRouter } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.js';
import { Role } from '../../models/types/enums.js';
import {
  loginSchema,
  refreshSchema,
  logoutSchema,
  createAdminSchema,
  createCustomerSchema,
} from './auth.schemas.js';
import {
  loginHandler,
  refreshHandler,
  logoutHandler,
  getMeHandler,
  createAdminHandler,
  createCustomerHandler,
} from './auth.controller.js';

export const authRouter: ExpressRouter = Router();

// POST /api/v1/auth/login — public
authRouter.post('/login', validate(loginSchema), loginHandler);

// POST /api/v1/auth/refresh — public
authRouter.post('/refresh', validate(refreshSchema), refreshHandler);

// POST /api/v1/auth/logout — protected
authRouter.post('/logout', requireAuth, validate(logoutSchema), logoutHandler);

// GET /api/v1/auth/me — protected (returns current user profile)
authRouter.get('/me', requireAuth, getMeHandler);

// POST /api/v1/auth/admins — SUPER_ADMIN only
authRouter.post(
  '/admins',
  requireAuth,
  requireRole(Role.SUPER_ADMIN),
  validate(createAdminSchema),
  createAdminHandler,
);

// POST /api/v1/auth/customers — ADMIN or SUPER_ADMIN
authRouter.post(
  '/customers',
  requireAuth,
  requireRole(Role.ADMIN, Role.SUPER_ADMIN),
  validate(createCustomerSchema),
  createCustomerHandler,
);
