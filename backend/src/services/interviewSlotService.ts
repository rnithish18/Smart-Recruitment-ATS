import { Prisma } from '@prisma/client';
import type {
  ChooseInterviewSlotInput,
  CreateInterviewSlotBatchInput,
  InterviewSlotBatchStatus,
  InterviewSlotOptionStatus,
  InterviewType,
  RequestNewInterviewSlotsInput,
} from '@ats/shared';
import { prisma } from '../db/prisma.js';
import { deliverInAppNotification, deliverInAppNotifications } from './inAppNotificationService.js';
import { badRequest, conflict, forbidden, gone, notFound } from '../utils/errors.js';
import { assertNoOverlap, validateLinkOrLocation } from './interviewService.js';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ROLE_DISPLAY_LABEL: Record<string, string> = {
  ADMIN: 'Administrator',
  HR: 'HR Recruiter',
};

function assertValidTimeZone(timeZone: string): void {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
  } catch {
    throw badRequest('Invalid time zone', {
      timeZone: 'Select a valid IANA time zone (e.g. Asia/Kolkata)',
    });
  }
}

function formatRangeForNotification(startsAt: Date, endsAt: Date, timeZone: string): string {
  try {
    const dateFmt = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const timeFmt = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    return `${dateFmt.format(startsAt)}, ${timeFmt.format(startsAt)}-${timeFmt.format(endsAt)} (${timeZone})`;
  } catch {
    return `${startsAt.toISOString()} (${timeZone})`;
  }
}

async function syncExpiredSlotBatches(where: Prisma.InterviewSlotBatchWhereInput): Promise<void> {
  const now = new Date();
  const candidates = await prisma.interviewSlotBatch.findMany({
    where: {
      ...where,
      status: 'OPEN',
    },
    select: {
      id: true,
      expiresAt: true,
      options: {
        select: { id: true, startsAt: true, status: true },
      },
    },
  });

  const expiredIds: string[] = [];
  const staleOptionIds: string[] = [];
  for (const batch of candidates) {
    const hasFutureAvailableOption = batch.options.some(
      (opt) => opt.status === 'AVAILABLE' && opt.startsAt > now,
    );
    if (batch.expiresAt <= now || !hasFutureAvailableOption) {
      expiredIds.push(batch.id);
    } else {
      for (const opt of batch.options) {
        if (opt.status === 'AVAILABLE' && opt.startsAt <= now) {
          staleOptionIds.push(opt.id);
        }
      }
    }
  }

  if (staleOptionIds.length > 0) {
    await prisma.interviewSlotOption.updateMany({
      where: { id: { in: staleOptionIds }, status: 'AVAILABLE' },
      data: { status: 'EXPIRED' },
    });
  }

  if (expiredIds.length > 0) {
    await prisma.$transaction([
      prisma.interviewSlotBatch.updateMany({
        where: { id: { in: expiredIds }, status: 'OPEN' },
        data: { status: 'EXPIRED' },
      }),
      prisma.interviewSlotOption.updateMany({
        where: { batchId: { in: expiredIds }, status: 'AVAILABLE' },
        data: { status: 'EXPIRED' },
      }),
    ]);
  }
}

async function markBatchExpiredOutsideTx(batchId: string): Promise<void> {
  await prisma.$transaction([
    prisma.interviewSlotBatch.updateMany({
      where: { id: batchId, status: 'OPEN' },
      data: { status: 'EXPIRED' },
    }),
    prisma.interviewSlotOption.updateMany({
      where: { batchId, status: 'AVAILABLE' },
      data: { status: 'EXPIRED' },
    }),
  ]);
}

async function lockSchedulingUsers(
  tx: Prisma.TransactionClient,
  userIds: string[],
): Promise<void> {
  const uniqueSorted = Array.from(new Set(userIds)).sort();
  if (uniqueSorted.length === 0) return;
  await tx.$queryRaw(
    Prisma.sql`SELECT id FROM users WHERE id IN (${Prisma.join(uniqueSorted.map((id) => Prisma.sql`${id}::uuid`))}) ORDER BY id FOR UPDATE`,
  );
}

