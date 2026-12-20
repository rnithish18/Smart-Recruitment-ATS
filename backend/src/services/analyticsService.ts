import { TZDate } from '@date-fns/tz';
import { format, startOfWeek } from 'date-fns';
import type { ApplicationStatus, Prisma } from '@prisma/client';
import { REJECTION_REASON_LABELS, RejectionReasonCodeSchema } from '@ats/shared';
import { prisma } from '../db/prisma.js';
import { forbidden } from '../utils/errors.js';

export type AnalyticsPeriod = 'this_month' | 'last_30_days' | 'last_90_days';

export interface AnalyticsFilters {
  jobId?: string;
  dateFrom?: string;
  dateTo?: string;
  status?: ApplicationStatus;
  period?: AnalyticsPeriod;
}

export interface RateMetric {
  numerator: number;
  denominator: number;
  percentage: number | null; // null => "Not enough data"
}

export function makeRate(numerator: number, denominator: number): RateMetric {
  if (denominator <= 0) {
    return { numerator: 0, denominator: 0, percentage: null };
  }
  return {
    numerator,
    denominator,
    percentage: Math.round((numerator / denominator) * 1000) / 10,
  };
}

export function computeMedian(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return Math.round((((sorted[mid - 1]! + sorted[mid]!) / 2) * 10)) / 10;
  }
  return Math.round(sorted[mid]! * 10) / 10;
}

export function computeAverage(values: number[]): number | null {
  if (values.length === 0) return null;
  const sum = values.reduce((acc, v) => acc + v, 0);
  return Math.round((sum / values.length) * 10) / 10;
}

function buildZonedDayBound(dateStr: string, endOfDay: boolean, timeZone: string): Date {
  const parts = dateStr.split('-').map((v) => Number(v));
  const year = parts[0] ?? 1970;
  const month = parts[1] ?? 1;
  const day = parts[2] ?? 1;
  const zoned = endOfDay
    ? new TZDate(year, month - 1, day, 23, 59, 59, 999, timeZone)
    : new TZDate(year, month - 1, day, 0, 0, 0, 0, timeZone);
  return new Date(zoned.getTime());
}

export function resolveDateRangeInZone(
  dateFrom: string | undefined,
  dateTo: string | undefined,
  timeZone: string,
  period: AnalyticsPeriod = 'last_90_days',
): { start: Date; end: Date } {
  const nowInZone = new TZDate(new Date(), timeZone);
  const todayStr = format(nowInZone, 'yyyy-MM-dd');

  let defaultStartStr: string;
  if (period === 'this_month') {
    defaultStartStr = `${todayStr.slice(0, 7)}-01`;
  } else if (period === 'last_30_days') {
    defaultStartStr = format(new TZDate(new Date(nowInZone.getTime() - 30 * 24 * 60 * 60 * 1000), timeZone), 'yyyy-MM-dd');
  } else {
    defaultStartStr = format(new TZDate(new Date(nowInZone.getTime() - 90 * 24 * 60 * 60 * 1000), timeZone), 'yyyy-MM-dd');
  }

  const start = buildZonedDayBound(dateFrom ?? defaultStartStr, false, timeZone);
  const end = buildZonedDayBound(dateTo ?? todayStr, true, timeZone);

  return { start, end };
}

const ALL_STATUSES_ORDER: readonly ApplicationStatus[] = [
  'APPLIED',
  'SCREENING',
  'INTERVIEW',
  'SELECTED',
  'OFFERED',
  'HIRED',
  'REJECTED',
  'WITHDRAWN',
];

export interface HiringForecastResult {
  hasEnoughData: boolean;
  weeksOfHistory: number;
  applicationsObserved: number;
  openingsCount: number;
  activePipelineCount: number;
  weeklyApplicationRate: number | null;
  projectedHiresNext30Days: number | null;
  estimatedWeeksToFillOpenings: number | null;
  reason: string | null;
}

