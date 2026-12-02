import { z } from 'zod';

export const passwordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters')
  .max(128, 'Password must be at most 128 characters');

export const registerSchema = z
  .object({
    email: z.string().trim().email('Enter a valid email address').max(255),
    password: passwordSchema,
    fullName: z.string().trim().min(2, 'Enter your full name').max(120),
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

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