export async function proposeInterviewSlots(
  companyId: string | null,
  actorId: string,
  input: CreateInterviewSlotBatchInput,
) {
  if (!companyId) throw forbidden();
  assertValidTimeZone(input.timeZone);
  validateLinkOrLocation(input.type, input.locationOrLink);

  const nowMs = Date.now();
  const expiresAt = new Date(input.expiresAt);
  if (Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() <= nowMs) {
    throw badRequest('Slot expiry time must be in the future', {
      expiresAt: 'Choose a future expiry time',
    });
  }

  const sortedSlots = input.slots
    .map((s) => ({
      startsAt: new Date(s.startsAt),
      endsAt: new Date(s.endsAt),
    }))
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());

  for (let i = 0; i < sortedSlots.length; i += 1) {
    const slot = sortedSlots[i]!;
    if (slot.startsAt.getTime() <= nowMs) {
      throw badRequest('All proposed interview slots must be in the future', {
        [`slots.${i}.startsAt`]: 'Choose a future start time',
      });
    }
    if (slot.endsAt.getTime() <= slot.startsAt.getTime()) {
      throw badRequest('Slot end time must be after start time', {
        [`slots.${i}.endsAt`]: 'End time must be after start time',
      });
    }
    if (i > 0 && slot.startsAt.getTime() < sortedSlots[i - 1]!.endsAt.getTime()) {
      throw badRequest('Proposed time slots cannot overlap each other', {
        [`slots.${i}.startsAt`]: 'Choose non-overlapping time slots',
      });
    }
  }

  const latestStartMs = sortedSlots[sortedSlots.length - 1]!.startsAt.getTime();
  if (expiresAt.getTime() > latestStartMs) {
    throw badRequest('Expiry time cannot be later than the final proposed slot', {
      expiresAt: 'Choose an expiry time before or at the final slot start',
    });
  }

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
      throw conflict('Interview slots can only be proposed for applications in INTERVIEW stage');
    }

    const staff = await tx.user.findMany({
      where: {
        id: { in: uniqueParticipants },
        companyId,
        isActive: true,
        roleCode: { in: ['ADMIN', 'HR'] },
      },
      select: { id: true, fullName: true, roleCode: true },
    });
    if (staff.length !== uniqueParticipants.length) {
      throw badRequest('All interviewers must be active staff in your company', {
        participantIds: 'Select valid active staff from your company',
      });
    }

    await lockSchedulingUsers(tx, [app.candidate.id, ...uniqueParticipants]);

    for (const slot of sortedSlots) {
      await assertNoOverlap({
        tx,
        candidateId: app.candidate.id,
        participantIds: uniqueParticipants,
        startsAt: slot.startsAt,
        endsAt: slot.endsAt,
      });
    }

    const batch = await tx.interviewSlotBatch.create({
      data: {
        applicationId: app.id,
        companyId,
        createdBy: actorId,
        title: input.title,
        type: input.type,
        timeZone: input.timeZone,
        locationOrLink: input.locationOrLink,
        status: 'OPEN',
        expiresAt,
        participants: {
          create: uniqueParticipants.map((userId) => ({ userId })),
        },
        options: {
          create: sortedSlots.map((slot) => ({
            startsAt: slot.startsAt,
            endsAt: slot.endsAt,
            status: 'AVAILABLE',
          })),
        },
      },
      include: {
        participants: { include: { user: { select: { id: true, fullName: true, roleCode: true } } } },
        options: { orderBy: { startsAt: 'asc' } },
        application: {
          select: {
            id: true,
            candidate: { select: { id: true, fullName: true } },
            job: { select: { id: true, title: true } },
          },
        },
      },
    });

    const summaryRange = formatRangeForNotification(
      sortedSlots[0]!.startsAt,
      sortedSlots[0]!.endsAt,
      input.timeZone,
    );

    await deliverInAppNotification(tx, 'INTERVIEWS', {
      userId: app.candidate.id,
      kind: 'INTERVIEW',
      title: `Pick an interview slot: ${input.title}`,
      detail: `${app.job.company.name} proposed ${sortedSlots.length} time options for ${app.job.title} starting ${summaryRange}. Respond before ${expiresAt.toISOString()}.`,
      href: '/candidate/interviews',
    });

    await tx.notification.create({
      data: {
        companyId,
        recipientUserId: app.candidate.id,
        eventType: 'INTERVIEW_SCHEDULED',
        toEmail: app.candidate.email,
        subject: `Choose an interview time: ${input.title} (${app.job.title})`,
        body: `Hello ${app.candidate.fullName},\n\n${app.job.company.name} proposed ${sortedSlots.length} interview time slots (${input.timeZone}) for ${app.job.title}. Sign in to pick a slot or request new times before ${expiresAt.toISOString()}.`,
        htmlBody: `<p>Hello ${app.candidate.fullName},</p><p>${app.job.company.name} proposed ${sortedSlots.length} interview time slots (${input.timeZone}) for ${app.job.title}.</p>`,
        status: 'PENDING',
        idempotencyKey: `slot-prop-${batch.id}-${app.candidate.id}`,
      },
    });

    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'INTERVIEW_SLOTS_PROPOSED',
        entityType: 'application',
        entityId: app.id,
        details: {
          batchId: batch.id,
          optionCount: sortedSlots.length,
          timeZone: input.timeZone,
          expiresAt: expiresAt.toISOString(),
        },
      },
    });

    return {
      id: batch.id,
      applicationId: batch.applicationId,
      candidateName: batch.application.candidate.fullName,
      jobTitle: batch.application.job.title,
      title: batch.title,
      type: batch.type as InterviewType,
      timeZone: batch.timeZone,
      locationOrLink: batch.locationOrLink,
      status: batch.status as InterviewSlotBatchStatus,
      expiresAt: batch.expiresAt.toISOString(),
      candidateNote: batch.candidateNote,
      confirmedInterviewId: batch.confirmedInterviewId,
      createdAt: batch.createdAt.toISOString(),
      participants: batch.participants.map((p) => ({
        id: p.user.id,
        fullName: p.user.fullName,
        roleCode: p.user.roleCode,
      })),
      options: batch.options.map((opt) => ({
        id: opt.id,
        startsAt: opt.startsAt.toISOString(),
        endsAt: opt.endsAt.toISOString(),
        status: opt.status as InterviewSlotOptionStatus,
        chosenAt: opt.chosenAt?.toISOString() ?? null,
      })),
    };
  });
}

