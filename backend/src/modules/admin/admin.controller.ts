import type { Request, Response, NextFunction } from 'express';
import { HttpStatus } from '../../utils/HttpStatus.js';
import { apiResponse } from '../../utils/ApiResponse.js';
import * as AdminService from './admin.service.js';
import type {
  CreateAdminInput,
  UpdateAdminInput,
  UpdateAdminStatusInput,
  ResetAdminPasswordInput,
  ListAdminsQuery,
} from './admin.schemas.js';

export async function createAdminHandler(
  req: Request<unknown, unknown, CreateAdminInput>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const admin = await AdminService.createAdmin(req.body, req.user!.role);
    res.status(HttpStatus.CREATED).json(
      apiResponse(HttpStatus.CREATED, 'Admin created successfully', admin.toJSON()),
    );
  } catch (err) {
    next(err);
  }
}

export async function listAdminsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = req.query as unknown as ListAdminsQuery;
    const result = await AdminService.listAdmins(query);
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Team members retrieved successfully', result),
    );
  } catch (err) {
    next(err);
  }
}

export async function getAdminHandler(
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const admin = await AdminService.getAdminById(req.params.id);
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Admin retrieved successfully', admin),
    );
  } catch (err) {
    next(err);
  }
}

export async function updateAdminHandler(
  req: Request<{ id: string }, unknown, UpdateAdminInput>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const updated = await AdminService.updateAdmin(
      req.params.id,
      req.body,
      req.user!.role,
    );
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Admin updated successfully', updated),
    );
  } catch (err) {
    next(err);
  }
}

export async function updateAdminStatusHandler(
  req: Request<{ id: string }, unknown, UpdateAdminStatusInput>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const updated = await AdminService.updateAdminStatus(
      req.params.id,
      req.body.accountStatus,
      req.user!.role,
    );
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Admin status updated successfully', updated),
    );
  } catch (err) {
    next(err);
  }
}

export async function resetAdminPasswordHandler(
  req: Request<{ id: string }, unknown, ResetAdminPasswordInput>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    await AdminService.resetAdminPassword(
      req.params.id,
      req.body.newPassword,
      req.user!.role,
    );
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Admin password reset successfully', null),
    );
  } catch (err) {
    next(err);
  }
}

export async function deleteAdminHandler(
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    await AdminService.deleteAdmin(req.params.id, req.user!.sub, req.user!.role);
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Admin deleted successfully', null),
    );
  } catch (err) {
    next(err);
  }
}

