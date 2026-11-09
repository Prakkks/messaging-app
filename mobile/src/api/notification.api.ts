import { apiClient } from './client';
import { NotificationEndpoint } from './endpoints';
import type { ApiSuccessResponse } from '../types/index';

export interface AppNotificationItem {
  id: string;
  _id?: string;
  userId: string;
  broadcastId?: string;
  title: string;
  content: string;
  type: 'BROADCAST' | 'OFFER' | 'SYSTEM' | 'ALERT';
  actionType: 'NONE' | 'CLAIM_OFFER' | 'PROMO_CODE' | 'ANNOUNCEMENT';
  promoCode?: string;
  targetTier?: 'BRONZE' | 'SILVER' | 'GOLD' | 'PLATINUM' | 'DIAMOND';
  read: boolean;
  readAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FetchNotificationsParams {
  page?: number;
  limit?: number;
  unreadOnly?: boolean;
}

export interface FetchNotificationsResponse {
  notifications: AppNotificationItem[];
  unreadCount: number;
  totalCount?: number;
  page?: number;
  limit?: number;
  hasMore?: boolean;
}

export async function fetchNotificationsApi(
  params: FetchNotificationsParams = {},
): Promise<FetchNotificationsResponse> {
  const { page = 1, limit = 10, unreadOnly } = params;
  const { data } = await apiClient.get<ApiSuccessResponse<FetchNotificationsResponse>>(
    NotificationEndpoint.LIST,
    {
      params: {
        page,
        limit,
        ...(unreadOnly ? { unreadOnly: 'true' } : {}),
      },
    },
  );
  return data.data;
}

export async function markNotificationReadApi(id: string): Promise<AppNotificationItem> {
  const { data } = await apiClient.patch<ApiSuccessResponse<AppNotificationItem>>(
    NotificationEndpoint.MARK_READ(id),
  );
  return data.data;
}

export async function markAllNotificationsReadApi(): Promise<{ modifiedCount: number }> {
  const { data } = await apiClient.post<ApiSuccessResponse<{ modifiedCount: number }>>(
    NotificationEndpoint.READ_ALL,
  );
  return data.data;
}

export async function deleteNotificationApi(id: string): Promise<void> {
  await apiClient.delete(NotificationEndpoint.DELETE(id));
}

