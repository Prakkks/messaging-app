/**
 * auth.types.ts — Shared backend auth response types.
 * Imported by the auth service and any future modules that need these shapes.
 */

import type { Role } from '../models/types/enums.js';

export interface AuthTokens {
  accessToken:  string;
  refreshToken: string;
}

export interface UserProfile {
  userId:        string;
  role:          Role;
  username:      string;
  displayName:   string;
  customerId:    string;
  accountStatus: string;
  avatarKey?:    string;
}

export type LoginResponse = AuthTokens & UserProfile;
