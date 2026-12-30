import { TZDate } from '@date-fns/tz';
import {
  buildApplicationJourneySteps,
  buildProfileChecklistGroups,
  computeNextBestStep,
  computeProfileStrength,
  computeTodaysFocus,
  formatClosingCountdown,
  type ApplicationStatus,
  type StatTrendData,
} from '@ats/shared';
import { endOfWeek, startOfWeek } from 'date-fns';
import { prisma } from '../db/prisma.js';
import { deliverInAppNotifications } from './inAppNotificationService.js';
import { forbidden } from '../utils/errors.js';
import { getRecommendedJobs } from './candidateAssistService.js';
import { hasAnyProfileLink } from './candidateService.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export function build7DayTrend(
  dates: Array<Date | null | undefined>,
  now = new Date(),
): StatTrendData {
  const endMs = now.getTime();
  const windowStartMs = endMs - 7 * DAY_MS;
  const prevStartMs = endMs - 14 * DAY_MS;
  const series = [0, 0, 0, 0, 0, 0, 0];
  let currentCount = 0;
  let previousCount = 0;

  for (const d of dates) {
    if (!d) continue;
    const ms = d.getTime();
    if (ms > windowStartMs && ms <= endMs) {
      const bucket = Math.min(6, Math.max(0, Math.floor((ms - windowStartMs) / DAY_MS)));
      series[bucket] = (series[bucket] ?? 0) + 1;
      currentCount += 1;
    } else if (ms > prevStartMs && ms <= windowStartMs) {
      previousCount += 1;
    }
  }

  const hasEnoughPrevious = previousCount >= 5;
  const delta = hasEnoughPrevious ? currentCount - previousCount : null;
  const percent =
    hasEnoughPrevious && previousCount > 0
      ? Math.round(((currentCount - previousCount) / previousCount) * 100)
      : null;

  return { series, currentCount, previousCount, delta, percent };
}

export interface BellNotificationItem {
  id: string;
  title: string;
  detail: string;
  href: string;
  createdAt: string | null;
  kind: 'interview' | 'offer' | 'attention' | 'email';
}

const APP_STAGE_PIPELINE = [
  { key: 'APPLIED', label: 'Applied' },
  { key: 'SCREENING', label: 'Under review' },
  { key: 'INTERVIEW', label: 'Interview' },
  { key: 'SELECTED', label: 'Shortlisted' },
  { key: 'OFFERED', label: 'Offered' },
  { key: 'HIRED', label: 'Hired' },
] as const;

function buildLatestApplicationProgress(
  app: {
    id: string;
    status: string;
    submittedAt: Date;
    statusChangedAt: Date;
    job: { slug: string; title: string; company: { name: string } };
    history: Array<{ toStatus: string; createdAt: Date }>;
  } | null,
) {
  if (!app) return null;
  const orderIdx = APP_STAGE_PIPELINE.findIndex((s) => s.key === app.status);
  const progressPercent =
    app.status === 'REJECTED' || app.status === 'WITHDRAWN'
      ? 100
      : Math.round(((Math.max(0, orderIdx) + 1) / APP_STAGE_PIPELINE.length) * 100);

  return {
    id: app.id,
    jobTitle: app.job.title,
    jobSlug: app.job.slug,
    companyName: app.job.company.name,
    status: app.status,
    submittedAt: app.submittedAt.toISOString(),
    statusChangedAt: app.statusChangedAt.toISOString(),
    progressPercent,
    journeySteps: buildApplicationJourneySteps(
      app.status as ApplicationStatus,
      app.submittedAt.toISOString(),
      app.statusChangedAt.toISOString(),
      app.history.map((h) => ({
        toStatus: h.toStatus as ApplicationStatus,
        createdAt: h.createdAt.toISOString(),
      })),
    ),
    stages: APP_STAGE_PIPELINE.map((stage, idx) => {
      let state: 'done' | 'current' | 'upcoming' | 'stopped' = 'upcoming';
      if (app.status === 'REJECTED' || app.status === 'WITHDRAWN') {
        state = idx === 0 ? 'done' : 'stopped';
      } else if (idx < orderIdx || (stage.key === 'HIRED' && app.status === 'HIRED')) {
        state = 'done';
      } else if (idx === orderIdx) {
        state = 'current';
      }
      return { key: stage.key, label: stage.label, state };
    }),
  };
}

