import { Router, type Router as ExpressRouter } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.js';
import { Role } from '../../models/types/enums.js';
import {
  createAdminSchema,
  updateAdminSchema,
  updateAdminStatusSchema,
  resetAdminPasswordSchema,
  listAdminsQuerySchema,
} from './admin.schemas.js';
import {
  createAdminHandler,
  listAdminsHandler,
  getAdminHandler,
  updateAdminHandler,
  updateAdminStatusHandler,
  resetAdminPasswordHandler,
  deleteAdminHandler,
} from './admin.controller.js';

export const adminRouter: ExpressRouter = Router();

// All admin management endpoints require authentication
adminRouter.use(requireAuth);

// POST /api/v1/admins — Create Admin (SUPER_ADMIN ONLY)
adminRouter.post(
  '/',
  requireRole(Role.SUPER_ADMIN),
  validate(createAdminSchema),
  createAdminHandler,
);

// GET /api/v1/admins — List Admins / Team members (ADMIN or SUPER_ADMIN)
adminRouter.get(
  '/',
  requireRole(Role.ADMIN, Role.SUPER_ADMIN),
  validate(listAdminsQuerySchema),
  listAdminsHandler,
);

// GET /api/v1/admins/:id — Get Admin details (ADMIN or SUPER_ADMIN)
adminRouter.get(
  '/:id',
  requireRole(Role.ADMIN, Role.SUPER_ADMIN),
  getAdminHandler,
);

// PATCH /api/v1/admins/:id — Update Admin profile (SUPER_ADMIN ONLY)
adminRouter.patch(
  '/:id',
  requireRole(Role.SUPER_ADMIN),
  validate(updateAdminSchema),
  updateAdminHandler,
);

// PATCH /api/v1/admins/:id/status — Activate/deactivate Admin (SUPER_ADMIN ONLY)
adminRouter.patch(
  '/:id/status',
  requireRole(Role.SUPER_ADMIN),
  validate(updateAdminStatusSchema),
  updateAdminStatusHandler,
);

// POST /api/v1/admins/:id/reset-password — Reset Admin password (SUPER_ADMIN ONLY)
adminRouter.post(
  '/:id/reset-password',
  requireRole(Role.SUPER_ADMIN),
  validate(resetAdminPasswordSchema),
  resetAdminPasswordHandler,
);

// DELETE /api/v1/admins/:id — Delete Admin permanently (SUPER_ADMIN ONLY)
adminRouter.delete(
  '/:id',
  requireRole(Role.SUPER_ADMIN),
  deleteAdminHandler,
);


