import { describe, expect, it } from 'vitest';
import { computeNextBestStep, computeProfileStrength } from './candidateStrength.js';

describe('computeProfileStrength (8-item formula)', () => {
  it('computes 0/8 through 8/8 and lists missing items accurately', () => {
    const empty = computeProfileStrength({
      fullName: '',
      city: '',
      headline: '',
      yearsExperience: null,
      skills: [],
      resumeCount: 0,
      hasPhoto: false,
      hasAnyLink: false,
    });
    expect(empty.completedCount).toBe(0);
    expect(empty.totalCount).toBe(8);
    expect(empty.percent).toBe(0);
    expect(empty.coreComplete).toBe(false);
    expect(empty.missingItems).toEqual([
      'Full name',
      'City',
      'Headline',
      'Years of experience',
      'Skills',
      'Resume',
      'Profile photo',
      'Profile link',
    ]);

    const sixOfEight = computeProfileStrength({
      fullName: 'Asha Nair',
      city: 'Bengaluru',
      headline: 'Backend Engineer',
      yearsExperience: 4,
      skills: ['TypeScript'],
      resumeCount: 1,
      hasPhoto: false,
      hasAnyLink: false,
    });
    expect(sixOfEight.completedCount).toBe(6);
    expect(sixOfEight.percent).toBe(75);
    expect(sixOfEight.coreComplete).toBe(true);
    expect(sixOfEight.missingItems).toEqual(['Profile photo', 'Profile link']);
    expect(sixOfEight.missingCoreItems).toEqual([]);

    const full = computeProfileStrength({
      fullName: 'Asha Nair',
      city: 'Bengaluru',
      headline: 'Backend Engineer',
      yearsExperience: 4,
      skills: ['TypeScript'],
      resumeCount: 1,
      hasPhoto: true,
      hasAnyLink: true,
    });
    expect(full.completedCount).toBe(8);
    expect(full.percent).toBe(100);
    expect(full.missingItems).toEqual([]);
  });
});

describe('computeNextBestStep strict priority order', () => {
  const now = new Date('2026-12-03T10:00:00.000Z');
  const fullInputs = {
    now,
    missingCoreItems: [] as string[],
    resumeCount: 1,
    pendingOffers: [{ id: 'offer-1', jobTitle: 'Backend Engineer', companyName: 'Tidewell Labs' }],
    upcomingInterviews: [
      {
        id: 'iv-1',
        jobId: 'job-1',
        jobTitle: 'Backend Engineer',
        companyName: 'Tidewell Labs',
        startsAt: '2026-12-05T10:00:00.000Z',
      },
    ],
    savedJobs: [
      {
        id: 'job-2',
        slug: 'frontend-react',
        title: 'Frontend Engineer',
        companyName: 'Tidewell Labs',
        closingAt: '2026-12-06T10:00:00.000Z',
        alreadyApplied: false,
      },
    ],
  };

  it('1. prioritizes missing core profile items first', () => {
    const step = computeNextBestStep({ ...fullInputs, missingCoreItems: ['City', 'Skills'] });
    expect(step.kind).toBe('PROFILE');
    expect(step.href).toBe('/candidate/profile');
    expect(step.reason).toContain('City');
  });

  it('2. picks missing resume second when core profile is ready', () => {
    const step = computeNextBestStep({ ...fullInputs, resumeCount: 0 });
    expect(step.kind).toBe('RESUME');
    expect(step.href).toBe('/candidate/profile#profile-resumes');
  });

  it('3. picks pending offer third', () => {
    const step = computeNextBestStep(fullInputs);
    expect(step.kind).toBe('OFFER');
    expect(step.href).toBe('/candidate/offers/offer-1');
  });

  it('4. picks interview within 7 days fourth and links to practice for that job', () => {
    const step = computeNextBestStep({ ...fullInputs, pendingOffers: [] });
    expect(step.kind).toBe('INTERVIEW_PREP');
    expect(step.href).toBe('/candidate/practice?jobId=job-1');
  });

  it('5. picks saved job closing within 7 days fifth', () => {
    const step = computeNextBestStep({
      ...fullInputs,
      pendingOffers: [],
      upcomingInterviews: [],
    });
    expect(step.kind).toBe('SAVED_CLOSING_SOON');
    expect(step.href).toBe('/jobs/frontend-react');
  });

  it('6. falls back to Browse jobs when nothing urgent applies', () => {
    const step = computeNextBestStep({
      ...fullInputs,
      pendingOffers: [],
      upcomingInterviews: [
        {
          ...fullInputs.upcomingInterviews[0]!,
          startsAt: '2026-12-20T10:00:00.000Z',
        },
      ],
      savedJobs: [],
    });
    expect(step.kind).toBe('BROWSE_JOBS');
    expect(step.href).toBe('/jobs');
  });
});
