import type { Prisma } from '@prisma/client';
import type { InterviewStatus, InterviewType, Recommendation } from '@ats/shared';
import { prisma } from '../db/prisma.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/errors.js';
import { buildInterviewIcs } from '../utils/ics.js';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function listCompanyStaff(companyId: string | null) {
  if (!companyId) throw forbidden();
  const users = await prisma.user.findMany({
    where: { companyId, isActive: true, roleCode: { in: ['ADMIN', 'HR'] } },
    select: { id: true, fullName: true, email: true, roleCode: true },
    orderBy: { fullName: 'asc' },
  });
  return { data: users };
}

export function validateLinkOrLocation(type: InterviewType, locationOrLink: string) {
  if (type === 'VIDEO') {
    try {
      const url = new URL(locationOrLink);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        throw new Error('bad protocol');
      }
    } catch {
      throw badRequest('Video interviews require a valid http/https meeting link', {
        locationOrLink: 'Enter a valid meeting URL starting with https://',
      });
    }
  }
  if (type === 'ONSITE' && locationOrLink.trim().length < 2) {
    throw badRequest('Onsite interviews require a location', {
      locationOrLink: 'Enter an office address or room location',
    });
  }
}

export async function assertNoOverlap(params: {
  tx: Prisma.TransactionClient;
  candidateId: string;
  participantIds: string[];
  startsAt: Date;
  endsAt: Date;
  excludeInterviewId?: string;
}) {
  const { tx, candidateId, participantIds, startsAt, endsAt, excludeInterviewId } = params;

  const candidateOverlap = await tx.interview.findFirst({
    where: {
      ...(excludeInterviewId ? { id: { not: excludeInterviewId } } : {}),
      status: 'SCHEDULED',
      application: { candidateId },
      startsAt: { lt: endsAt },
      endsAt: { gt: startsAt },
    },
    select: { id: true, title: true },
  });
  if (candidateOverlap) {
    throw conflict(`Candidate already has an overlapping interview (${candidateOverlap.title})`);
  }

  const staffOverlap = await tx.interview.findFirst({
    where: {
      ...(excludeInterviewId ? { id: { not: excludeInterviewId } } : {}),
      status: 'SCHEDULED',
      participants: { some: { userId: { in: participantIds } } },
      startsAt: { lt: endsAt },
      endsAt: { gt: startsAt },
    },
    select: { id: true, title: true },
  });
  if (staffOverlap) {
    throw conflict(`One or more participants have an overlapping interview (${staffOverlap.title})`);
  }
}

