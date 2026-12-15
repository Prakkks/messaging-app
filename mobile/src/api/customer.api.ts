/**
 * customer.api.ts — Customer Management API Calls (Single Source of Truth).
 */

import { apiClient } from './client';
import { CustomerEndpoint } from './endpoints';
import type {
  CustomerItem,
  CreateCustomerPayload,
  UpdateCustomerPayload,
  AdjustCustomerPointsPayload,
  CustomerListResponse,
  AccountStatus,
  ApiSuccessResponse,
} from '../types/index';

export interface CustomerQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  accountStatus?: AccountStatus;
  businessStatus?: string;
}

export async function fetchCustomersApi(
  params?: CustomerQueryParams,
): Promise<CustomerListResponse> {
  const { data } = await apiClient.get<ApiSuccessResponse<CustomerListResponse>>(
    CustomerEndpoint.LIST,
    { params },
  );
  return data.data;
}

export async function fetchCustomerByIdApi(id: string): Promise<CustomerItem> {
  const { data } = await apiClient.get<ApiSuccessResponse<CustomerItem>>(
    CustomerEndpoint.DETAIL(id),
  );
  return data.data;
}

export async function createCustomerApi(
  payload: CreateCustomerPayload,
): Promise<CustomerItem> {
  const { data } = await apiClient.post<ApiSuccessResponse<CustomerItem>>(
    CustomerEndpoint.CREATE,
    payload,
  );
  return data.data;
}

export async function updateCustomerApi(
  id: string,
  payload: UpdateCustomerPayload,
): Promise<CustomerItem> {
  const { data } = await apiClient.patch<ApiSuccessResponse<CustomerItem>>(
    CustomerEndpoint.UPDATE(id),
    payload,
  );
  return data.data;
}

export async function updateCustomerStatusApi(
  id: string,
  accountStatus: AccountStatus,
): Promise<CustomerItem> {
  const { data } = await apiClient.patch<ApiSuccessResponse<CustomerItem>>(
    CustomerEndpoint.UPDATE_STATUS(id),
    { accountStatus },
  );
  return data.data;
}

export async function resetCustomerPasswordApi(
  id: string,
  newPassword: string,
): Promise<void> {
  await apiClient.post(CustomerEndpoint.RESET_PASSWORD(id), { newPassword });
}

export async function deleteCustomerApi(id: string): Promise<void> {
  await apiClient.delete(CustomerEndpoint.DELETE(id));
}

export async function adjustCustomerPointsApi(
  id: string,
  payload: AdjustCustomerPointsPayload,
): Promise<{ customerPoints: number; adjustment: any; pointsHistory?: any[] }> {
  const { data } = await apiClient.post<
    ApiSuccessResponse<{ customerPoints: number; adjustment: any; pointsHistory?: any[] }>
  >(CustomerEndpoint.ADJUST_POINTS(id), payload);
  return data.data;
}

export interface BulkAdjustPointsPayload {
  action: 'ADD' | 'SUBTRACT';
  points: number;
  reason?: string;
  negativePolicy?: 'SKIP' | 'CLAMP_TO_ZERO';
  isAllCustomers?: boolean;
  groupId?: string;
  targetTier?: string;
  minPoints?: number;
  maxPoints?: number;
  recipientIds?: string[];
}

export interface BulkPointsSkippedItem {
  id: string;
  displayName: string;
  username: string;
  currentPoints: number;
}

export interface BulkAdjustPointsResult {
  action: 'ADD' | 'SUBTRACT';
  points: number;
  negativePolicy: 'SKIP' | 'CLAMP_TO_ZERO';
  totalTargeted: number;
  updatedCount: number;
  clampedCount: number;
  skippedCount: number;
  alreadyZeroCount: number;
  skippedCustomers: BulkPointsSkippedItem[];
}

export async function bulkAdjustCustomerPointsApi(
  payload: BulkAdjustPointsPayload,
): Promise<BulkAdjustPointsResult> {
  const { data } = await apiClient.post<ApiSuccessResponse<BulkAdjustPointsResult>>(
    CustomerEndpoint.BULK_POINTS,
    payload,
  );
  return data.data;
}


