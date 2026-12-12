import { describe, expect, it } from 'vitest';
import { changePasswordSchema, loginSchema, registerSchema } from './auth.js';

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
});
