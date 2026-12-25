import type { PutJobRubricInput, UpsertInterviewScorecardInput } from '@ats/shared';
import { prisma } from '../db/prisma.js';
import { buildCsv } from '../utils/csv.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/errors.js';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface RubricCriterionDto {
  id: string;
  sortOrder: number;
  name: string;
  description: string;
}

export interface ScorecardRatingDto {
  criterionId: string | null;
  criterionName: string;
  criterionDescription: string;
  sortOrder: number;
  score: number;
}

export interface ScorecardEntryDto {
  id: string;
  interviewId: string;
  interviewTitle: string;
  interviewStartsAt: string;
  authorId: string;
  authorName: string;
  authorRoleCode: string;
  createdAt: string;
  updatedAt: string;
  notes: string | null;
  notesCleared: boolean;
  canEdit: boolean;
  ratings: ScorecardRatingDto[];
}

function formatScorecardEntry(params: {
  feedback: {
    id: string;
    interviewId: string;
    authorId: string;
    notes: string | null;
    createdAt: Date;
    updatedAt: Date;
    author: { id: string; fullName: string; roleCode: string };
    scorecardRatings: Array<{
      criterionId: string | null;
      criterionName: string;
      criterionDescription: string;
      sortOrder: number;
      score: number;
    }>;
  };
  interviewTitle: string;
  interviewStartsAt: Date;
  interviewStatus: string;
  isEditableStage: boolean;
  actorId: string;
}): ScorecardEntryDto {
  const { feedback, interviewTitle, interviewStartsAt, interviewStatus, isEditableStage, actorId } = params;
  return {
    id: feedback.id,
    interviewId: feedback.interviewId,
    interviewTitle,
    interviewStartsAt: interviewStartsAt.toISOString(),
    authorId: feedback.authorId,
    authorName: feedback.author.fullName,
    authorRoleCode: feedback.author.roleCode,
    createdAt: feedback.createdAt.toISOString(),
    updatedAt: feedback.updatedAt.toISOString(),
    notes: feedback.notes,
    notesCleared: feedback.notes === null,
    canEdit:
      feedback.authorId === actorId &&
      isEditableStage &&
      interviewStatus === 'COMPLETED',
    ratings: feedback.scorecardRatings
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((r) => ({
        criterionId: r.criterionId,
        criterionName: r.criterionName,
        criterionDescription: r.criterionDescription,
        sortOrder: r.sortOrder,
        score: r.score,
      })),
  };
}

export async function getJobRubric(companyId: string | null, jobId: string) {
  if (!companyId) throw forbidden();
  if (!UUID_REGEX.test(jobId)) throw notFound('Job not found');

  const job = await prisma.job.findFirst({
    where: { id: jobId, companyId },
    select: {
      id: true,
      title: true,
      status: true,
      rubricCriteria: {
        orderBy: { sortOrder: 'asc' },
        select: { id: true, sortOrder: true, name: true, description: true },
      },
    },
  });
  if (!job) throw notFound('Job not found');

  return {
    jobId: job.id,
    jobTitle: job.title,
    jobStatus: job.status,
    criteria: job.rubricCriteria,
  };
}

export async function putJobRubric(
  companyId: string | null,
  actorId: string,
  jobId: string,
  input: PutJobRubricInput,
) {
  if (!companyId) throw forbidden();
  if (!UUID_REGEX.test(jobId)) throw notFound('Job not found');

  const job = await prisma.job.findFirst({
    where: { id: jobId, companyId },
    select: { id: true, title: true, status: true },
  });
  if (!job) throw notFound('Job not found');
  if (job.status === 'ARCHIVED') {
    throw conflict('Archived jobs are read-only and their rubric cannot be changed');
  }

  return prisma.$transaction(async (tx) => {
    await tx.jobRubricCriterion.deleteMany({ where: { jobId: job.id } });

    const created: RubricCriterionDto[] = [];
    for (let i = 0; i < input.criteria.length; i += 1) {
      const item = input.criteria[i]!;
      const row = await tx.jobRubricCriterion.create({
        data: {
          jobId: job.id,
          sortOrder: i,
          name: item.name,
          description: item.description,
        },
        select: { id: true, sortOrder: true, name: true, description: true },
      });
      created.push(row);
    }

    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'JOB_RUBRIC_UPDATED',
        entityType: 'job',
        entityId: job.id,
        details: { criteriaCount: created.length },
      },
    });

    return {
      jobId: job.id,
      jobTitle: job.title,
      jobStatus: job.status,
      criteria: created,
    };
  });
}

