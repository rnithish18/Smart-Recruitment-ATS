import { TZDate } from '@date-fns/tz';
import { endOfWeek, startOfWeek } from 'date-fns';
import { prisma } from '../db/prisma.js';
import { forbidden } from '../utils/errors.js';
import { getRecommendedJobs } from './candidateAssistService.js';

export interface BellNotificationItem {
  id: string;
  title: string;
  detail: string;
  href: string;
  createdAt: string | null;
  kind: 'interview' | 'offer' | 'attention' | 'email';
}

export async function getCandidateOverview(candidateId: string) {
  const [
    user,
    profile,
    resumeCount,
    openJobsCount,
    applications,
    upcomingInterviews,
    pendingOffers,
    onboardingTasks,
    recommendedResult,
  ] = await Promise.all([
    prisma.user.findUnique({ where: { id: candidateId }, select: { fullName: true } }),
    prisma.candidateProfile.findUnique({ where: { userId: candidateId } }),
    prisma.resume.count({ where: { candidateId, deletedAt: null } }),
    prisma.job.count({ where: { status: 'PUBLISHED' } }),
    prisma.application.findMany({
      where: { candidateId },
      include: {
        job: {
          select: {
            id: true,
            slug: true,
            title: true,
            location: true,
            company: { select: { name: true } },
          },
        },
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
        application: {
          select: { id: true, job: { select: { title: true, company: { select: { name: true } } } } },
        },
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
        application: {
          select: { id: true, job: { select: { title: true, company: { select: { name: true } } } } },
        },
      },
      orderBy: { issuedAt: 'desc' },
    }),
    prisma.onboardingTask.findMany({
      where: {
        application: { candidateId },
        ownerType: 'CANDIDATE',
      },
      select: { status: true },
    }),
    getRecommendedJobs(candidateId, 3),
  ]);

  const missingProfileFields: string[] = [];
  if (!user?.fullName || user.fullName.trim().length < 2) missingProfileFields.push('Full name');
  if (!profile?.city) missingProfileFields.push('City');
  if (!profile?.headline) missingProfileFields.push('Headline');
  if (profile?.yearsExperience === null || profile?.yearsExperience === undefined) {
    missingProfileFields.push('Years of experience');
  }
  if (!profile?.skills || profile.skills.length === 0) missingProfileFields.push('Skills');
  if (resumeCount === 0) missingProfileFields.push('Resume');

  const totalChecklistSteps = 6;
  const completedSteps = Math.max(0, totalChecklistSteps - missingProfileFields.length);
  const profileCompletionPercent = Math.round((completedSteps / totalChecklistSteps) * 100);

  const onboardingTotalTasks = onboardingTasks.length;
  const onboardingCompletedTasks = onboardingTasks.filter((t) => t.status === 'DONE').length;
  const pendingTasks = onboardingTotalTasks - onboardingCompletedTasks;
  const onboardingPercent =
    onboardingTotalTasks > 0
      ? Math.round((onboardingCompletedTasks / onboardingTotalTasks) * 100)
      : null;

  const notifications: BellNotificationItem[] = [
    ...pendingOffers.map((o) => ({
      id: `offer-${o.id}`,
      title: `Offer awaiting reply: ${o.application.job.title}`,
      detail: `${o.application.job.company.name}`,
      href: `/candidate/applications/${o.application.id}`,
      createdAt: o.issuedAt?.toISOString() ?? null,
      kind: 'offer' as const,
    })),
    ...upcomingInterviews.map((iv) => ({
      id: `iv-${iv.id}`,
      title: `Upcoming interview: ${iv.application.job.title}`,
      detail: `${iv.title} · ${iv.application.job.company.name}`,
      href: '/candidate/interviews',
      createdAt: iv.startsAt.toISOString(),
      kind: 'interview' as const,
    })),
  ];

  return {
    profileComplete: missingProfileFields.length === 0,
    profileCompletionPercent,
    missingProfileFields,
    openJobsCount,
    applicationsCount: applications.length,
    applications: applications.slice(0, 5).map((a) => ({
      id: a.id,
      jobTitle: a.job.title,
      jobSlug: a.job.slug,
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
      applicationId: o.application.id,
      jobTitle: o.application.job.title,
      companyName: o.application.job.company.name,
      salary: o.salary,
      currency: o.currency,
      issuedAt: o.issuedAt?.toISOString() ?? null,
    })),
    pendingOnboardingTasks: pendingTasks,
    onboardingTotalTasks,
    onboardingCompletedTasks,
    onboardingPercent,
    recommendedJobs: recommendedResult.data,
    notifications,
  };
}

