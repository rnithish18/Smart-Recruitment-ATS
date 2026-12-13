import type { CreateAssessmentInput, SubmitAssessmentInput } from '@ats/shared';
import { prisma } from '../db/prisma.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/errors.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function listCompanyAssessments(companyId: string | null) {
  if (!companyId) throw forbidden();

  const rows = await prisma.assessment.findMany({
    where: { companyId },
    include: {
      job: { select: { id: true, title: true } },
      creator: { select: { fullName: true } },
      questions: { orderBy: { orderIndex: 'asc' } },
      submissions: {
        include: {
          candidate: { select: { id: true, fullName: true, email: true } },
        },
        orderBy: { submittedAt: 'desc' },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  return rows.map((a) => ({
    id: a.id,
    title: a.title,
    description: a.description,
    durationMinutes: a.durationMinutes,
    isPublished: a.isPublished,
    job: a.job ? { id: a.job.id, title: a.job.title } : null,
    createdByName: a.creator.fullName,
    createdAt: a.createdAt.toISOString(),
    questionCount: a.questions.length,
    maxPoints: a.questions.reduce((acc, q) => acc + q.points, 0),
    questions: a.questions.map((q) => ({
      id: q.id,
      orderIndex: q.orderIndex,
      prompt: q.prompt,
      options: q.optionsJson as string[],
      correctOptionIndex: q.correctOptionIndex,
      points: q.points,
    })),
    submissions: a.submissions.map((s) => ({
      id: s.id,
      candidateId: s.candidateId,
      candidateName: s.candidate.fullName,
      candidateEmail: s.candidate.email,
      scorePoints: s.scorePoints,
      maxPoints: s.maxPoints,
      percentage: s.percentage,
      submittedAt: s.submittedAt.toISOString(),
    })),
  }));
}

export async function createCompanyAssessment(
  companyId: string | null,
  actorId: string,
  input: CreateAssessmentInput,
) {
  if (!companyId) throw forbidden();

  if (input.jobId) {
    const job = await prisma.job.findFirst({
      where: { id: input.jobId, companyId },
      select: { id: true },
    });
    if (!job) throw notFound('Job not found for your company');
  }

  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.assessment.create({
      data: {
        companyId,
        createdBy: actorId,
        jobId: input.jobId ?? null,
        title: input.title.trim(),
        description: input.description?.trim() || null,
        durationMinutes: input.durationMinutes ?? null,
        isPublished: input.isPublished,
        questions: {
          create: input.questions.map((q, index) => ({
            orderIndex: index,
            prompt: q.prompt.trim(),
            optionsJson: q.options.map((opt) => opt.trim()),
            correctOptionIndex: q.correctOptionIndex,
            points: q.points,
          })),
        },
      },
      include: {
        questions: { orderBy: { orderIndex: 'asc' } },
        job: { select: { id: true, title: true } },
      },
    });

    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'ASSESSMENT_CREATED',
        entityType: 'assessment',
        entityId: row.id,
        details: { title: row.title, questionCount: row.questions.length },
      },
    });

    return row;
  });

  return {
    id: created.id,
    title: created.title,
    description: created.description,
    durationMinutes: created.durationMinutes,
    isPublished: created.isPublished,
    job: created.job ? { id: created.job.id, title: created.job.title } : null,
    questionCount: created.questions.length,
    createdAt: created.createdAt.toISOString(),
  };
}

export async function toggleCompanyAssessmentPublish(
  companyId: string | null,
  assessmentId: string,
  isPublished: boolean,
) {
  if (!companyId) throw forbidden();
  if (!UUID_REGEX.test(assessmentId)) throw notFound('Assessment not found');

  const existing = await prisma.assessment.findFirst({
    where: { id: assessmentId, companyId },
  });
  if (!existing) throw notFound('Assessment not found');

  const updated = await prisma.assessment.update({
    where: { id: existing.id },
    data: { isPublished },
    select: { id: true, isPublished: true },
  });

  return updated;
}