export function calculateHiringForecast(params: {
  weeksOfHistory: number;
  applicationsObserved: number;
  cohortTotal: number;
  hiredCount: number;
  hireSampleSize: number;
  openingsCount: number;
  activePipelineCount: number;
  pendingOffers: number;
  acceptedOffers: number;
  declinedOffers: number;
}): HiringForecastResult {
  const hasEnoughData =
    params.weeksOfHistory >= 3 &&
    params.applicationsObserved >= 5 &&
    params.cohortTotal >= 5 &&
    params.hireSampleSize >= 1;

  if (!hasEnoughData) {
    return {
      hasEnoughData: false,
      weeksOfHistory: params.weeksOfHistory,
      applicationsObserved: params.applicationsObserved,
      openingsCount: params.openingsCount,
      activePipelineCount: params.activePipelineCount,
      weeklyApplicationRate: null,
      projectedHiresNext30Days: null,
      estimatedWeeksToFillOpenings: null,
      reason: 'Not enough data',
    };
  }

  const weeklyApplicationRate =
    Math.round((params.applicationsObserved / params.weeksOfHistory) * 10) / 10;
  const effectiveHires = params.hiredCount > 0 ? params.hiredCount : params.hireSampleSize;
  const historicalHireRate = Math.min(1, effectiveHires / params.cohortTotal);
  const resolvedOffers = params.acceptedOffers + params.declinedOffers;
  const offerAcceptRatio =
    resolvedOffers > 0 ? params.acceptedOffers / resolvedOffers : historicalHireRate;

  const projectedHiresNext30Days =
    Math.round(
      (weeklyApplicationRate * 4.3 * historicalHireRate +
        params.pendingOffers * offerAcceptRatio) *
        10,
    ) / 10;

  const projectedWeeklyHires = projectedHiresNext30Days / 4.3;
  const estimatedWeeksToFillOpenings =
    projectedWeeklyHires > 0 && params.openingsCount > 0
      ? Math.round((params.openingsCount / projectedWeeklyHires) * 10) / 10
      : null;

  return {
    hasEnoughData: true,
    weeksOfHistory: params.weeksOfHistory,
    applicationsObserved: params.applicationsObserved,
    openingsCount: params.openingsCount,
    activePipelineCount: params.activePipelineCount,
    weeklyApplicationRate,
    projectedHiresNext30Days,
    estimatedWeeksToFillOpenings,
    reason: null,
  };
}

export const FUNNEL_ORDER: readonly ApplicationStatus[] = [
  'APPLIED',
  'SCREENING',
  'INTERVIEW',
  'SELECTED',
  'OFFERED',
  'HIRED',
];

