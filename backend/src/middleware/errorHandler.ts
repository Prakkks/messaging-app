import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { ApiError } from '../utils/ApiError.js';
import { HttpStatus } from '../utils/HttpStatus.js';

export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  // --- Zod validation errors ---
  if (err instanceof ZodError) {
    const fieldErrors = err.flatten().fieldErrors;
    res.status(HttpStatus.BAD_REQUEST).json({
      success: false,
      statusCode: HttpStatus.BAD_REQUEST,
      message: 'Validation error',
      errors: fieldErrors,
    });
    return;
  }

  // --- Known operational API errors ---
  if (err instanceof ApiError) {
    res.status(err.statusCode).json({
      success: false,
      statusCode: err.statusCode,
      message: err.message,
      ...(err.errors ? { errors: err.errors } : {}),
    });
    return;
  }

  // --- Mongoose CastError (invalid ObjectId, etc.) ---
  if (err.name === 'CastError') {
    res.status(HttpStatus.BAD_REQUEST).json({
      success: false,
      statusCode: HttpStatus.BAD_REQUEST,
      message: 'Invalid resource identifier',
    });
    return;
  }

  // --- Mongoose ValidationError ---
  if (err.name === 'ValidationError') {
    res.status(HttpStatus.UNPROCESSABLE_ENTITY).json({
      success: false,
      statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      message: 'Database validation failed',
    });
    return;
  }

  // --- Unknown / unhandled errors ---
  res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
    success: false,
    statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
    message: 'Internal server error',
  });
}
