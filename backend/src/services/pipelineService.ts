import type { Prisma } from '@prisma/client';
import {
  MAX_APPLICATION_TAGS,
  REJECTION_REASON_LABELS,
  canTransitionStatus,
  type ApplicationStatus,
  type BulkApplicationItemResult,
  type BulkApplicationResult,
  type BulkApplicationsInput,
  type RejectionReasonCode,
  type RoleCode,
  type TransitionApplicationInput,
} from '@ats/shared';
import { prisma } from '../db/prisma.js';
import { deliverInAppNotification } from './inAppNotificationService.js';
import { buildCsv } from '../utils/csv.js';
import { AppError, badRequest, conflict, forbidden, notFound } from '../utils/errors.js';
import { pickProfileLinks } from './candidateService.js';
import { readStoredFileBuffer } from './fileStorageService.js';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function transitionApplicationStatus(params: {
  applicationId: string;
  actorId: string;
  actorRole: RoleCode;
  actorCompanyId: string | null;
  input: TransitionApplicationInput;
}) {
  const { applicationId, actorId, actorRole, actorCompanyId, input } = params;
  if (!UUID_REGEX.test(applicationId)) {
    throw notFound('Application not found');
  }

  return prisma.$transaction(async (tx) => {
    const app = await tx.application.findUnique({
      where: { id: applicationId },
      include: {
        job: { select: { id: true, title: true, companyId: true, company: { select: { name: true } } } },
        candidate: { select: { id: true, email: true, fullName: true } },
      },
    });

    if (!app) {
      throw notFound('Application not found');
    }

    if (actorRole === 'CANDIDATE') {
      if (app.candidateId !== actorId) {
        throw notFound('Application not found');
      }
    } else if (actorRole === 'HR' || actorRole === 'ADMIN') {
      if (!actorCompanyId || app.job.companyId !== actorCompanyId) {
        throw notFound('Application not found');
      }
    } else {
      throw forbidden();
    }

    const fromStatus = app.status as ApplicationStatus;
    const toStatus = input.toStatus;

    if (!canTransitionStatus(fromStatus, toStatus, actorRole)) {
      throw conflict(`Cannot move application from ${fromStatus} to ${toStatus}`);
    }

    if (app.version !== input.version) {
      throw conflict('Application was updated by someone else. Reload and try again.');
    }

    if (toStatus === 'INTERVIEW' || toStatus === 'SELECTED') {
      // No extra check for INTERVIEW; SELECTED requires completed interview with feedback and 0 scheduled
      if (toStatus === 'SELECTED') {
        const scheduledCount = await tx.interview.count({
          where: { applicationId: app.id, status: 'SCHEDULED' },
        });
        if (scheduledCount > 0) {
          throw conflict('Complete or cancel all scheduled interviews before selecting candidate');
        }
        const completedWithFeedback = await tx.interview.count({
          where: {
            applicationId: app.id,
            status: 'COMPLETED',
            feedback: { some: {} },
          },
        });
        if (completedWithFeedback === 0) {
          throw conflict('At least one completed interview with feedback is required before selecting');
        }
      }
    }

    if (toStatus === 'REJECTED') {
      const hasCode = Boolean(input.rejectionReasonCode);
      const hasNote = Boolean(input.reason && input.reason.trim().length >= 3);
      if (!hasCode && !hasNote) {
        throw badRequest('Rejection reason is required', {
          reason: 'Select a rejection reason or enter details',
        });
      }
    }

    const effectiveReasonCode: RejectionReasonCode | null =
      toStatus === 'REJECTED' ? (input.rejectionReasonCode ?? 'OTHER_INTERNAL') : null;

    const now = new Date();
    const updatedResult = await tx.application.updateMany({
      where: { id: app.id, version: input.version },
      data: {
        status: toStatus,
        ...(effectiveReasonCode ? { rejectionReasonCode: effectiveReasonCode } : {}),
        version: { increment: 1 },
        statusChangedAt: now,
      },
    });

    if (updatedResult.count === 0) {
      throw conflict('Application was updated concurrently. Reload and try again.');
    }

    const reasonText =
      toStatus === 'WITHDRAWN'
        ? input.reason?.trim() || 'Candidate withdrew application'
        : toStatus === 'REJECTED'
          ? input.reason?.trim() ||
            (effectiveReasonCode ? REJECTION_REASON_LABELS[effectiveReasonCode] : null)
          : input.reason?.trim() || null;

    await tx.applicationStatusHistory.create({
      data: {
        applicationId: app.id,
        fromStatus,
        toStatus,
        changedBy: actorId,
        reason: reasonText,
        ...(effectiveReasonCode ? { rejectionReasonCode: effectiveReasonCode } : {}),
        createdAt: now,
      },
    });

    if (toStatus === 'REJECTED' || toStatus === 'WITHDRAWN') {
      const cancelReason =
        toStatus === 'REJECTED' ? 'Application rejected' : 'Application withdrawn by candidate';
      await tx.interview.updateMany({
        where: { applicationId: app.id, status: 'SCHEDULED' },
        data: { status: 'CANCELLED', cancelReason },
      });
      await tx.offer.deleteMany({
        where: { applicationId: app.id, status: 'DRAFT' },
      });
    }

    if (toStatus === 'REJECTED') {
      await tx.notification.create({
        data: {
          companyId: app.job.companyId,
          recipientUserId: app.candidate.id,
          eventType: 'APPLICATION_REJECTED',
          toEmail: app.candidate.email,
          subject: `Update on your application for ${app.job.title}`,
          body: `Hello ${app.candidate.fullName},\n\nThank you for applying for ${app.job.title} at ${app.job.company.name}. We will not be moving forward with your application at this time.`,
          htmlBody: `<p>Hello ${app.candidate.fullName},</p><p>Thank you for applying for <strong>${app.job.title}</strong> at ${app.job.company.name}. We will not be moving forward with your application at this time.</p>`,
          status: 'PENDING',
          idempotencyKey: `app-rejected-${app.id}-${app.version + 1}`,
        },
      });
      await deliverInAppNotification(tx, 'STATUS_CHANGES', {
        userId: app.candidate.id,
        kind: 'APPLICATION',
        title: `Application update: ${app.job.title}`,
        detail: `${app.job.company.name}: This application has concluded. Thank you for your interest.`,
        href: `/candidate/applications/${app.id}`,
      });
    } else if (actorRole === 'HR' || actorRole === 'ADMIN') {
      await deliverInAppNotification(tx, 'STATUS_CHANGES', {
        userId: app.candidate.id,
        kind: 'APPLICATION',
        title: `Stage updated to ${toStatus}: ${app.job.title}`,
        detail: `${app.job.company.name} moved your application to ${toStatus}.`,
        href: `/candidate/applications/${app.id}`,
      });
    }

    if (toStatus === 'HIRED') {
      await tx.candidateReferral.updateMany({
        where: { linkedApplicationId: app.id },
        data: { status: 'HIRED' },
      });
    }

    if (actorRole === 'HR' || actorRole === 'ADMIN') {
      await tx.activityLog.create({
        data: {
          companyId: app.job.companyId,
          actorId,
          action: 'APPLICATION_STATUS_CHANGED',
          entityType: 'application',
          entityId: app.id,
          details: {
            fromStatus,
            toStatus,
            ...(effectiveReasonCode ? { rejectionReasonCode: effectiveReasonCode } : {}),
          },
        },
      });
    }

    return tx.application.findUniqueOrThrow({ where: { id: app.id } });
  });
}

