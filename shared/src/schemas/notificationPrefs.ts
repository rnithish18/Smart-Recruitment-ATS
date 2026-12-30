import '../zodCompat.js';
import { z } from 'zod';

export const InAppNotificationPreferenceCategorySchema = z.enum([
  'INTERVIEWS',
  'MESSAGES',
  'STATUS_CHANGES',
  'ALERTS',
  'SECURITY_ACCOUNT',
]);
export type InAppNotificationPreferenceCategory = z.infer<
  typeof InAppNotificationPreferenceCategorySchema
>;

export const MANDATORY_IN_APP_NOTIFICATION_CATEGORIES = new Set<InAppNotificationPreferenceCategory>(
  ['SECURITY_ACCOUNT'],
);

export const IN_APP_PREF_STORAGE_KEYS: Record<InAppNotificationPreferenceCategory, string> = {
  INTERVIEWS: 'IN_APP_INTERVIEWS',
  MESSAGES: 'IN_APP_MESSAGES',
  STATUS_CHANGES: 'IN_APP_STATUS_CHANGES',
  ALERTS: 'IN_APP_ALERTS',
  SECURITY_ACCOUNT: 'IN_APP_SECURITY_ACCOUNT',
};

export const IN_APP_NOTIFICATION_CATEGORY_META: Record<
  InAppNotificationPreferenceCategory,
  { label: string; description: string; locked: boolean }
> = {
  INTERVIEWS: {
    label: 'Interviews and slot updates',
    description: 'In-app reminders for scheduled interviews, slot proposals, and schedule changes.',
    locked: false,
  },
  MESSAGES: {
    label: 'Messages and referrals',
    description: 'In-app alerts when candidates or hiring teams send a message or referral update.',
    locked: false,
  },
  STATUS_CHANGES: {
    label: 'Application status changes',
    description:
      'In-app notices when an application stage changes, concludes, or receives reference feedback.',
    locked: false,
  },
  ALERTS: {
    label: 'Saved search alerts and deadlines',
    description:
      'In-app matches for saved job searches and approaching application closing dates.',
    locked: false,
  },
  SECURITY_ACCOUNT: {
    label: 'Security and account notices',
    description:
      'Required notices for verification, onboarding compliance, and job approvals. Cannot be turned off.',
    locked: true,
  },
};

export const updateInAppNotificationPreferencesSchema = z
  .object({
    preferences: z
      .array(
        z
          .object({
            category: InAppNotificationPreferenceCategorySchema,
            enabled: z.boolean(),
          })
          .strict(),
      )
      .min(1, 'Provide at least one preference')
      .max(10)
      .superRefine((items, ctx) => {
        const seen = new Set<InAppNotificationPreferenceCategory>();
        items.forEach((item, idx) => {
          if (seen.has(item.category)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'Duplicate notification category',
              path: [idx, 'category'],
            });
          }
          seen.add(item.category);
          if (
            MANDATORY_IN_APP_NOTIFICATION_CATEGORIES.has(item.category) &&
            item.enabled === false
          ) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'Security and account notices cannot be turned off',
              path: [idx, 'enabled'],
            });
          }
        });
      }),
  })
  .strict();

export type UpdateInAppNotificationPreferencesInput = z.infer<
  typeof updateInAppNotificationPreferencesSchema
>;
