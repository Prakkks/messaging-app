/**
 * token.service.ts
 *
 * Manages auth tokens and device ID using Expo SecureStore.
 * Tokens are encrypted on-device — never use AsyncStorage for credentials.
 */

import * as SecureStore from 'expo-secure-store';
import { randomUUID } from 'expo-crypto';
import type { TokenPair } from '../types/index';

// ── Storage keys ────────────────────────────────────────────────────────────

const Keys = {
  ACCESS_TOKEN:   'auth.accessToken',
  REFRESH_TOKEN:  'auth.refreshToken',
  DEVICE_ID:      'auth.deviceId',
  SAVED_USERNAME: 'auth.savedUsername',
  SAVED_PASSWORD: 'auth.savedPassword',
  REMEMBER_ME:    'auth.rememberMe',
} as const;

/**
 * In-memory fallback store for emulators (such as BlueStacks) or environments
 * where Android KeyStore / Expo SecureStore throws encryption/keystore errors.
 */
const memoryStore = new Map<string, string>();

function generateFallbackUUID(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

async function safeGetItem(key: string): Promise<string | null> {
  try {
    const val = await SecureStore.getItemAsync(key);
    if (val !== null && val !== undefined) {
      memoryStore.set(key, val);
      return val;
    }
  } catch (err) {
    console.warn(`[TokenService] SecureStore read failed for "${key}", using memory fallback:`, err);
    // Clear corrupted Android Keystore entry on emulator if present
    try {
      await SecureStore.deleteItemAsync(key);
    } catch {}
  }
  return memoryStore.get(key) ?? null;
}

async function safeSetItem(key: string, value: string): Promise<void> {
  memoryStore.set(key, value);
  try {
    await SecureStore.setItemAsync(key, value);
  } catch (err) {
    console.warn(`[TokenService] SecureStore write failed for "${key}", kept in memory fallback:`, err);
  }
}

async function safeDeleteItem(key: string): Promise<void> {
  memoryStore.delete(key);
  try {
    await SecureStore.deleteItemAsync(key);
  } catch (err) {
    console.warn(`[TokenService] SecureStore delete failed for "${key}":`, err);
  }
}

// ── Token operations ────────────────────────────────────────────────────────

export async function saveTokens(tokens: TokenPair): Promise<void> {
  await Promise.all([
    safeSetItem(Keys.ACCESS_TOKEN,  tokens.accessToken),
    safeSetItem(Keys.REFRESH_TOKEN, tokens.refreshToken),
  ]);
}

export async function getAccessToken(): Promise<string | null> {
  return safeGetItem(Keys.ACCESS_TOKEN);
}

export async function getRefreshToken(): Promise<string | null> {
  return safeGetItem(Keys.REFRESH_TOKEN);
}

export async function clearTokens(): Promise<void> {
  await Promise.all([
    safeDeleteItem(Keys.ACCESS_TOKEN),
    safeDeleteItem(Keys.REFRESH_TOKEN),
  ]);
}

// ── Device ID ───────────────────────────────────────────────────────────────

/**
 * Returns a stable device identifier (valid UUID v4).
 * Generated once on first app launch, persisted to SecureStore with memory fallback.
 */
export async function getOrCreateDeviceId(): Promise<string> {
  const existing = await safeGetItem(Keys.DEVICE_ID);
  if (existing && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(existing)) {
    return existing;
  }

  let newId: string;
  try {
    newId = randomUUID();
  } catch {
    newId = generateFallbackUUID();
  }

  await safeSetItem(Keys.DEVICE_ID, newId);
  return newId;
}

// ── Remember Me / Saved Credentials ─────────────────────────────────────────

export interface RememberedCredentials {
  username: string;
  password: string;
}

export async function saveRememberedCredentials(credentials: RememberedCredentials): Promise<void> {
  await Promise.all([
    safeSetItem(Keys.SAVED_USERNAME, credentials.username),
    safeSetItem(Keys.SAVED_PASSWORD, credentials.password),
    safeSetItem(Keys.REMEMBER_ME, 'true'),
  ]);
}

export async function getRememberedCredentials(): Promise<RememberedCredentials | null> {
  try {
    const isRemembered = await safeGetItem(Keys.REMEMBER_ME);
    if (isRemembered !== 'true') return null;

    const [username, password] = await Promise.all([
      safeGetItem(Keys.SAVED_USERNAME),
      safeGetItem(Keys.SAVED_PASSWORD),
    ]);

    if (username && password) {
      return { username, password };
    }
    return null;
  } catch {
    return null;
  }
}

export async function clearRememberedCredentials(): Promise<void> {
  await Promise.all([
    safeDeleteItem(Keys.SAVED_USERNAME),
    safeDeleteItem(Keys.SAVED_PASSWORD),
    safeDeleteItem(Keys.REMEMBER_ME),
  ]);
}

export async function getCustomServerUrl(): Promise<string | null> {
  return safeGetItem('config.customServerUrl');
}

export async function setStoredCustomServerUrl(url: string): Promise<void> {
  if (!url || !url.trim()) {
    await safeDeleteItem('config.customServerUrl');
  } else {
    await safeSetItem('config.customServerUrl', url.trim());
  }
}