export async function listCompanySlotBatches(companyId: string | null) {
  if (!companyId) throw forbidden();
  await syncExpiredSlotBatches({ companyId });

  const rows = await prisma.interviewSlotBatch.findMany({
    where: { companyId },
    include: {
      application: {
        select: {
          id: true,
          candidate: { select: { id: true, fullName: true } },
          job: { select: { id: true, title: true } },
        },
      },
      participants: {
        include: { user: { select: { id: true, fullName: true, roleCode: true } } },
      },
      options: { orderBy: { startsAt: 'asc' } },
    },
    orderBy: [{ createdAt: 'desc' }],
    take: 50,
  });

  return {
    data: rows.map((batch) => ({
      id: batch.id,
      applicationId: batch.applicationId,
      candidateName: batch.application.candidate.fullName,
      jobTitle: batch.application.job.title,
      title: batch.title,
      type: batch.type as InterviewType,
      timeZone: batch.timeZone,
      locationOrLink: batch.locationOrLink,
      status: batch.status as InterviewSlotBatchStatus,
      expiresAt: batch.expiresAt.toISOString(),
      candidateNote: batch.candidateNote,
      confirmedInterviewId: batch.confirmedInterviewId,
      createdAt: batch.createdAt.toISOString(),
      participants: batch.participants.map((p) => ({
        id: p.user.id,
        fullName: p.user.fullName,
        roleCode: p.user.roleCode,
      })),
      options: batch.options.map((opt) => ({
        id: opt.id,
        startsAt: opt.startsAt.toISOString(),
        endsAt: opt.endsAt.toISOString(),
        status: opt.status as InterviewSlotOptionStatus,
        chosenAt: opt.chosenAt?.toISOString() ?? null,
      })),
    })),
  };
}

