import type { Request, Response, NextFunction } from 'express';
import * as broadcastService from './broadcast.service.js';
import { apiResponse } from '../../utils/ApiResponse.js';
import { HttpStatus } from '../../utils/HttpStatus.js';

export async function listBroadcastGroupsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const callerId = req.user!.sub;
    const groups = await broadcastService.listBroadcastGroups(callerId);
    res.status(HttpStatus.OK).json(apiResponse(HttpStatus.OK, 'Broadcast groups retrieved', groups));
  } catch (err) {
    next(err);
  }
}

export async function createBroadcastGroupHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const callerId = req.user!.sub;
    const group = await broadcastService.createBroadcastGroup(callerId, req.body);
    res.status(HttpStatus.CREATED).json(apiResponse(HttpStatus.CREATED, 'Broadcast group created', group));
  } catch (err) {
    next(err);
  }
}

export async function updateBroadcastGroupHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const callerId = req.user!.sub;
    const id = req.params.id as string;
    const updated = await broadcastService.updateBroadcastGroup(id, callerId, req.body);
    res.status(HttpStatus.OK).json(apiResponse(HttpStatus.OK, 'Broadcast group updated', updated));
  } catch (err) {
    next(err);
  }
}

export async function deleteBroadcastGroupHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const callerId = req.user!.sub;
    const id = req.params.id as string;
    await broadcastService.deleteBroadcastGroup(id, callerId);
    res.status(HttpStatus.OK).json(apiResponse(HttpStatus.OK, 'Broadcast group deleted', { id }));
  } catch (err) {
    next(err);
  }
}

export async function listBroadcastHistoryHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const page = req.query.page ? Number(req.query.page) : 1;
    const limit = req.query.limit ? Number(req.query.limit) : 15;
    const channel = typeof req.query.channel === 'string' ? req.query.channel : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const history = await broadcastService.listBroadcastHistory({ page, limit, channel, status });
    res.status(HttpStatus.OK).json(apiResponse(HttpStatus.OK, 'Broadcast history retrieved', history));
  } catch (err) {
    next(err);
  }
}

export async function deleteBroadcastHistoryHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const id = req.params.id as string;
    await broadcastService.deleteBroadcastHistory(id);
    res.status(HttpStatus.OK).json(apiResponse(HttpStatus.OK, 'Broadcast history item deleted', { id }));
  } catch (err) {
    next(err);
  }
}

export async function sendBroadcastMessageHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const callerId = req.user!.sub;
    const result = await broadcastService.sendBroadcastMessage(callerId, req.body);
    res.status(HttpStatus.OK).json(apiResponse(HttpStatus.OK, 'Broadcast message dispatched successfully', result));
  } catch (err) {
    next(err);
  }
}
