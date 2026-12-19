/**
 * client.ts — Centralized Axios HTTP Client with Seamless RTR (Refresh Token Rotation).
 */

import axios, { type AxiosInstance, type AxiosRequestConfig } from 'axios';
import { API_CONFIG } from '../config/env';
import * as TokenService from '../services/token.service';
import { socketService } from '../services/socket.service';
import { networkService } from '../services/network.service';
import { isNetworkError } from '../utils/network';
import { AuthEndpoint, AUTH_PATH_PREFIX } from './endpoints';
import type { TokenPair, ApiSuccessResponse } from '../types/index';

// ── Main API Client Instance ────────────────────────────────────────────────
export const apiClient: AxiosInstance = axios.create({
  baseURL: API_CONFIG.baseUrl,
  timeout: API_CONFIG.timeoutMs,
  headers: {
    'Content-Type': 'application/json',
  },
});

// ── Public Unauthenticated API Client (Zero auth interceptors / Zero session termination) ──
export const publicApiClient: AxiosInstance = axios.create({
  baseURL: API_CONFIG.baseUrl,
  timeout: 8_000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// ── Standalone Refresh Client (Isolated to prevent recursive interceptor loops) ──
const refreshClient: AxiosInstance = axios.create({
  baseURL: API_CONFIG.baseUrl,
  timeout: 10_000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// ── Request Interceptor: Attach Current Access Token ─────────────────────────
apiClient.interceptors.request.use(async (config) => {
  try {
    const token = await TokenService.getAccessToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  } catch {
    // Never let storage read errors block outgoing requests
  }
  return config;
});

// ── Response Interceptor: Silent Token Refresh & Auto-Replay ─────────────────
let isRefreshing = false;
let failedQueue: Array<{
  resolve: (token: string) => void;
  reject: (err: unknown) => void;
}> = [];

function processQueue(err: unknown, token: string | null = null) {
  failedQueue.forEach((prom) => {
    if (err) {
      prom.reject(err);
    } else {
      prom.resolve(token!);
    }
  });
  failedQueue = [];
}

/**
 * Terminates session when refresh token is expired, revoked, or invalid.
 * Clears local tokens, cached data, socket connections, and navigates to login.
 */
export async function terminateSession(): Promise<void> {
  try {
    socketService.disconnect();
  } catch {}

  try {
    const { useAuthStore } = require('../store/auth.store') as typeof import('../store/auth.store');
    await useAuthStore.getState().logout();
  } catch {
    await TokenService.clearTokens().catch(() => {});
  }

  try {
    const { router } = require('expo-router') as typeof import('expo-router');
    const { AppRoutes } = require('../constants/routes') as typeof import('../constants/routes');
    router.replace(AppRoutes.AUTH.LOGIN as any);
  } catch {
    // Router might not be ready if called during app bootstrap
  }
}

/**
 * Re-requests access token using refresh token via isolated refresh client.
 */
export async function refreshSessionTokens(): Promise<string> {
  const refreshToken = await TokenService.getRefreshToken();
  if (!refreshToken) {
    throw new Error('No refresh token available');
  }

  const { data } = await refreshClient.post<ApiSuccessResponse<TokenPair>>(
    AuthEndpoint.REFRESH,
    { refreshToken },
  );

  const { accessToken, refreshToken: newRefresh } = data.data;

  await TokenService.saveTokens({ accessToken, refreshToken: newRefresh });
  socketService.updateToken(accessToken);

  return accessToken;
}

apiClient.interceptors.response.use(
  (response) => {
    networkService.markConnected();
    return response;
  },
  async (error) => {
    if (isNetworkError(error)) {
      networkService.markDisconnected();
    }
    const originalRequest = error.config as AxiosRequestConfig & { _retry?: boolean };

    const is401 = error.response?.status === 401;
    const isAuthRoute = originalRequest?.url?.includes(AUTH_PATH_PREFIX);
    const alreadyRetried = originalRequest?._retry;

    if (!is401 || isAuthRoute || alreadyRetried) {
      return Promise.reject(error);
    }

    if (isRefreshing) {
      return new Promise<string>((resolve, reject) => {
        failedQueue.push({ resolve, reject });
      }).then((token) => {
        if (!originalRequest.headers) originalRequest.headers = {};
        originalRequest.headers.Authorization = `Bearer ${token}`;
        return apiClient(originalRequest);
      });
    }

    isRefreshing = true;
    originalRequest._retry = true;

    try {
      const accessToken = await refreshSessionTokens();

      if (!originalRequest.headers) originalRequest.headers = {};
      originalRequest.headers.Authorization = `Bearer ${accessToken}`;

      processQueue(null, accessToken);
      return apiClient(originalRequest);
    } catch (refreshError: any) {
      processQueue(refreshError, null);
      const status = refreshError?.response?.status;
      const isAuthRevoked = status === 401 || status === 403;
      if (isAuthRevoked) {
        await TokenService.clearTokens();
        await terminateSession();
      }
      return Promise.reject(refreshError);
    } finally {
      isRefreshing = false;
    }
  },
);