export async function listCandidateAssessments(candidateId: string) {
  const applications = await prisma.application.findMany({
    where: { candidateId },
    select: { id: true, jobId: true, job: { select: { companyId: true } } },
  });

  const appliedCompanyIds = Array.from(new Set(applications.map((a) => a.job.companyId)));
  const appliedJobIds = new Set(applications.map((a) => a.jobId));

  const assessments = await prisma.assessment.findMany({
    where: {
      isPublished: true,
      OR: [
        ...(appliedCompanyIds.length > 0 ? [{ companyId: { in: appliedCompanyIds } }] : []),
        { job: { is: { status: 'PUBLISHED', approvalStatus: 'APPROVED' } } },
      ],
    },
    include: {
      company: { select: { name: true } },
      job: { select: { id: true, title: true } },
      questions: {
        select: { id: true, orderIndex: true, prompt: true, optionsJson: true, points: true },
        orderBy: { orderIndex: 'asc' },
      },
      submissions: {
        where: { candidateId },
        select: {
          id: true,
          scorePoints: true,
          maxPoints: true,
          percentage: true,
          submittedAt: true,
          answersJson: true,
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  return assessments
    .filter((a) => !a.jobId || appliedJobIds.has(a.jobId) || a.job)
    .map((a) => {
      const sub = a.submissions[0] ?? null;
      return {
        id: a.id,
        title: a.title,
        description: a.description,
        durationMinutes: a.durationMinutes,
        companyName: a.company.name,
        job: a.job ? { id: a.job.id, title: a.job.title } : null,
        questionCount: a.questions.length,
        maxPoints: a.questions.reduce((acc, q) => acc + q.points, 0),
        // Never leak correctOptionIndex to candidate endpoints
        questions: a.questions.map((q) => ({
          id: q.id,
          orderIndex: q.orderIndex,
          prompt: q.prompt,
          options: q.optionsJson as string[],
          points: q.points,
        })),
        submission: sub
          ? {
              id: sub.id,
              scorePoints: sub.scorePoints,
              maxPoints: sub.maxPoints,
              percentage: sub.percentage,
              answers: sub.answersJson as number[],
              submittedAt: sub.submittedAt.toISOString(),
            }
          : null,
      };
    });
}

export async function submitCandidateAssessment(
  candidateId: string,
  assessmentId: string,
  input: SubmitAssessmentInput,
) {
  if (!UUID_REGEX.test(assessmentId)) throw notFound('Assessment not found');

  const assessment = await prisma.assessment.findFirst({
    where: { id: assessmentId, isPublished: true },
    include: {
      questions: { orderBy: { orderIndex: 'asc' } },
      job: { select: { status: true } },
    },
  });
  if (!assessment || assessment.questions.length === 0) {
    throw notFound('Published assessment not found');
  }

  if (input.answers.length !== assessment.questions.length) {
    throw badRequest(`Answer all ${assessment.questions.length} question(s) before submitting`);
  }

  let linkedApplicationId: string | null = null;
  if (input.applicationId) {
    const app = await prisma.application.findFirst({
      where: { id: input.applicationId, candidateId },
      select: { id: true },
    });
    if (!app) throw notFound('Application not found');
    linkedApplicationId = app.id;
  } else if (assessment.jobId) {
    const app = await prisma.application.findUnique({
      where: { jobId_candidateId: { jobId: assessment.jobId, candidateId } },
      select: { id: true },
    });
    linkedApplicationId = app?.id ?? null;
  }

  const existing = await prisma.assessmentSubmission.findUnique({
    where: {
      assessmentId_candidateId: { assessmentId: assessment.id, candidateId },
    },
  });
  if (existing) {
    throw conflict('You have already submitted this assessment');
  }

  let scorePoints = 0;
  let maxPoints = 0;
  for (let i = 0; i < assessment.questions.length; i += 1) {
    const q = assessment.questions[i]!;
    const options = q.optionsJson as string[];
    const chosen = input.answers[i]!;
    if (chosen < 0 || chosen >= options.length) {
      throw badRequest(`Invalid option selected for question ${i + 1}`);
    }
    maxPoints += q.points;
    if (chosen === q.correctOptionIndex) {
      scorePoints += q.points;
    }
  }

  const percentage = maxPoints > 0 ? Math.round((scorePoints / maxPoints) * 100) : 0;

  const submission = await prisma.$transaction(async (tx) => {
    const row = await tx.assessmentSubmission.create({
      data: {
        assessmentId: assessment.id,
        applicationId: linkedApplicationId,
        candidateId,
        answersJson: input.answers,
        scorePoints,
        maxPoints,
        percentage,
      },
    });

    await tx.activityLog.create({
      data: {
        companyId: assessment.companyId,
        actorId: candidateId,
        action: 'ASSESSMENT_SUBMITTED',
        entityType: 'assessment',
        entityId: assessment.id,
        details: {
          submissionId: row.id,
          scorePoints,
          maxPoints,
          percentage,
        },
      },
    });

    return row;
  });

  return {
    id: submission.id,
    assessmentId: submission.assessmentId,
    scorePoints: submission.scorePoints,
    maxPoints: submission.maxPoints,
    percentage: submission.percentage,
    answers: submission.answersJson as number[],
    submittedAt: submission.submittedAt.toISOString(),
  };
}
