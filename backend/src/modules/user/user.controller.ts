import type { Request, Response, NextFunction } from 'express';
import { HttpStatus } from '../../utils/HttpStatus.js';
import { apiResponse } from '../../utils/ApiResponse.js';
import { presenceManager } from '../../realtime/presence.manager.js';
import * as UserService from './user.service.js';
import type {
  UpdateOwnProfileInput,
  UpdateAvatarInput,
  ChangeOwnPasswordInput,
  RegisterPushTokenInput,
} from './user.schemas.js';

export async function getOwnProfileHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const profile = await UserService.getOwnProfile(req.user!.sub, req.user!.role);
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Profile retrieved successfully', profile),
    );
  } catch (err) {
    next(err);
  }
}

export async function updateOwnProfileHandler(
  req: Request<unknown, unknown, UpdateOwnProfileInput>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const updated = await UserService.updateOwnProfile(
      req.user!.sub,
      req.body,
      req.user!.role,
    );
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Profile updated successfully', updated),
    );
  } catch (err) {
    next(err);
  }
}

export async function updateOwnAvatarHandler(
  req: Request<unknown, unknown, UpdateAvatarInput>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const updated = await UserService.updateOwnAvatar(
      req.user!.sub,
      req.body.avatar,
      req.user!.role,
    );
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Avatar updated successfully', updated),
    );
  } catch (err) {
    next(err);
  }
}

export async function deleteOwnAvatarHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const updated = await UserService.deleteOwnAvatar(
      req.user!.sub,
      req.user!.role,
    );
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Avatar deleted successfully', updated),
    );
  } catch (err) {
    next(err);
  }
}

export async function changeOwnPasswordHandler(
  req: Request<unknown, unknown, ChangeOwnPasswordInput>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    await UserService.changeOwnPassword(req.user!.sub, req.body);
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Password changed successfully', null),
    );
  } catch (err) {
    next(err);
  }
}

export async function getActiveUsersHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const isCustomer = req.user?.role === 'CUSTOMER';
    const activeUsers = isCustomer
      ? presenceManager.getActiveStaffUsers()
      : presenceManager.getActiveUsers();
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Active users retrieved successfully', activeUsers),
    );
  } catch (err) {
    next(err);
  }
}

export async function listUsersDirectoryHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await UserService.listUsersDirectory(req.query as any);
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Directory users retrieved successfully', result),
    );
  } catch (err) {
    next(err);
  }
}

export async function registerPushTokenHandler(
  req: Request<unknown, unknown, RegisterPushTokenInput>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    await UserService.registerPushToken(req.user!.sub, req.body);
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Push token registered successfully', null),
    );
  } catch (err) {
    next(err);
  }
}




