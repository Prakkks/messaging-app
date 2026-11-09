/**
 * api.types.ts — Generic API envelope types.
 * Every backend response is wrapped in { success, data } or { success, message }.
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
