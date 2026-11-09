/**
 * auth.store.ts — Zustand auth state.
 * Single source of truth for authenticated user across the app.
 */

import { create } from 'zustand';
import { Platform } from 'react-native';
import * as TokenService from '../services/token.service';
import * as CacheService from '../services/cache.service';
import { usePresenceStore } from './presence.store';
import { loginApi, logoutApi, getMeApi } from '../api/auth.api';
import { fetchAppInitApi } from '../api/app.api';
import { notificationService } from '../services/notification.service';
import { socketService } from '../services/socket.service';
import type { UserProfile, DevicePlatform, AppInitResponse } from '../types/index';
import { getApiErrorMessage } from '../utils/network';

// ── State shape ────────────────────────────────────────────────────────────

type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

interface AuthState {
  user:     UserProfile | null;
  status:   AuthStatus;
  error:    string | null;
  initData: AppInitResponse | null;
  isOffline: boolean;

  // Actions
  login:           (username: string, password: string) => Promise<void>;
  logout:          () => Promise<void>;
  restoreSession:  () => Promise<void>;
  refreshInitData: () => Promise<void>;
  updateUser:      (partial: Partial<UserProfile>) => void;
  clearError:      () => void;
}

// ── Store ──────────────────────────────────────────────────────────────────

function normalizeUserProfile(u: UserProfile): UserProfile {
  const resolvedId = u.userId || u.id || '';
  return {
    ...u,
    id: resolvedId,
    userId: resolvedId,
  };
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user:      null,
  status:    'loading',
  error:     null,
  initData:  null,
  isOffline: false,

  /**
   * login — calls backend, saves tokens, fetches app init, updates cache & state.
   */
  login: async (username, password) => {
    set({ error: null });
    try {
      const deviceId = await TokenService.getOrCreateDeviceId();
      const platform = Platform.OS as DevicePlatform;

      const response = await loginApi({ username, password, deviceId, platform });

      await TokenService.saveTokens({
        accessToken:  response.accessToken,
        refreshToken: response.refreshToken,
      });

      // Bootstrap app initialization payload
      try {
        const initData = await fetchAppInitApi();
        const normalizedUser = normalizeUserProfile(initData.user);
        const normalizedInit = { ...initData, user: normalizedUser };
        await CacheService.saveCachedInitData(normalizedInit);
        set({
          user:      normalizedUser,
          initData:  normalizedInit,
          status:    'authenticated',
          error:     null,
          isOffline: false,
        });
        void usePresenceStore.getState().initialize();
        void notificationService.initialize();
      } catch (initErr) {
        // Fallback to basic profile if init fails immediately after login
        const profile: UserProfile = normalizeUserProfile({
          id:            response.userId,
          userId:        response.userId,
          customerId:    response.customerId,
          role:          response.role,
          username:      response.username,
          displayName:   response.displayName,
          accountStatus: response.accountStatus,
          avatarKey:     response.avatarKey,
        });
        set({ user: profile, status: 'authenticated', error: null, isOffline: true });
        void usePresenceStore.getState().initialize();
        void notificationService.initialize();
      }
    } catch (err: unknown) {
      const message = getApiErrorMessage(err);
      set({ error: message, status: 'unauthenticated' });
      throw new Error(message);
    }
  },

  /**
   * restoreSession — called on app launch.
   * Offline-First Strategy:
   * 1. Checks stored token and local cache for immediate 0ms render.
   * 2. Revalidates with GET /app/init in background (stale-while-revalidate).
   * 3. If offline, preserves cached state without blocking user or clearing tabs.
   */
  restoreSession: async () => {
    set({ status: 'loading' });
    try {
      const token = await TokenService.getAccessToken();
      if (!token) {
        set({ status: 'unauthenticated' });
        return;
      }

      // 1. Immediately hydrate from local persistent cache (0ms perceived load)
      const cachedInit = await CacheService.getCachedInitData();
      if (cachedInit) {
        const normalizedCachedUser = normalizeUserProfile(cachedInit.user);
        set({
          user:     normalizedCachedUser,
          initData: { ...cachedInit, user: normalizedCachedUser },
          status:   'authenticated',
        });
        void usePresenceStore.getState().initialize();
      }

      // 2. Background revalidation (stale-while-revalidate)
      try {
        const freshInit = await fetchAppInitApi();
        const normalizedFreshUser = normalizeUserProfile(freshInit.user);
        const normalizedFreshInit = { ...freshInit, user: normalizedFreshUser };
        await CacheService.saveCachedInitData(normalizedFreshInit);
        set({
          user:      normalizedFreshUser,
          initData:  normalizedFreshInit,
          status:    'authenticated',
          isOffline: false,
        });
        void usePresenceStore.getState().initialize();
        void notificationService.initialize();
      } catch (netErr: any) {
        // Check if 401 Unauthorized (session actually expired)
        if (netErr?.response?.status === 401) {
          usePresenceStore.getState().reset();
          await TokenService.clearTokens();
          await CacheService.clearCachedInitData();
          set({ user: null, initData: null, status: 'unauthenticated' });
          return;
        }

        // If offline / network error: keep cached data and mark offline
        if (cachedInit) {
          set({ isOffline: true, status: 'authenticated' });
          void usePresenceStore.getState().initialize();
          void notificationService.initialize();
        } else {
          // If no cached init data exists yet, attempt basic profile
          try {
            const profile = normalizeUserProfile(await getMeApi());
            set({ user: profile, status: 'authenticated', isOffline: false });
            void usePresenceStore.getState().initialize();
            void notificationService.initialize();
          } catch {
            usePresenceStore.getState().reset();
            await TokenService.clearTokens();
            set({ user: null, initData: null, status: 'unauthenticated' });
          }
        }
      }
    } catch {
      usePresenceStore.getState().reset();
      await TokenService.clearTokens();
      await CacheService.clearCachedInitData();
      set({ user: null, initData: null, status: 'unauthenticated' });
    }
  },

  /**
   * refreshInitData — manual background refresh for badge counters or state updates.
   */
  refreshInitData: async () => {
    try {
      const freshInit = await fetchAppInitApi();
      const normalizedUser = normalizeUserProfile(freshInit.user);
      const normalizedInit = { ...freshInit, user: normalizedUser };
      await CacheService.saveCachedInitData(normalizedInit);
      set({
        user:      normalizedUser,
        initData:  normalizedInit,
        isOffline: false,
      });
    } catch {
      set({ isOffline: true });
    }
  },

  /**
   * updateUser — updates current user profile in store and persists to cache.
   */
  updateUser: (partial: Partial<UserProfile>) => {
    const current = get().user;
    if (!current) return;
    const merged: UserProfile = { ...current, ...partial };
    const currentInit = get().initData;
    const updatedInit: AppInitResponse | null = currentInit
      ? { ...currentInit, user: { ...currentInit.user, ...partial } }
      : null;

    set({ user: merged, initData: updatedInit });
    if (updatedInit) {
      CacheService.saveCachedInitData(updatedInit).catch(() => {});
    }
  },

  /**
   * logout — clears tokens, cached init data, and resets state.
   */
  logout: async () => {
    try {
      const deviceId = await TokenService.getOrCreateDeviceId();
      await logoutApi({ deviceId });
    } catch {
      // Ignore network errors on logout — still clear local state
    } finally {
      socketService.disconnect();
      notificationService.cleanup();
      usePresenceStore.getState().reset();
      await Promise.all([
        TokenService.clearTokens(),
        CacheService.clearCachedInitData(),
      ]);
      set({ user: null, initData: null, status: 'unauthenticated', error: null, isOffline: false });
    }
  },

  clearError: () => set({ error: null }),
}));

