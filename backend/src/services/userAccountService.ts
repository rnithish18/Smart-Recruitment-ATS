import {
  IN_APP_NOTIFICATION_CATEGORY_META,
  IN_APP_PREF_STORAGE_KEYS,
  InAppNotificationPreferenceCategorySchema,
  MANDATORY_IN_APP_NOTIFICATION_CATEGORIES,
  NOTIFICATION_EVENT_LABELS,
  NotificationEventTypeSchema,
  normalizeTextScale,
  type AccessibilityPreferences,
  type LanguageCode,
  type ThemePreference,
  type UpdateAccessibilityPreferencesInput,
  type UpdateInAppNotificationPreferencesInput,
  type UpdateNotificationPreferencesInput,
} from '@ats/shared';
import { prisma } from '../db/prisma.js';
import { badRequest, notFound, unauthorized } from '../utils/errors.js';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getNotificationPreferences(userId: string) {
  const rows = await prisma.userNotificationPreference.findMany({
    where: { userId },
  });
  const map = new Map(rows.map((r) => [r.eventType, r.enabled]));
  return NotificationEventTypeSchema.options.map((eventType) => ({
    eventType,
    label: NOTIFICATION_EVENT_LABELS[eventType].label,
    description: NOTIFICATION_EVENT_LABELS[eventType].description,
    enabled: map.get(eventType) ?? true,
  }));
}

export async function updateNotificationPreferences(
  userId: string,
  input: UpdateNotificationPreferencesInput,
) {
  await prisma.$transaction(async (tx) => {
    for (const item of input.preferences) {
      await tx.userNotificationPreference.upsert({
        where: { userId_eventType: { userId, eventType: item.eventType } },
        update: { enabled: item.enabled },
        create: { userId, eventType: item.eventType, enabled: item.enabled },
      });
    }
  });
  return getNotificationPreferences(userId);
}

export async function getInAppNotificationPreferences(userId: string) {
  const storageKeys = Object.values(IN_APP_PREF_STORAGE_KEYS);
  const rows = await prisma.userNotificationPreference.findMany({
    where: { userId, eventType: { in: storageKeys } },
  });
  const byKey = new Map(rows.map((r) => [r.eventType, r.enabled]));

  return InAppNotificationPreferenceCategorySchema.options.map((category) => {
    const meta = IN_APP_NOTIFICATION_CATEGORY_META[category];
    const locked = MANDATORY_IN_APP_NOTIFICATION_CATEGORIES.has(category) || meta.locked;
    const key = IN_APP_PREF_STORAGE_KEYS[category];
    return {
      category,
      label: meta.label,
      description: meta.description,
      locked,
      enabled: locked ? true : (byKey.get(key) ?? true),
    };
  });
}

export async function updateInAppNotificationPreferences(
  userId: string,
  input: UpdateInAppNotificationPreferencesInput,
) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
  if (!user) throw unauthorized();

  for (const item of input.preferences) {
    if (MANDATORY_IN_APP_NOTIFICATION_CATEGORIES.has(item.category) && !item.enabled) {
      throw badRequest('Security and account notices cannot be turned off');
    }
  }

  await prisma.$transaction(async (tx) => {
    for (const item of input.preferences) {
      const storageKey = IN_APP_PREF_STORAGE_KEYS[item.category];
      const enabled = MANDATORY_IN_APP_NOTIFICATION_CATEGORIES.has(item.category)
        ? true
        : item.enabled;
      await tx.userNotificationPreference.upsert({
        where: { userId_eventType: { userId, eventType: storageKey } },
        update: { enabled },
        create: { userId, eventType: storageKey, enabled },
      });
    }
  });

  return getInAppNotificationPreferences(userId);
}

export async function updateUserThemePreference(userId: string, themePreference: ThemePreference) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
  if (!user) throw unauthorized();
  const updated = await prisma.user.update({
    where: { id: userId },
    data: { themePreference },
    select: { themePreference: true },
  });
  return { themePreference: updated.themePreference as ThemePreference };
}

