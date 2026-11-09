/**
 * api.types.ts — Generic API response envelope types.
 * Used for typing Express responses consistently.
 */

export interface ApiSuccessResponse<T> {
  success: true;
  data:    T;
}

export interface ApiErrorResponse {
  success: false;
  message: string;
  errors?: unknown[];
}