export async function cancelInterviewSlotBatch(
  companyId: string | null,
  actorId: string,
  batchId: string,
) {
  if (!companyId) throw forbidden();
  if (!UUID_REGEX.test(batchId)) throw notFound('Interview slot proposal not found');

  return prisma.$transaction(async (tx) => {
    const batch = await tx.interviewSlotBatch.findFirst({
      where: { id: batchId, companyId },
      include: {
        application: {
          select: {
            id: true,
            candidateId: true,
            job: { select: { title: true, company: { select: { name: true } } } },
          },
        },
      },
    });
    if (!batch) throw notFound('Interview slot proposal not found');
    if (batch.status === 'CONFIRMED' || batch.status === 'CANCELLED') {
      throw conflict('Only open or pending slot proposals can be cancelled');
    }

    const wasOpen = batch.status === 'OPEN';
    const updated = await tx.interviewSlotBatch.update({
      where: { id: batch.id },
      data: { status: 'CANCELLED' },
    });
    await tx.interviewSlotOption.updateMany({
      where: { batchId: batch.id, status: 'AVAILABLE' },
      data: { status: 'CANCELLED' },
    });

    if (wasOpen) {
      await deliverInAppNotification(tx, 'INTERVIEWS', {
        userId: batch.application.candidateId,
        kind: 'INTERVIEW',
        title: `Interview slots withdrawn: ${batch.title}`,
        detail: `${batch.application.job.company.name} withdrew the proposed slots for ${batch.application.job.title}.`,
        href: '/candidate/interviews',
      });
    }

    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'INTERVIEW_SLOTS_CANCELLED',
        entityType: 'application',
        entityId: batch.applicationId,
        details: { batchId: batch.id },
      },
    });

    return { id: updated.id, status: updated.status };
  });
}

export async function listCandidateSlotBatches(candidateId: string) {
  await syncExpiredSlotBatches({ application: { candidateId } });

  const rows = await prisma.interviewSlotBatch.findMany({
    where: { application: { candidateId } },
    select: {
      id: true,
      applicationId: true,
      title: true,
      type: true,
      timeZone: true,
      locationOrLink: true,
      status: true,
      expiresAt: true,
      candidateNote: true,
      confirmedInterviewId: true,
      createdAt: true,
      application: {
        select: {
          job: {
            select: {
              id: true,
              title: true,
              company: { select: { name: true } },
            },
          },
        },
      },
      participants: {
        select: {
          user: { select: { fullName: true, roleCode: true } },
        },
      },
      options: {
        orderBy: { startsAt: 'asc' },
        select: {
          id: true,
          startsAt: true,
          endsAt: true,
          status: true,
          chosenAt: true,
        },
      },
    },
    orderBy: [{ createdAt: 'desc' }],
  });

  return {
    data: rows.map((batch) => ({
      id: batch.id,
      applicationId: batch.applicationId,
      jobId: batch.application.job.id,
      jobTitle: batch.application.job.title,
      companyName: batch.application.job.company.name,
      title: batch.title,
      type: batch.type as InterviewType,
      timeZone: batch.timeZone,
      locationOrLink: batch.locationOrLink,
      status: batch.status as InterviewSlotBatchStatus,
      expiresAt: batch.expiresAt.toISOString(),
      candidateNote: batch.candidateNote,
      confirmedInterviewId: batch.confirmedInterviewId,
      createdAt: batch.createdAt.toISOString(),
      interviewers: batch.participants.map((p) => ({
        fullName: p.user.fullName,
        roleLabel: ROLE_DISPLAY_LABEL[p.user.roleCode] ?? 'Interviewer',
      })),
      options: batch.options.map((opt) => ({
        id: opt.id,
        startsAt: opt.startsAt.toISOString(),
        endsAt: opt.endsAt.toISOString(),
        status: opt.status as InterviewSlotOptionStatus,
        chosenAt: opt.chosenAt?.toISOString() ?? null,
      })),
    })),
  };
}

