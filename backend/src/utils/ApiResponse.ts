import { type HttpStatusCode } from './HttpStatus.js';

export interface ApiResponseShape<T> {
  success: boolean;
  statusCode: HttpStatusCode;
  message: string;
  data: T;
}

/**
 * Build a consistent JSON response envelope.
 * `success` is derived automatically from the status code range.
 */
export function apiResponse<T>(
  statusCode: HttpStatusCode,
  message: string,
  data: T,
): ApiResponseShape<T> {
  return {
    success: statusCode >= 200 && statusCode < 300,
    statusCode,
    message,
    data,
  };
}

/** Shorthand for success responses with no meaningful data payload */
export function emptyResponse(
  statusCode: HttpStatusCode,
  message: string,
): ApiResponseShape<null> {
  return apiResponse(statusCode, message, null);
}
