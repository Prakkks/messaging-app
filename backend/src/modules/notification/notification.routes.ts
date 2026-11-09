import { Router } from 'express';
import type { Router as ExpressRouter } from 'express';
import { requireAuth } from '../../middleware/auth.middleware.js';
import {
  listNotificationsHandler,
  markAsReadHandler,
  markAllAsReadHandler,
  deleteNotificationHandler,
} from './notification.controller.js';

export const notificationRouter: ExpressRouter = Router();

// All notification operations require authentication
notificationRouter.use(requireAuth);

notificationRouter.get('/', listNotificationsHandler);
notificationRouter.patch('/:id/read', markAsReadHandler);
notificationRouter.post('/read-all', markAllAsReadHandler);
notificationRouter.delete('/:id', deleteNotificationHandler);

