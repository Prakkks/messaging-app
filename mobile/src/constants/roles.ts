/**
 * roles.ts — Centralized User Roles & Permissions Registry (Single Source of Truth).
 *
 * Requirements:
 *  - Unified role labels, descriptions, and badge colors.
 *  - Eliminates duplicate role string checks and ad-hoc badge dictionaries.
 */

import type { UserRole } from '../types/user.types';
import { colors } from '../theme/tokens/colors';

export const USER_ROLES = {
  CUSTOMER:    'CUSTOMER',
  ADMIN:       'ADMIN',
  SUPER_ADMIN: 'SUPER_ADMIN',
} as const;

export const ROLE_LABELS: Record<UserRole, string> = {
  CUSTOMER:    'Customer',
  ADMIN:       'Operations Admin',
  SUPER_ADMIN: 'Super Administrator',
};

export const ROLE_BADGE_META: Record<
  UserRole,
  { short: string; label: string; primaryColor: string; bgSubtle: string }
> = {
  CUSTOMER: {
    short: 'CUST',
    label: 'Customer',
    primaryColor: colors.teal[600],
    bgSubtle: 'rgba(13, 148, 136, 0.12)',
  },
  ADMIN: {
    short: 'ADM',
    label: 'Operations Admin',
    primaryColor: colors.sky[600],
    bgSubtle: 'rgba(2, 132, 199, 0.12)',
  },
  SUPER_ADMIN: {
    short: 'SADM',
    label: 'Super Administrator',
    primaryColor: colors.purple[600],
    bgSubtle: 'rgba(124, 58, 237, 0.12)',
  },
};

export const ROLE_PERMISSIONS = {
  canAccessDirectory:   (role: UserRole) => role === 'ADMIN' || role === 'SUPER_ADMIN',
  canBroadcast:         (role: UserRole) => role === 'ADMIN' || role === 'SUPER_ADMIN',
  canManageAdmins:      (role: UserRole) => role === 'SUPER_ADMIN',
  canManageCustomers:   (role: UserRole) => role === 'ADMIN' || role === 'SUPER_ADMIN',
  canViewSystemMetrics: (role: UserRole) => role === 'SUPER_ADMIN',
} as const;

