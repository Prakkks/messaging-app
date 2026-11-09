/**
 * admin.types.ts — Admin Management Types (Single Source of Truth).
 */

import type { UserRole, AccountStatus } from './user.types';

export interface AdminItem {
  id:            string;
  username:      string;
  displayName:   string;
  email?:        string;
  role:          UserRole;
  accountStatus: AccountStatus;
  avatarKey?:    string;
  createdAt:     string;
  updatedAt?:    string;
}

export interface CreateAdminPayload {
  name:      string;
  username:  string;
  password:  string;
  email?:    string;
}

export interface UpdateAdminPayload {
  name?:        string;
  displayName?: string;
  email?:       string;
}

export interface AdminListResponse {
  admins:     AdminItem[];
  total:      number;
  page:       number;
  limit:      number;
  totalPages: number;
}

