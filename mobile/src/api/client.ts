/**
 * client.ts — Centralized Axios HTTP Client with Seamless RTR (Refresh Token Rotation).
 *
 * Responsibilities:
 *  1. Request Interceptor  — Injects Authorization: Bearer <accessToken>
 *  2. Response Interceptor — On 401 Unauthorized from protected routes:
 *     - If accessToken expired: silently calls POST /auth/refresh with stored refreshToken.
 *     - Queues concurrent 401 requests while a refresh is in flight (single-flight refresh).
 *     - Replays original request(s) with the newly issued access token.
 *     - If refreshToken is ALSO expired / invalid:
 *       Terminates the session completely (clears tokens, local cache, socket connection,
 *       and push listeners) and redirects user immediately to the login screen.
 */

import axios, { type AxiosInstance, type AxiosRequestConfig } from 'axios';
import {
  API_CONFIG,
  DEV_CANDIDATE_HOSTS,
  DEV_PORT,
  API_PREFIX,
  setActiveDevHost,
  setCustomServerUrl,
} from '../config/env';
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
    'bypass-tunnel-reminder': 'true',
  },
});

// ── Public Unauthenticated API Client (Zero auth interceptors / Zero session termination) ──
export const publicApiClient: AxiosInstance = axios.create({
  baseURL: API_CONFIG.baseUrl,
  timeout: 5_000,
  headers: {
    'Content-Type': 'application/json',
    'bypass-tunnel-reminder': 'true',
  },
});

// ── Standalone Refresh Client (Isolated to prevent recursive interceptor loops) ──
const refreshClient: AxiosInstance = axios.create({
  baseURL: API_CONFIG.baseUrl,
  timeout: 10_000,
  headers: {
    'Content-Type': 'application/json',
    'bypass-tunnel-reminder': 'true',
  },
});

// ── Dynamic Custom Server URL Switcher ──────────────────────────────────────
export function applyCustomBaseUrl(serverUrl: string): string {
  const cleanUrl = serverUrl.trim().replace(/\/+$/, '');
  setCustomServerUrl(cleanUrl);
  const baseUrl = `${cleanUrl}${API_PREFIX}`;
  resolvedDevBaseUrl = baseUrl;
  apiClient.defaults.baseURL = baseUrl;
  publicApiClient.defaults.baseURL = baseUrl;
  refreshClient.defaults.baseURL = baseUrl;
  return baseUrl;
}

// Auto-load saved custom server URL if previously configured by user/tester
TokenService.getCustomServerUrl().then((savedUrl) => {
  if (savedUrl) {
    applyCustomBaseUrl(savedUrl);
  }
}).catch(() => {});

// ── Parallel Dev Host Discovery & Auto-Failover (BlueStacks / Emulator / Physical Phone) ──
let resolvedDevBaseUrl: string | null = null;
let discoveryPromise: Promise<string | null> | null = null;

function applyWorkingDevHost(host: string): string {
  setActiveDevHost(host);
  const baseUrl = `http://${host}:${DEV_PORT}${API_PREFIX}`;
  resolvedDevBaseUrl = baseUrl;
  apiClient.defaults.baseURL = baseUrl;
  publicApiClient.defaults.baseURL = baseUrl;
  refreshClient.defaults.baseURL = baseUrl;
  return baseUrl;
}

function stripBaseUrlPrefix(url: string | undefined): string {
  if (!url) return '';
  return url.replace(/^https?:\/\/[^/]+\/api\/v1/i, '');
}

/**
 * Probes all candidate dev hosts (10.0.2.2, 192.168.1.67, localhost, 127.0.0.1, 10.0.3.2)
 * simultaneously in parallel using Promise.any so BlueStacks, Android Emulator, and
 * Physical Phones lock onto the reachable host in ~10-50ms without waiting for a 15s timeout.
 */
export async function discoverWorkingDevHost(force = false): Promise<string | null> {
  if (!__DEV__) return API_CONFIG.baseUrl;
  if (resolvedDevBaseUrl && !force) return resolvedDevBaseUrl;
  if (discoveryPromise && !force) return discoveryPromise;

  discoveryPromise = (async () => {
    const controllers: AbortController[] = [];
    try {
      const probeHost = async (host: string): Promise<string> => {
        const controller = new AbortController();
        controllers.push(controller);
        const timer = setTimeout(() => controller.abort(), 2500);
        try {
          const res = await fetch(`http://${host}:${DEV_PORT}${API_PREFIX}/health`, {
            method: 'GET',
            signal: controller.signal,
          });
          if (res.ok || res.status < 500) {
            return host;
          }
          throw new Error(`Status ${res.status}`);
        } finally {
          clearTimeout(timer);
        }
      };

      const winningHost = await Promise.any(DEV_CANDIDATE_HOSTS.map((h) => probeHost(h)));
      controllers.forEach((c) => {
        try {
          c.abort();
        } catch {}
      });
      return applyWorkingDevHost(winningHost);
    } catch {
      return null;
    } finally {
      discoveryPromise = null;
    }
  })();

  return discoveryPromise;
}