export async function listCompanyInterviews(
  companyId: string | null,
  query: { status?: InterviewStatus; from?: string; to?: string; page?: number; pageSize?: number },
) {
  if (!companyId) throw forbidden();
  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 50));

  const where: Prisma.InterviewWhereInput = {
    application: { job: { companyId } },
    ...(query.status ? { status: query.status } : {}),
    ...((query.from || query.to) && {
      startsAt: {
        ...(query.from ? { gte: new Date(query.from) } : {}),
        ...(query.to ? { lte: new Date(query.to) } : {}),
      },
    }),
  };

  const [total, rows] = await Promise.all([
    prisma.interview.count({ where }),
    prisma.interview.findMany({
      where,
      include: {
        application: {
          select: {
            id: true,
            status: true,
            candidate: { select: { id: true, fullName: true } },
            job: {
              select: {
                id: true,
                title: true,
                rubricCriteria: {
                  orderBy: { sortOrder: 'asc' },
                  select: { id: true, sortOrder: true, name: true, description: true },
                },
              },
            },
          },
        },
        participants: { include: { user: { select: { id: true, fullName: true } } } },
        feedback: {
          include: {
            author: { select: { id: true, fullName: true } },
            scorecardRatings: { orderBy: { sortOrder: 'asc' } },
          },
        },
      },
      orderBy: { startsAt: 'asc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return {
    data: rows.map((iv) => ({
      id: iv.id,
      applicationId: iv.applicationId,
      applicationStatus: iv.application.status,
      jobId: iv.application.job.id,
      candidateName: iv.application.candidate.fullName,
      jobTitle: iv.application.job.title,
      title: iv.title,
      type: iv.type,
      startsAt: iv.startsAt.toISOString(),
      endsAt: iv.endsAt.toISOString(),
      timeZone: iv.timeZone,
      locationOrLink: iv.locationOrLink,
      status: iv.status,
      rescheduleCount: iv.rescheduleCount,
      cancelReason: iv.cancelReason,
      shareSummaryWithCandidate: iv.shareSummaryWithCandidate,
      sharedSummary: iv.sharedSummary,
      rubricCriteria: iv.application.job.rubricCriteria,
      participants: iv.participants.map((p) => p.user),
      feedback: iv.feedback.map((f) => ({
        id: f.id,
        authorId: f.authorId,
        authorName: f.author.fullName,
        notes: f.notes,
        notesCleared: f.notes === null,
        scorecardRatings: f.scorecardRatings.map((r) => ({
          criterionId: r.criterionId,
          criterionName: r.criterionName,
          criterionDescription: r.criterionDescription,
          sortOrder: r.sortOrder,
          score: r.score,
        })),
        createdAt: f.createdAt.toISOString(),
        updatedAt: f.updatedAt.toISOString(),
      })),
    })),
    page,
    pageSize,
    total,
  };
}

export async function getCompanyInterview(companyId: string | null, interviewId: string) {
  if (!companyId) throw forbidden();
  const iv = await prisma.interview.findFirst({
    where: { id: interviewId, application: { job: { companyId } } },
    include: {
      application: {
        select: {
          id: true,
          candidate: { select: { id: true, fullName: true, email: true } },
          job: { select: { id: true, title: true } },
        },
      },
      participants: { include: { user: { select: { id: true, fullName: true, email: true } } } },
      feedback: { include: { author: { select: { id: true, fullName: true } } } },
    },
  });
  if (!iv) throw notFound('Interview not found');
  return iv;
}

export async function scheduleInterview(
  companyId: string | null,
  actorId: string,
  input: {
    applicationId: string;
    title: string;
    type: InterviewType;
    startsAt: string;
    endsAt: string;
    timeZone: string;
    locationOrLink: string;
    participantIds: string[];
  },
) {
  if (!companyId) throw forbidden();
  const startsAt = new Date(input.startsAt);
  const endsAt = new Date(input.endsAt);
  if (startsAt.getTime() <= Date.now()) {
    throw badRequest('Interview start time must be in the future', {
      startsAt: 'Choose a future start time',
    });
  }
  if (endsAt.getTime() <= startsAt.getTime()) {
    throw badRequest('Interview end time must be after start time', {
      endsAt: 'End time must be after start time',
    });
  }
  validateLinkOrLocation(input.type, input.locationOrLink);

  const uniqueParticipants = Array.from(new Set(input.participantIds));

  return prisma.$transaction(async (tx) => {
    const app = await tx.application.findFirst({
      where: { id: input.applicationId, job: { companyId } },
      include: {
        job: { select: { title: true, company: { select: { name: true } } } },
        candidate: { select: { id: true, fullName: true, email: true } },
      },
    });
    if (!app) throw notFound('Application not found');
    if (app.status !== 'INTERVIEW') {
      throw conflict('Interviews can only be scheduled for applications in INTERVIEW stage');
    }

    const staff = await tx.user.findMany({
      where: {
        id: { in: uniqueParticipants },
        companyId,
        isActive: true,
        roleCode: { in: ['ADMIN', 'HR'] },
      },
      select: { id: true, email: true, fullName: true },
    });
    if (staff.length !== uniqueParticipants.length) {
      throw badRequest('All participants must be active staff in your company', {
        participantIds: 'Select valid active staff from your company',
      });
    }

    await assertNoOverlap({
      tx,
      candidateId: app.candidate.id,
      participantIds: uniqueParticipants,
      startsAt,
      endsAt,
    });

    const created = await tx.interview.create({
      data: {
        applicationId: app.id,
        title: input.title,
        type: input.type,
        startsAt,
        endsAt,
        timeZone: input.timeZone,
        locationOrLink: input.locationOrLink,
        status: 'SCHEDULED',
        createdBy: actorId,
        participants: {
          create: uniqueParticipants.map((userId) => ({ userId })),
        },
      },
      include: {
        participants: { include: { user: { select: { id: true, fullName: true } } } },
      },
    });

    const recipientList = [
      { id: app.candidate.id, email: app.candidate.email, name: app.candidate.fullName },
      ...staff.map((s) => ({ id: s.id, email: s.email, name: s.fullName })),
    ];

    await tx.notification.createMany({
      data: recipientList.map((r) => ({
        companyId,
        recipientUserId: r.id,
        eventType: 'INTERVIEW_SCHEDULED',
        toEmail: r.email,
        subject: `Interview scheduled: ${created.title} (${app.job.title})`,
        body: `Hello ${r.name},\n\nAn interview "${created.title}" for ${app.job.title} at ${app.job.company.name} is scheduled for ${startsAt.toISOString()} (${created.timeZone}).\nLocation/Link: ${created.locationOrLink}`,
        htmlBody: `<p>Hello ${r.name},</p><p>An interview <strong>${created.title}</strong> for ${app.job.title} is scheduled for ${startsAt.toISOString()} (${created.timeZone}).</p><p>Location/Link: ${created.locationOrLink}</p>`,
        status: 'PENDING',
        idempotencyKey: `iv-sched-${created.id}-${r.id}`,
      })),
    });

    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'INTERVIEW_SCHEDULED',
        entityType: 'application',
        entityId: app.id,
        details: { interviewId: created.id, startsAt: startsAt.toISOString() },
      },
    });

    return created;
  });
}

