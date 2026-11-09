import type { Request, Response, NextFunction } from 'express';
import { ZodSchema } from 'zod';
import { ApiError } from '../utils/ApiError.js';

interface ParsedRequest {
  body?:   unknown;
  params?: unknown;
  query?:  unknown;
}

/**
 * validate — generic Zod request validator middleware.
 * Schema should be shaped like:
 *   z.object({ body: ..., params: ..., query: ... })
 */
export function validate(schema: ZodSchema<ParsedRequest>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse({
      body:   req.body,
      params: req.params,
      query:  req.query,
    });

    if (!result.success) {
      const errors = result.error.flatten().fieldErrors;
      return next(ApiError.badRequest('Validation failed', [errors]));
    }

    const data = result.data as ParsedRequest;
    if (data.body   !== undefined) req.body   = data.body;
    if (data.params !== undefined) req.params = data.params as Record<string, string>;
    if (data.query  !== undefined) {
      try {
        req.query = data.query as Record<string, string>;
      } catch {
        Object.defineProperty(req, 'query', {
          value: data.query,
          writable: true,
          configurable: true,
        });
      }
    }

    next();
  };
}
