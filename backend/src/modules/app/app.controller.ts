import type { Request, Response, NextFunction } from 'express';
import { HttpStatus } from '../../utils/HttpStatus.js';
import { apiResponse } from '../../utils/ApiResponse.js';
import * as AppService from './app.service.js';

export async function getAppInitHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const initData = await AppService.getAppInit(req.user!.sub, req.user!.role);
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'App initialized successfully', initData),
    );
  } catch (err) {
    next(err);
  }
}

export async function getCompanySettingsHandler(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const settings = await AppService.getCompanySettings();
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Company settings retrieved successfully', settings),
    );
  } catch (err) {
    next(err);
  }
}

export async function updateCompanySettingsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const updated = await AppService.updateCompanySettings(req.user!.sub, req.body);
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Company settings updated successfully', updated),
    );
  } catch (err) {
    next(err);
  }
}

