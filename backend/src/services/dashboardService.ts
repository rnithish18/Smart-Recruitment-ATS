import { prisma } from '../db/prisma.js';
import { forbidden } from '../utils/errors.js';

export async function getCandidateOverview(candidateId: string) {
  const [profile, resumeCount, applications, upcomingInterviews, pendingOffers, pendingTasks] =
    await Promise.all([
      prisma.candidateProfile.findUnique({ where: { userId: candidateId } }),
      prisma.resume.count({ where: { candidateId, deletedAt: null } }),
      prisma.application.findMany({
        where: { candidateId },
        include: {
          job: { select: { id: true, title: true, location: true, company: { select: { name: true } } } },
        },
        orderBy: { statusChangedAt: 'desc' },
      }),
      prisma.interview.findMany({
        where: {
          application: { candidateId },
          status: 'SCHEDULED',
          startsAt: { gte: new Date() },
        },
        include: {
          application: { select: { id: true, job: { select: { title: true, company: { select: { name: true } } } } } },
        },
        orderBy: { startsAt: 'asc' },
        take: 5,
      }),
      prisma.offer.findMany({
        where: {
          application: { candidateId },
          status: 'ISSUED',
        },
        include: {
          application: { select: { id: true, job: { select: { title: true, company: { select: { name: true } } } } } },
        },
        orderBy: { issuedAt: 'desc' },
      }),
      prisma.onboardingTask.count({
        where: {
          application: { candidateId },
          ownerType: 'CANDIDATE',
          status: 'PENDING',
        },
      }),
    ]);

  const missingProfileFields: string[] = [];
  if (!profile?.city) missingProfileFields.push('City');
  if (!profile?.headline) missingProfileFields.push('Headline');
  if (profile?.yearsExperience === null || profile?.yearsExperience === undefined) {
    missingProfileFields.push('Years of experience');
  }
  if (!profile?.skills || profile.skills.length === 0) missingProfileFields.push('Skills');
  if (resumeCount === 0) missingProfileFields.push('Resume');

  return {
    profileComplete: missingProfileFields.length === 0,
    missingProfileFields,
    applicationsCount: applications.length,
    applications: applications.slice(0, 5).map((a) => ({
      id: a.id,
      jobTitle: a.job.title,
      companyName: a.job.company.name,
      status: a.status,
      submittedAt: a.submittedAt.toISOString(),
      statusChangedAt: a.statusChangedAt.toISOString(),
    })),
    upcomingInterviews: upcomingInterviews.map((iv) => ({
      id: iv.id,
      title: iv.title,
      jobTitle: iv.application.job.title,
      companyName: iv.application.job.company.name,
      startsAt: iv.startsAt.toISOString(),
      timeZone: iv.timeZone,
      type: iv.type,
    })),
    pendingOffers: pendingOffers.map((o) => ({
      id: o.id,
      jobTitle: o.application.job.title,
      companyName: o.application.job.company.name,
      salary: o.salary,
      currency: o.currency,
      issuedAt: o.issuedAt?.toISOString() ?? null,
    })),
    pendingOnboardingTasks: pendingTasks,
  };
}