export async function rescheduleInterview(
  companyId: string | null,
  actorId: string,
  interviewId: string,
  input: {
    title?: string;
    type?: InterviewType;
    startsAt?: string;
    endsAt?: string;
    timeZone?: string;
    locationOrLink?: string;
    participantIds?: string[];
  },
) {
  if (!companyId) throw forbidden();

  return prisma.$transaction(async (tx) => {
    const existing = await tx.interview.findFirst({
      where: { id: interviewId, application: { job: { companyId } } },
      include: {
        application: {
          select: {
            id: true,
            candidateId: true,
            candidate: { select: { id: true, email: true, fullName: true } },
            job: { select: { title: true } },
          },
        },
        participants: { include: { user: { select: { id: true, email: true, fullName: true } } } },
      },
    });
    if (!existing) throw notFound('Interview not found');
    if (existing.status !== 'SCHEDULED') {
      throw conflict('Only scheduled interviews can be rescheduled');
    }

    const nextStartsAt = input.startsAt ? new Date(input.startsAt) : existing.startsAt;
    const nextEndsAt = input.endsAt ? new Date(input.endsAt) : existing.endsAt;
    const nextType = input.type ?? (existing.type as InterviewType);
    const nextLocation = input.locationOrLink ?? existing.locationOrLink;
    const nextTimeZone = input.timeZone ?? existing.timeZone;

    if (nextStartsAt.getTime() <= Date.now()) {
      throw badRequest('Rescheduled start time must be in the future', {
        startsAt: 'Choose a future start time',
      });
    }
    if (nextEndsAt.getTime() <= nextStartsAt.getTime()) {
      throw badRequest('End time must be after start time', {
        endsAt: 'End time must be after start time',
      });
    }
    validateLinkOrLocation(nextType, nextLocation);

    const participantIds = input.participantIds
      ? Array.from(new Set(input.participantIds))
      : existing.participants.map((p) => p.userId);

    const staff = await tx.user.findMany({
      where: {
        id: { in: participantIds },
        companyId,
        isActive: true,
        roleCode: { in: ['ADMIN', 'HR'] },
      },
      select: { id: true, email: true, fullName: true },
    });
    if (staff.length !== participantIds.length) {
      throw badRequest('All participants must be active staff in your company');
    }

    await assertNoOverlap({
      tx,
      candidateId: existing.application.candidateId,
      participantIds,
      startsAt: nextStartsAt,
      endsAt: nextEndsAt,
      excludeInterviewId: existing.id,
    });

    const timesChanged =
      nextStartsAt.getTime() !== existing.startsAt.getTime() ||
      nextEndsAt.getTime() !== existing.endsAt.getTime();

    if (input.participantIds) {
      await tx.interviewParticipant.deleteMany({ where: { interviewId: existing.id } });
      await tx.interviewParticipant.createMany({
        data: participantIds.map((userId) => ({ interviewId: existing.id, userId })),
      });
    }

    const updated = await tx.interview.update({
      where: { id: existing.id },
      data: {
        ...(input.title ? { title: input.title } : {}),
        type: nextType,
        startsAt: nextStartsAt,
        endsAt: nextEndsAt,
        timeZone: nextTimeZone,
        locationOrLink: nextLocation,
        ...(timesChanged ? { rescheduleCount: { increment: 1 } } : {}),
      },
    });

    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'INTERVIEW_RESCHEDULED',
        entityType: 'application',
        entityId: existing.applicationId,
        details: {
          interviewId: existing.id,
          oldStartsAt: existing.startsAt.toISOString(),
          oldEndsAt: existing.endsAt.toISOString(),
          newStartsAt: nextStartsAt.toISOString(),
          newEndsAt: nextEndsAt.toISOString(),
        },
      },
    });

    const recipients = [
      existing.application.candidate,
      ...staff,
    ];
    await tx.notification.createMany({
      data: recipients.map((r) => ({
        companyId,
        recipientUserId: r.id,
        eventType: 'INTERVIEW_RESCHEDULED',
        toEmail: r.email,
        subject: `Interview rescheduled: ${updated.title}`,
        body: `Hello ${r.fullName},\n\nYour interview "${updated.title}" has moved to ${nextStartsAt.toISOString()} (${nextTimeZone}).`,
        htmlBody: `<p>Hello ${r.fullName},</p><p>Your interview <strong>${updated.title}</strong> has moved to ${nextStartsAt.toISOString()} (${nextTimeZone}).</p>`,
        status: 'PENDING',
        idempotencyKey: `iv-resched-${existing.id}-${updated.rescheduleCount}-${r.id}`,
      })),
    });

    return updated;
  });
}