export async function upsertInterviewScorecard(
  companyId: string | null,
  actorId: string,
  interviewId: string,
  input: UpsertInterviewScorecardInput,
) {
  if (!companyId) throw forbidden();
  if (!UUID_REGEX.test(interviewId)) throw notFound('Interview not found');

  const interview = await prisma.interview.findFirst({
    where: { id: interviewId, application: { job: { companyId } } },
    include: {
      participants: { select: { userId: true } },
      application: {
        select: {
          id: true,
          status: true,
          job: {
            select: {
              id: true,
              rubricCriteria: {
                orderBy: { sortOrder: 'asc' },
                select: { id: true, sortOrder: true, name: true, description: true },
              },
            },
          },
        },
      },
    },
  });

  if (!interview) throw notFound('Interview not found');

  const isParticipant = interview.participants.some((p) => p.userId === actorId);
  if (!isParticipant) {
    throw forbidden('Only assigned interview participants can record or edit their scorecard');
  }

  if (interview.status !== 'COMPLETED') {
    throw conflict('Scorecards can only be recorded after the interview is completed');
  }

  if (interview.application.status !== 'INTERVIEW') {
    throw conflict('Scorecards are read-only once the application has left the interview stage');
  }

  const rubric = interview.application.job.rubricCriteria;
  if (rubric.length === 0) {
    throw conflict('Configure a job rubric before recording interview scorecards');
  }

  const ratingByCriterionId = new Map(input.ratings.map((r) => [r.criterionId, r.score]));
  if (ratingByCriterionId.size !== rubric.length) {
    throw badRequest('Rate every rubric criterion from 1 to 5', {
      ratings: 'Provide one rating for each criterion defined on the job rubric',
    });
  }
  for (const criterion of rubric) {
    if (!ratingByCriterionId.has(criterion.id)) {
      throw badRequest('Rate every rubric criterion from 1 to 5', {
        ratings: `Missing rating for criterion "${criterion.name}"`,
      });
    }
  }

  const saved = await prisma.$transaction(async (tx) => {
    const existing = await tx.interviewFeedback.findUnique({
      where: { interviewId_authorId: { interviewId: interview.id, authorId: actorId } },
      select: { id: true },
    });

    const feedback = existing
      ? await tx.interviewFeedback.update({
          where: { id: existing.id },
          data: {
            rating: null,
            recommendation: null,
            notes: input.notes,
          },
          select: { id: true },
        })
      : await tx.interviewFeedback.create({
          data: {
            interviewId: interview.id,
            authorId: actorId,
            rating: null,
            recommendation: null,
            notes: input.notes,
          },
          select: { id: true },
        });

    await tx.interviewScorecardRating.deleteMany({
      where: { feedbackId: feedback.id },
    });

    for (const criterion of rubric) {
      await tx.interviewScorecardRating.create({
        data: {
          feedbackId: feedback.id,
          criterionId: criterion.id,
          criterionName: criterion.name,
          criterionDescription: criterion.description,
          sortOrder: criterion.sortOrder,
          score: ratingByCriterionId.get(criterion.id)!,
        },
      });
    }

    // Never log notes or any rating summary/total/average/recommendation
    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'INTERVIEW_SCORECARD_SAVED',
        entityType: 'application',
        entityId: interview.application.id,
        details: {
          interviewId: interview.id,
          criteriaCount: rubric.length,
        },
      },
    });

    return tx.interviewFeedback.findUniqueOrThrow({
      where: { id: feedback.id },
      include: {
        author: { select: { id: true, fullName: true, roleCode: true } },
        scorecardRatings: { orderBy: { sortOrder: 'asc' } },
      },
    });
  });

  return formatScorecardEntry({
    feedback: saved,
    interviewTitle: interview.title,
    interviewStartsAt: interview.startsAt,
    interviewStatus: interview.status,
    isEditableStage: true,
    actorId,
  });
}

export async function updateScorecardById(
  companyId: string | null,
  actorId: string,
  feedbackId: string,
  input: UpsertInterviewScorecardInput,
) {
  if (!companyId) throw forbidden();
  if (!UUID_REGEX.test(feedbackId)) throw notFound('Scorecard not found');

  const existing = await prisma.interviewFeedback.findFirst({
    where: {
      id: feedbackId,
      interview: { application: { job: { companyId } } },
    },
    select: {
      id: true,
      interviewId: true,
      authorId: true,
    },
  });

  if (!existing) throw notFound('Scorecard not found');
  if (existing.authorId !== actorId) {
    throw forbidden('You can only edit your own scorecard');
  }

  return upsertInterviewScorecard(companyId, actorId, existing.interviewId, input);
}

