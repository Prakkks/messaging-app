import { Router } from 'express';
import type { Router as ExpressRouter } from 'express';
import { getHealth } from './health.controller.js';

export const healthRouter: ExpressRouter = Router();

// GET /api/v1/health
healthRouter.get('/', getHealth);