export async function getCandidateOverview(candidateId: string) {
  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * DAY_MS);
  const fourteenDaysAgo = new Date(now.getTime() - 14 * DAY_MS);

  const [
    user,
    profile,
    resumeCount,
    recentResumes,
    openJobsCount,
    recentPublishedJobs,
    applications,
    recentHistory,
    upcomingInterviews,
    candidateInterviews,
    completedInterviewsLast7d,
    pendingOffers,
    onboardingTasks,
    recommendedResult,
    savedJobRows,
  ] = await Promise.all([
    prisma.user.findUnique({ where: { id: candidateId }, select: { fullName: true, email: true } }),
    prisma.candidateProfile.findUnique({ where: { userId: candidateId } }),
    prisma.resume.count({ where: { candidateId, deletedAt: null } }),
    prisma.resume.findMany({
      where: { candidateId, deletedAt: null },
      select: { id: true, originalName: true, isDefault: true, createdAt: true },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
      take: 4,
    }),
    prisma.job.count({ where: { status: 'PUBLISHED' } }),
    prisma.job.findMany({
      where: { status: 'PUBLISHED', publishedAt: { gte: fourteenDaysAgo } },
      select: { publishedAt: true },
    }),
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
        history: {
          select: { toStatus: true, createdAt: true },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { statusChangedAt: 'desc' },
    }),
    prisma.applicationStatusHistory.findMany({
      where: { application: { candidateId } },
      include: {
        application: {
          select: {
            id: true,
            job: { select: { title: true, company: { select: { name: true } } } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 6,
    }),
    prisma.interview.findMany({
      where: {
        application: { candidateId },
        status: 'SCHEDULED',
        startsAt: { gte: now },
      },
      include: {
        application: {
          select: {
            id: true,
            job: { select: { id: true, title: true, company: { select: { name: true } } } },
          },
        },
      },
      orderBy: { startsAt: 'asc' },
      take: 5,
    }),
    prisma.interview.findMany({
      where: { application: { candidateId }, createdAt: { gte: fourteenDaysAgo } },
      select: { createdAt: true },
    }),
    prisma.interview.count({
      where: {
        application: { candidateId },
        status: 'COMPLETED',
        startsAt: { gte: sevenDaysAgo, lte: now },
      },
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
      select: { id: true, title: true, dueDate: true, status: true },
      orderBy: { dueDate: 'asc' },
    }),
    getRecommendedJobs(candidateId, 12),
    prisma.savedJob.findMany({
      where: { candidateId, job: { status: 'PUBLISHED' } },
      include: {
        job: {
          select: {
            id: true,
            slug: true,
            title: true,
            company: { select: { name: true } },
            closingAt: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  const appliedJobIds = new Set(applications.map((a) => a.jobId));
  const hasPhoto = Boolean(profile?.photoKey);
  const hasAnyLink = hasAnyProfileLink(profile);
  const profileStrength = computeProfileStrength({
    fullName: user?.fullName,
    city: profile?.city,
    headline: profile?.headline,
    yearsExperience: profile?.yearsExperience,
    skills: profile?.skills,
    resumeCount,
    hasPhoto,
    hasAnyLink,
  });

  const mappedOffers = pendingOffers.map((o) => ({
    id: o.id,
    applicationId: o.application.id,
    jobTitle: o.application.job.title,
    companyName: o.application.job.company.name,
    salary: o.salary,
    currency: o.currency,
    issuedAt: o.issuedAt?.toISOString() ?? null,
  }));

  const mappedInterviews = upcomingInterviews.map((iv) => ({
    id: iv.id,
    jobId: iv.application.job.id,
    title: iv.title,
    jobTitle: iv.application.job.title,
    companyName: iv.application.job.company.name,
    startsAt: iv.startsAt.toISOString(),
    timeZone: iv.timeZone,
    type: iv.type,
  }));

  const mappedSavedJobs = savedJobRows.map((s) => ({
    id: s.job.id,
    slug: s.job.slug,
    title: s.job.title,
    companyName: s.job.company.name,
    closingAt: s.job.closingAt?.toISOString() ?? null,
    alreadyApplied: appliedJobIds.has(s.job.id),
  }));

  const nextBestStep = computeNextBestStep({
    missingCoreItems: profileStrength.missingCoreItems,
    resumeCount,
    pendingOffers: mappedOffers,
    upcomingInterviews: mappedInterviews,
    savedJobs: mappedSavedJobs,
  });

  const onboardingTotalTasks = onboardingTasks.length;
  const onboardingCompletedTasks = onboardingTasks.filter((t) => t.status === 'DONE').length;
  const pendingTasks = onboardingTotalTasks - onboardingCompletedTasks;
  const onboardingPercent =
    onboardingTotalTasks > 0
      ? Math.round((onboardingCompletedTasks / onboardingTotalTasks) * 100)
      : null;

  const onboardingReminders: BellNotificationItem[] =
    pendingTasks > 0
      ? [
          {
            id: `onboarding-pending-${pendingTasks}`,
            title: `${pendingTasks} pending onboarding ${pendingTasks === 1 ? 'task' : 'tasks'}`,
            detail: 'Review tasks, document uploads, and employee info form',
            href: '/candidate/onboarding',
            createdAt: now.toISOString(),
            kind: 'attention' as const,
          },
        ]
      : [];

  const closingSoonNotifications: BellNotificationItem[] = mappedSavedJobs
    .filter((s) => !s.alreadyApplied && s.closingAt)
    .map((s) => ({ s, countdown: formatClosingCountdown(s.closingAt) }))
    .filter((x) => x.countdown && !x.countdown.isExpired && x.countdown.isClosingSoon)
    .map(({ s, countdown }) => ({
      id: `closing-${s.id}`,
      title: `Closing soon: ${s.title}`,
      detail: `${s.companyName} · ${countdown!.label}`,
      href: `/jobs/${s.slug}`,
      createdAt: s.closingAt,
      kind: 'attention' as const,
    }));

  const staleThresholdMs = now.getTime() - 14 * DAY_MS;
  const staleApplicationReminders: BellNotificationItem[] = applications
    .filter(
      (a) =>
        ['APPLIED', 'SCREENING', 'INTERVIEW', 'SELECTED'].includes(a.status) &&
        a.statusChangedAt.getTime() < staleThresholdMs,
    )
    .slice(0, 5)
    .map((a) => ({
      id: `stale-app-${a.id}`,
      title: `No update in 14 days: ${a.job.title}`,
      detail: `${a.job.company.name} · Last updated ${a.statusChangedAt.toLocaleDateString('en-IN')}`,
      href: `/candidate/applications/${a.id}`,
      createdAt: a.statusChangedAt.toISOString(),
      kind: 'attention' as const,
    }));

  const interviewReminderNotifications: BellNotificationItem[] = [];
  for (const iv of upcomingInterviews) {
    const diffMs = iv.startsAt.getTime() - now.getTime();
    if (diffMs > 0 && diffMs <= 60 * 60 * 1000) {
      interviewReminderNotifications.push({
        id: `iv-1h-${iv.id}`,
        title: `Interview starting within 1 hour: ${iv.application.job.title}`,
        detail: `${iv.title} · ${iv.application.job.company.name}`,
        href: '/candidate/interviews',
        createdAt: iv.startsAt.toISOString(),
        kind: 'interview',
      });
    } else if (diffMs > 0 && diffMs <= 24 * 60 * 60 * 1000) {
      interviewReminderNotifications.push({
        id: `iv-24h-${iv.id}`,
        title: `Interview within 24 hours: ${iv.application.job.title}`,
        detail: `${iv.title} · ${iv.application.job.company.name}`,
        href: '/candidate/interviews',
        createdAt: iv.startsAt.toISOString(),
        kind: 'interview',
      });
    }
  }

  const notifications: BellNotificationItem[] = [
    ...interviewReminderNotifications,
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
    ...closingSoonNotifications,
    ...staleApplicationReminders,
    ...onboardingReminders,
  ];

  // Batch-sync closing-soon, 14-day no-update, and 24h/1h interview reminders cleanly in InAppNotification
  const candidateReminderCandidates = [
    ...interviewReminderNotifications.map((item) => ({
      kind: 'INTERVIEW' as const,
      title: item.title,
      detail: item.detail,
      href: item.href,
    })),
    ...closingSoonNotifications.map((item) => ({
      kind: 'CLOSING_SOON' as const,
      title: item.title,
      detail: item.detail,
      href: item.href,
    })),
    ...staleApplicationReminders.map((item) => ({
      kind: 'APPLICATION' as const,
      title: item.title,
      detail: item.detail,
      href: item.href,
    })),
  ];

  if (candidateReminderCandidates.length > 0) {
    const existingReminders = await prisma.inAppNotification.findMany({
      where: {
        userId: candidateId,
        kind: { in: ['INTERVIEW', 'CLOSING_SOON', 'APPLICATION'] },
      },
      select: { kind: true, title: true, href: true },
    });
    const toCreate = candidateReminderCandidates.filter((item) => {
      if (item.kind === 'CLOSING_SOON') {
        return !existingReminders.some((e) => e.kind === 'CLOSING_SOON' && e.href === item.href);
      }
      return !existingReminders.some(
        (e) => e.kind === item.kind && e.href === item.href && e.title === item.title,
      );
    });
    if (toCreate.length > 0) {
      const categoryMap = {
        INTERVIEW: 'INTERVIEWS',
        CLOSING_SOON: 'ALERTS',
        APPLICATION: 'STATUS_CHANGES',
      } as const;
      for (const kind of ['INTERVIEW', 'CLOSING_SOON', 'APPLICATION'] as const) {
        const subset = toCreate.filter((item) => item.kind === kind);
        if (subset.length > 0) {
          await deliverInAppNotifications(
            prisma,
            categoryMap[kind],
            subset.map((item) => ({
              userId: candidateId,
              kind: item.kind,
              title: item.title,
              detail: item.detail,
              href: item.href,
            })),
          );
        }
      }
    }
  }

  const linksCount = [
    profile?.linkedinUrl,
    profile?.githubUrl,
    profile?.leetcodeUrl,
    profile?.hackerrankUrl,
    profile?.kaggleUrl,
    profile?.portfolioUrl,
    profile?.otherLinkUrl,
  ].filter(Boolean).length;

  const latestActiveOrAnyApp =
    applications.find((a) => a.status !== 'WITHDRAWN' && a.status !== 'REJECTED') ??
    applications[0] ??
    null;
  const latestApplicationProgress = buildLatestApplicationProgress(latestActiveOrAnyApp);

  const openNonExpiredRecommended = recommendedResult.data.filter(
    (r) => !r.job.closingAt || new Date(r.job.closingAt).getTime() >= now.getTime(),
  );
  const candidateHasSkills = (profile?.skills?.length ?? 0) > 0;
  const matchingRoles60Plus = candidateHasSkills
    ? openNonExpiredRecommended.filter((r) => r.match.score >= 60).length
    : 0;
  const missingFreq = new Map<string, { skill: string; count: number }>();
  for (const entry of openNonExpiredRecommended) {
    for (const ms of entry.match.missingSkills) {
      const key = ms.trim().toLowerCase();
      if (!key) continue;
      const existing = missingFreq.get(key);
      if (existing) existing.count += 1;
      else missingFreq.set(key, { skill: ms, count: 1 });
    }
  }
  const topMissingEntry = Array.from(missingFreq.values()).sort(
    (a, b) => b.count - a.count || a.skill.localeCompare(b.skill),
  )[0];
  const careerInsights = {
    hasSkills: candidateHasSkills,
    evaluatedOpenRolesCount: openNonExpiredRecommended.length,
    matchingRoles60Plus,
    topMissingSkill: topMissingEntry
      ? {
          skill: topMissingEntry.skill,
          openRolesCount: topMissingEntry.count,
          searchPhrase: `Search: ${topMissingEntry.skill} practical concepts`,
        }
      : null,
  };

  const stageLabelMap: Record<string, string> = {
    APPLIED: 'Applied',
    SCREENING: 'Under review',
    INTERVIEW: 'Interview',
    SELECTED: 'Shortlisted',
    OFFERED: 'Offered',
    HIRED: 'Hired',
    REJECTED: 'Closed',
    WITHDRAWN: 'Withdrawn',
  };

  const recentActivity = [
    ...recentHistory.map((h) => ({
      id: `hist-${h.id}`,
      kind: 'application' as const,
      title: `${stageLabelMap[h.toStatus] ?? h.toStatus}: ${h.application.job.title}`,
      detail: h.application.job.company.name,
      href: `/candidate/applications/${h.application.id}`,
      occurredAt: h.createdAt.toISOString(),
    })),
    ...upcomingInterviews.map((iv) => ({
      id: `iv-${iv.id}`,
      kind: 'interview' as const,
      title: `Interview scheduled: ${iv.title}`,
      detail: `${iv.application.job.title} · ${iv.application.job.company.name}`,
      href: '/candidate/interviews',
      occurredAt: iv.createdAt.toISOString(),
    })),
    ...pendingOffers.map((o) => ({
      id: `offer-${o.id}`,
      kind: 'offer' as const,
      title: `Offer received: ${o.application.job.title}`,
      detail: o.application.job.company.name,
      href: `/candidate/offers/${o.id}`,
      occurredAt: (o.issuedAt ?? now).toISOString(),
    })),
    ...recentResumes.map((r) => ({
      id: `resume-${r.id}`,
      kind: 'profile' as const,
      title: `Resume uploaded: ${r.originalName}`,
      detail: 'Candidate profile',
      href: '/candidate/profile',
      occurredAt: r.createdAt.toISOString(),
    })),
  ]
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
    .slice(0, 8);

  const profileChecklistGroups = buildProfileChecklistGroups(profileStrength);
  const missingOptionalItems = profileStrength.items
    .filter((i) => i.optional && !i.complete)
    .map((i) => i.label);
  const savedJobsClosingSoon = mappedSavedJobs.filter((s) => {
    if (s.alreadyApplied || !s.closingAt) return false;
    const countdown = formatClosingCountdown(s.closingAt);
    return Boolean(countdown && !countdown.isExpired && countdown.isClosingSoon);
  });
  const strongUnappliedMatches = openNonExpiredRecommended
    .filter((r) => !r.alreadyApplied && r.match.score >= 60)
    .map((r) => ({
      slug: r.job.slug,
      title: r.job.title,
      companyName: r.job.companyName,
      score: r.match.score,
    }));

  const todaysFocus = computeTodaysFocus({
    now,
    missingCoreItems: profileStrength.missingCoreItems,
    missingOptionalItems,
    hasSkills: candidateHasSkills,
    resumeCount,
    pendingOffers: mappedOffers,
    upcomingInterviews: mappedInterviews,
    pendingOnboardingTasks: pendingTasks,
    savedJobsClosingSoon,
    strongUnappliedMatches,
  });

  const applicationsSent7d = applications.filter(
    (a) => a.submittedAt.getTime() >= sevenDaysAgo.getTime(),
  ).length;
  const resumesUploaded7d = recentResumes.filter(
    (r) => r.createdAt.getTime() >= sevenDaysAgo.getTime(),
  ).length;
  const profileUpdatedThisWeek =
    profile && profile.updatedAt.getTime() >= sevenDaysAgo.getTime() ? 1 : 0;
  const profileUpdates7d = profileUpdatedThisWeek + resumesUploaded7d;
  const yourWeek = {
    applicationsSent: applicationsSent7d,
    interviewsAttended: completedInterviewsLast7d,
    profileUpdates: profileUpdates7d,
    hasActivity: applicationsSent7d > 0 || completedInterviewsLast7d > 0 || profileUpdates7d > 0,
  };

  const upcomingIn7dCount = mappedInterviews.filter((iv) => {
    const startMs = new Date(iv.startsAt).getTime();
    return startMs >= now.getTime() && startMs <= now.getTime() + 7 * DAY_MS;
  }).length;
  const heroContextLine =
    upcomingIn7dCount > 0
      ? `You have ${upcomingIn7dCount} ${upcomingIn7dCount === 1 ? 'interview' : 'interviews'} scheduled this week.`
      : mappedOffers.length > 0
        ? `You have ${mappedOffers.length} pending ${mappedOffers.length === 1 ? 'offer' : 'offers'} waiting for your reply.`
        : `Your profile is ${profileStrength.percent}% complete across ${profileStrength.totalCount} readiness checks.`;

  const defaultResume = recentResumes[0]
    ? { id: recentResumes[0].id, originalName: recentResumes[0].originalName }
    : null;

  return {
    profileComplete: profileStrength.coreComplete,
    profileCompletionPercent: profileStrength.percent,
    missingProfileFields: profileStrength.missingItems,
    profileStrength,
    profileChecklistGroups,
    profileSummary: {
      fullName: user?.fullName ?? '',
      email: user?.email ?? '',
      city: profile?.city ?? '',
      headline: profile?.headline ?? '',
      yearsExperience: profile?.yearsExperience ?? 0,
      hasPhoto,
      showPhotoToRecruiters: profile?.showPhotoToRecruiters ?? false,
      photoUrl:
        hasPhoto && profile
          ? `/api/me/photo?v=${encodeURIComponent(profile.updatedAt.toISOString())}`
          : null,
      linksCount,
      defaultResume,
    },
    nextBestStep,
    todaysFocus,
    yourWeek,
    heroContextLine,
    openJobsCount,
    savedJobsCount: mappedSavedJobs.length,
    savedJobs: mappedSavedJobs.slice(0, 5),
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
    upcomingInterviews: mappedInterviews,
    pendingOffers: mappedOffers,
    pendingOnboardingTasks: pendingTasks,
    onboardingTotalTasks,
    onboardingCompletedTasks,
    onboardingPercent,
    onboardingTasksPreview: onboardingTasks.slice(0, 4).map((t) => ({
      id: t.id,
      title: t.title,
      status: t.status,
      dueDate: t.dueDate ? t.dueDate.toISOString().slice(0, 10) : null,
    })),
    recommendedJobs: recommendedResult.data,
    latestApplicationProgress,
    recentActivity,
    careerInsights,
    notifications,
    sparklines: {
      openJobs: build7DayTrend(recentPublishedJobs.map((j) => j.publishedAt), now),
      applications: build7DayTrend(applications.map((a) => a.submittedAt), now),
      interviews: build7DayTrend(candidateInterviews.map((iv) => iv.createdAt), now),
      savedJobs: build7DayTrend(savedJobRows.map((s) => s.createdAt), now),
    },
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
  const fourteenDaysAgo = new Date(Date.now() - 14 * DAY_MS);

  const [
    openJobsCount,
    applicationsCount,
    hiredCount,
    interviewsThisWeekCount,
    recentPublishedJobs,
    recentApplicationDates,
    recentInterviewDates,
    recentHireDates,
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
    prisma.job.findMany({
      where: { companyId, status: 'PUBLISHED', publishedAt: { gte: fourteenDaysAgo } },
      select: { publishedAt: true },
    }),
    prisma.application.findMany({
      where: { job: { companyId }, submittedAt: { gte: fourteenDaysAgo } },
      select: { submittedAt: true },
    }),
    prisma.interview.findMany({
      where: {
        application: { job: { companyId } },
        startsAt: { gte: fourteenDaysAgo, lte: now },
      },
      select: { startsAt: true },
    }),
    prisma.application.findMany({
      where: { job: { companyId }, status: 'HIRED', statusChangedAt: { gte: fourteenDaysAgo } },
      select: { statusChangedAt: true },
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
    sparklines: {
      openJobs: build7DayTrend(recentPublishedJobs.map((j) => j.publishedAt), now),
      applications: build7DayTrend(recentApplicationDates.map((a) => a.submittedAt), now),
      interviews: build7DayTrend(recentInterviewDates.map((iv) => iv.startsAt), now),
      hired: build7DayTrend(recentHireDates.map((h) => h.statusChangedAt), now),
    },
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
    sparklines: hrDashboard.sparklines,
    recentActivity: recentActivity.map((log) => ({
      id: log.id,
      action: log.action,
      entityType: log.entityType,
      actorName: log.actor?.fullName ?? 'System',
      createdAt: log.createdAt.toISOString(),
    })),
  };
}