export async function listApplicationScorecards(
  companyId: string | null,
  actorId: string,
  applicationId: string,
) {
  if (!companyId) throw forbidden();
  if (!UUID_REGEX.test(applicationId)) throw notFound('Application not found');

  const app = await prisma.application.findFirst({
    where: { id: applicationId, job: { companyId } },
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
      interviews: {
        orderBy: { startsAt: 'asc' },
        include: {
          participants: {
            include: { user: { select: { id: true, fullName: true, roleCode: true } } },
          },
          feedback: {
            orderBy: { createdAt: 'asc' },
            include: {
              author: { select: { id: true, fullName: true, roleCode: true } },
              scorecardRatings: { orderBy: { sortOrder: 'asc' } },
            },
          },
        },
      },
    },
  });

  if (!app) throw notFound('Application not found');

  const isEditableStage = app.status === 'INTERVIEW';
  const scorecards: ScorecardEntryDto[] = [];

  const interviews = app.interviews.map((iv) => {
    const participants = iv.participants.map((p) => p.user);
    const ivScorecards = iv.feedback.map((f) =>
      formatScorecardEntry({
        feedback: f,
        interviewTitle: iv.title,
        interviewStartsAt: iv.startsAt,
        interviewStatus: iv.status,
        isEditableStage,
        actorId,
      }),
    );
    scorecards.push(...ivScorecards);
    const myScorecard = ivScorecards.find((s) => s.authorId === actorId) ?? null;

    return {
      id: iv.id,
      title: iv.title,
      type: iv.type,
      startsAt: iv.startsAt.toISOString(),
      status: iv.status,
      participants,
      canCurrentUserScore:
        isEditableStage &&
        iv.status === 'COMPLETED' &&
        participants.some((p) => p.id === actorId) &&
        app.job.rubricCriteria.length > 0,
      myScorecardId: myScorecard?.id ?? null,
    };
  });

  return {
    applicationId: app.id,
    applicationStatus: app.status,
    candidateName: app.candidate.fullName,
    isEditableStage,
    jobId: app.job.id,
    jobTitle: app.job.title,
    rubricCriteria: app.job.rubricCriteria,
    interviews,
    scorecards,
  };
}

export async function listInterviewScorecards(
  companyId: string | null,
  actorId: string,
  interviewId: string,
) {
  if (!companyId) throw forbidden();
  if (!UUID_REGEX.test(interviewId)) throw notFound('Interview not found');

  const iv = await prisma.interview.findFirst({
    where: { id: interviewId, application: { job: { companyId } } },
    include: {
      participants: {
        include: { user: { select: { id: true, fullName: true, roleCode: true } } },
      },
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
      feedback: {
        orderBy: { createdAt: 'asc' },
        include: {
          author: { select: { id: true, fullName: true, roleCode: true } },
          scorecardRatings: { orderBy: { sortOrder: 'asc' } },
        },
      },
    },
  });

  if (!iv) throw notFound('Interview not found');

  const isEditableStage = iv.application.status === 'INTERVIEW';
  const participants = iv.participants.map((p) => p.user);

  return {
    interviewId: iv.id,
    interviewTitle: iv.title,
    interviewStatus: iv.status,
    startsAt: iv.startsAt.toISOString(),
    applicationId: iv.application.id,
    applicationStatus: iv.application.status,
    candidateName: iv.application.candidate.fullName,
    isEditableStage,
    jobId: iv.application.job.id,
    jobTitle: iv.application.job.title,
    rubricCriteria: iv.application.job.rubricCriteria,
    participants,
    canCurrentUserScore:
      isEditableStage &&
      iv.status === 'COMPLETED' &&
      participants.some((p) => p.id === actorId) &&
      iv.application.job.rubricCriteria.length > 0,
    scorecards: iv.feedback.map((f) =>
      formatScorecardEntry({
        feedback: f,
        interviewTitle: iv.title,
        interviewStartsAt: iv.startsAt,
        interviewStatus: iv.status,
        isEditableStage,
        actorId,
      }),
    ),
  };
}

export async function exportApplicationScorecardsCsv(
  companyId: string | null,
  actorId: string,
  applicationId: string,
): Promise<string> {
  const data = await listApplicationScorecards(companyId, actorId, applicationId);
  const rows: Array<Array<string | number>> = [];

  for (const sc of data.scorecards) {
    const safeNotes = sc.notesCleared
      ? '[Notes cleared by retention or deletion]'
      : (sc.notes ?? '');

    if (sc.ratings.length === 0) {
      rows.push([
        sc.interviewTitle,
        sc.interviewStartsAt,
        sc.authorName,
        '',
        '',
        '',
        safeNotes,
      ]);
      continue;
    }

    for (const r of sc.ratings) {
      rows.push([
        sc.interviewTitle,
        sc.interviewStartsAt,
        sc.authorName,
        r.criterionName,
        r.criterionDescription,
        r.score,
        safeNotes,
      ]);
    }
  }

  return buildCsv(
    [
      'Interview',
      'Interview Date',
      'Interviewer',
      'Criterion',
      'Description',
      'Rating (1-5)',
      'Notes',
    ],
    rows,
  );
}
