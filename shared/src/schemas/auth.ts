import { z } from 'zod';
import { TextScaleSchema, ThemePreferenceSchema } from '../enums.js';

export const passwordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters')
  .max(128, 'Password must be at most 128 characters');

export const CURRENT_PRIVACY_NOTICE_VERSION = '2026-12-01';

export const registerSchema = z
  .object({
    email: z.string().trim().email('Enter a valid email address').max(255),
    password: passwordSchema,
    fullName: z.string().trim().min(2, 'Enter your full name').max(120),
    privacyAccepted: z.literal(true, {
      error: 'Accept the privacy notice to create an account',
    }),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z.string().trim().email('Enter a valid email address').max(255),
    password: z.string().min(1, 'Enter your password').max(128),
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password').max(128),
    newPassword: passwordSchema,
  })
  .strict()
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: 'New password must be different from your current password',
    path: ['newPassword'],
  });

export const forgotPasswordSchema = z
  .object({
    email: z.string().trim().email('Enter a valid email address').max(255),
  })
  .strict();

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(16, 'Invalid reset token').max(256),
    newPassword: passwordSchema,
  })
  .strict();

export const verifyEmailSchema = z
  .object({
    token: z.string().trim().min(16, 'Invalid verification token').max(256),
  })
  .strict();

export const updateThemeSchema = z
  .object({
    themePreference: ThemePreferenceSchema,
  })
  .strict();

export const DEFAULT_ACCESSIBILITY_PREFERENCES = {
  textScale: 'standard' as const,
  reducedMotion: false,
  highContrast: false,
};

export function normalizeTextScale(value?: string | null) {
  if (value === 'large' || value === 'larger') return value;
  return 'standard' as const;
}

export const updateAccessibilityPreferencesSchema = z
  .object({
    textScale: TextScaleSchema.optional(),
    reducedMotion: z.boolean().optional(),
    highContrast: z.boolean().optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.textScale !== undefined ||
      data.reducedMotion !== undefined ||
      data.highContrast !== undefined,
    {
      message: 'Provide at least one accessibility setting to update',
    },
  );

export const deleteCandidateAccountSchema = z
  .object({
    password: z.string().min(1, 'Enter your password').max(128),
    confirmation: z.literal('DELETE MY ACCOUNT', {
      error: 'Type DELETE MY ACCOUNT exactly to confirm deletion',
    }),
  })
  .strict();

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;
export type UpdateThemeInput = z.infer<typeof updateThemeSchema>;
export type UpdateAccessibilityPreferencesInput = z.infer<
  typeof updateAccessibilityPreferencesSchema
>;
export type DeleteCandidateAccountInput = z.infer<typeof deleteCandidateAccountSchema>;
