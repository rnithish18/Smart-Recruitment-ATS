import { describe, expect, it } from 'vitest';
import {
  deleteCandidateAccountSchema,
  forgotPasswordSchema,
  jobAlertSchema,
  resetPasswordSchema,
  transitionApplicationSchema,
  updateJobAlertSchema,
  updateNotificationPreferencesSchema,
  updateResumeSchema,
  updateThemeSchema,
} from '../index.js';

describe('Level 2 Schemas (#8-#17)', () => {
  it('validates forgot/reset password, email verification, theme, and account deletion strictly', () => {
    expect(forgotPasswordSchema.safeParse({ email: 'user@example.com' }).success).toBe(true);
    expect(forgotPasswordSchema.safeParse({ email: 'bad' }).success).toBe(false);
    expect(
      resetPasswordSchema.safeParse({ token: 'a'.repeat(32), newPassword: 'StrongPassword!2026' })
        .success,
    ).toBe(true);
    expect(resetPasswordSchema.safeParse({ token: 'short', newPassword: '123' }).success).toBe(false);
    expect(updateThemeSchema.safeParse({ themePreference: 'dark' }).success).toBe(true);
    expect(updateThemeSchema.safeParse({ themePreference: 'neon' }).success).toBe(false);
    expect(
      deleteCandidateAccountSchema.safeParse({
        password: 'DemoPass!2026',
        confirmation: 'DELETE MY ACCOUNT',
      }).success,
    ).toBe(true);
    expect(
      deleteCandidateAccountSchema.safeParse({
        password: 'DemoPass!2026',
        confirmation: 'delete',
      }).success,
    ).toBe(false);
  });

  it('validates notification preferences, resume version updates, job alerts, and rejection codes', () => {
    expect(
      updateNotificationPreferencesSchema.safeParse({
        preferences: [{ eventType: 'INTERVIEW_SCHEDULED', enabled: false }],
      }).success,
    ).toBe(true);

    expect(
      updateResumeSchema.safeParse({ label: 'Backend Resume', isDefault: true }).success,
    ).toBe(true);
    expect(updateResumeSchema.safeParse({ label: 'x', unknown: 1 }).success).toBe(false);

    expect(
      jobAlertSchema.safeParse({
        label: 'Remote TypeScript',
        workMode: 'REMOTE',
        employmentType: 'FULL_TIME',
        skills: ['TypeScript', 'Node.js'],
      }).success,
    ).toBe(true);
    expect(jobAlertSchema.safeParse({ label: 'No Filters Only Label' }).success).toBe(false);
    expect(updateJobAlertSchema.safeParse({ isActive: false }).success).toBe(true);
    expect(updateJobAlertSchema.safeParse({ label: 'Renamed alert', isActive: true }).success).toBe(true);
    expect(updateJobAlertSchema.safeParse({}).success).toBe(false);
    expect(updateJobAlertSchema.safeParse({ isActive: false, userId: 'abc' }).success).toBe(false);

    expect(
      transitionApplicationSchema.safeParse({
        toStatus: 'REJECTED',
        version: 1,
        rejectionReasonCode: 'SKILLS_MISMATCH',
      }).success,
    ).toBe(true);
    expect(
      transitionApplicationSchema.safeParse({
        toStatus: 'REJECTED',
        version: 1,
      }).success,
    ).toBe(false);
  });
});
