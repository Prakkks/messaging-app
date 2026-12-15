/**
 * user.api.ts — Self-Service Profile & Password API Calls (Single Source of Truth).
 */

import { apiClient } from './client';
import { UserEndpoint } from './endpoints';
import type { UserProfile, ApiSuccessResponse, CustomerItem, AdminItem } from '../types/index';

export interface UpdateProfilePayload {
  name?:        string;
  displayName?: string;
  email?:       string;
  avatarKey?:   string | null;
}

let ownProfileInFlight: Promise<UserProfile> | null = null;
let lastOwnProfileResult: { data: UserProfile; timestamp: number } | null = null;
const OWN_PROFILE_DEDUPE_MS = 1500;

export async function fetchOwnProfileApi(): Promise<UserProfile> {
  if (ownProfileInFlight) {
    return ownProfileInFlight;
  }
  if (lastOwnProfileResult && Date.now() - lastOwnProfileResult.timestamp < OWN_PROFILE_DEDUPE_MS) {
    return lastOwnProfileResult.data;
  }

  ownProfileInFlight = apiClient
    .get<ApiSuccessResponse<UserProfile>>(UserEndpoint.ME)
    .then(({ data }) => {
      lastOwnProfileResult = { data: data.data, timestamp: Date.now() };
      return data.data;
    })
    .finally(() => {
      ownProfileInFlight = null;
    });

  return ownProfileInFlight;
}

export async function updateOwnProfileApi(
  payload: UpdateProfilePayload,
): Promise<UserProfile> {
  const { data } = await apiClient.patch<ApiSuccessResponse<UserProfile>>(
    UserEndpoint.UPDATE_ME,
    payload,
  );
  return data.data;
}

export async function uploadOwnAvatarApi(avatar: string): Promise<UserProfile> {
  const { data } = await apiClient.post<ApiSuccessResponse<UserProfile>>(
    UserEndpoint.AVATAR,
    { avatar },
  );
  return data.data;
}

export async function deleteOwnAvatarApi(): Promise<UserProfile> {
  const { data } = await apiClient.delete<ApiSuccessResponse<UserProfile>>(
    UserEndpoint.AVATAR,
  );
  return data.data;
}

export async function changeOwnPasswordApi(
  oldPassword: string,
  newPassword: string,
): Promise<void> {
  await apiClient.post(UserEndpoint.CHANGE_PASSWORD, {
    oldPassword,
    newPassword,
  });
}

export async function fetchActiveUsersApi(): Promise<import('../services/socket.service').ActiveUserSummary[]> {
  const { data } = await apiClient.get<ApiSuccessResponse<import('../services/socket.service').ActiveUserSummary[]>>(
    UserEndpoint.ACTIVE_NOW,
  );
  return data.data;
}

export interface FetchDirectoryUsersParams {
  page?: number;
  limit?: number;
  role?: string;
  search?: string;
  accountStatus?: string;
  minPoints?: number;
  maxPoints?: number;
}

export interface DirectoryUsersResponse {
  users: Array<CustomerItem | AdminItem>;
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  counts: {
    all: number;
    customers: number;
    admins: number;
    superadmins: number;
  };
}

export async function fetchDirectoryUsersApi(
  params?: FetchDirectoryUsersParams,
): Promise<DirectoryUsersResponse> {
  const { data } = await apiClient.get<ApiSuccessResponse<DirectoryUsersResponse>>(
    UserEndpoint.DIRECTORY,
    { params },
  );
  return data.data;
}

export interface RegisterPushTokenPayload {
  deviceId:  string;
  pushToken: string;
  platform:  'IOS' | 'ANDROID' | 'WEB';
}

export async function registerPushTokenApi(
  payload: RegisterPushTokenPayload,
): Promise<void> {
  await apiClient.post(UserEndpoint.REGISTER_PUSH_TOKEN, payload);
}