export async function cancelInterview(
  companyId: string | null,
  actorId: string,
  interviewId: string,
  reason: string,
) {
  if (!companyId) throw forbidden();

  return prisma.$transaction(async (tx) => {
    const existing = await tx.interview.findFirst({
      where: { id: interviewId, application: { job: { companyId } } },
      include: {
        application: {
          select: {
            id: true,
            candidate: { select: { id: true, email: true, fullName: true } },
          },
        },
        participants: { include: { user: { select: { id: true, email: true, fullName: true } } } },
      },
    });
    if (!existing) throw notFound('Interview not found');
    if (existing.status !== 'SCHEDULED') {
      throw conflict('Only scheduled interviews can be cancelled');
    }

    const updated = await tx.interview.update({
      where: { id: existing.id },
      data: { status: 'CANCELLED', cancelReason: reason },
    });

    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'INTERVIEW_CANCELLED',
        entityType: 'application',
        entityId: existing.applicationId,
        details: { interviewId: existing.id, reason },
      },
    });

    const recipients = [
      existing.application.candidate,
      ...existing.participants.map((p) => p.user),
    ];
    await tx.notification.createMany({
      data: recipients.map((r) => ({
        companyId,
        recipientUserId: r.id,
        eventType: 'INTERVIEW_CANCELLED',
        toEmail: r.email,
        subject: `Interview cancelled: ${existing.title}`,
        body: `Hello ${r.fullName},\n\nThe interview "${existing.title}" scheduled for ${existing.startsAt.toISOString()} has been cancelled.`,
        htmlBody: `<p>Hello ${r.fullName},</p><p>The interview <strong>${existing.title}</strong> has been cancelled.</p>`,
        status: 'PENDING',
        idempotencyKey: `iv-cancel-${existing.id}-${r.id}`,
      })),
    });

    return updated;
  });
}

