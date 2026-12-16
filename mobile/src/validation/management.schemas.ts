/**
 * management.schemas.ts — Zod Validation Schemas for Customer, Admin & Profile Management.
 *
 * Rules:
 *  - Mandatory Zod schemas for all forms.
 *  - Inline field errors (no generic toast for field validation).
 *  - Input sanitization & injection protection.
 *  - Strict password rules & match validation.
 */

import { z } from 'zod';

// ── Regex Helpers for Input Sanitization ─────────────────────────────────────
// Disallow dangerous control characters, script tags, and MongoDB injection operators
const INJECTION_PATTERN = /[<>$`\0]/;

function sanitizeString(val: string): string {
  return val.replace(/[<>$`\0]/g, '').trim();
}

// ── 1. Create Customer Form Schema ───────────────────────────────────────────
export const createCustomerFormSchema = z.object({
  name: z
    .string({ required_error: 'Full name is required' })
    .trim()
    .min(2, 'Full name must be at least 2 characters')
    .max(50, 'Full name cannot exceed 50 characters')
    .refine((val) => !INJECTION_PATTERN.test(val), {
      message: 'Name contains invalid characters',
    }),
  customerId: z
    .string()
    .trim()
    .optional()
    .refine(
      (val) => !val || /^[A-Za-z0-9_-]{3,20}$/.test(val),
      'Customer ID must be 3-20 alphanumeric characters, hyphens, or underscores',
    ),
  password: z
    .string({ required_error: 'Initial password is required' })
    .min(10, 'Password must be at least 10 characters')
    .max(100, 'Password is too long'),
  email: z
    .string()
    .trim()
    .optional()
    .refine(
      (val) => !val || z.string().email().safeParse(val).success,
      'Please enter a valid email address',
    ),
  adminNotes: z
    .string()
    .trim()
    .max(2000, 'Admin notes cannot exceed 2000 characters')
    .optional(),
});

export type CreateCustomerFormValues = z.infer<typeof createCustomerFormSchema>;

// ── 2. Create Admin Form Schema ──────────────────────────────────────────────
export const createAdminFormSchema = z.object({
  name: z
    .string({ required_error: 'Full name is required' })
    .trim()
    .min(2, 'Full name must be at least 2 characters')
    .max(80, 'Full name cannot exceed 80 characters')
    .refine((val) => !INJECTION_PATTERN.test(val), {
      message: 'Name contains invalid characters',
    }),
  username: z
    .string({ required_error: 'Username is required' })
    .trim()
    .toLowerCase()
    .min(3, 'Username must be at least 3 characters')
    .max(30, 'Username cannot exceed 30 characters')
    .regex(/^[a-z0-9_.-]+$/, 'Username may only contain lowercase letters, numbers, dots, and dashes'),
  password: z
    .string({ required_error: 'Password is required' })
    .min(10, 'Admin password must be at least 10 characters for operational security')
    .max(100, 'Password is too long'),
  email: z
    .string()
    .trim()
    .optional()
    .refine(
      (val) => !val || z.string().email().safeParse(val).success,
      'Please enter a valid email address',
    ),
});

export type CreateAdminFormValues = z.infer<typeof createAdminFormSchema>;

// ── 3. Edit Profile Form Schema ──────────────────────────────────────────────
export const editProfileFormSchema = z.object({
  displayName: z
    .string({ required_error: 'Display name is required' })
    .trim()
    .min(2, 'Display name must be at least 2 characters')
    .max(80, 'Display name cannot exceed 80 characters')
    .refine((val) => !INJECTION_PATTERN.test(val), {
      message: 'Display name contains invalid characters',
    }),
  email: z
    .string()
    .trim()
    .optional()
    .refine(
      (val) => !val || z.string().email().safeParse(val).success,
      'Please enter a valid email address',
    ),
});

export type EditProfileFormValues = z.infer<typeof editProfileFormSchema>;

// ── 4. Change Password Form Schema ───────────────────────────────────────────
export const changePasswordFormSchema = z
  .object({
    oldPassword: z
      .string({ required_error: 'Current password is required' })
      .min(1, 'Current password is required'),
    newPassword: z
      .string({ required_error: 'New password is required' })
      .min(10, 'New password must be at least 10 characters')
      .max(100, 'Password is too long'),
    confirmPassword: z
      .string({ required_error: 'Please confirm your new password' })
      .min(1, 'Please confirm your new password'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })
  .refine((data) => data.oldPassword !== data.newPassword, {
    message: 'New password cannot be the same as your current password',
    path: ['newPassword'],
  });

export type ChangePasswordFormValues = z.infer<typeof changePasswordFormSchema>;

// ── 5. Reset User Password Form Schema (Admin / Super Admin action) ─────────
export const resetUserPasswordFormSchema = z
  .object({
    newPassword: z
      .string({ required_error: 'New password is required' })
      .min(10, 'Password must be at least 10 characters')
      .max(100, 'Password is too long'),
    confirmPassword: z
      .string({ required_error: 'Please confirm password' })
      .min(1, 'Please confirm password'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export type ResetUserPasswordFormValues = z.infer<typeof resetUserPasswordFormSchema>;

// ── Helper: Extract Field Errors ─────────────────────────────────────────────
export type FormFieldErrors = Record<string, string>;

export function getZodFieldErrors<T = any>(error: z.ZodError): FormFieldErrors {
  const errors: FormFieldErrors = {};
  for (const issue of error.issues) {
    const fieldName = (issue.path[0] as string) || '_general';
    if (!errors[fieldName]) {
      errors[fieldName] = issue.message;
    }
  }
  return errors;
}