export async function bulkOperateCompanyApplications(params: {
  actorId: string;
  actorRole: RoleCode;
  actorCompanyId: string | null;
  input: BulkApplicationsInput;
}): Promise<BulkApplicationResult> {
  const { actorId, actorRole, actorCompanyId, input } = params;
  if (!actorCompanyId || (actorRole !== 'HR' && actorRole !== 'ADMIN')) {
    throw forbidden();
  }

  const uniqueIds = Array.from(new Set(input.items.map((item) => item.applicationId)));
  if (uniqueIds.some((id) => !UUID_REGEX.test(id))) {
    throw notFound('One or more applications were not found');
  }

  if (input.action === 'MOVE_STAGE' && (input.toStatus as string) === 'REJECTED') {
    throw badRequest('Rejections cannot be performed in bulk');
  }

  const ownedRows = await prisma.application.findMany({
    where: {
      id: { in: uniqueIds },
      job: { companyId: actorCompanyId },
    },
    include: {
      candidate: { select: { id: true, fullName: true } },
      job: { select: { id: true, title: true } },
    },
  });

  if (ownedRows.length !== uniqueIds.length) {
    throw notFound('One or more applications were not found');
  }

  const byId = new Map(ownedRows.map((row) => [row.id, row]));
  const results: BulkApplicationItemResult[] = [];
  const normalizedTag =
    input.action === 'ADD_TAG' ? input.tag.trim().replace(/\s+/g, ' ') : undefined;

  if (input.action === 'MOVE_STAGE') {
    for (const item of input.items) {
      const app = byId.get(item.applicationId)!;
      const fromStatus = app.status as ApplicationStatus;

      if (fromStatus === input.toStatus) {
        results.push({
          applicationId: app.id,
          candidateName: app.candidate.fullName,
          jobTitle: app.job.title,
          fromStatus,
          toStatus: input.toStatus,
          outcome: 'skipped',
          reason: `Already in ${input.toStatus} stage`,
        });
        continue;
      }

      if (!canTransitionStatus(fromStatus, input.toStatus, actorRole)) {
        results.push({
          applicationId: app.id,
          candidateName: app.candidate.fullName,
          jobTitle: app.job.title,
          fromStatus,
          toStatus: input.toStatus,
          outcome: 'skipped',
          reason: `Cannot move directly from ${fromStatus} to ${input.toStatus}`,
        });
        continue;
      }

      try {
        await transitionApplicationStatus({
          applicationId: app.id,
          actorId,
          actorRole,
          actorCompanyId,
          input: {
            toStatus: input.toStatus,
            version: item.version,
            reason: input.note ?? undefined,
          },
        });
        results.push({
          applicationId: app.id,
          candidateName: app.candidate.fullName,
          jobTitle: app.job.title,
          fromStatus,
          toStatus: input.toStatus,
          outcome: 'succeeded',
          reason: `Moved from ${fromStatus} to ${input.toStatus}`,
        });
      } catch (err) {
        const message = err instanceof AppError ? err.message : 'Could not update application stage';
        results.push({
          applicationId: app.id,
          candidateName: app.candidate.fullName,
          jobTitle: app.job.title,
          fromStatus,
          toStatus: input.toStatus,
          outcome: 'failed',
          reason: message,
        });
      }
    }
  } else {
    const tagToApply = normalizedTag!;
    for (const item of input.items) {
      const app = byId.get(item.applicationId)!;
      const fromStatus = app.status as ApplicationStatus;

      try {
        const outcome = await prisma.$transaction(async (tx) => {
          const current = await tx.application.findFirst({
            where: { id: app.id, job: { companyId: actorCompanyId } },
            select: { id: true, tags: true },
          });
          if (!current) {
            return { outcome: 'failed' as const, reason: 'Application not found' };
          }
          if (current.tags.some((existing) => existing.toLowerCase() === tagToApply.toLowerCase())) {
            return { outcome: 'skipped' as const, reason: `Already tagged "${tagToApply}"` };
          }
          if (current.tags.length >= MAX_APPLICATION_TAGS) {
            return {
              outcome: 'failed' as const,
              reason: `Maximum ${MAX_APPLICATION_TAGS} tags reached`,
            };
          }
          await tx.application.update({
            where: { id: current.id },
            data: { tags: [...current.tags, tagToApply] },
          });
          return { outcome: 'succeeded' as const, reason: `Added tag "${tagToApply}"` };
        });

        results.push({
          applicationId: app.id,
          candidateName: app.candidate.fullName,
          jobTitle: app.job.title,
          fromStatus,
          tag: tagToApply,
          outcome: outcome.outcome,
          reason: outcome.reason,
        });
      } catch (err) {
        const message = err instanceof AppError ? err.message : 'Could not add tag';
        results.push({
          applicationId: app.id,
          candidateName: app.candidate.fullName,
          jobTitle: app.job.title,
          fromStatus,
          tag: tagToApply,
          outcome: 'failed',
          reason: message,
        });
      }
    }
  }

  const summary = {
    requested: results.length,
    succeeded: results.filter((r) => r.outcome === 'succeeded').length,
    skipped: results.filter((r) => r.outcome === 'skipped').length,
    failed: results.filter((r) => r.outcome === 'failed').length,
  };

  await prisma.activityLog.create({
    data: {
      companyId: actorCompanyId,
      actorId,
      action:
        input.action === 'MOVE_STAGE'
          ? 'APPLICATION_BULK_STAGE_MOVED'
          : 'APPLICATION_BULK_TAG_ADDED',
      entityType: 'application_bulk',
      entityId: actorCompanyId,
      details: {
        ...(input.action === 'MOVE_STAGE' ? { toStatus: input.toStatus } : { tag: normalizedTag }),
        requestedCount: summary.requested,
        succeededCount: summary.succeeded,
        skippedCount: summary.skipped,
        failedCount: summary.failed,
        applicationIds: results
          .filter((r) => r.outcome === 'succeeded')
          .map((r) => r.applicationId),
      },
    },
  });

  return {
    action: input.action,
    summary,
    results,
  };
}

