/**
 * token.types.ts — Auth token types.
 */

import type { UserProfile } from './user.types';

export interface TokenPair {
  accessToken:  string;
  refreshToken: string;
}

/** Shape returned by the backend POST /auth/login endpoint */
export type LoginResponse = TokenPair & UserProfile;
