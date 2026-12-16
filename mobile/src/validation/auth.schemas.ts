/**
 * auth.schemas.ts — Zod validation schemas for auth forms.
 * Mirror the backend loginSchema rules so client + server are in sync.
 */

import { z } from 'zod';

// ── Login form ──────────────────────────────────────────────────────────────

export const loginFormSchema = z.object({
  username: z
    .string()
    .min(1, 'Username is required')
    .min(3, 'Username must be at least 3 characters')
    .max(30, 'Username is too long')
    .trim(),
  password: z
    .string()
    .min(1, 'Password is required')
    .min(10, 'Password must be at least 10 characters'),
});

export type LoginFormValues = z.infer<typeof loginFormSchema>;

// ── Helper: extract first error per field ───────────────────────────────────

/**
 * Given a ZodError's fieldErrors map, return the first message string per field.
 * Usage: const errs = zodFieldErrors(result.error); errs.username // "..."
 */
export function zodFieldErrors(
  error: z.ZodError,
): Record<string, string | undefined> {
  const flat = error.flatten().fieldErrors;
  const out: Record<string, string | undefined> = {};
  for (const [key, messages] of Object.entries(flat)) {
    const arr = messages as string[] | undefined;
    if (arr && arr.length > 0) out[key] = arr[0];
  }
  return out;
}
