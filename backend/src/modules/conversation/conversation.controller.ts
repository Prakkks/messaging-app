/**
 * conversation.controller.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * HTTP request handlers for conversations and messages.
 * Maps endpoints to service methods and returns consistent ApiResponse payloads.
 */

import type { Request, Response, NextFunction } from 'express';
import { HttpStatus } from '../../utils/HttpStatus.js';
import { apiResponse } from '../../utils/ApiResponse.js';
import * as ConversationService from './conversation.service.js';
import type {
  ListConversationsQuery,
  ListMessagesQuery,
  SendMessageInput,
  UpdateConversationStatusInput,
  AssignAdminInput,
} from './conversation.schemas.js';

// ── GET /api/v1/conversations/active ─────────────────────────────────────────
export async function getActiveConversationHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const conv = await ConversationService.getOrCreateSupportConversation(req.user!.sub);
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Active conversation retrieved successfully', conv),
    );
  } catch (err) {
    next(err);
  }
}

// ── GET /api/v1/conversations/user/:userId ────────────────────────────────────
export async function getConversationWithUserHandler(
  req: Request<{ userId: string }>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const conv = await ConversationService.getConversationWithUser(
      req.user!.sub,
      req.user!.role,
      req.params.userId,
    );
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Conversation retrieved successfully', conv),
    );
  } catch (err) {
    next(err);
  }
}

// ── GET /api/v1/conversations/:id ─────────────────────────────────────────────
export async function getConversationByIdHandler(
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const conv = await ConversationService.getConversationById(
      req.params.id,
      req.user!.sub,
      req.user!.role,
    );
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Conversation retrieved successfully', conv),
    );
  } catch (err) {
    next(err);
  }
}

// ── GET /api/v1/conversations ─────────────────────────────────────────────────
export async function listConversationsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = req.query as unknown as ListConversationsQuery;
    const result = await ConversationService.listConversations(
      req.user!.sub,
      req.user!.role,
      query,
    );
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Conversations retrieved successfully', result),
    );
  } catch (err) {
    next(err);
  }
}

// ── GET /api/v1/conversations/:id/messages ───────────────────────────────────
export async function listMessagesHandler(
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = req.query as unknown as ListMessagesQuery;
    const result = await ConversationService.listMessages(
      req.params.id,
      req.user!.sub,
      req.user!.role,
      query,
    );
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Messages retrieved successfully', result),
    );
  } catch (err) {
    next(err);
  }
}

// ── POST /api/v1/conversations/:id/messages ──────────────────────────────────
export async function sendMessageHandler(
  req: Request<{ id: string }, unknown, SendMessageInput>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const message = await ConversationService.sendMessage(
      req.params.id,
      req.user!.sub,
      req.user!.role,
      req.body,
    );
    res.status(HttpStatus.CREATED).json(
      apiResponse(HttpStatus.CREATED, 'Message sent successfully', message),
    );
  } catch (err) {
    next(err);
  }
}

// ── POST /api/v1/conversations/:id/read ──────────────────────────────────────
export async function markConversationReadHandler(
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    await ConversationService.markConversationRead(
      req.params.id,
      req.user!.sub,
      req.user!.role,
    );
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Conversation marked as read', null),
    );
  } catch (err) {
    next(err);
  }
}

// ── POST /api/v1/conversations/:id/assign ────────────────────────────────────
export async function assignAdminHandler(
  req: Request<{ id: string }, unknown, AssignAdminInput>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const updated = await ConversationService.assignAdminToConversation(
      req.params.id,
      req.body.adminId,
    );
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Admin assigned successfully', updated),
    );
  } catch (err) {
    next(err);
  }
}

// ── PATCH /api/v1/conversations/:id/status ───────────────────────────────────
export async function updateConversationStatusHandler(
  req: Request<{ id: string }, unknown, UpdateConversationStatusInput>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const updated = await ConversationService.updateConversationStatus(
      req.params.id,
      req.body.status,
    );
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Conversation status updated successfully', updated),
    );
  } catch (err) {
    next(err);
  }
}

// ── GET /api/v1/conversations/stats ──────────────────────────────────────────
export async function getConversationStatsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const stats = await ConversationService.getConversationStats(req.user!.sub);
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Conversation stats retrieved successfully', stats),
    );
  } catch (err) {
    next(err);
  }
}

// ── POST /api/v1/conversations/:id/pins/:messageId ───────────────────────────
export async function pinMessageHandler(
  req: Request<{ id: string; messageId: string }>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const updated = await ConversationService.pinMessage(
      req.params.id,
      req.params.messageId,
      req.user!.sub,
    );
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Message pinned successfully', updated),
    );
  } catch (err) {
    next(err);
  }
}

// ── DELETE /api/v1/conversations/:id/pins/:messageId ─────────────────────────
export async function unpinMessageHandler(
  req: Request<{ id: string; messageId: string }>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const updated = await ConversationService.unpinMessage(
      req.params.id,
      req.params.messageId,
    );
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Message unpinned successfully', updated),
    );
  } catch (err) {
    next(err);
  }
}

// ── DELETE /api/v1/conversations/:id/messages/:messageId ────────────────────
export async function deleteMessageHandler(
  req: Request<{ id: string; messageId: string }>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await ConversationService.deleteMessageForEveryone(
      req.params.id,
      req.params.messageId,
      req.user!.sub,
      req.user!.role,
    );
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Message deleted successfully', result),
    );
  } catch (err) {
    next(err);
  }
}

