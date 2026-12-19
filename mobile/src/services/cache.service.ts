/**
 * cache.service.ts — Local offline persistent cache for App Init & Session state.
 */

import * as SecureStore from 'expo-secure-store';
import type { AppInitResponse } from '../types/app.types';

const CACHED_INIT_KEY = 'app.cached_init_data';
const CACHED_COMPANY_INFO_KEY = 'app.cached_company_info';

export async function saveCachedInitData(data: AppInitResponse): Promise<void> {
  try {
    await SecureStore.setItemAsync(CACHED_INIT_KEY, JSON.stringify(data));
  } catch {}
}

export async function getCachedInitData(): Promise<AppInitResponse | null> {
  try {
    const raw = await SecureStore.getItemAsync(CACHED_INIT_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AppInitResponse;
  } catch {
    return null;
  }
}

export async function clearCachedInitData(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(CACHED_INIT_KEY);
  } catch {}
}

export async function saveCachedCompanyInfo(data: any): Promise<void> {
  try {
    await SecureStore.setItemAsync(CACHED_COMPANY_INFO_KEY, JSON.stringify(data));
  } catch {}
}

export async function getCachedCompanyInfo(): Promise<any | null> {
  try {
    const raw = await SecureStore.getItemAsync(CACHED_COMPANY_INFO_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
