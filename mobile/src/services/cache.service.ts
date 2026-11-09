/**
 * cache.service.ts — Local offline persistent cache for App Init & Session state.
 *
 * Implements offline-first caching so tabs, role navigation, and profile
 * are instantly available even when network is unreachable.
 */

import * as SecureStore from 'expo-secure-store';
import type { AppInitResponse } from '../types/app.types';

const CACHED_INIT_KEY = 'app.cached_init_data';
const CACHED_COMPANY_INFO_KEY = 'app.cached_company_info';

export async function saveCachedInitData(data: AppInitResponse): Promise<void> {
  try {
    await SecureStore.setItemAsync(CACHED_INIT_KEY, JSON.stringify(data));
  } catch (err) {
    console.warn('[CacheService] Failed to persist app init data:', err);
  }
}

export async function getCachedInitData(): Promise<AppInitResponse | null> {
  try {
    const raw = await SecureStore.getItemAsync(CACHED_INIT_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AppInitResponse;
  } catch (err) {
    console.warn('[CacheService] Failed to read cached app init data:', err);
    return null;
  }
}

export async function clearCachedInitData(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(CACHED_INIT_KEY);
  } catch (err) {
    console.warn('[CacheService] Failed to clear cached app init data:', err);
  }
}

export async function saveCachedCompanyInfo(data: any): Promise<void> {
  try {
    await SecureStore.setItemAsync(CACHED_COMPANY_INFO_KEY, JSON.stringify(data));
  } catch (err) {
    console.warn('[CacheService] Failed to persist company info:', err);
  }
}

export async function getCachedCompanyInfo(): Promise<any | null> {
  try {
    const raw = await SecureStore.getItemAsync(CACHED_COMPANY_INFO_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (err) {
    console.warn('[CacheService] Failed to read cached company info:', err);
    return null;
  }
}

