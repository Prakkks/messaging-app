/**
 * network.ts — helpers for classifying Axios errors without disclosing server URLs.
 */

interface AxiosLike {
  isAxiosError?: boolean;
  config?: { baseURL?: string; url?: string };
  response?: { data?: { message?: string; errors?: Array<{ message?: string }> }; status?: number };
  code?: string;
  message?: string;
}

export function isNetworkError(err: unknown): boolean {
  const e = err as AxiosLike;
  return Boolean(e?.isAxiosError && !e?.response);
}

export function getApiErrorMessage(err: unknown): string {
  const e = err as AxiosLike;
  if (!e?.response) {
    return 'Unable to connect right now. Please check your internet connection and try again.';
  }
  const firstValidationMsg = Array.isArray(e.response.data?.errors)
    ? e.response.data?.errors[0]?.message
    : undefined;
  return firstValidationMsg ?? e.response.data?.message ?? 'Something went wrong. Please try again.';
}
