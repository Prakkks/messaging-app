/**
 * user.types.ts — User Domain Types & Status Enums (Single Source of Truth).
 */

import { DirectoryFilter } from "../hooks/useDirectoryData";

export const USER_ROLES_LIST = ['CUSTOMER', 'ADMIN', 'SUPER_ADMIN'] as const;
export type UserRole = (typeof USER_ROLES_LIST)[number];

export type UserRoleFilter = UserRole | 'ALL';

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  CUSTOMER: 'Customers',
  ADMIN: 'Admins',
  SUPER_ADMIN: 'Superadmins',
};

export const DIRECTORY_TABS: { key: DirectoryFilter; label: string; role?: UserRole }[] = [
  { key: 'all',         label: 'All' },
  { key: 'customers',   label: 'Customers',   role: 'CUSTOMER' },
  { key: 'admins',      label: 'Admins',      role: 'ADMIN' },
  { key: 'superadmins', label: 'Superadmins', role: 'SUPER_ADMIN' },
];

export const ROLE_TABS: { key: UserRoleFilter; label: string }[] = [
  { key: 'ALL', label: 'All' },
  ...USER_ROLES_LIST.map((role) => ({ key: role, label: USER_ROLE_LABELS[role] })),
];

export const ACCOUNT_STATUS = {
  ACTIVE:      'ACTIVE',
  PENDING:     'PENDING',
  SUSPENDED:   'SUSPENDED',
  DEACTIVATED: 'DEACTIVATED',
} as const;
export type AccountStatus = (typeof ACCOUNT_STATUS)[keyof typeof ACCOUNT_STATUS];

export const PRESENCE_STATUS = {
  ONLINE:  'online',
  IDLE:    'idle',
  OFFLINE: 'offline',
} as const;
export type PresenceStatus = (typeof PRESENCE_STATUS)[keyof typeof PRESENCE_STATUS];

export interface UserProfile {
  id?:           string;
  userId:        string;
  customerId:    string;
  role:          UserRole;
  username:      string;
  displayName:   string;
  accountStatus: AccountStatus;
  email?:          string;
  adminNotes?:     string;
  avatarKey?:      string;
  customerPoints?: number;
  pointsHistory?:  Array<{
    action: 'ADD' | 'SUBTRACT';
    points: number;
    reason?: string;
    adjustedAt?: string;
    balanceAfter?: number;
  }>;
}

export interface DirectoryUser {
  id:             string;
  name:           string;
  username:       string;
  email:          string;
  role:           UserRole;
  presence:       PresenceStatus;
  accountStatus:  AccountStatus;
  lastActive:     string;
  avatarInitials: string;
  avatarBg?:      string;
  companyOrDept?: string;
}
