import type { Request, Response, NextFunction } from 'express';
import { HttpStatus } from '../../utils/HttpStatus.js';
import { ApiError } from '../../utils/ApiError.js';
import { User } from '../../models/User.model.js';
import * as AuthService from './auth.service.js';
import type {
  LoginInput,
  RefreshInput,
  LogoutInput,
  CreateAdminInput,
  CreateCustomerInput,
} from './auth.schemas.js';

// ── POST /auth/login ───────────────────────────────────────────────────────

export async function loginHandler(
  req: Request<object, object, LoginInput>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await AuthService.login(req.body);
    res.status(HttpStatus.OK).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

// ── POST /auth/refresh ─────────────────────────────────────────────────────

export async function refreshHandler(
  req: Request<object, object, RefreshInput>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const tokens = await AuthService.refreshTokens(req.body);
    res.status(HttpStatus.OK).json({ success: true, data: tokens });
  } catch (err) {
    next(err);
  }
}

// ── POST /auth/logout ──────────────────────────────────────────────────────

export async function logoutHandler(
  req: Request<object, object, LogoutInput>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    await AuthService.logout(req.user!.sub, req.body);
    res.status(HttpStatus.OK).json({ success: true, message: 'Logged out successfully' });
  } catch (err) {
    next(err);
  }
}

// ── POST /auth/admins (SUPER_ADMIN only) ──────────────────────────────────

export async function createAdminHandler(
  req: Request<object, object, CreateAdminInput>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await AuthService.createAdmin(req.body);
    res.status(HttpStatus.CREATED).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

// ── GET /auth/me ───────────────────────────────────────────────────────────

export async function getMeHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = await User.findById(req.user!.sub).select(
      'customerId role username displayName avatarKey accountStatus businessStatus lastActiveAt createdAt',
    );
    if (!user) {
      return next(ApiError.notFound('User not found'));
    }
    res.status(HttpStatus.OK).json({ success: true, data: user });
  } catch (err) {
    next(err);
  }
}

// ── POST /auth/customers (ADMIN or SUPER_ADMIN) ───────────────────────────

export async function createCustomerHandler(
  req: Request<object, object, CreateCustomerInput>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await AuthService.createCustomer(req.body);
    res.status(HttpStatus.CREATED).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}
