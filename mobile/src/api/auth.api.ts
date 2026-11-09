/**
 * auth.api.ts — typed API calls for auth endpoints.
 * No raw strings here — all routes come from AuthEndpoint constants.
 */

import { apiClient } from './client';
import { AuthEndpoint } from './endpoints';
import type {
  LoginResponse,
  TokenPair,
  UserProfile,
  ApiSuccessResponse,
  DevicePlatform,
} from '../types/index';

// ── Request types ──────────────────────────────────────────────────────────

export interface LoginRequest {
  username:   string;
  password:   string;
  deviceId:   string;
  platform:   DevicePlatform;
  pushToken?: string;
}

export interface LogoutRequest {
  deviceId?: string;
}

// ── API calls ──────────────────────────────────────────────────────────────

export async function loginApi(payload: LoginRequest): Promise<LoginResponse> {
  const { data } = await apiClient.post<ApiSuccessResponse<LoginResponse>>(
    AuthEndpoint.LOGIN,
    payload,
  );
  return data.data;
}

export async function refreshApi(refreshToken: string): Promise<TokenPair> {
  const { data } = await apiClient.post<ApiSuccessResponse<TokenPair>>(
    AuthEndpoint.REFRESH,
    { refreshToken },
  );
  return data.data;
}

export async function logoutApi(payload?: LogoutRequest): Promise<void> {
  await apiClient.post(AuthEndpoint.LOGOUT, payload ?? {});
}

export async function getMeApi(): Promise<UserProfile> {
  const { data } = await apiClient.get<ApiSuccessResponse<UserProfile>>(
    AuthEndpoint.ME,
  );
  return data.data;
}