export function calculateAnalyticsFromRecords(params: {
  timeZone: string;
  publishedJobsCount: number;
  publishedOpeningsTotal: number;
  starts: Array<{ startedAt: Date; completedAt: Date | null }>;
  volumeApps: Array<{ submittedAt: Date }>;
  cohortApps: Array<{
    id: string;
    submittedAt: Date;
    currentStatus?: ApplicationStatus;
    rejectionReasonCode?: string | null;
    candidateSkills?: string[];
    historyStatuses: ApplicationStatus[];
    acceptedOfferRespondedAt: Date | null;
  }>;
  offersInRange: Array<{
    status: string;
    issuedAt: Date | null;
    respondedAt: Date | null;
  }>;
  interviewsInRange: Array<{
    startsAt: Date;
    endsAt: Date;
    status: string;
    rescheduleCount: number;
    participantsCount: number;
    feedbackRatings?: number[];
  }>;
  notificationsInRange: Array<{ status: string }>;
}) {
  let excludedCount = 0;

  // 1. Completion rate
  let validStarts = 0;
  let completedStarts = 0;
  for (const s of params.starts) {
    if (s.completedAt && s.completedAt.getTime() < s.startedAt.getTime()) {
      excludedCount++;
      continue;
    }
    validStarts++;
    if (s.completedAt) completedStarts++;
  }

  // 2. Volume by week (in company timezone)
  const weekBuckets = new Map<string, number>();
  for (const a of params.volumeApps) {
    const zoned = new TZDate(a.submittedAt, params.timeZone);
    const weekStart = startOfWeek(zoned, { weekStartsOn: 1 });
    const key = format(weekStart, 'yyyy-MM-dd');
    weekBuckets.set(key, (weekBuckets.get(key) ?? 0) + 1);
  }
  const volumeByWeek = Array.from(weekBuckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([weekStart, count]) => ({ weekStart, count }));

  // 3. Pipeline conversion cohort & time-to-hire
  const stageCounts: Record<string, number> = {
    APPLIED: 0,
    SCREENING: 0,
    INTERVIEW: 0,
    SELECTED: 0,
    OFFERED: 0,
    HIRED: 0,
  };
  const hireDays: number[] = [];
  const currentStageCounts: Record<string, number> = {};
  const rejectionCounts = new Map<string, number>();
  let rejectedTotal = 0;
  const skillCounts = new Map<string, { label: string; count: number }>();

  for (const app of params.cohortApps) {
    const curStatus =
      app.currentStatus ??
      app.historyStatuses[app.historyStatuses.length - 1] ??
      'APPLIED';
    currentStageCounts[curStatus] = (currentStageCounts[curStatus] ?? 0) + 1;
    if (curStatus === 'REJECTED') {
      rejectedTotal += 1;
      const reasonKey = app.rejectionReasonCode ?? 'OTHER_INTERNAL';
      rejectionCounts.set(reasonKey, (rejectionCounts.get(reasonKey) ?? 0) + 1);
    }

    const seenAppSkills = new Set<string>();
    for (const rawSkill of app.candidateSkills ?? []) {
      const trimmed = rawSkill.trim();
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      if (seenAppSkills.has(key)) continue;
      seenAppSkills.add(key);
      const prev = skillCounts.get(key);
      if (prev) {
        prev.count += 1;
      } else {
        skillCounts.set(key, { label: trimmed, count: 1 });
      }
    }

    const reached = new Set(app.historyStatuses);
    for (const stage of FUNNEL_ORDER) {
      if (reached.has(stage)) {
        stageCounts[stage] = (stageCounts[stage] ?? 0) + 1;
      }
    }
    if (app.acceptedOfferRespondedAt) {
      if (app.acceptedOfferRespondedAt.getTime() < app.submittedAt.getTime()) {
        excludedCount++;
      } else {
        const days =
          (app.acceptedOfferRespondedAt.getTime() - app.submittedAt.getTime()) /
          (1000 * 60 * 60 * 24);
        hireDays.push(days);
      }
    }
  }

  const funnelSteps = FUNNEL_ORDER.map((stage, idx) => {
    const count = stageCounts[stage] ?? 0;
    const prevStage = idx > 0 ? FUNNEL_ORDER[idx - 1]! : null;
    const prevCount = prevStage ? (stageCounts[prevStage] ?? 0) : count;
    const conversion = idx === 0 ? makeRate(count, count) : makeRate(count, prevCount);
    return {
      stage,
      count,
      conversion,
    };
  });

  // 4. Offer acceptance rate
  let accepted = 0;
  let declined = 0;
  let pendingOffers = 0;
  for (const o of params.offersInRange) {
    if (o.issuedAt && o.respondedAt && o.respondedAt.getTime() < o.issuedAt.getTime()) {
      excludedCount++;
      continue;
    }
    if (o.status === 'ACCEPTED') accepted++;
    else if (o.status === 'DECLINED') declined++;
    else if (o.status === 'ISSUED') pendingOffers++;
  }

  // 5. Interview scheduling reliability
  let totalValidInterviews = 0;
  let reliableInterviews = 0;
  let cancelledInterviews = 0;
  let totalReschedules = 0;
  const allRatings: number[] = [];
  for (const iv of params.interviewsInRange) {
    if (iv.endsAt.getTime() <= iv.startsAt.getTime()) {
      excludedCount++;
      continue;
    }
    totalValidInterviews++;
    if (iv.participantsCount >= 1) {
      reliableInterviews++;
    }
    if (iv.status === 'CANCELLED') cancelledInterviews++;
    totalReschedules += iv.rescheduleCount;
    for (const r of iv.feedbackRatings ?? []) {
      if (Number.isFinite(r) && r >= 1 && r <= 5) {
        allRatings.push(r);
      }
    }
  }

  // 6. Notification success (SENT / SENT+FAILED; SIMULATED reported separately)
  let sent = 0;
  let failed = 0;
  let simulated = 0;
  let pendingNotifications = 0;
  for (const n of params.notificationsInRange) {
    if (n.status === 'SENT') sent++;
    else if (n.status === 'FAILED') failed++;
    else if (n.status === 'SIMULATED') simulated++;
    else pendingNotifications++;
  }

  const cohortTotal = params.cohortApps.length;
  const stageBreakdown = ALL_STATUSES_ORDER.map((status) => {
    const count = currentStageCounts[status] ?? 0;
    return {
      status,
      count,
      percentage: cohortTotal > 0 ? Math.round((count / cohortTotal) * 1000) / 10 : null,
    };
  });

  const topSkills = Array.from(skillCounts.values())
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, 6)
    .map((entry) => ({
      skill: entry.label,
      count: entry.count,
      percentage: cohortTotal > 0 ? Math.round((entry.count / cohortTotal) * 1000) / 10 : null,
    }));

  const rejectionBreakdown = RejectionReasonCodeSchema.options.map((code) => {
    const count = rejectionCounts.get(code) ?? 0;
    return {
      code,
      label: REJECTION_REASON_LABELS[code],
      count,
      percentage: rejectedTotal > 0 ? Math.round((count / rejectedTotal) * 1000) / 10 : null,
    };
  });

  const activePipelineCount =
    (currentStageCounts.SCREENING ?? 0) +
    (currentStageCounts.INTERVIEW ?? 0) +
    (currentStageCounts.SELECTED ?? 0) +
    (currentStageCounts.OFFERED ?? 0);

  const hiringForecast = calculateHiringForecast({
    weeksOfHistory: volumeByWeek.length,
    applicationsObserved: params.volumeApps.length,
    cohortTotal,
    hiredCount: currentStageCounts.HIRED ?? 0,
    hireSampleSize: hireDays.length,
    openingsCount: params.publishedOpeningsTotal,
    activePipelineCount,
    pendingOffers,
    acceptedOffers: accepted,
    declinedOffers: declined,
  });

  return {
    timeZone: params.timeZone,
    excludedCount,
    openings: {
      publishedJobsCount: params.publishedJobsCount,
      totalOpenings: params.publishedOpeningsTotal,
    },
    applicationsTotal: params.volumeApps.length,
    cohortTotal,
    rejectedTotal,
    completionRate: makeRate(completedStarts, validStarts),
    volumeByWeek,
    funnel: funnelSteps,
    stageBreakdown,
    rejectionBreakdown,
    topSkills,
    timeToHire: {
      sampleSize: hireDays.length,
      medianDays: computeMedian(hireDays),
      averageDays: computeAverage(hireDays),
    },
    offers: {
      acceptanceRate: makeRate(accepted, accepted + declined),
      accepted,
      declined,
      pending: pendingOffers,
    },
    interviews: {
      reliabilityRate: makeRate(reliableInterviews, totalValidInterviews),
      cancelledCount: cancelledInterviews,
      rescheduleCount: totalReschedules,
    },
    interviewRatings: {
      averageRating: computeAverage(allRatings),
      ratingCount: allRatings.length,
    },
    notifications: {
      successRate: makeRate(sent, sent + failed),
      sent,
      failed,
      simulated,
      pending: pendingNotifications,
    },
    hiringForecast,
  };
}

