import { describe, expect, it } from 'vitest';
import {
  MANDATORY_IN_APP_NOTIFICATION_CATEGORIES,
  updateInAppNotificationPreferencesSchema,
} from './notificationPrefs.js';

describe('in-app notification preferences schema', () => {
  it('accepts valid category updates and keeps security notices enabled', () => {
    const parsed = updateInAppNotificationPreferencesSchema.safeParse({
      preferences: [
        { category: 'INTERVIEWS', enabled: false },
        { category: 'MESSAGES', enabled: true },
        { category: 'STATUS_CHANGES', enabled: false },
        { category: 'ALERTS', enabled: true },
        { category: 'SECURITY_ACCOUNT', enabled: true },
      ],
    });
    expect(parsed.success).toBe(true);
    expect(MANDATORY_IN_APP_NOTIFICATION_CATEGORIES.has('SECURITY_ACCOUNT')).toBe(true);
  });

  it('rejects turning off mandatory security and account notices', () => {
    const parsed = updateInAppNotificationPreferencesSchema.safeParse({
      preferences: [{ category: 'SECURITY_ACCOUNT', enabled: false }],
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues[0]?.message).toBe(
        'Security and account notices cannot be turned off',
      );
      expect(parsed.error.issues[0]?.path.join('.')).toBe('preferences.0.enabled');
    }
  });

  it('rejects duplicate categories and unknown fields', () => {
    const dup = updateInAppNotificationPreferencesSchema.safeParse({
      preferences: [
        { category: 'ALERTS', enabled: true },
        { category: 'ALERTS', enabled: false },
      ],
    });
    expect(dup.success).toBe(false);

    const extra = updateInAppNotificationPreferencesSchema.safeParse({
      preferences: [{ category: 'MESSAGES', enabled: true }],
      userId: 'other-user',
    });
    expect(extra.success).toBe(false);
  });
});
