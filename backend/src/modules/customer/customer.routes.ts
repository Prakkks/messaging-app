import { Router, type Router as ExpressRouter } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.js';
import { Role } from '../../models/types/enums.js';
import {
  createCustomerSchema,
  updateCustomerSchema,
  updateCustomerStatusSchema,
  resetCustomerPasswordSchema,
  adjustCustomerPointsSchema,
  bulkAdjustCustomerPointsSchema,
  listCustomersQuerySchema,
} from './customer.schemas.js';
import {
  createCustomerHandler,
  listCustomersHandler,
  getCustomerHandler,
  updateCustomerHandler,
  updateCustomerStatusHandler,
  resetCustomerPasswordHandler,
  deleteCustomerHandler,
  adjustCustomerPointsHandler,
  bulkAdjustCustomerPointsHandler,
} from './customer.controller.js';

export const customerRouter: ExpressRouter = Router();

// All customer management endpoints require authentication
customerRouter.use(requireAuth);

// POST /api/v1/customers — Create customer (ADMIN or SUPER_ADMIN)
customerRouter.post(
  '/',
  requireRole(Role.ADMIN, Role.SUPER_ADMIN),
  validate(createCustomerSchema),
  createCustomerHandler,
);

// GET /api/v1/customers — List customers (ADMIN or SUPER_ADMIN)
customerRouter.get(
  '/',
  requireRole(Role.ADMIN, Role.SUPER_ADMIN),
  validate(listCustomersQuerySchema),
  listCustomersHandler,
);

// GET /api/v1/customers/:id — Get customer details (ADMIN or SUPER_ADMIN)
customerRouter.get(
  '/:id',
  requireRole(Role.ADMIN, Role.SUPER_ADMIN),
  getCustomerHandler,
);

// PATCH /api/v1/customers/:id — Update customer admin info (ADMIN or SUPER_ADMIN)
customerRouter.patch(
  '/:id',
  requireRole(Role.ADMIN, Role.SUPER_ADMIN),
  validate(updateCustomerSchema),
  updateCustomerHandler,
);

// PATCH /api/v1/customers/:id/status — Activate/deactivate customer (ADMIN or SUPER_ADMIN)
customerRouter.patch(
  '/:id/status',
  requireRole(Role.ADMIN, Role.SUPER_ADMIN),
  validate(updateCustomerStatusSchema),
  updateCustomerStatusHandler,
);

// POST /api/v1/customers/:id/reset-password — Reset customer password (SUPER_ADMIN ONLY)
customerRouter.post(
  '/:id/reset-password',
  requireRole(Role.SUPER_ADMIN),
  validate(resetCustomerPasswordSchema),
  resetCustomerPasswordHandler,
);

// POST /api/v1/customers/points/bulk — Bulk add or subtract points across customers (ADMIN or SUPER_ADMIN)
customerRouter.post(
  '/points/bulk',
  requireRole(Role.ADMIN, Role.SUPER_ADMIN),
  validate(bulkAdjustCustomerPointsSchema),
  bulkAdjustCustomerPointsHandler,
);

// POST /api/v1/customers/:id/points — Add or subtract customer transaction points (ADMIN or SUPER_ADMIN)
customerRouter.post(
  '/:id/points',
  requireRole(Role.ADMIN, Role.SUPER_ADMIN),
  validate(adjustCustomerPointsSchema),
  adjustCustomerPointsHandler,
);

// DELETE /api/v1/customers/:id — Delete customer permanently (SUPER_ADMIN ONLY)
customerRouter.delete(
  '/:id',
  requireRole(Role.SUPER_ADMIN),
  deleteCustomerHandler,
);


