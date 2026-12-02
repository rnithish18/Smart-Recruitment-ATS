import type { OnboardingOwnerType, OnboardingTaskStatus } from '@ats/shared';
import { prisma } from '../db/prisma.js';
import { conflict, forbidden, notFound } from '../utils/errors.js';

export async function listCompanyOnboarding(companyId: string | null) {
  if (!companyId) throw forbidden();
  const hiredApps = await prisma.application.findMany({
    where: { job: { companyId }, status: 'HIRED' },
    include: {
      candidate: { select: { fullName: true, email: true } },
      job: { select: { title: true } },
      onboardingTasks: { orderBy: [{ ownerType: 'asc' }, { createdAt: 'asc' }] },
    },
    orderBy: { statusChangedAt: 'desc' },
  });

  return {
    data: hiredApps.map((a) => ({
      applicationId: a.id,
      candidateName: a.candidate.fullName,
      candidateEmail: a.candidate.email,
      jobTitle: a.job.title,
      tasks: a.onboardingTasks.map((t) => ({
        id: t.id,
        title: t.title,
        description: t.description,
        ownerType: t.ownerType,
        dueDate: t.dueDate ? t.dueDate.toISOString().slice(0, 10) : null,
        status: t.status,
        completedAt: t.completedAt?.toISOString() ?? null,
      })),
    })),
  };
}

export async function listApplicationOnboardingTasks(
  companyId: string | null,
  applicationId: string,
) {
  if (!companyId) throw forbidden();
  const app = await prisma.application.findFirst({
    where: { id: applicationId, job: { companyId } },
    select: { id: true },
  });
  if (!app) throw notFound('Application not found');

  const tasks = await prisma.onboardingTask.findMany({
    where: { applicationId: app.id },
    orderBy: [{ ownerType: 'asc' }, { createdAt: 'asc' }],
  });
  return { data: tasks };
}

export async function createOnboardingTask(
  companyId: string | null,
  actorId: string,
  applicationId: string,
  input: {
    title: string;
    description?: string;
    ownerType: OnboardingOwnerType;
    dueDate?: string | null;
  },
) {
  if (!companyId) throw forbidden();
  const app = await prisma.application.findFirst({
    where: { id: applicationId, job: { companyId } },
  });
  if (!app) throw notFound('Application not found');
  if (app.status !== 'HIRED') {
    throw conflict('Onboarding tasks can only be added to hired applications');
  }

  return prisma.$transaction(async (tx) => {
    const created = await tx.onboardingTask.create({
      data: {
        applicationId: app.id,
        title: input.title,
        description: input.description ?? null,
        ownerType: input.ownerType,
        dueDate: input.dueDate ? new Date(`${input.dueDate}T00:00:00.000Z`) : null,
      },
    });
    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'ONBOARDING_TASK_CREATED',
        entityType: 'application',
        entityId: app.id,
        details: { taskId: created.id, title: created.title },
      },
    });
    return created;
  });
}

export async function updateOnboardingTask(
  companyId: string | null,
  actorId: string,
  taskId: string,
  input: {
    title?: string;
    description?: string | null;
    ownerType?: OnboardingOwnerType;
    dueDate?: string | null;
    status?: OnboardingTaskStatus;
  },
) {
  if (!companyId) throw forbidden();
  const existing = await prisma.onboardingTask.findFirst({
    where: { id: taskId, application: { job: { companyId } } },
  });
  if (!existing) throw notFound('Onboarding task not found');

  return prisma.$transaction(async (tx) => {
    const updated = await tx.onboardingTask.update({
      where: { id: existing.id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.ownerType !== undefined ? { ownerType: input.ownerType } : {}),
        ...(input.dueDate !== undefined
          ? { dueDate: input.dueDate ? new Date(`${input.dueDate}T00:00:00.000Z`) : null }
          : {}),
        ...(input.status !== undefined
          ? {
              status: input.status,
              completedAt: input.status === 'DONE' ? new Date() : null,
            }
          : {}),
      },
    });
    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'ONBOARDING_TASK_UPDATED',
        entityType: 'application',
        entityId: existing.applicationId,
        details: { taskId: updated.id, status: updated.status },
      },
    });
    return updated;
  });
}

export async function listCandidateOnboarding(candidateId: string) {
  const tasks = await prisma.onboardingTask.findMany({
    where: {
      application: { candidateId },
      ownerType: 'CANDIDATE',
    },
    include: {
      application: {
        select: {
          id: true,
          job: { select: { title: true, company: { select: { name: true } } } },
        },
      },
    },
    orderBy: [{ status: 'asc' }, { dueDate: 'asc' }],
  });

  return {
    data: tasks.map((t) => ({
      id: t.id,
      applicationId: t.applicationId,
      jobTitle: t.application.job.title,
      companyName: t.application.job.company.name,
      title: t.title,
      description: t.description,
      dueDate: t.dueDate ? t.dueDate.toISOString().slice(0, 10) : null,
      status: t.status,
      completedAt: t.completedAt?.toISOString() ?? null,
    })),
  };
}

export async function completeCandidateOnboardingTask(candidateId: string, taskId: string) {
  const task = await prisma.onboardingTask.findFirst({
    where: { id: taskId, application: { candidateId } },
  });
  if (!task) throw notFound('Onboarding task not found');
  if (task.ownerType !== 'CANDIDATE') {
    throw forbidden('Candidates can only complete candidate-assigned tasks');
  }
  if (task.status === 'DONE') return task;

  return prisma.onboardingTask.update({
    where: { id: task.id },
    data: { status: 'DONE', completedAt: new Date() },
  });
}