export async function chooseCandidateInterviewSlot(
  candidateId: string,
  batchId: string,
  input: ChooseInterviewSlotInput,
) {
  if (!UUID_REGEX.test(batchId)) throw notFound('Interview slot proposal not found');

  const existingCheck = await prisma.interviewSlotBatch.findFirst({
    where: { id: batchId, application: { candidateId } },
    select: {
      id: true,
      status: true,
      expiresAt: true,
      options: { select: { id: true, startsAt: true, status: true } },
    },
  });
  if (!existingCheck) throw notFound('Interview slot proposal not found');

  const now = new Date();
  if (existingCheck.status === 'OPEN') {
    const anyFutureOption = existingCheck.options.some(
      (opt) => opt.status === 'AVAILABLE' && opt.startsAt > now,
    );
    if (existingCheck.expiresAt <= now || !anyFutureOption) {
      await markBatchExpiredOutsideTx(existingCheck.id);
      throw gone('These interview time slots have expired');
    }
  } else if (existingCheck.status === 'EXPIRED') {
    throw gone('These interview time slots have expired');
  }

  return prisma.$transaction(async (tx) => {
    const batch = await tx.interviewSlotBatch.findFirst({
      where: { id: batchId, application: { candidateId } },
      include: {
        application: {
          select: {
            id: true,
            status: true,
            candidate: { select: { id: true, fullName: true, email: true } },
            job: { select: { id: true, title: true, companyId: true, company: { select: { name: true } } } },
          },
        },
        participants: {
          include: { user: { select: { id: true, fullName: true, email: true } } },
        },
        options: true,
      },
    });
    if (!batch) throw notFound('Interview slot proposal not found');
    if (batch.status !== 'OPEN') {
      if (batch.status === 'EXPIRED') throw gone('These interview time slots have expired');
      throw conflict('This interview slot proposal is no longer open');
    }

    const participantIds = batch.participants.map((p) => p.userId);
    await lockSchedulingUsers(tx, [candidateId, ...participantIds]);

    // Re-read status cleanly after locking users
    const lockedBatch = await tx.interviewSlotBatch.findUnique({
      where: { id: batch.id },
      select: { status: true, expiresAt: true },
    });
    if (!lockedBatch || lockedBatch.status !== 'OPEN') {
      throw conflict('This interview slot proposal is no longer open');
    }
    if (lockedBatch.expiresAt <= now) {
      throw gone('These interview time slots have expired');
    }

    const chosenOption = batch.options.find((opt) => opt.id === input.slotId);
    if (!chosenOption) throw notFound('Interview slot not found');
    if (chosenOption.status !== 'AVAILABLE') {
      throw conflict('Selected interview slot is no longer available');
    }
    if (chosenOption.startsAt <= now) {
      throw gone('Selected interview time slot has already passed');
    }
    if (batch.application.status !== 'INTERVIEW') {
      throw conflict('Interviews can only be confirmed while the application is in INTERVIEW stage');
    }

    await assertNoOverlap({
      tx,
      candidateId,
      participantIds,
      startsAt: chosenOption.startsAt,
      endsAt: chosenOption.endsAt,
    });

    const createdInterview = await tx.interview.create({
      data: {
        applicationId: batch.applicationId,
        title: batch.title,
        type: batch.type,
        startsAt: chosenOption.startsAt,
        endsAt: chosenOption.endsAt,
        timeZone: batch.timeZone,
        locationOrLink: batch.locationOrLink,
        status: 'SCHEDULED',
        createdBy: batch.createdBy,
        participants: {
          create: participantIds.map((userId) => ({ userId })),
        },
      },
      include: {
        participants: { include: { user: { select: { id: true, fullName: true } } } },
      },
    });

    await tx.interviewSlotOption.update({
      where: { id: chosenOption.id },
      data: { status: 'SELECTED', chosenAt: now },
    });
    await tx.interviewSlotOption.updateMany({
      where: { batchId: batch.id, id: { not: chosenOption.id }, status: 'AVAILABLE' },
      data: { status: 'CANCELLED' },
    });
    await tx.interviewSlotBatch.update({
      where: { id: batch.id },
      data: {
        status: 'CONFIRMED',
        confirmedInterviewId: createdInterview.id,
      },
    });

    const bookedLabel = formatRangeForNotification(
      chosenOption.startsAt,
      chosenOption.endsAt,
      batch.timeZone,
    );

    const staffNotifyIds = Array.from(new Set([batch.createdBy, ...participantIds]));
    await deliverInAppNotifications(tx, 'INTERVIEWS', [
      ...staffNotifyIds.map((uid) => ({
        userId: uid,
        kind: 'INTERVIEW' as const,
        title: `Interview slot confirmed: ${batch.title}`,
        detail: `${batch.application.candidate.fullName} selected ${bookedLabel} for ${batch.application.job.title}.`,
        href: '/hr/interviews',
      })),
      {
        userId: candidateId,
        kind: 'INTERVIEW' as const,
        title: `Interview confirmed: ${batch.title}`,
        detail: `${batch.application.job.company.name} booked for ${bookedLabel}. Calendar links are ready.`,
        href: '/candidate/interviews',
      },
    ]);

    const emailRecipients = [
      {
        id: batch.application.candidate.id,
        email: batch.application.candidate.email,
        name: batch.application.candidate.fullName,
      },
      ...batch.participants.map((p) => ({
        id: p.user.id,
        email: p.user.email,
        name: p.user.fullName,
      })),
    ];

    await tx.notification.createMany({
      data: emailRecipients.map((r) => ({
        companyId: batch.companyId,
        recipientUserId: r.id,
        eventType: 'INTERVIEW_SCHEDULED',
        toEmail: r.email,
        subject: `Interview confirmed: ${createdInterview.title} (${batch.application.job.title})`,
        body: `Hello ${r.name},\n\nThe interview "${createdInterview.title}" for ${batch.application.job.title} at ${batch.application.job.company.name} is confirmed for ${bookedLabel}.\nLocation/Link: ${createdInterview.locationOrLink}`,
        htmlBody: `<p>Hello ${r.name},</p><p>Your interview <strong>${createdInterview.title}</strong> for ${batch.application.job.title} is confirmed for ${bookedLabel}.</p><p>Location/Link: ${createdInterview.locationOrLink}</p>`,
        status: 'PENDING',
        idempotencyKey: `iv-sched-${createdInterview.id}-${r.id}`,
      })),
    });

    await tx.activityLog.create({
      data: {
        companyId: batch.companyId,
        actorId: candidateId,
        action: 'INTERVIEW_SLOT_CONFIRMED',
        entityType: 'application',
        entityId: batch.applicationId,
        details: {
          batchId: batch.id,
          slotId: chosenOption.id,
          interviewId: createdInterview.id,
          startsAt: chosenOption.startsAt.toISOString(),
        },
      },
    });

    return {
      interview: {
        id: createdInterview.id,
        applicationId: createdInterview.applicationId,
        title: createdInterview.title,
        type: createdInterview.type,
        startsAt: createdInterview.startsAt.toISOString(),
        endsAt: createdInterview.endsAt.toISOString(),
        timeZone: createdInterview.timeZone,
        locationOrLink: createdInterview.locationOrLink,
        status: createdInterview.status,
      },
      batchId: batch.id,
      slotId: chosenOption.id,
    };
  });
}

