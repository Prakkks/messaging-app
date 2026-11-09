import { Router, type Router as ExpressRouter } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.middleware.js';
import { Role } from '../../models/types/enums.js';
import {
  getAppInitHandler,
  getCompanySettingsHandler,
  updateCompanySettingsHandler,
} from './app.controller.js';

export const appRouter: ExpressRouter = Router();

// GET /api/v1/app/init — Session bootstrap & role-based routing config
appRouter.get('/init', requireAuth, getAppInitHandler);

// Public unauthenticated routes for visitor login/logout page & customer dashboard
appRouter.get('/public-info', getCompanySettingsHandler);
appRouter.get('/contact-info', getCompanySettingsHandler);
appRouter.get('/company', getCompanySettingsHandler);

// PATCH /api/v1/app/company & PUT /api/v1/app/company — Super Admin & Admin updates provider profile
appRouter.patch('/company', requireAuth, requireRole(Role.SUPER_ADMIN, Role.ADMIN), updateCompanySettingsHandler);
appRouter.put('/company', requireAuth, requireRole(Role.SUPER_ADMIN, Role.ADMIN), updateCompanySettingsHandler);

