import { apiClient } from './client';
import { BroadcastEndpoint } from './endpoints';
import type { ApiSuccessResponse } from '../types/index';

export interface BroadcastGroupMember {
  id: string;
  _id?: string;
  displayName: string;
  username: string;
  avatarKey?: string;
  role: string;
  customerId?: string;
}

export interface BroadcastGroupItem {
  id: string;
  _id?: string;
  name: string;
  description?: string;
  createdBy: any;
  memberIds: BroadcastGroupMember[];
  isAllCustomers: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BroadcastHistoryItem {
  id: string;
  _id?: string;
  title: string;
  content: string;
  recipientCount: number;
  channel?: 'NOTIFICATION' | 'MESSAGE' | 'BOTH';
  targetTier?: string;
  targetGroupId?: string;
  targetFilters?: {
    customerIds?: string[];
  };
  status: 'DRAFT' | 'SCHEDULED' | 'SENDING' | 'SENT' | 'CANCELLED' | 'FAILED';
  actionType?: string;
  promoCode?: string;
  scheduledAt?: string;
  sentAt?: string;
  createdAt: string;
  createdBy?: {
    id: string;
    displayName: string;
    username: string;
  };
}

export interface BroadcastHistoryPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
}

export interface PaginatedBroadcastHistoryResponse {
  items: BroadcastHistoryItem[];
  pagination: BroadcastHistoryPagination;
}

export interface CreateBroadcastGroupPayload {
  name: string;
  description?: string;
  memberIds?: string[];
  isAllCustomers?: boolean;
}

export interface SendBroadcastPayload {
  title: string;
  content: string;
  groupId?: string;
  recipientIds?: string[];
  isAllCustomers?: boolean;
  targetTier?: 'GT_50' | 'GT_40' | 'GT_10' | 'LT_10' | 'BRONZE' | 'SILVER' | 'GOLD' | 'PLATINUM' | 'DIAMOND';
  channel?: 'NOTIFICATION' | 'MESSAGE' | 'BOTH';
  scheduledAt?: string;
  actionType?: 'NONE' | 'CLAIM_OFFER' | 'PROMO_CODE' | 'ANNOUNCEMENT';
  promoCode?: string;
}

export async function fetchBroadcastGroupsApi(): Promise<BroadcastGroupItem[]> {
  const { data } = await apiClient.get<ApiSuccessResponse<BroadcastGroupItem[]>>(
    BroadcastEndpoint.GROUPS,
  );
  return data.data;
}

export async function createBroadcastGroupApi(
  payload: CreateBroadcastGroupPayload,
): Promise<BroadcastGroupItem> {
  const { data } = await apiClient.post<ApiSuccessResponse<BroadcastGroupItem>>(
    BroadcastEndpoint.GROUPS,
    payload,
  );
  return data.data;
}

export async function updateBroadcastGroupApi(
  groupId: string,
  payload: Partial<CreateBroadcastGroupPayload>,
): Promise<BroadcastGroupItem> {
  const { data } = await apiClient.patch<ApiSuccessResponse<BroadcastGroupItem>>(
    BroadcastEndpoint.GROUP_DETAIL(groupId),
    payload,
  );
  return data.data;
}

export async function deleteBroadcastGroupApi(groupId: string): Promise<void> {
  await apiClient.delete(BroadcastEndpoint.GROUP_DETAIL(groupId));
}

export async function fetchBroadcastHistoryApi(params?: {
  page?: number;
  limit?: number;
  channel?: string;
  status?: string;
}): Promise<PaginatedBroadcastHistoryResponse> {
  const { data } = await apiClient.get<
    ApiSuccessResponse<PaginatedBroadcastHistoryResponse | BroadcastHistoryItem[]>
  >(BroadcastEndpoint.HISTORY, { params });

  const payload = data.data;
  if (Array.isArray(payload)) {
    return {
      items: payload,
      pagination: {
        page: 1,
        limit: payload.length || 15,
        total: payload.length,
        totalPages: 1,
        hasMore: false,
      },
    };
  }

  return {
    items: Array.isArray(payload?.items) ? payload.items : [],
    pagination: payload?.pagination || {
      page: params?.page || 1,
      limit: params?.limit || 15,
      total: Array.isArray(payload?.items) ? payload.items.length : 0,
      totalPages: 1,
      hasMore: false,
    },
  };
}

export async function deleteBroadcastHistoryApi(id: string): Promise<void> {
  await apiClient.delete(`${BroadcastEndpoint.HISTORY}/${id}`);
}

export async function sendBroadcastMessageApi(
  payload: SendBroadcastPayload,
): Promise<{ broadcast: any; deliveredCount: number; totalTargeted: number }> {
  const { data } = await apiClient.post<
    ApiSuccessResponse<{ broadcast: any; deliveredCount: number; totalTargeted: number }>
  >(BroadcastEndpoint.SEND, payload);
  return data.data;
}

