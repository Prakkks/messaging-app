import { Types } from 'mongoose';
import { Notification } from '../../models/Notification.model.js';
import { ApiError } from '../../utils/ApiError.js';

export interface ListNotificationsOptions {
  page?: number;
  limit?: number;
  unreadOnly?: boolean;
}

export async function listUserNotifications(
  userId: string,
  options: ListNotificationsOptions = {},
) {
  const userObjectId = new Types.ObjectId(userId);
  const page = Math.max(1, options.page ?? 1);
  const limit = Math.min(50, Math.max(1, options.limit ?? 10));
  const skip = (page - 1) * limit;

  const filter: Record<string, unknown> = { userId: userObjectId };
  if (options.unreadOnly) {
    filter.isRead = false;
  }

  const [notifications, unreadCount, totalCount] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit),
    Notification.countDocuments({ userId: userObjectId, isRead: false }),
    Notification.countDocuments(filter),
  ]);

  const mapped = notifications.map((n) => {
    const doc: any = n.toJSON ? n.toJSON() : n;
    const data = (doc.data as any) || {};
    return {
      id: doc.id || doc._id?.toString(),
      _id: doc._id?.toString(),
      userId: doc.userId?.toString(),
      broadcastId: data.broadcastId,
      title: doc.title,
      content: doc.body || doc.content || '',
      type: doc.type,
      actionType: data.actionType || 'NONE',
      promoCode: data.promoCode,
      targetTier: data.targetTier,
      read: doc.isRead ?? doc.read ?? false,
      readAt: doc.readAt,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt || doc.createdAt,
    };
  });

  const hasMore = skip + mapped.length < totalCount;

  return {
    notifications: mapped,
    unreadCount,
    totalCount,
    page,
    limit,
    hasMore,
  };
}

export async function markNotificationAsRead(userId: string, notificationId: string) {
  const userObjectId = new Types.ObjectId(userId);
  const notif = await Notification.findOneAndReplace(
    { _id: new Types.ObjectId(notificationId), userId: userObjectId },
    { isRead: true, readAt: new Date() },
    // { new: true },
  );

  if (!notif) {
    throw ApiError.notFound('Notification not found');
  }

  return notif;
}

export async function markAllNotificationsAsRead(userId: string) {
  const userObjectId = new Types.ObjectId(userId);
  await Notification.updateMany(
    { userId: userObjectId, isRead: false },
    { isRead: true, readAt: new Date() },
  );

  return { success: true };
}

export async function deleteNotification(userId: string, notificationId: string) {
  const userObjectId = new Types.ObjectId(userId);
  const deleted = await Notification.findOneAndDelete({
    _id: new Types.ObjectId(notificationId),
    userId: userObjectId,
  });

  if (!deleted) {
    throw ApiError.notFound('Notification not found');
  }

  return { success: true, id: notificationId };
}