export async function completeInterview(
  companyId: string | null,
  actorId: string,
  interviewId: string,
) {
  if (!companyId) throw forbidden();
  const existing = await prisma.interview.findFirst({
    where: { id: interviewId, application: { job: { companyId } } },
  });
  if (!existing) throw notFound('Interview not found');
  if (existing.status !== 'SCHEDULED') {
    throw conflict('Only scheduled interviews can be completed');
  }
  if (existing.startsAt.getTime() > Date.now()) {
    throw conflict('An interview can only be marked completed after its start time');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.interview.update({
      where: { id: existing.id },
      data: { status: 'COMPLETED' },
    });
    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'INTERVIEW_COMPLETED',
        entityType: 'application',
        entityId: existing.applicationId,
        details: { interviewId: existing.id },
      },
    });
    return updated;
  });
}

export async function submitInterviewFeedback(
  companyId: string | null,
  actorId: string,
  interviewId: string,
  input: { rating: number; recommendation: Recommendation; notes: string },
) {
  if (!companyId) throw forbidden();

  const existing = await prisma.interview.findFirst({
    where: { id: interviewId, application: { job: { companyId } } },
    include: { participants: true },
  });
  if (!existing) throw notFound('Interview not found');
  if (existing.status !== 'COMPLETED') {
    throw conflict('Feedback can only be submitted after the interview is completed');
  }

  const isAssigned = existing.participants.some((p) => p.userId === actorId);
  if (!isAssigned) {
    throw forbidden('Only assigned interview participants can submit feedback');
  }

  const dup = await prisma.interviewFeedback.findUnique({
    where: { interviewId_authorId: { interviewId, authorId: actorId } },
  });
  if (dup) {
    throw conflict('You have already submitted feedback for this interview');
  }

  return prisma.$transaction(async (tx) => {
    const created = await tx.interviewFeedback.create({
      data: {
        interviewId,
        authorId: actorId,
        rating: input.rating,
        recommendation: input.recommendation,
        notes: input.notes,
      },
    });
    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'INTERVIEW_FEEDBACK_SUBMITTED',
        entityType: 'application',
        entityId: existing.applicationId,
        details: { interviewId, rating: input.rating, recommendation: input.recommendation },
      },
    });
    return created;
  });
}

export async function updateInterviewSharedSummary(
  companyId: string | null,
  actorId: string,
  interviewId: string,
  input: { shareWithCandidate: boolean; summary?: string },
) {
  if (!companyId) throw forbidden();
  if (!UUID_REGEX.test(interviewId)) throw notFound('Interview not found');

  const existing = await prisma.interview.findFirst({
    where: { id: interviewId, application: { job: { companyId } } },
    select: { id: true, applicationId: true, status: true },
  });
  if (!existing) throw notFound('Interview not found');
  if (existing.status !== 'COMPLETED') {
    throw conflict('Candidate summary can only be shared after the interview is completed');
  }

  const trimmed = input.summary?.trim() || null;

  return prisma.$transaction(async (tx) => {
    const updated = await tx.interview.update({
      where: { id: existing.id },
      data: {
        shareSummaryWithCandidate: input.shareWithCandidate,
        sharedSummary: trimmed,
      },
      select: {
        id: true,
        shareSummaryWithCandidate: true,
        sharedSummary: true,
      },
    });

    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: input.shareWithCandidate ? 'INTERVIEW_SUMMARY_SHARED' : 'INTERVIEW_SUMMARY_UNSHARED',
        entityType: 'application',
        entityId: existing.applicationId,
        details: { interviewId: existing.id, shared: input.shareWithCandidate },
      },
    });

    return updated;
  });
}

