import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { ApiError } from '../utils/ApiError.js';
import { HttpStatus } from '../utils/HttpStatus.js';
import { env } from '../config/env.js';

const TAG = '\x1b[31m[ErrorHandler]\x1b[0m';
const DIM = '\x1b[2m';
const RESET = '\x1b[0m';

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  next: NextFunction,
): void {

  // --- Zod validation errors ---
  if (err instanceof ZodError) {
    const fieldErrors = err.flatten().fieldErrors;
    console.log(`${TAG} ZodError on ${req.method} ${req.originalUrl}:`);
    console.log(`  ${DIM}fields:${RESET}`, JSON.stringify(fieldErrors));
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
    console.log(`${TAG} ApiError ${err.statusCode} on ${req.method} ${req.originalUrl}: "${err.message}"`);
    if (err.errors) {
      console.log(`  ${DIM}errors:${RESET}`, JSON.stringify(err.errors));
    }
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
    console.log(`${TAG} CastError on ${req.method} ${req.originalUrl}: ${err.message}`);
    res.status(HttpStatus.BAD_REQUEST).json({
      success: false,
      statusCode: HttpStatus.BAD_REQUEST,
      message: 'Invalid resource identifier',
    });
    return;
  }

  // --- Mongoose ValidationError ---
  if (err.name === 'ValidationError') {
    console.log(`${TAG} MongooseValidationError on ${req.method} ${req.originalUrl}: ${err.message}`);
    res.status(HttpStatus.UNPROCESSABLE_ENTITY).json({
      success: false,
      statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      message: 'Database validation failed',
      errors: err.message,
    });
    return;
  }

  // --- Unknown / unhandled errors ---
  const isDev = env.NODE_ENV === 'development';
  console.error(`${TAG} UNHANDLED ERROR on ${req.method} ${req.originalUrl}:`);
  console.error(`  name:    ${err.name}`);
  console.error(`  message: ${err.message}`);
  if (isDev && err.stack) {
    console.error(`  stack:\n${err.stack}`);
  }

  res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
    success: false,
    statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
    message: 'Internal server error',
    ...(isDev ? { stack: err.stack } : {}),
  });
}
