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

const TAG = '\x1b[35m[AuthController]\x1b[0m';

// ── POST /auth/login ───────────────────────────────────────────────────────

export async function loginHandler(
  req: Request<object, object, LoginInput>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  console.log(`${TAG} login attempt → username: "${req.body.username}", deviceId: ${req.body.deviceId}, platform: ${req.body.platform}`);
  try {
    const result = await AuthService.login(req.body);
    console.log(`${TAG} login SUCCESS → userId: ${result.userId}, role: ${result.role}`);
    res.status(HttpStatus.OK).json({ success: true, data: result });
  } catch (err) {
    console.log(`${TAG} login FAILED →`, (err as Error).message);
    next(err);
  }
}

// ── POST /auth/refresh ─────────────────────────────────────────────────────

export async function refreshHandler(
  req: Request<object, object, RefreshInput>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  console.log(`${TAG} token refresh attempt`);
  try {
    const tokens = await AuthService.refreshTokens(req.body);
    console.log(`${TAG} token refresh SUCCESS`);
    res.status(HttpStatus.OK).json({ success: true, data: tokens });
  } catch (err) {
    console.log(`${TAG} token refresh FAILED →`, (err as Error).message);
    next(err);
  }
}

// ── POST /auth/logout ──────────────────────────────────────────────────────

export async function logoutHandler(
  req: Request<object, object, LogoutInput>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  console.log(`${TAG} logout → userId: ${req.user?.sub}, deviceId: ${req.body.deviceId}`);
  try {
    await AuthService.logout(req.user!.sub, req.body);
    console.log(`${TAG} logout SUCCESS`);
    res.status(HttpStatus.OK).json({ success: true, message: 'Logged out successfully' });
  } catch (err) {
    console.log(`${TAG} logout FAILED →`, (err as Error).message);
    next(err);
  }
}

// ── POST /auth/admins (SUPER_ADMIN only) ──────────────────────────────────

export async function createAdminHandler(
  req: Request<object, object, CreateAdminInput>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  console.log(`${TAG} createAdmin → username: "${req.body.username}", displayName: "${req.body.displayName}"`);
  try {
    const result = await AuthService.createAdmin(req.body);
    console.log(`${TAG} createAdmin SUCCESS → userId: ${result.userId}`);
    res.status(HttpStatus.CREATED).json({ success: true, data: result });
  } catch (err) {
    console.log(`${TAG} createAdmin FAILED →`, (err as Error).message);
    next(err);
  }
}

// ── GET /auth/me ───────────────────────────────────────────────────────────

export async function getMeHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  console.log(`${TAG} getMe → userId: ${req.user?.sub}`);
  try {
    const user = await User.findById(req.user!.sub).select(
      'customerId role username displayName avatarKey accountStatus businessStatus lastActiveAt createdAt',
    );
    if (!user) {
      console.log(`${TAG} getMe → user not found for id: ${req.user?.sub}`);
      return next(ApiError.notFound('User not found'));
    }
    console.log(`${TAG} getMe SUCCESS → username: "${user.username}", role: ${user.role}`);
    res.status(HttpStatus.OK).json({ success: true, data: user });
  } catch (err) {
    console.log(`${TAG} getMe FAILED →`, (err as Error).message);
    next(err);
  }
}

// ── POST /auth/customers (ADMIN or SUPER_ADMIN) ───────────────────────────

export async function createCustomerHandler(
  req: Request<object, object, CreateCustomerInput>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  console.log(`${TAG} createCustomer → username: "${req.body.username}", displayName: "${req.body.displayName}"`);
  try {
    const result = await AuthService.createCustomer(req.body);
    console.log(`${TAG} createCustomer SUCCESS → userId: ${result.userId}, conversationId: ${result.conversationId}`);
    res.status(HttpStatus.CREATED).json({ success: true, data: result });
  } catch (err) {
    console.log(`${TAG} createCustomer FAILED →`, (err as Error).message);
    next(err);
  }
}