const ROLE_DISPLAY_LABEL: Record<string, string> = {
  ADMIN: 'Administrator',
  HR: 'HR Recruiter',
};

export async function listCandidateInterviews(candidateId: string) {
  const rows = await prisma.interview.findMany({
    where: { application: { candidateId } },
    // Never include internal InterviewFeedback (ratings, notes, recommendations) or cancelReason!
    select: {
      id: true,
      title: true,
      type: true,
      startsAt: true,
      endsAt: true,
      timeZone: true,
      locationOrLink: true,
      status: true,
      rescheduleCount: true,
      shareSummaryWithCandidate: true,
      sharedSummary: true,
      participants: {
        select: {
          user: { select: { fullName: true, roleCode: true } },
        },
      },
      prepChecklists: {
        where: { candidateId },
        select: {
          reviewJobDescription: true,
          practisedQuestions: true,
          testedLinkCamera: true,
          preparedQuestionsToAsk: true,
        },
        take: 1,
      },
      application: {
        select: {
          id: true,
          job: { select: { id: true, title: true, company: { select: { name: true } } } },
        },
      },
    },
    orderBy: { startsAt: 'desc' },
  });

  const nowMs = Date.now();
  let upcoming = 0;
  let completed = 0;
  let rescheduled = 0;

  const data = rows.map((iv) => {
    if (iv.status === 'SCHEDULED' && iv.startsAt.getTime() >= nowMs) upcoming += 1;
    if (iv.status === 'COMPLETED') completed += 1;
    if (iv.rescheduleCount > 0) rescheduled += 1;

    const prep = iv.prepChecklists[0];
    const hasSharedFeedback = Boolean(
      iv.status === 'COMPLETED' && iv.shareSummaryWithCandidate && iv.sharedSummary?.trim(),
    );

    return {
      id: iv.id,
      applicationId: iv.application.id,
      jobId: iv.application.job.id,
      jobTitle: iv.application.job.title,
      companyName: iv.application.job.company.name,
      title: iv.title,
      type: iv.type,
      startsAt: iv.startsAt.toISOString(),
      endsAt: iv.endsAt.toISOString(),
      timeZone: iv.timeZone,
      locationOrLink: iv.locationOrLink,
      status: iv.status,
      rescheduleCount: iv.rescheduleCount,
      interviewers: iv.participants.map((p) => ({
        fullName: p.user.fullName,
        roleLabel: ROLE_DISPLAY_LABEL[p.user.roleCode] ?? 'Interviewer',
      })),
      checklist: {
        reviewJobDescription: prep?.reviewJobDescription ?? false,
        practisedQuestions: prep?.practisedQuestions ?? false,
        testedLinkCamera: prep?.testedLinkCamera ?? false,
        preparedQuestionsToAsk: prep?.preparedQuestionsToAsk ?? false,
      },
      feedbackAvailable: hasSharedFeedback,
      sharedSummary: hasSharedFeedback ? iv.sharedSummary!.trim() : null,
    };
  });

  return {
    data,
    summary: { upcoming, completed, rescheduled },
  };
}

