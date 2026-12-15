/**
 * routes.ts — Centralized Navigation Routes Registry (Single Source of Truth).
 *
 * Requirements:
 *  - No hardcoded route strings scattered across layouts, components, or stores.
 *  - Typed route hierarchy for Auth, Customer, Admin, and Super Admin.
 *  - Authoritative role-based default landing routes.
 *  - Canonical tab name lists for role containers.
 */

import type { UserRole } from '../types/user.types';

export const AppRoutes = {
  ROOT: '/',
  AUTH: {
    ROOT: '/(auth)',
    LOGIN: '/(auth)/login',
  },
  CUSTOMER: {
    ROOT: '/(customer)',
    HOME: '/(customer)/home',
    UPDATES: '/(customer)/updates',
    PROFILE: '/(customer)/profile',
  },
  ADMIN: {
    ROOT: '/(admin)',
    INBOX: '/(admin)/inbox',
    DIRECTORY: '/(admin)/directory',
    BROADCAST: '/(admin)/broadcast',
    PROFILE: '/(admin)/profile',
  },
  SUPER_ADMIN: {
    ROOT: '/(super-admin)',
    OVERVIEW: '/(super-admin)/overview',
    DIRECTORY: '/(super-admin)/directory',
    BROADCAST: '/(super-admin)/broadcast',
    PROFILE: '/(super-admin)/profile',
  },
  CONVERSATION: '/conversation',
  NOTIFICATIONS: '/notifications',
  BROADCAST_COMPOSE: '/broadcast-compose',
  BROADCAST_GROUP: '/broadcast-group',
  BROADCAST_HISTORY: '/broadcast-history',
  BULK_POINTS: '/bulk-points',
  MODAL: '/modal',
} as const;

export type AppRoute =
  | typeof AppRoutes.ROOT
  | typeof AppRoutes.AUTH.ROOT
  | typeof AppRoutes.AUTH.LOGIN
  | typeof AppRoutes.CUSTOMER.ROOT
  | typeof AppRoutes.CUSTOMER.HOME
  | typeof AppRoutes.CUSTOMER.UPDATES
  | typeof AppRoutes.CUSTOMER.PROFILE
  | typeof AppRoutes.ADMIN.ROOT
  | typeof AppRoutes.ADMIN.INBOX
  | typeof AppRoutes.ADMIN.DIRECTORY
  | typeof AppRoutes.ADMIN.BROADCAST
  | typeof AppRoutes.ADMIN.PROFILE
  | typeof AppRoutes.SUPER_ADMIN.ROOT
  | typeof AppRoutes.SUPER_ADMIN.OVERVIEW
  | typeof AppRoutes.SUPER_ADMIN.DIRECTORY
  | typeof AppRoutes.SUPER_ADMIN.BROADCAST
  | typeof AppRoutes.SUPER_ADMIN.PROFILE
  | typeof AppRoutes.CONVERSATION
  | typeof AppRoutes.NOTIFICATIONS
  | typeof AppRoutes.MODAL;

/** Canonical tab key sequences by role */
export const TabKeys = {
  CUSTOMER: ['home', 'updates', 'profile'] as const,
  ADMIN: ['inbox', 'directory', 'broadcast', 'profile'] as const,
  SUPER_ADMIN: ['overview', 'directory', 'broadcast', 'profile'] as const,
} as const;

export type CustomerTabKey = (typeof TabKeys.CUSTOMER)[number];
export type AdminTabKey = (typeof TabKeys.ADMIN)[number];
export type SuperAdminTabKey = (typeof TabKeys.SUPER_ADMIN)[number];

/** Single Source of Truth for post-authentication role landing destinations */
export const ROLE_DEFAULT_ROUTES: Record<UserRole, string> = {
  CUSTOMER: AppRoutes.CUSTOMER.HOME,
  ADMIN: AppRoutes.ADMIN.INBOX,
  SUPER_ADMIN: AppRoutes.SUPER_ADMIN.OVERVIEW,
};

