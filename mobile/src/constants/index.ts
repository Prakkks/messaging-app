/**
 * constants/index.ts — Legacy Barrel & App-wide Constants.
 * Re-exports centralized values from src/config for backwards compatibility.
 */

import { APP_CONFIG, API_CONFIG, STORAGE_KEYS, CUSTOMER_SUPPORT_CONFIG, type StorageKey } from '../config/index';

export const APP_NAME = APP_CONFIG.name;
export const APP_VERSION = APP_CONFIG.version;
export const API_BASE_URL = API_CONFIG.baseUrl;
export { CUSTOMER_SUPPORT_CONFIG };

export { STORAGE_KEYS, type StorageKey };

/** Pagination defaults */
export const DEFAULT_PAGE_SIZE = 20;

export * from './routes';
export * from './roles';
export * from './points';