interface StaffApplicationQuery {
  jobId?: string;
  status?: ApplicationStatus;
  includeClosed?: boolean;
  q?: string;
  tag?: string;
  dateFrom?: string;
  dateTo?: string;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

function buildStaffApplicationWhere(
  companyId: string,
  query: StaffApplicationQuery,
): Prisma.ApplicationWhereInput {
  return {
    job: { companyId },
    ...(query.jobId ? { jobId: query.jobId } : {}),
    ...(query.tag?.trim() ? { tags: { has: query.tag.trim() } } : {}),
    ...(query.status
      ? { status: query.status }
      : query.includeClosed
        ? {}
        : { status: { notIn: ['HIRED', 'REJECTED', 'WITHDRAWN'] } }),
    ...(query.q
      ? {
          OR: [
            { candidate: { fullName: { contains: query.q.trim(), mode: 'insensitive' } } },
            { candidate: { email: { contains: query.q.trim(), mode: 'insensitive' } } },
            { job: { title: { contains: query.q.trim(), mode: 'insensitive' } } },
          ],
        }
      : {}),
    ...((query.dateFrom || query.dateTo) && {
      submittedAt: {
        ...(query.dateFrom ? { gte: new Date(query.dateFrom) } : {}),
        ...(query.dateTo ? { lte: new Date(query.dateTo) } : {}),
      },
    }),
  };
}

export async function listStaffApplications(
  companyId: string | null,
  query: StaffApplicationQuery,
) {
  if (!companyId) throw forbidden();
  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20));
  const where = buildStaffApplicationWhere(companyId, query);

  const orderBy: Prisma.ApplicationOrderByWithRelationInput =
    query.sortBy === 'submittedAt'
      ? { submittedAt: query.sortDir ?? 'desc' }
      : query.sortBy === 'candidateName'
        ? { candidate: { fullName: query.sortDir ?? 'asc' } }
        : { statusChangedAt: query.sortDir ?? 'desc' };

  const [total, rows] = await Promise.all([
    prisma.application.count({ where }),
    prisma.application.findMany({
      where,
      include: {
        candidate: { select: { id: true, fullName: true, email: true } },
        job: { select: { id: true, title: true } },
        interviews: {
          where: { status: 'SCHEDULED', startsAt: { gte: new Date() } },
          orderBy: { startsAt: 'asc' },
          take: 1,
          select: { startsAt: true, timeZone: true },
        },
      },
      orderBy,
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return {
    data: rows.map((a) => ({
      id: a.id,
      jobId: a.jobId,
      jobTitle: a.job.title,
      candidateId: a.candidateId,
      candidateName: a.candidate.fullName,
      candidateEmail: a.candidate.email,
      status: a.status,
      tags: a.tags,
      version: a.version,
      submittedAt: a.submittedAt.toISOString(),
      statusChangedAt: a.statusChangedAt.toISOString(),
      nextInterviewAt: a.interviews[0]?.startsAt.toISOString() ?? null,
    })),
    page,
    pageSize,
    total,
  };
}

export async function getStaffApplicationDetail(companyId: string | null, applicationId: string) {
  if (!companyId) throw forbidden();
  if (!UUID_REGEX.test(applicationId)) throw notFound('Application not found');
  const app = await prisma.application.findFirst({
    where: { id: applicationId, job: { companyId } },
    include: {
      job: { select: { id: true, title: true, department: true, location: true, status: true } },
      candidate: {
        select: {
          id: true,
          fullName: true,
          email: true,
          candidateProfile: true,
        },
      },
      resume: { select: { id: true, originalName: true, mimeType: true, sizeBytes: true } },
      history: {
        include: { actor: { select: { fullName: true, roleCode: true } } },
        orderBy: { createdAt: 'desc' },
      },
      interviews: {
        include: {
          participants: { include: { user: { select: { id: true, fullName: true } } } },
          feedback: {
            include: {
              author: { select: { id: true, fullName: true } },
              scorecardRatings: { orderBy: { sortOrder: 'asc' } },
            },
          },
        },
        orderBy: { startsAt: 'desc' },
      },
      offer: {
        include: {
          signatureAudits: { orderBy: { createdAt: 'desc' } },
        },
      },
      referral: {
        select: {
          id: true,
          relationship: true,
          consentConfirmedAt: true,
          createdAt: true,
          referrer: { select: { fullName: true } },
        },
      },
    },
  });

  if (!app) throw notFound('Application not found');

  const activity = await prisma.activityLog.findMany({
    where: { companyId, entityType: 'application', entityId: app.id },
    include: { actor: { select: { fullName: true } } },
    orderBy: { createdAt: 'desc' },
  });

  const cp = app.candidate.candidateProfile;
  const hasVisiblePhoto = Boolean(cp?.photoKey && cp.showPhotoToRecruiters);

  return {
    application: {
      ...app,
      interviews: app.interviews.map((iv) => ({
        ...iv,
        feedback: iv.feedback.map((f) => ({
          id: f.id,
          interviewId: f.interviewId,
          authorId: f.authorId,
          author: f.author,
          notes: f.notes,
          notesCleared: f.notes === null,
          scorecardRatings: f.scorecardRatings,
          createdAt: f.createdAt,
          updatedAt: f.updatedAt,
        })),
      })),
      referralSource: app.referral
        ? {
            id: app.referral.id,
            referrerName: app.referral.referrer.fullName,
            relationship: app.referral.relationship,
            consentConfirmedAt: app.referral.consentConfirmedAt.toISOString(),
            createdAt: app.referral.createdAt.toISOString(),
          }
        : null,
      candidate: {
        id: app.candidate.id,
        fullName: app.candidate.fullName,
        email: app.candidate.email,
        photoUrl: hasVisiblePhoto ? `/api/candidates/${app.candidate.id}/photo` : null,
        candidateProfile: cp
          ? {
              phone: cp.phone,
              city: cp.city,
              headline: cp.headline,
              yearsExperience: cp.yearsExperience,
              skills: cp.skills,
              ...pickProfileLinks(cp),
            }
          : null,
      },
    },
    activity,
  };
}

export async function getStaffApplicationHistory(companyId: string | null, applicationId: string) {
  if (!companyId) throw forbidden();
  if (!UUID_REGEX.test(applicationId)) throw notFound('Application not found');
  const app = await prisma.application.findFirst({
    where: { id: applicationId, job: { companyId } },
    select: { id: true },
  });
  if (!app) throw notFound('Application not found');

  const history = await prisma.applicationStatusHistory.findMany({
    where: { applicationId: app.id },
    include: { actor: { select: { fullName: true, roleCode: true } } },
    orderBy: { createdAt: 'desc' },
  });
  return { data: history };
}

export async function getStaffApplicationResume(companyId: string | null, applicationId: string) {
  if (!companyId) throw forbidden();
  if (!UUID_REGEX.test(applicationId)) throw notFound('Resume not found');
  const app = await prisma.application.findFirst({
    where: { id: applicationId, job: { companyId } },
    include: { resume: true },
  });
  if (!app || !app.resume) throw notFound('Resume not found');
  return app.resume;
}

function buildStaffCandidateWhere(companyId: string, q?: string): Prisma.UserWhereInput {
  const term = q?.trim();
  return {
    roleCode: 'CANDIDATE',
    applications: { some: { job: { companyId } } },
    ...(term
      ? {
          OR: [
            { fullName: { contains: term, mode: 'insensitive' } },
            { email: { contains: term, mode: 'insensitive' } },
            { candidateProfile: { skills: { has: term } } },
            { candidateProfile: { headline: { contains: term, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };
}

export async function searchCompanyCandidates(
  companyId: string | null,
  query: { q?: string; page?: number; pageSize?: number },
) {
  if (!companyId) throw forbidden();
  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20));
  const where = buildStaffCandidateWhere(companyId, query.q);

  const [total, users] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      include: {
        candidateProfile: true,
        applications: {
          where: { job: { companyId } },
          include: { job: { select: { title: true } } },
          orderBy: { submittedAt: 'desc' },
        },
      },
      orderBy: { fullName: 'asc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return {
    data: users.map((u) => {
      const cp = u.candidateProfile;
      const hasVisiblePhoto = Boolean(cp?.photoKey && cp.showPhotoToRecruiters);
      return {
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        city: cp?.city ?? null,
        headline: cp?.headline ?? null,
        yearsExperience: cp?.yearsExperience ?? null,
        skills: cp?.skills ?? [],
        photoUrl: hasVisiblePhoto ? `/api/candidates/${u.id}/photo` : null,
        links: pickProfileLinks(cp ?? null),
        applicationsCount: u.applications.length,
        latestApplication: u.applications[0]
          ? {
              id: u.applications[0].id,
              jobTitle: u.applications[0].job.title,
              status: u.applications[0].status,
            }
          : null,
      };
    }),
    page,
    pageSize,
    total,
  };
}

export async function getApplicantPhotoForStaff(companyId: string | null, candidateId: string) {
  if (!companyId) throw forbidden();
  if (!UUID_REGEX.test(candidateId)) {
    throw notFound('Candidate photo not found');
  }

  const candidate = await prisma.user.findFirst({
    where: {
      id: candidateId,
      roleCode: 'CANDIDATE',
      applications: { some: { job: { companyId } } },
    },
    include: {
      candidateProfile: {
        select: { photoKey: true, showPhotoToRecruiters: true },
      },
    },
  });

  if (
    !candidate?.candidateProfile?.photoKey ||
    !candidate.candidateProfile.showPhotoToRecruiters
  ) {
    throw notFound('Candidate photo not found');
  }

  const buffer = await readStoredFileBuffer(candidate.candidateProfile.photoKey);
  if (!buffer) {
    throw notFound('Candidate photo not found');
  }

  return buffer;
}

export async function exportCompanyApplicationsCsv(
  companyId: string | null,
  query: StaffApplicationQuery,
): Promise<string> {
  if (!companyId) throw forbidden();
  const where = buildStaffApplicationWhere(companyId, query);
  const rows = await prisma.application.findMany({
    where,
    include: {
      candidate: { select: { fullName: true, email: true } },
      job: { select: { title: true, department: true } },
    },
    orderBy: { submittedAt: 'desc' },
    take: 5000,
  });

  return buildCsv(
    [
      'Application ID',
      'Candidate Name',
      'Candidate Email',
      'Job Title',
      'Department',
      'Stage',
      'Submitted At',
      'Last Updated',
    ],
    rows.map((a) => [
      a.id,
      a.candidate.fullName,
      a.candidate.email,
      a.job.title,
      a.job.department,
      a.status,
      a.submittedAt.toISOString(),
      a.statusChangedAt.toISOString(),
    ]),
  );
}

export async function exportCompanyCandidatesCsv(
  companyId: string | null,
  query: { q?: string },
): Promise<string> {
  if (!companyId) throw forbidden();
  const where = buildStaffCandidateWhere(companyId, query.q);
  const users = await prisma.user.findMany({
    where,
    include: {
      candidateProfile: true,
      applications: {
        where: { job: { companyId } },
        include: { job: { select: { title: true } } },
        orderBy: { submittedAt: 'desc' },
      },
    },
    orderBy: { fullName: 'asc' },
    take: 5000,
  });

  return buildCsv(
    [
      'Candidate ID',
      'Full Name',
      'Email',
      'City',
      'Headline',
      'Years Experience',
      'Skills',
      'Applications Count',
      'Latest Job',
      'Latest Stage',
    ],
    users.map((u) => [
      u.id,
      u.fullName,
      u.email,
      u.candidateProfile?.city ?? '',
      u.candidateProfile?.headline ?? '',
      u.candidateProfile?.yearsExperience ?? '',
      (u.candidateProfile?.skills ?? []).join('; '),
      u.applications.length,
      u.applications[0]?.job.title ?? '',
      u.applications[0]?.status ?? '',
    ]),
  );
}

export async function compareCompanyApplications(companyId: string | null, rawIds: string[]) {
  if (!companyId) throw forbidden();
  const uniqueIds = Array.from(new Set(rawIds.map((s) => s.trim()).filter(Boolean)));
  if (uniqueIds.length < 2 || uniqueIds.length > 3) {
    throw badRequest('Select 2 or 3 applications to compare');
  }
  if (uniqueIds.some((id) => !UUID_REGEX.test(id))) {
    throw notFound('Application not found');
  }

  const rows = await prisma.application.findMany({
    where: {
      id: { in: uniqueIds },
      job: { companyId },
    },
    include: {
      job: { select: { id: true, title: true, department: true } },
      candidate: {
        select: {
          id: true,
          fullName: true,
          candidateProfile: {
            select: { city: true, headline: true, yearsExperience: true, skills: true },
          },
        },
      },
      interviews: {
        orderBy: { startsAt: 'asc' },
        select: {
          id: true,
          title: true,
          status: true,
          startsAt: true,
          feedback: {
            select: {
              rating: true,
              recommendation: true,
              notes: true,
              author: { select: { fullName: true } },
              scorecardRatings: {
                orderBy: { sortOrder: 'asc' },
                select: {
                  criterionName: true,
                  score: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (rows.length !== uniqueIds.length) {
    throw notFound('One or more applications were not found');
  }

  const byId = new Map(rows.map((r) => [r.id, r]));
  // Preserve caller selection order rather than ranking or sorting by score
  return uniqueIds.map((id) => {
    const a = byId.get(id)!;
    const cp = a.candidate.candidateProfile;
    const feedbackList = a.interviews.flatMap((iv) =>
      iv.feedback.map((f) =>
        f.scorecardRatings.length > 0
          ? {
              interviewTitle: iv.title,
              criteriaRatings: f.scorecardRatings,
              notes: f.notes,
              authorName: f.author.fullName,
            }
          : {
              interviewTitle: iv.title,
              rating: f.rating,
              recommendation: f.recommendation,
              notes: f.notes,
              authorName: f.author.fullName,
            },
      ),
    );
    return {
      applicationId: a.id,
      candidateId: a.candidate.id,
      fullName: a.candidate.fullName,
      headline: cp?.headline ?? null,
      city: cp?.city ?? null,
      yearsExperience: cp?.yearsExperience ?? null,
      skills: cp?.skills ?? [],
      jobTitle: a.job.title,
      department: a.job.department,
      status: a.status,
      submittedAt: a.submittedAt.toISOString(),
      interviewCount: a.interviews.length,
      completedInterviewCount: a.interviews.filter((iv) => iv.status === 'COMPLETED').length,
      feedback: feedbackList,
    };
  });
}