export async function getCompanyAnalytics(companyId: string | null, filters: AnalyticsFilters) {
  if (!companyId) throw forbidden();
  const company = await prisma.company.findUnique({ where: { id: companyId } });
  if (!company) throw forbidden();

  const { start, end } = resolveDateRangeInZone(
    filters.dateFrom,
    filters.dateTo,
    company.timeZone,
    filters.period ?? 'last_90_days',
  );
  const jobScope: Prisma.JobWhereInput = {
    companyId,
    ...(filters.jobId ? { id: filters.jobId } : {}),
  };

  const [
    publishedJobsAgg,
    starts,
    volumeApps,
    cohortApps,
    offersInRange,
    interviewsInRange,
    notificationsInRange,
  ] = await Promise.all([
    prisma.job.aggregate({
      where: { ...jobScope, status: 'PUBLISHED' },
      _count: { _all: true },
      _sum: { openingsCount: true },
    }),
    prisma.applicationStart.findMany({
      where: {
        job: jobScope,
        startedAt: { gte: start, lte: end },
      },
      select: { startedAt: true, completedAt: true },
    }),
    prisma.application.findMany({
      where: {
        job: jobScope,
        submittedAt: { gte: start, lte: end },
        ...(filters.status ? { status: filters.status } : {}),
      },
      select: { submittedAt: true },
    }),
    prisma.application.findMany({
      where: {
        job: jobScope,
        submittedAt: { gte: start, lte: end },
        ...(filters.status ? { status: filters.status } : {}),
      },
      select: {
        id: true,
        status: true,
        rejectionReasonCode: true,
        submittedAt: true,
        candidate: {
          select: {
            candidateProfile: { select: { skills: true } },
          },
        },
        history: { select: { toStatus: true } },
        offer: { select: { status: true, respondedAt: true } },
      },
    }),
    prisma.offer.findMany({
      where: {
        application: { job: jobScope },
        issuedAt: { gte: start, lte: end },
      },
      select: { status: true, issuedAt: true, respondedAt: true },
    }),
    prisma.interview.findMany({
      where: {
        application: { job: jobScope },
        startsAt: { gte: start, lte: end },
      },
      select: {
        startsAt: true,
        endsAt: true,
        status: true,
        rescheduleCount: true,
        _count: { select: { participants: true } },
        feedback: { select: { rating: true } },
      },
    }),
    prisma.notification.findMany({
      where: {
        companyId,
        createdAt: { gte: start, lte: end },
      },
      select: { status: true },
    }),
  ]);

  return {
    companyName: company.name,
    dateRange: {
      from: start.toISOString(),
      to: end.toISOString(),
      timeZone: company.timeZone,
    },
    ...calculateAnalyticsFromRecords({
      timeZone: company.timeZone,
      publishedJobsCount: publishedJobsAgg._count._all,
      publishedOpeningsTotal: publishedJobsAgg._sum.openingsCount ?? 0,
      starts,
      volumeApps,
      cohortApps: cohortApps.map((a) => ({
        id: a.id,
        submittedAt: a.submittedAt,
        currentStatus: a.status,
        rejectionReasonCode: a.rejectionReasonCode,
        candidateSkills: a.candidate.candidateProfile?.skills ?? [],
        historyStatuses: a.history.map((h) => h.toStatus),
        acceptedOfferRespondedAt:
          a.offer?.status === 'ACCEPTED' ? a.offer.respondedAt : null,
      })),
      offersInRange,
      interviewsInRange: interviewsInRange.map((iv) => ({
        startsAt: iv.startsAt,
        endsAt: iv.endsAt,
        status: iv.status,
        rescheduleCount: iv.rescheduleCount,
        participantsCount: iv._count.participants,
        feedbackRatings: iv.feedback.flatMap((f) => (typeof f.rating === 'number' ? [f.rating] : [])),
      })),
      notificationsInRange,
    }),
  };
}
