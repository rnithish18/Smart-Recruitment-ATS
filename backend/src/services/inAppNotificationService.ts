import {
  IN_APP_PREF_STORAGE_KEYS,
  MANDATORY_IN_APP_NOTIFICATION_CATEGORIES,
  type InAppNotificationKind,
  type InAppNotificationPreferenceCategory,
} from '@ats/shared';
import type { Prisma } from '@prisma/client';
import { prisma } from '../db/prisma.js';

type DbClient = Prisma.TransactionClient | typeof prisma;

export interface InAppNotificationPayload {
  userId: string;
  kind: InAppNotificationKind;
  title: string;
  detail: string;
  href: string;
}

/**
 * Checks the user's in-app notification preference for the given category before
 * inserting a notification. Mandatory security/account notices always deliver.
 */
export async function deliverInAppNotification(
  db: DbClient,
  category: InAppNotificationPreferenceCategory,
  payload: InAppNotificationPayload,
): Promise<boolean> {
  if (!MANDATORY_IN_APP_NOTIFICATION_CATEGORIES.has(category)) {
    const pref = await db.userNotificationPreference.findUnique({
      where: {
        userId_eventType: {
          userId: payload.userId,
          eventType: IN_APP_PREF_STORAGE_KEYS[category],
        },
      },
      select: { enabled: true },
    });
    if (pref && !pref.enabled) {
      return false;
    }
  }

  await db.inAppNotification.create({ data: payload });
  return true;
}

/**
 * Batch-delivers in-app notifications for a single category while respecting each
 * recipient's opt-out preference in a single query.
 */
export async function deliverInAppNotifications(
  db: DbClient,
  category: InAppNotificationPreferenceCategory,
  items: InAppNotificationPayload[],
): Promise<number> {
  if (items.length === 0) return 0;

  if (MANDATORY_IN_APP_NOTIFICATION_CATEGORIES.has(category)) {
    const res = await db.inAppNotification.createMany({ data: items });
    return res.count;
  }

  const recipientIds = Array.from(new Set(items.map((item) => item.userId)));
  const disabledPrefs = await db.userNotificationPreference.findMany({
    where: {
      userId: { in: recipientIds },
      eventType: IN_APP_PREF_STORAGE_KEYS[category],
      enabled: false,
    },
    select: { userId: true },
  });

  const disabledUsers = new Set(disabledPrefs.map((row) => row.userId));
  const allowed = items.filter((item) => !disabledUsers.has(item.userId));
  if (allowed.length === 0) return 0;

  const res = await db.inAppNotification.createMany({ data: allowed });
  return res.count;
}