if (__DEV__) {
  // Kick off background host discovery immediately on bundle load
  void discoverWorkingDevHost();

  const ensureDevHostBeforeRequest = async (config: any) => {
    if (!resolvedDevBaseUrl) {
      await discoverWorkingDevHost();
    }
    if (resolvedDevBaseUrl) {
      config.baseURL = resolvedDevBaseUrl;
    }
    if (typeof config.url === 'string' && config.url.startsWith('http')) {
      config.url = stripBaseUrlPrefix(config.url);
    }
    return config;
  };

  apiClient.interceptors.request.use(ensureDevHostBeforeRequest);
  publicApiClient.interceptors.request.use(ensureDevHostBeforeRequest);
  refreshClient.interceptors.request.use(ensureDevHostBeforeRequest);

  const attachDevFailover = (instance: AxiosInstance) => {
    instance.interceptors.response.use(
      (res) => res,
      async (err) => {
        const cfg = err?.config as (AxiosRequestConfig & { _devRetried?: boolean }) | undefined;
        if (!cfg || err?.response || cfg._devRetried) {
          return Promise.reject(err);
        }

        cfg._devRetried = true;
        const failedBase = cfg.baseURL || instance.defaults.baseURL || '';
        const cleanRelativeUrl = stripBaseUrlPrefix(cfg.url);

        // 1. Re-run parallel health probe in case backend just started or IP changed
        const discoveredBase = await discoverWorkingDevHost(true);
        if (discoveredBase && discoveredBase !== failedBase) {
          return instance.request({
            ...cfg,
            baseURL: discoveredBase,
            url: cleanRelativeUrl,
          });
        }

        // 2. Fallback: try each remaining candidate host with a fast 3.5s timeout
        for (const host of DEV_CANDIDATE_HOSTS) {
          const candidateBase = `http://${host}:${DEV_PORT}${API_PREFIX}`;
          if (candidateBase === failedBase) continue;
          try {
            const res = await instance.request({
              ...cfg,
              baseURL: candidateBase,
              url: cleanRelativeUrl,
              timeout: 3500,
            });
            applyWorkingDevHost(host);
            return res;
          } catch (candidateErr: any) {
            if (candidateErr?.response) {
              // Server reached and responded with an HTTP status (e.g. 400/401) -> host is alive!
              applyWorkingDevHost(host);
              return Promise.reject(candidateErr);
            }
          }
        }

        return Promise.reject(err);
      },
    );
  };

  attachDevFailover(publicApiClient);
  attachDevFailover(refreshClient);
  attachDevFailover(apiClient);
}

// ── Request Interceptor: Attach Current Access Token ─────────────────────────
apiClient.interceptors.request.use(async (config) => {
  try {
    const token = await TokenService.getAccessToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  } catch {
    // Never let storage read errors block outgoing requests (e.g. login)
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
 * Saves the rotated token pair and updates the socket authentication.
 * If refresh token is expired or revoked, throws error to allow caller to terminate session.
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

  // Save new rotated token pair
  await TokenService.saveTokens({ accessToken, refreshToken: newRefresh });

  // Update real-time socket authentication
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

    // Direct return for non-401s, auth routes (login / refresh errors), or already-retried calls
    if (!is401 || isAuthRoute || alreadyRetried) {
      return Promise.reject(error);
    }

    // Another token refresh request is already in-flight — queue this request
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

      // Replay original failed request with the new access token
      if (!originalRequest.headers) originalRequest.headers = {};
      originalRequest.headers.Authorization = `Bearer ${accessToken}`;

      processQueue(null, accessToken);
      return apiClient(originalRequest);
    } catch (refreshError: any) {
      processQueue(refreshError, null);
      // ONLY terminate the session if the backend explicitly returned a 401/403 (invalid refresh token / revoked).
      // If the error was a transient network error (server restarting, brief WiFi drop, 502/503), do NOT log the user out!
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