export async function getHrDashboard(companyId: string | null) {
  if (!companyId) throw forbidden();

  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { timeZone: true },
  });
  const timeZone = company?.timeZone ?? 'Asia/Kolkata';

  const now = new Date();
  const zonedNow = new TZDate(now, timeZone);
  const weekStart = new Date(startOfWeek(zonedNow, { weekStartsOn: 1 }).getTime());
  const weekEnd = new Date(endOfWeek(zonedNow, { weekStartsOn: 1 }).getTime());
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [
    openJobsCount,
    applicationsCount,
    hiredCount,
    interviewsThisWeekCount,
    newApplications,
    staleApplications,
    upcomingInterviews,
    missingFeedback,
    pendingOffers,
  ] = await Promise.all([
    prisma.job.count({ where: { companyId, status: 'PUBLISHED' } }),
    prisma.application.count({ where: { job: { companyId } } }),
    prisma.application.count({ where: { job: { companyId }, status: 'HIRED' } }),
    prisma.interview.count({
      where: {
        application: { job: { companyId } },
        status: 'SCHEDULED',
        startsAt: { gte: weekStart, lte: weekEnd },
      },
    }),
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

  const notifications: BellNotificationItem[] = [
    ...missingFeedback.slice(0, 4).map((iv) => ({
      id: `feedback-${iv.id}`,
      title: `Missing feedback: ${iv.application.candidate.fullName}`,
      detail: iv.application.job.title,
      href: `/hr/applications/${iv.application.id}`,
      createdAt: iv.startsAt.toISOString(),
      kind: 'attention' as const,
    })),
    ...staleApplications.slice(0, 4).map((a) => ({
      id: `stale-${a.id}`,
      title: `Needs review: ${a.candidate.fullName}`,
      detail: `${a.job.title} · ${a.status}`,
      href: `/hr/applications/${a.id}`,
      createdAt: a.statusChangedAt.toISOString(),
      kind: 'attention' as const,
    })),
    ...pendingOffers.slice(0, 4).map((o) => ({
      id: `offer-${o.id}`,
      title: `Offer awaiting reply: ${o.application.candidate.fullName}`,
      detail: o.application.job.title,
      href: `/hr/applications/${o.application.id}`,
      createdAt: o.issuedAt?.toISOString() ?? null,
      kind: 'offer' as const,
    })),
    ...newApplications.slice(0, 4).map((a) => ({
      id: `new-${a.id}`,
      title: `New application: ${a.candidate.fullName}`,
      detail: a.job.title,
      href: `/hr/applications/${a.id}`,
      createdAt: a.submittedAt.toISOString(),
      kind: 'attention' as const,
    })),
  ];

  return {
    openJobsCount,
    applicationsCount,
    hiredCount,
    interviewsThisWeekCount,
    notifications,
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

  const hrDashboard = await getHrDashboard(companyId);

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

  const notifications: BellNotificationItem[] = [
    ...(failedEmailsCount > 0
      ? [
          {
            id: 'failed-emails',
            title: `${failedEmailsCount} failed email${failedEmailsCount === 1 ? '' : 's'}`,
            detail: 'Review and retry delivery in Notifications',
            href: '/admin/notifications',
            createdAt: null,
            kind: 'email' as const,
          },
        ]
      : []),
    ...(pendingTemplatesCount > 0
      ? [
          {
            id: 'draft-templates',
            title: `${pendingTemplatesCount} offer template${pendingTemplatesCount === 1 ? '' : 's'} pending approval`,
            detail: 'Approve templates for HR offers',
            href: '/hr/offer-templates',
            createdAt: null,
            kind: 'attention' as const,
          },
        ]
      : []),
    ...hrDashboard.notifications.slice(0, 6),
  ];

  return {
    usersByRole,
    openJobsCount,
    applicationsCount: hrDashboard.applicationsCount,
    interviewsThisWeekCount: hrDashboard.interviewsThisWeekCount,
    hiredCount: hrDashboard.hiredCount,
    failedEmailsCount,
    pendingTemplatesCount,
    notifications,
    recentActivity: recentActivity.map((log) => ({
      id: log.id,
      action: log.action,
      entityType: log.entityType,
      actorName: log.actor?.fullName ?? 'System',
      createdAt: log.createdAt.toISOString(),
    })),
  };
}
