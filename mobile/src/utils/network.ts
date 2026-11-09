/**
 * network.ts — helpers for classifying Axios errors.
 * Keeps error-handling logic out of the store and screens.
 */

interface AxiosLike {
  isAxiosError?: boolean;
  config?: { baseURL?: string; url?: string };
  response?: { data?: { message?: string; errors?: Array<{ message?: string }> }; status?: number };
  code?: string;
  message?: string;
}

/**
 * Returns true when the request never received an HTTP response
 * (no internet, refused connection, timeout, DNS failure, etc.).
 */
export function isNetworkError(err: unknown): boolean {
  const e = err as AxiosLike;
  return Boolean(e?.isAxiosError && !e?.response);
}

/**
 * Returns a user-friendly message string from any Axios or runtime error.
 * - HTTP error  → exact backend `message` field (e.g. "Invalid username or password")
 * - Network err → friendly connection hint (with target URL in __DEV__)
 * - Runtime err → actual error message instead of masking as network failure
 */
export function getApiErrorMessage(err: unknown): string {
  const e = err as AxiosLike;
  if (!e?.response) {
    if (e?.isAxiosError || e?.config) {
      const target = __DEV__ && e?.config?.baseURL ? ` (${e.config.baseURL})` : '';
      return `Cannot reach the server${target}. Make sure you are connected to the internet.`;
    }
    if (typeof e?.message === 'string' && e.message.trim().length > 0) {
      return e.message;
    }
    return 'Cannot reach the server. Make sure you are connected to the internet.';
  }
  const firstValidationMsg = Array.isArray(e.response.data?.errors)
    ? e.response.data?.errors[0]?.message
    : undefined;
  return firstValidationMsg ?? e.response.data?.message ?? 'Something went wrong. Please try again.';
}
