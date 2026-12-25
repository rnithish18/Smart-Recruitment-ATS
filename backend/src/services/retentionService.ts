import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { forbidden, notFound } from '../utils/errors.js';

export function resolveCompanyRetentionDays(
  companyRetentionDays: number | null | undefined,
  defaultDays = env.DATA_RETENTION_DAYS,
): number {
  if (typeof companyRetentionDays === 'number' && Number.isFinite(companyRetentionDays)) {
    return companyRetentionDays;
  }
  return defaultDays;
}

export async function runCompanyRetentionCleanup(
  companyId: string | null,
  actorId: string,
  input: { dryRun: boolean },
  now = new Date(),
) {
  if (!companyId) throw forbidden();

  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { id: true, name: true, dataRetentionDays: true },
  });
  if (!company) throw notFound('Company not found');

  const retentionDays = resolveCompanyRetentionDays(company.dataRetentionDays);
  const cutoff = new Date(now.getTime() - retentionDays * 24 * 60 * 60 * 1000);

  if (input.dryRun) {
    const [expiredCoverNotes, expiredInterviewNotes, expiredNotifications, expiredAbandonedStarts] =
      await Promise.all([
        prisma.application.count({
          where: {
            job: { companyId },
            status: { in: ['REJECTED', 'WITHDRAWN', 'HIRED'] },
            updatedAt: { lt: cutoff },
            coverNote: { not: null },
          },
        }),
        prisma.interviewFeedback.count({
          where: {
            interview: {
              application: {
                job: { companyId },
                status: { in: ['REJECTED', 'WITHDRAWN', 'HIRED'] },
                updatedAt: { lt: cutoff },
              },
            },
            notes: { not: null },
          },
        }),
        prisma.notification.count({
          where: {
            companyId,
            createdAt: { lt: cutoff },
          },
        }),
        prisma.applicationStart.count({
          where: {
            job: { companyId },
            completedAt: null,
            startedAt: { lt: cutoff },
          },
        }),
      ]);

    return {
      dryRun: true,
      companyId: company.id,
      companyName: company.name,
      retentionDays,
      defaultRetentionDays: env.DATA_RETENTION_DAYS,
      cutoffAt: cutoff.toISOString(),
      expiredCoverNotes,
      expiredInterviewNotes,
      expiredNotifications,
      expiredAbandonedStarts,
    };
  }

  return prisma.$transaction(async (tx) => {
    const [clearedCoverNotes, clearedInterviewNotes, deletedNotifications, deletedAbandonedStarts] =
      await Promise.all([
        tx.application.updateMany({
          where: {
            job: { companyId },
            status: { in: ['REJECTED', 'WITHDRAWN', 'HIRED'] },
            updatedAt: { lt: cutoff },
            coverNote: { not: null },
          },
          data: { coverNote: null },
        }),
        tx.interviewFeedback.updateMany({
          where: {
            interview: {
              application: {
                job: { companyId },
                status: { in: ['REJECTED', 'WITHDRAWN', 'HIRED'] },
                updatedAt: { lt: cutoff },
              },
            },
            notes: { not: null },
          },
          data: { notes: null },
        }),
        tx.notification.deleteMany({
          where: {
            companyId,
            createdAt: { lt: cutoff },
          },
        }),
        tx.applicationStart.deleteMany({
          where: {
            job: { companyId },
            completedAt: null,
            startedAt: { lt: cutoff },
          },
        }),
      ]);

    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'RETENTION_CLEANUP_RUN',
        entityType: 'company',
        entityId: company.id,
        details: {
          retentionDays,
          cutoffAt: cutoff.toISOString(),
          expiredCoverNotes: clearedCoverNotes.count,
          expiredInterviewNotes: clearedInterviewNotes.count,
          expiredNotifications: deletedNotifications.count,
          expiredAbandonedStarts: deletedAbandonedStarts.count,
        },
      },
    });

    return {
      dryRun: false,
      companyId: company.id,
      companyName: company.name,
      retentionDays,
      defaultRetentionDays: env.DATA_RETENTION_DAYS,
      cutoffAt: cutoff.toISOString(),
      expiredCoverNotes: clearedCoverNotes.count,
      expiredInterviewNotes: clearedInterviewNotes.count,
      expiredNotifications: deletedNotifications.count,
      expiredAbandonedStarts: deletedAbandonedStarts.count,
    };
  });
}
