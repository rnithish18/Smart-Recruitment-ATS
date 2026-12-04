import crypto from 'node:crypto';
import argon2 from 'argon2';
import { prisma } from '../db/prisma.js';
import { conflict, forbidden, notFound } from '../utils/errors.js';

function generateTempPassword(): string {
  return `Tmp!${crypto.randomBytes(8).toString('base64url')}`;
}

export async function listCompanyUsers(companyId: string | null) {
  if (!companyId) throw forbidden();
  const users = await prisma.user.findMany({
    where: { companyId },
    select: {
      id: true,
      email: true,
      fullName: true,
      roleCode: true,
      isActive: true,
      mustChangePassword: true,
      lastLoginAt: true,
      createdAt: true,
    },
    orderBy: [{ isActive: 'desc' }, { fullName: 'asc' }],
  });
  return { data: users };
}

export async function createStaffUser(
  companyId: string | null,
  actorId: string,
  input: { email: string; fullName: string; roleCode: 'ADMIN' | 'HR' },
) {
  if (!companyId) throw forbidden();
  const normalizedEmail = input.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) {
    throw conflict('An account with this email already exists');
  }

  const temporaryPassword = generateTempPassword();
  const passwordHash = await argon2.hash(temporaryPassword, { type: argon2.argon2id });

  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        email: normalizedEmail,
        passwordHash,
        fullName: input.fullName.trim(),
        roleCode: input.roleCode,
        companyId,
        isActive: true,
        mustChangePassword: true,
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        roleCode: true,
        isActive: true,
        mustChangePassword: true,
        createdAt: true,
      },
    });

    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'STAFF_USER_CREATED',
        entityType: 'user',
        entityId: created.id,
        details: { roleCode: created.roleCode },
      },
    });
    return created;
  });

  // Temporary password returned once and never emailed or logged
  return { user, temporaryPassword };
}

export async function updateStaffUser(
  companyId: string | null,
  actorId: string,
  targetUserId: string,
  input: { roleCode?: 'ADMIN' | 'HR'; isActive?: boolean },
) {
  if (!companyId) throw forbidden();

  const target = await prisma.user.findFirst({
    where: { id: targetUserId, companyId },
  });
  if (!target) throw notFound('User not found');

  if (target.id === actorId) {
    if (input.isActive === false) {
      throw conflict('You cannot deactivate your own account');
    }
    if (input.roleCode && input.roleCode !== 'ADMIN') {
      throw conflict('You cannot demote your own admin role');
    }
  }

  const nextRole = input.roleCode ?? target.roleCode;
  const nextActive = input.isActive ?? target.isActive;
  const wasActiveAdmin = target.roleCode === 'ADMIN' && target.isActive;
  const willRemainActiveAdmin = nextRole === 'ADMIN' && nextActive;

  if (wasActiveAdmin && !willRemainActiveAdmin) {
    const otherActiveAdmins = await prisma.user.count({
      where: {
        companyId,
        roleCode: 'ADMIN',
        isActive: true,
        id: { not: target.id },
      },
    });
    if (otherActiveAdmins === 0) {
      throw conflict('Company must keep at least one active administrator');
    }
  }

  const shouldRevokeSessions =
    (input.isActive === false && target.isActive) ||
    (input.roleCode !== undefined && input.roleCode !== target.roleCode);

  return prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id: target.id },
      data: {
        roleCode: nextRole,
        isActive: nextActive,
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        roleCode: true,
        isActive: true,
        mustChangePassword: true,
        lastLoginAt: true,
      },
    });

    if (shouldRevokeSessions) {
      await tx.$executeRaw`
        DELETE FROM sessions WHERE sess::jsonb ->> 'userId' = ${target.id}
      `;
    }

    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'STAFF_USER_UPDATED',
        entityType: 'user',
        entityId: target.id,
        details: { roleCode: nextRole, isActive: nextActive },
      },
    });

    return updated;
  });
}

export async function getCompanySettings(companyId: string | null) {
  if (!companyId) throw forbidden();
  const company = await prisma.company.findUnique({ where: { id: companyId } });
  if (!company) throw notFound('Company not found');
  return company;
}

export async function updateCompanySettings(
  companyId: string | null,
  actorId: string,
  input: { name: string; timeZone: string; currency: string },
) {
  if (!companyId) throw forbidden();
  return prisma.$transaction(async (tx) => {
    const updated = await tx.company.update({
      where: { id: companyId },
      data: {
        name: input.name,
        timeZone: input.timeZone,
        currency: input.currency.toUpperCase(),
      },
    });
    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'COMPANY_SETTINGS_UPDATED',
        entityType: 'company',
        entityId: companyId,
        details: input,
      },
    });
    return updated;
  });
}