export async function updateUserSidebarPreference(userId: string, collapsed: boolean) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
  if (!user) throw unauthorized();
  const updated = await prisma.user.update({
    where: { id: userId },
    data: { sidebarCollapsed: collapsed },
    select: { sidebarCollapsed: true },
  });
  return { sidebarCollapsed: updated.sidebarCollapsed };
}

export async function updateUserLanguagePreference(userId: string, language: LanguageCode) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
  if (!user) throw unauthorized();
  const updated = await prisma.user.update({
    where: { id: userId },
    data: { preferredLanguage: language },
    select: { preferredLanguage: true },
  });
  return { preferredLanguage: (updated.preferredLanguage === 'hi' ? 'hi' : 'en') as LanguageCode };
}

export async function getUserAccessibilityPreferences(
  userId: string,
): Promise<{ accessibility: AccessibilityPreferences }> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { textScale: true, reducedMotion: true, highContrast: true },
  });
  if (!user) throw unauthorized();
  return {
    accessibility: {
      textScale: normalizeTextScale(user.textScale),
      reducedMotion: Boolean(user.reducedMotion),
      highContrast: Boolean(user.highContrast),
    },
  };
}

export async function updateUserAccessibilityPreferences(
  userId: string,
  input: UpdateAccessibilityPreferencesInput,
): Promise<{ accessibility: AccessibilityPreferences }> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
  if (!user) throw unauthorized();
  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      ...(input.textScale !== undefined ? { textScale: input.textScale } : {}),
      ...(input.reducedMotion !== undefined ? { reducedMotion: input.reducedMotion } : {}),
      ...(input.highContrast !== undefined ? { highContrast: input.highContrast } : {}),
    },
    select: { textScale: true, reducedMotion: true, highContrast: true },
  });
  return {
    accessibility: {
      textScale: normalizeTextScale(updated.textScale),
      reducedMotion: Boolean(updated.reducedMotion),
      highContrast: Boolean(updated.highContrast),
    },
  };
}

export async function listInAppNotifications(userId: string, page = 1, pageSize = 20) {
  const safePage = Math.max(1, page);
  const safePageSize = Math.min(100, Math.max(1, pageSize));

  const [total, unreadCount, rows] = await Promise.all([
    prisma.inAppNotification.count({ where: { userId } }),
    prisma.inAppNotification.count({ where: { userId, readAt: null } }),
    prisma.inAppNotification.findMany({
      where: { userId },
      orderBy: [{ readAt: 'asc' }, { createdAt: 'desc' }],
      skip: (safePage - 1) * safePageSize,
      take: safePageSize,
    }),
  ]);

  return {
    data: rows.map((n) => ({
      id: n.id,
      kind: n.kind,
      title: n.title,
      detail: n.detail,
      body: n.detail,
      href: n.href,
      linkUrl: n.href,
      readAt: n.readAt?.toISOString() ?? null,
      createdAt: n.createdAt.toISOString(),
    })),
    unreadCount,
    page: safePage,
    pageSize: safePageSize,
    total,
  };
}

export async function markInAppNotificationRead(userId: string, notificationId: string) {
  if (!UUID_REGEX.test(notificationId)) {
    throw notFound('Notification not found');
  }
  const existing = await prisma.inAppNotification.findFirst({
    where: { id: notificationId, userId },
  });
  if (!existing) {
    throw notFound('Notification not found');
  }

  const updated = existing.readAt
    ? existing
    : await prisma.inAppNotification.update({
        where: { id: existing.id },
        data: { readAt: new Date() },
      });

  return {
    id: updated.id,
    kind: updated.kind,
    title: updated.title,
    detail: updated.detail,
    href: updated.href,
    readAt: updated.readAt?.toISOString() ?? null,
    createdAt: updated.createdAt.toISOString(),
  };
}

export async function markAllInAppNotificationsRead(userId: string) {
  const res = await prisma.inAppNotification.updateMany({
    where: { userId, readAt: null },
    data: { readAt: new Date() },
  });
  return { markedCount: res.count };
}
