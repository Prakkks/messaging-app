/**
 * admin.api.ts — Admin Management API Calls (Single Source of Truth).
 */

import { apiClient } from './client';
import { AdminEndpoint } from './endpoints';
import type {
  AdminItem,
  CreateAdminPayload,
  UpdateAdminPayload,
  AdminListResponse,
  AccountStatus,
  ApiSuccessResponse,
} from '../types/index';

export interface AdminQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  accountStatus?: AccountStatus;
}

export async function fetchAdminsApi(
  params?: AdminQueryParams,
): Promise<AdminListResponse> {
  const { data } = await apiClient.get<ApiSuccessResponse<AdminListResponse>>(
    AdminEndpoint.LIST,
    { params },
  );
  return data.data;
}

export async function fetchAdminByIdApi(id: string): Promise<AdminItem> {
  const { data } = await apiClient.get<ApiSuccessResponse<AdminItem>>(
    AdminEndpoint.DETAIL(id),
  );
  return data.data;
}

export async function createAdminApi(
  payload: CreateAdminPayload,
): Promise<AdminItem> {
  const { data } = await apiClient.post<ApiSuccessResponse<AdminItem>>(
    AdminEndpoint.CREATE,
    payload,
  );
  return data.data;
}

export async function updateAdminApi(
  id: string,
  payload: UpdateAdminPayload,
): Promise<AdminItem> {
  const { data } = await apiClient.patch<ApiSuccessResponse<AdminItem>>(
    AdminEndpoint.UPDATE(id),
    payload,
  );
  return data.data;
}

export async function updateAdminStatusApi(
  id: string,
  accountStatus: AccountStatus,
): Promise<AdminItem> {
  const { data } = await apiClient.patch<ApiSuccessResponse<AdminItem>>(
    AdminEndpoint.UPDATE_STATUS(id),
    { accountStatus },
  );
  return data.data;
}

export async function resetAdminPasswordApi(
  id: string,
  newPassword: string,
): Promise<void> {
  await apiClient.post(AdminEndpoint.RESET_PASSWORD(id), { newPassword });
}

export async function deleteAdminApi(id: string): Promise<void> {
  await apiClient.delete(AdminEndpoint.DELETE(id));
}


