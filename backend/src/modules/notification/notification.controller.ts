import type { Request, Response, NextFunction } from 'express';
import * as notificationService from './notification.service.js';
import { apiResponse } from '../../utils/ApiResponse.js';
import { HttpStatus } from '../../utils/HttpStatus.js';

export async function listNotificationsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const callerId = req.user!.sub;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const unreadOnly = req.query.unreadOnly === 'true';

    const result = await notificationService.listUserNotifications(callerId, {
      page,
      limit,
      unreadOnly,
    });
    res.status(HttpStatus.OK).json(apiResponse(HttpStatus.OK, 'Notifications retrieved', result));
  } catch (err) {
    next(err);
  }
}

export async function markAsReadHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const callerId = req.user!.sub;
    const id = req.params.id as string;
    const result = await notificationService.markNotificationAsRead(callerId, id);
    res.status(HttpStatus.OK).json(apiResponse(HttpStatus.OK, 'Notification marked as read', result));
  } catch (err) {
    next(err);
  }
}

export async function markAllAsReadHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const callerId = req.user!.sub;
    const result = await notificationService.markAllNotificationsAsRead(callerId);
    res.status(HttpStatus.OK).json(apiResponse(HttpStatus.OK, 'All notifications marked as read', result));
  } catch (err) {
    next(err);
  }
}

export async function deleteNotificationHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const callerId = req.user!.sub;
    const id = req.params.id as string;
    const result = await notificationService.deleteNotification(callerId, id);
    res.status(HttpStatus.OK).json(apiResponse(HttpStatus.OK, 'Notification removed', result));
  } catch (err) {
    next(err);
  }
}

