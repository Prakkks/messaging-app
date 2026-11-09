/**
 * env.ts — Application Environment Configuration (Single Source of Truth).
 *
 * Centralizes:
 *  - API base URLs with clean separation of DEV vs PROD.
 *  - Network timeouts and retry configurations.
 *  - Application metadata (name, version, build).
 *  - Local storage key prefixes.
 */

import { Platform, NativeModules } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';

export const ENV = {
  isDev: __DEV__,
  isProd: !__DEV__,
} as const;

export const APP_CONFIG = {
  name: 'CommsApp',
  subTitle: 'Our Common Platform',
  displayName: 'CommsApp',
  version: '1.0.0',
  build: 1,
} as const;

/**
 * Single Source of Truth for customer-facing support brand name.
 * Change this value anytime to change what customers see across the app
 * (e.g. 'Customer Care', 'Nexus Support', or your business name).
 */
export const CUSTOMER_SUPPORT_CONFIG = {
  supportDisplayName: 'Customer Care',
  supportHandle: '@customercare',
  supportSubtitle: 'Dedicated Helpdesk',
} as const;

/**
 * Fallback LAN IP for physical device testing when Expo hostUri is unavailable.
 */
const DEV_LAN_IP = '192.168.1.67';
export const DEFAULT_PUBLIC_TUNNEL_URL = 'https://salty-planets-thank.loca.lt';
export const DEV_PORT = 3000;
export const API_PREFIX = '/api/v1';

/**
 * Extracts the host IP that Expo Go / Metro used to load the JS bundle.
 */
function extractMetroHost(): string | null {
  try {
    const scriptURL: string | undefined = NativeModules?.SourceCode?.scriptURL;
    if (typeof scriptURL === 'string' && scriptURL.startsWith('http')) {
      const match = scriptURL.match(/^https?:\/\/([^:/]+)/i);
      const host = match?.[1];
      if (host && !host.endsWith('.exp.direct')) {
        return host;
      }
    }
  } catch {}

  const hostUri =
    Constants.expoConfig?.hostUri ??
    (Constants as any).manifest2?.extra?.expoGo?.debuggerHost ??
    (Constants as any).manifest?.debuggerHost;

  if (typeof hostUri === 'string' && hostUri.length > 0) {
    const host = hostUri.split(':')[0];
    if (host && !host.endsWith('.exp.direct')) {
      return host;
    }
  }

  return null;
}

/**
 * All candidate development hosts for BlueStacks, Android Studio Emulator,
 * Physical Phone (LAN), and ADB reverse / iOS Simulator / Web.
 * Note: BlueStacks spoofs a physical Samsung/Pixel device (Device.isDevice === true),
 * so we include both 10.0.2.2 and DEV_LAN_IP and race them in parallel on startup.
 */
export const DEV_CANDIDATE_HOSTS: string[] = Array.from(
  new Set(
    [
      extractMetroHost(),
      Platform.OS === 'android' ? '10.0.2.2' : null,
      DEV_LAN_IP,
      '10.0.2.2',
      'localhost',
      '127.0.0.1',
      '10.0.3.2',
    ].filter((h): h is string => Boolean(h && h.trim().length > 0)),
  ),
);

function resolveInitialDevHost(): string {
  if (Platform.OS === 'web') {
    return 'localhost';
  }

  const metroHost = extractMetroHost();
  if (metroHost && metroHost !== 'localhost' && metroHost !== '127.0.0.1') {
    return metroHost;
  }

  if (!Device.isDevice) {
    return Platform.OS === 'android' ? '10.0.2.2' : 'localhost';
  }

  return DEV_LAN_IP;
}

let activeDevHost = resolveInitialDevHost();

// Production or Standalone APK backend host:
// - Defaults to your public tunnel / cloud URL so standalone APKs on physical phones anywhere can connect over any network.
// - Or pass EXPO_PUBLIC_API_URL when building for a custom deployed cloud server.
const STANDALONE_HOST = process.env.EXPO_PUBLIC_API_URL || DEFAULT_PUBLIC_TUNNEL_URL;

export const API_CONFIG: {
  baseUrl: string;
  socketUrl: string;
  timeoutMs: number;
  retryCount: number;
} = {
  baseUrl: __DEV__
    ? `http://${activeDevHost}:${DEV_PORT}${API_PREFIX}`
    : `${STANDALONE_HOST}${API_PREFIX}`,
  socketUrl: __DEV__
    ? `http://${activeDevHost}:${DEV_PORT}`
    : STANDALONE_HOST,
  timeoutMs: 12_000,
  retryCount: 1,
};

/**
 * Updates the active development host in-place once parallel health discovery
 * identifies which IP (10.0.2.2, LAN IP, or localhost) is reachable from
 * BlueStacks, Android Emulator, or Physical Phone.
 */
export function setActiveDevHost(host: string): void {
  if (!__DEV__ || !host) return;
  activeDevHost = host;
  API_CONFIG.baseUrl = `http://${host}:${DEV_PORT}${API_PREFIX}`;
  API_CONFIG.socketUrl = `http://${host}:${DEV_PORT}`;
}

/**
 * Updates the backend URL dynamically at runtime (used when tester enters a custom tunnel or cloud server URL).
 */
export function setCustomServerUrl(rawUrl: string): void {
  const cleanUrl = rawUrl.trim().replace(/\/+$/, '');
  if (!cleanUrl) return;
  API_CONFIG.baseUrl = `${cleanUrl}${API_PREFIX}`;
  API_CONFIG.socketUrl = cleanUrl;
}

export function getCurrentServerHost(): string {
  return API_CONFIG.socketUrl;
}

export const STORAGE_KEYS = {
  AUTH_TOKEN:         '@comms/auth_token',
  REFRESH_TOKEN:      '@comms/refresh_token',
  THEME_OVERRIDE:     '@comms/theme_override',
  ONBOARDING_DONE:    '@comms/onboarding_done',
  LAST_ACTIVE_ROLE:   '@comms/last_active_role',
  CUSTOM_SERVER_URL:  '@comms/custom_server_url',
} as const;

export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS];