export async function getHrDashboard(companyId: string | null) {
  if (!companyId) throw forbidden();

  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const now = new Date();

  const [newApplications, staleApplications, upcomingInterviews, missingFeedback, pendingOffers] =
    await Promise.all([
      prisma.application.findMany({
        where: { job: { companyId }, status: 'APPLIED' },
        include: {
          candidate: { select: { fullName: true } },
          job: { select: { title: true } },
        },
        orderBy: { submittedAt: 'desc' },
        take: 10,
      }),
      prisma.application.findMany({
        where: {
          job: { companyId },
          status: { in: ['APPLIED', 'SCREENING', 'INTERVIEW', 'SELECTED'] },
          statusChangedAt: { lt: sevenDaysAgo },
        },
        include: {
          candidate: { select: { fullName: true } },
          job: { select: { title: true } },
        },
        orderBy: { statusChangedAt: 'asc' },
        take: 10,
      }),
      prisma.interview.findMany({
        where: {
          application: { job: { companyId } },
          status: 'SCHEDULED',
          startsAt: { gte: now },
        },
        include: {
          application: {
            select: {
              id: true,
              candidate: { select: { fullName: true } },
              job: { select: { title: true } },
            },
          },
        },
        orderBy: { startsAt: 'asc' },
        take: 10,
      }),
      prisma.interview.findMany({
        where: {
          application: { job: { companyId } },
          status: 'COMPLETED',
          feedback: { none: {} },
        },
        include: {
          application: {
            select: {
              id: true,
              candidate: { select: { fullName: true } },
              job: { select: { title: true } },
            },
          },
        },
        orderBy: { startsAt: 'desc' },
        take: 10,
      }),
      prisma.offer.findMany({
        where: {
          application: { job: { companyId } },
          status: 'ISSUED',
        },
        include: {
          application: {
            select: {
              id: true,
              candidate: { select: { fullName: true } },
              job: { select: { title: true } },
            },
          },
        },
        orderBy: { issuedAt: 'asc' },
        take: 10,
      }),
    ]);

  return {
    newApplications: newApplications.map((a) => ({
      id: a.id,
      candidateName: a.candidate.fullName,
      jobTitle: a.job.title,
      submittedAt: a.submittedAt.toISOString(),
    })),
    staleApplications: staleApplications.map((a) => ({
      id: a.id,
      candidateName: a.candidate.fullName,
      jobTitle: a.job.title,
      status: a.status,
      statusChangedAt: a.statusChangedAt.toISOString(),
    })),
    upcomingInterviews: upcomingInterviews.map((iv) => ({
      id: iv.id,
      applicationId: iv.application.id,
      candidateName: iv.application.candidate.fullName,
      jobTitle: iv.application.job.title,
      startsAt: iv.startsAt.toISOString(),
      timeZone: iv.timeZone,
      type: iv.type,
    })),
    missingFeedback: missingFeedback.map((iv) => ({
      id: iv.id,
      applicationId: iv.application.id,
      candidateName: iv.application.candidate.fullName,
      jobTitle: iv.application.job.title,
      startsAt: iv.startsAt.toISOString(),
    })),
    pendingOffers: pendingOffers.map((o) => ({
      id: o.id,
      applicationId: o.application.id,
      candidateName: o.application.candidate.fullName,
      jobTitle: o.application.job.title,
      issuedAt: o.issuedAt?.toISOString() ?? null,
    })),
  };
}

export async function getAdminOverview(companyId: string | null) {
  if (!companyId) throw forbidden();

  const [users, openJobsCount, recentActivity, failedEmailsCount, pendingTemplatesCount] =
    await Promise.all([
      prisma.user.groupBy({
        by: ['roleCode'],
        where: { companyId, isActive: true },
        _count: { _all: true },
      }),
      prisma.job.count({ where: { companyId, status: 'PUBLISHED' } }),
      prisma.activityLog.findMany({
        where: { companyId },
        include: { actor: { select: { fullName: true } } },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
      prisma.notification.count({ where: { companyId, status: 'FAILED' } }),
      prisma.offerTemplate.count({ where: { companyId, status: 'DRAFT' } }),
    ]);

  const usersByRole: Record<string, number> = { ADMIN: 0, HR: 0 };
  for (const row of users) {
    usersByRole[row.roleCode] = row._count._all;
  }

  return {
    usersByRole,
    openJobsCount,
    failedEmailsCount,
    pendingTemplatesCount,
    recentActivity: recentActivity.map((log) => ({
      id: log.id,
      action: log.action,
      entityType: log.entityType,
      actorName: log.actor?.fullName ?? 'System',
      createdAt: log.createdAt.toISOString(),
    })),
  };
}