export async function updateCandidateInterviewChecklist(
  candidateId: string,
  interviewId: string,
  input: {
    reviewJobDescription?: boolean;
    practisedQuestions?: boolean;
    testedLinkCamera?: boolean;
    preparedQuestionsToAsk?: boolean;
  },
) {
  if (!UUID_REGEX.test(interviewId)) throw notFound('Interview not found');

  const iv = await prisma.interview.findFirst({
    where: { id: interviewId, application: { candidateId } },
    select: { id: true },
  });
  if (!iv) throw notFound('Interview not found');

  const updated = await prisma.interviewPreparationChecklist.upsert({
    where: { interviewId_candidateId: { interviewId: iv.id, candidateId } },
    update: {
      ...(input.reviewJobDescription !== undefined
        ? { reviewJobDescription: input.reviewJobDescription }
        : {}),
      ...(input.practisedQuestions !== undefined
        ? { practisedQuestions: input.practisedQuestions }
        : {}),
      ...(input.testedLinkCamera !== undefined
        ? { testedLinkCamera: input.testedLinkCamera }
        : {}),
      ...(input.preparedQuestionsToAsk !== undefined
        ? { preparedQuestionsToAsk: input.preparedQuestionsToAsk }
        : {}),
    },
    create: {
      interviewId: iv.id,
      candidateId,
      reviewJobDescription: input.reviewJobDescription ?? false,
      practisedQuestions: input.practisedQuestions ?? false,
      testedLinkCamera: input.testedLinkCamera ?? false,
      preparedQuestionsToAsk: input.preparedQuestionsToAsk ?? false,
    },
  });

  return {
    reviewJobDescription: updated.reviewJobDescription,
    practisedQuestions: updated.practisedQuestions,
    testedLinkCamera: updated.testedLinkCamera,
    preparedQuestionsToAsk: updated.preparedQuestionsToAsk,
  };
}

function toInterviewIcsResponse(iv: {
  id: string;
  title: string;
  type: string;
  startsAt: Date;
  endsAt: Date;
  timeZone: string;
  locationOrLink: string;
  status: string;
  jobTitle: string;
  companyName: string;
}) {
  if (iv.status === 'CANCELLED') {
    throw conflict('Cancelled interviews cannot be downloaded to a calendar');
  }
  const slug = iv.jobTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const content = buildInterviewIcs({
    uid: iv.id,
    summary: `${iv.title} — ${iv.jobTitle} (${iv.companyName})`,
    description: `${iv.type} interview for ${iv.jobTitle} at ${iv.companyName} (${iv.timeZone}).`,
    location: iv.locationOrLink,
    startsAt: iv.startsAt,
    endsAt: iv.endsAt,
  });
  return {
    filename: `interview-${slug || 'schedule'}.ics`,
    content,
  };
}

export async function getCandidateInterviewIcs(candidateId: string, interviewId: string) {
  if (!UUID_REGEX.test(interviewId)) throw notFound('Interview not found');
  const iv = await prisma.interview.findFirst({
    where: { id: interviewId, application: { candidateId } },
    select: {
      id: true,
      title: true,
      type: true,
      startsAt: true,
      endsAt: true,
      timeZone: true,
      locationOrLink: true,
      status: true,
      application: {
        select: { job: { select: { title: true, company: { select: { name: true } } } } },
      },
    },
  });
  if (!iv) throw notFound('Interview not found');
  return toInterviewIcsResponse({
    ...iv,
    jobTitle: iv.application.job.title,
    companyName: iv.application.job.company.name,
  });
}

export async function getStaffInterviewIcs(companyId: string | null, interviewId: string) {
  if (!companyId) throw forbidden();
  if (!UUID_REGEX.test(interviewId)) throw notFound('Interview not found');
  const iv = await prisma.interview.findFirst({
    where: { id: interviewId, application: { job: { companyId } } },
    select: {
      id: true,
      title: true,
      type: true,
      startsAt: true,
      endsAt: true,
      timeZone: true,
      locationOrLink: true,
      status: true,
      application: {
        select: {
          candidate: { select: { fullName: true } },
          job: { select: { title: true, company: { select: { name: true } } } },
        },
      },
    },
  });
  if (!iv) throw notFound('Interview not found');
  return toInterviewIcsResponse({
    ...iv,
    title: `${iv.title} (${iv.application.candidate.fullName})`,
    jobTitle: iv.application.job.title,
    companyName: iv.application.job.company.name,
  });
}
