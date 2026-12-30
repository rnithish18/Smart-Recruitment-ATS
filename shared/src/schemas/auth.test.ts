import { describe, expect, it } from 'vitest';
import {
  changePasswordSchema,
  loginSchema,
  registerSchema,
  updateAccessibilityPreferencesSchema,
} from './auth.js';

describe('Auth schemas', () => {
  it('accepts valid candidate registration with privacy consent and rejects missing consent', () => {
    const missingConsent = registerSchema.safeParse({
      email: 'asha@example.com',
      password: 'StrongPassword123',
      fullName: 'Asha Nair',
    });
    expect(missingConsent.success).toBe(false);

    const res = registerSchema.safeParse({
      email: 'asha@example.com',
      password: 'StrongPassword123',
      fullName: 'Asha Nair',
      privacyAccepted: true,
    });
    expect(res.success).toBe(true);
  });

  it('rejects unknown fields on registration', () => {
    const res = registerSchema.safeParse({
      email: 'asha@example.com',
      password: 'StrongPassword123',
      fullName: 'Asha Nair',
      privacyAccepted: true,
      roleCode: 'ADMIN',
    });
    expect(res.success).toBe(false);
  });

  it('rejects passwords shorter than 10 characters', () => {
    const res = loginSchema.safeParse({
      email: 'asha@example.com',
      password: '',
    });
    expect(res.success).toBe(false);

    const cp = changePasswordSchema.safeParse({
      currentPassword: 'OldPassword123',
      newPassword: 'short',
    });
    expect(cp.success).toBe(false);
  });

  it('validates accessibility preferences updates strictly', () => {
    expect(
      updateAccessibilityPreferencesSchema.safeParse({
        textScale: 'large',
        reducedMotion: true,
        highContrast: true,
      }).success,
    ).toBe(true);
    expect(updateAccessibilityPreferencesSchema.safeParse({ textScale: 'larger' }).success).toBe(
      true,
    );
    expect(updateAccessibilityPreferencesSchema.safeParse({}).success).toBe(false);
    expect(updateAccessibilityPreferencesSchema.safeParse({ textScale: 'huge' }).success).toBe(false);
    expect(
      updateAccessibilityPreferencesSchema.safeParse({
        reducedMotion: true,
        extraFlag: true,
      }).success,
    ).toBe(false);
  });
});