export async function listActivityLogs(
  companyId: string | null,
  query: {
    page?: number;
    pageSize?: number;
    actorId?: string;
    action?: string;
    entityType?: string;
    dateFrom?: string;
    dateTo?: string;
  },
) {
  if (!companyId) throw forbidden();
  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20));
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const start = query.dateFrom ? new Date(`${query.dateFrom}T00:00:00.000Z`) : null;
  const end = query.dateTo ? new Date(`${query.dateTo}T23:59:59.999Z`) : null;

  const where = {
    companyId,
    ...(query.actorId && uuidRegex.test(query.actorId) ? { actorId: query.actorId } : {}),
    ...(query.action ? { action: query.action } : {}),
    ...(query.entityType ? { entityType: query.entityType } : {}),
    ...((start && !Number.isNaN(start.getTime())) || (end && !Number.isNaN(end.getTime()))
      ? {
          createdAt: {
            ...(start && !Number.isNaN(start.getTime()) ? { gte: start } : {}),
            ...(end && !Number.isNaN(end.getTime()) ? { lte: end } : {}),
          },
        }
      : {}),
  };

  const [total, rows, actors, distinctActions, distinctEntities] = await Promise.all([
    prisma.activityLog.count({ where }),
    prisma.activityLog.findMany({
      where,
      include: { actor: { select: { id: true, fullName: true, email: true } } },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.user.findMany({
      where: { companyId },
      select: { id: true, fullName: true },
      orderBy: { fullName: 'asc' },
    }),
    prisma.activityLog.findMany({
      where: { companyId },
      distinct: ['action'],
      select: { action: true },
      orderBy: { action: 'asc' },
    }),
    prisma.activityLog.findMany({
      where: { companyId },
      distinct: ['entityType'],
      select: { entityType: true },
      orderBy: { entityType: 'asc' },
    }),
  ]);

  return {
    data: rows.map((r) => ({
      id: r.id,
      action: r.action,
      entityType: r.entityType,
      entityId: r.entityId,
      details: r.details,
      actorId: r.actorId,
      actorName: r.actor?.fullName ?? 'System',
      createdAt: r.createdAt.toISOString(),
    })),
    filters: {
      actors,
      actions: distinctActions.map((a) => a.action),
      entityTypes: distinctEntities.map((e) => e.entityType),
    },
    page,
    pageSize,
    total,
  };
}

export async function listNotifications(
  companyId: string | null,
  query: { page?: number; pageSize?: number; status?: string },
) {
  if (!companyId) throw forbidden();
  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20));

  const where = {
    companyId,
    ...(query.status && ['PENDING', 'SENT', 'FAILED', 'SIMULATED'].includes(query.status)
      ? { status: query.status as 'PENDING' | 'SENT' | 'FAILED' | 'SIMULATED' }
      : {}),
  };

  const [total, rows, grouped] = await Promise.all([
    prisma.notification.count({ where }),
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.notification.groupBy({
      by: ['status'],
      where: { companyId },
      _count: { _all: true },
    }),
  ]);

  const counts: Record<string, number> = { PENDING: 0, SENT: 0, FAILED: 0, SIMULATED: 0 };
  for (const g of grouped) {
    counts[g.status] = g._count._all;
  }

  return {
    data: rows.map((n) => ({
      id: n.id,
      eventType: n.eventType,
      toEmail: n.toEmail,
      subject: n.subject,
      status: n.status,
      attempts: n.attempts,
      lastError: n.lastError,
      nextAttemptAt: n.nextAttemptAt.toISOString(),
      sentAt: n.sentAt?.toISOString() ?? null,
      createdAt: n.createdAt.toISOString(),
    })),
    counts,
    page,
    pageSize,
    total,
  };
}

export async function retryFailedNotification(
  companyId: string | null,
  actorId: string,
  notificationId: string,
) {
  if (!companyId) throw forbidden();
  const existing = await prisma.notification.findFirst({
    where: { id: notificationId, companyId },
  });
  if (!existing) throw notFound('Notification not found');
  if (existing.status !== 'FAILED') {
    throw conflict('Only failed notifications can be retried');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.notification.update({
      where: { id: existing.id },
      data: {
        status: 'PENDING',
        attempts: 0,
        lastError: null,
        nextAttemptAt: new Date(),
      },
    });
    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'NOTIFICATION_RETRIED',
        entityType: 'notification',
        entityId: existing.id,
        details: { toEmail: existing.toEmail, eventType: existing.eventType },
      },
    });
    return updated;
  });
}