export async function requestNewCandidateInterviewSlots(
  candidateId: string,
  batchId: string,
  input: RequestNewInterviewSlotsInput,
) {
  if (!UUID_REGEX.test(batchId)) throw notFound('Interview slot proposal not found');

  const existingCheck = await prisma.interviewSlotBatch.findFirst({
    where: { id: batchId, application: { candidateId } },
    select: { id: true, status: true, expiresAt: true },
  });
  if (!existingCheck) throw notFound('Interview slot proposal not found');

  const now = new Date();
  if (existingCheck.status === 'OPEN' && existingCheck.expiresAt <= now) {
    await markBatchExpiredOutsideTx(existingCheck.id);
    throw gone('These interview time slots have expired');
  }
  if (existingCheck.status === 'EXPIRED') {
    throw gone('These interview time slots have expired');
  }

  return prisma.$transaction(async (tx) => {
    const batch = await tx.interviewSlotBatch.findFirst({
      where: { id: batchId, application: { candidateId } },
      include: {
        application: {
          select: {
            id: true,
            candidate: { select: { id: true, fullName: true } },
            job: { select: { title: true } },
          },
        },
        participants: { select: { userId: true } },
      },
    });
    if (!batch) throw notFound('Interview slot proposal not found');
    if (batch.status !== 'OPEN') {
      throw conflict('Only open slot proposals can request new times');
    }

    const updated = await tx.interviewSlotBatch.update({
      where: { id: batch.id },
      data: {
        status: 'NEW_TIMES_REQUESTED',
        candidateNote: input.note,
      },
    });
    await tx.interviewSlotOption.updateMany({
      where: { batchId: batch.id, status: 'AVAILABLE' },
      data: { status: 'CANCELLED' },
    });

    const staffNotifyIds = Array.from(
      new Set([batch.createdBy, ...batch.participants.map((p) => p.userId)]),
    );

    await deliverInAppNotifications(
      tx,
      'INTERVIEWS',
      staffNotifyIds.map((uid) => ({
        userId: uid,
        kind: 'INTERVIEW',
        title: `New interview times requested: ${batch.title}`,
        detail: `${batch.application.candidate.fullName} requested alternate times for ${batch.application.job.title} (${batch.timeZone}): "${input.note}"`,
        href: '/hr/interviews',
      })),
    );

    await tx.activityLog.create({
      data: {
        companyId: batch.companyId,
        actorId: candidateId,
        action: 'INTERVIEW_NEW_TIMES_REQUESTED',
        entityType: 'application',
        entityId: batch.applicationId,
        details: { batchId: batch.id },
      },
    });

    return {
      id: updated.id,
      status: updated.status,
      candidateNote: updated.candidateNote,
    };
  });
}
