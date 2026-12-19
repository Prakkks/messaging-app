/**
 * env.ts — Application Environment Configuration (Single Source of Truth).
 */

export const ENV = {
  isDev: __DEV__,
  isProd: !__DEV__,
} as const;

export const APP_CONFIG = {
  name: 'johnnyWithShark',
  subTitle: 'Instant load and cash out with all your favorite slots 🎰',
  displayName: 'johnnyWithShark',
  version: '1.0.0',
  build: 1,
} as const;

export const CUSTOMER_SUPPORT_CONFIG = {
  supportDisplayName: 'Customer Care',
  supportHandle: '@customercare',
  supportSubtitle: 'Dedicated Helpdesk',
} as const;

export const API_PREFIX = '/api/v1';

const API_ORIGIN = (
  process.env.EXPO_PUBLIC_API_URL || 'https://api.johnwithsharksecret.com'
)
  .trim()
  .replace(/\/+$/, '');

export const API_CONFIG: {
  readonly baseUrl: string;
  readonly socketUrl: string;
  readonly timeoutMs: number;
  readonly retryCount: number;
} = {
  baseUrl: `${API_ORIGIN}${API_PREFIX}`,
  socketUrl: API_ORIGIN,
  timeoutMs: 12_000,
  retryCount: 1,
};

export const STORAGE_KEYS = {
  AUTH_TOKEN:       '@comms/auth_token',
  REFRESH_TOKEN:    '@comms/refresh_token',
  THEME_OVERRIDE:   '@comms/theme_override',
  ONBOARDING_DONE:  '@comms/onboarding_done',
  LAST_ACTIVE_ROLE: '@comms/last_active_role',
} as const;

export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS];
