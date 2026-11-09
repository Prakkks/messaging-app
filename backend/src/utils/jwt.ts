import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import type { Role } from '../models/types/enums.js';

// ── Payload shapes ─────────────────────────────────────────────────────────

export interface AccessTokenPayload {
  sub:      string;   // User._id (ObjectId string)
  role:     Role;
  username: string;
}

export interface RefreshTokenPayload {
  sub:      string;   // User._id
  deviceId: string;
  version:  number;   // increment on every refresh to invalidate old tokens
}

// ── Sign ───────────────────────────────────────────────────────────────────

export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

export function signRefreshToken(payload: RefreshTokenPayload): string {
  return jwt.sign(payload, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

// ── Verify ─────────────────────────────────────────────────────────────────

export function verifyAccessToken(token: string): AccessTokenPayload {
  return jwt.verify(token, env.JWT_SECRET) as AccessTokenPayload;
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  return jwt.verify(token, env.JWT_REFRESH_SECRET) as RefreshTokenPayload;
}
