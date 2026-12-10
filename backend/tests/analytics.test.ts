import { describe, expect, it } from 'vitest';
import {
  calculateAnalyticsFromRecords,
  computeAverage,
  computeMedian,
  makeRate,
  resolveDateRangeInZone,
} from '../src/services/analyticsService.js';

describe('Hiring analytics calculations', () => {
  it('returns null percentage (Not enough data) when denominator is 0, never NaN', () => {
    const empty = calculateAnalyticsFromRecords({
      timeZone: 'Asia/Kolkata',
      publishedJobsCount: 0,
      publishedOpeningsTotal: 0,
      starts: [],
      volumeApps: [],
      cohortApps: [],
      offersInRange: [],
      interviewsInRange: [],
      notificationsInRange: [],
    });

    expect(empty.completionRate.percentage).toBeNull();
    expect(empty.offers.acceptanceRate.percentage).toBeNull();
    expect(empty.interviews.reliabilityRate.percentage).toBeNull();
    expect(empty.notifications.successRate.percentage).toBeNull();
    expect(empty.timeToHire.medianDays).toBeNull();
    expect(empty.timeToHire.averageDays).toBeNull();
    expect(empty.excludedCount).toBe(0);
  });

  it('excludes inconsistent impossible dates and computes exact rates, median, and simulated notifications', () => {
    const res = calculateAnalyticsFromRecords({
      timeZone: 'Asia/Kolkata',
      publishedJobsCount: 2,
      publishedOpeningsTotal: 5,
      starts: [
        { startedAt: new Date('2026-11-01T10:00:00Z'), completedAt: new Date('2026-11-01T10:15:00Z') },
        { startedAt: new Date('2026-11-02T10:00:00Z'), completedAt: null },
        // Impossible: completed before started -> excluded
        { startedAt: new Date('2026-11-03T10:00:00Z'), completedAt: new Date('2026-11-03T09:00:00Z') },
      ],
      volumeApps: [
        { submittedAt: new Date('2026-11-02T10:00:00Z') },
        { submittedAt: new Date('2026-11-03T10:00:00Z') },
      ],
      cohortApps: [
        {
          id: 'a1',
          submittedAt: new Date('2026-11-01T00:00:00Z'),
          historyStatuses: ['APPLIED', 'SCREENING', 'INTERVIEW', 'SELECTED', 'OFFERED', 'HIRED'],
          acceptedOfferRespondedAt: new Date('2026-11-11T00:00:00Z'), // 10 days
        },
        {
          id: 'a2',
          submittedAt: new Date('2026-11-01T00:00:00Z'),
          historyStatuses: ['APPLIED', 'SCREENING', 'INTERVIEW', 'SELECTED', 'OFFERED', 'HIRED'],
          acceptedOfferRespondedAt: new Date('2026-11-21T00:00:00Z'), // 20 days
        },
        {
          id: 'a3',
          submittedAt: new Date('2026-11-10T00:00:00Z'),
          historyStatuses: ['APPLIED', 'SCREENING'],
          // Impossible: responded before submitted -> excluded
          acceptedOfferRespondedAt: new Date('2026-11-05T00:00:00Z'),
        },
      ],
      offersInRange: [
        { status: 'ACCEPTED', issuedAt: new Date('2026-11-10T00:00:00Z'), respondedAt: new Date('2026-11-11T00:00:00Z') },
        { status: 'DECLINED', issuedAt: new Date('2026-11-10T00:00:00Z'), respondedAt: new Date('2026-11-12T00:00:00Z') },
        { status: 'ISSUED', issuedAt: new Date('2026-11-12T00:00:00Z'), respondedAt: null },
      ],
      interviewsInRange: [
        { startsAt: new Date('2026-11-05T10:00:00Z'), endsAt: new Date('2026-11-05T11:00:00Z'), status: 'COMPLETED', rescheduleCount: 1, participantsCount: 2 },
        // Impossible: endsAt <= startsAt -> excluded
        { startsAt: new Date('2026-11-06T10:00:00Z'), endsAt: new Date('2026-11-06T09:00:00Z'), status: 'SCHEDULED', rescheduleCount: 0, participantsCount: 1 },
      ],
      notificationsInRange: [
        { status: 'SENT' },
        { status: 'FAILED' },
        { status: 'SIMULATED' },
        { status: 'PENDING' },
      ],
    });

    expect(res.excludedCount).toBe(3);
    expect(res.completionRate).toEqual({ numerator: 1, denominator: 2, percentage: 50 });
    expect(res.timeToHire).toEqual({ sampleSize: 2, medianDays: 15, averageDays: 15 });
    expect(res.offers).toEqual({
      acceptanceRate: { numerator: 1, denominator: 2, percentage: 50 },
      accepted: 1,
      declined: 1,
      pending: 1,
    });
    expect(res.interviews).toEqual({
      reliabilityRate: { numerator: 1, denominator: 1, percentage: 100 },
      cancelledCount: 0,
      rescheduleCount: 1,
    });
    // Simulated & Pending excluded from SENT/(SENT+FAILED)
    expect(res.notifications).toEqual({
      successRate: { numerator: 1, denominator: 2, percentage: 50 },
      sent: 1,
      failed: 1,
      simulated: 1,
      pending: 1,
    });
  });

  it('computes median and average accurately', () => {
    expect(computeMedian([3, 1, 9])).toBe(3);
    expect(computeMedian([2, 4, 6, 8])).toBe(5);
    expect(computeAverage([2, 4, 6])).toBe(4);
    expect(makeRate(1, 3).percentage).toBe(33.3);
  });

  it('computes stage breakdown, top skills, and interview ratings accurately', () => {
    const res = calculateAnalyticsFromRecords({
      timeZone: 'Asia/Kolkata',
      publishedJobsCount: 1,
      publishedOpeningsTotal: 2,
      starts: [],
      volumeApps: [{ submittedAt: new Date('2026-11-10T10:00:00Z') }],
      cohortApps: [
        {
          id: 'c1',
          submittedAt: new Date('2026-11-10T10:00:00Z'),
          currentStatus: 'INTERVIEW',
          candidateSkills: ['Node.js', 'PostgreSQL'],
          historyStatuses: ['APPLIED', 'SCREENING', 'INTERVIEW'],
          acceptedOfferRespondedAt: null,
        },
        {
          id: 'c2',
          submittedAt: new Date('2026-11-11T10:00:00Z'),
          currentStatus: 'APPLIED',
          candidateSkills: ['Node.js', 'React'],
          historyStatuses: ['APPLIED'],
          acceptedOfferRespondedAt: null,
        },
      ],
      offersInRange: [],
      interviewsInRange: [
        {
          startsAt: new Date('2026-11-12T10:00:00Z'),
          endsAt: new Date('2026-11-12T11:00:00Z'),
          status: 'COMPLETED',
          rescheduleCount: 0,
          participantsCount: 1,
          feedbackRatings: [4, 5],
        },
      ],
      notificationsInRange: [],
    });

    expect(res.stageBreakdown.find((s) => s.status === 'INTERVIEW')?.count).toBe(1);
    expect(res.stageBreakdown.find((s) => s.status === 'APPLIED')?.percentage).toBe(50);
    expect(res.topSkills[0]).toEqual({ skill: 'Node.js', count: 2, percentage: 100 });
    expect(res.interviewRatings).toEqual({ averageRating: 4.5, ratingCount: 2 });
  });

  it('resolves analytics date boundaries in company timezone regardless of host TZ', () => {
    const range = resolveDateRangeInZone('2026-01-01', '2026-12-31', 'Asia/Kolkata');
    expect(range.start.toISOString()).toBe('2025-12-31T18:30:00.000Z');
    expect(range.end.toISOString()).toBe('2026-12-31T18:29:59.999Z');
  });
});
