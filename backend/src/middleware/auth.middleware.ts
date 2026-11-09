import type { Request, Response, NextFunction } from 'express';
import type { Types } from 'mongoose';
import { verifyAccessToken, type AccessTokenPayload } from '../utils/jwt.js';
import { ApiError } from '../utils/ApiError.js';
import { User } from '../models/User.model.js';
import { AccountStatus, type Role } from '../models/types/enums.js';

// Extend Express Request with authenticated user payload
declare global {
  namespace Express {
    interface Request {
      user?: AccessTokenPayload;
    }
  }
}

/**
 * requireAuth — verifies the Bearer token, validates the user existence and
 * account status against MongoDB, and attaches payload to req.user.
 *
 * Rejects requests if:
 * - Authorization header is missing or malformed (401)
 * - JWT token is invalid or expired (401)
 * - User no longer exists in DB (401)
 * - User accountStatus is not ACTIVE (e.g. SUSPENDED or DEACTIVATED) (403)
 */
export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;

  if (!header?.startsWith('Bearer ')) {
    return next(ApiError.unauthorized('Missing or malformed Authorization header'));
  }

  const token = header.slice(7);

  let payload: AccessTokenPayload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    return next(ApiError.unauthorized('Invalid or expired access token'));
  }

  try {
    const user = await User.findById(payload.sub)
      .select('_id role username displayName customerId accountStatus')
      .lean();

    if (!user) {
      return next(ApiError.unauthorized('User not found'));
    }

    if (user.accountStatus !== AccountStatus.ACTIVE) {
      return next(ApiError.forbidden(`Account is ${user.accountStatus.toLowerCase()}`));
    }

    req.user = {
      sub: (user._id as Types.ObjectId).toString(),
      role: user.role,
      username: user.username,
    };

    next();
  } catch (err) {
    next(err);
  }
}

/**
 * requireRole — must be used AFTER requireAuth.
 * Guards a route to one or more allowed roles.
 *
 * @example
 * router.delete('/user/:id', requireAuth, requireRole(Role.SUPER_ADMIN), deleteUserHandler)
 */
export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(ApiError.unauthorized());
    }
    if (!roles.includes(req.user.role)) {
      return next(ApiError.forbidden('You do not have permission to perform this action'));
    }
    next();
  };
}
