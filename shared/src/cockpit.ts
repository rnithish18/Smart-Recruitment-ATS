import type { ProfileStrengthResult } from './candidateStrength.js';
import type { ApplicationStatus } from './enums.js';

export interface TodaysFocusItem {
  id: string;
  title: string;
  reason: string;
  ctaLabel: string;
  href: string;
  kind: 'offer' | 'interview' | 'profile' | 'resume' | 'onboarding' | 'closing_job' | 'match';
}

export interface TodaysFocusInput {
  now?: Date;
  missingCoreItems: string[];
  missingOptionalItems: string[];
  hasSkills: boolean;
  resumeCount: number;
  pendingOffers: Array<{ id: string; jobTitle: string; companyName: string }>;
  upcomingInterviews: Array<{
    id: string;
    jobId: string;
    jobTitle: string;
    companyName: string;
    startsAt: string;
  }>;
  pendingOnboardingTasks: number;
  savedJobsClosingSoon: Array<{ id: string; slug: string; title: string; companyName: string }>;
  strongUnappliedMatches: Array<{ slug: string; title: string; companyName: string; score: number }>;
}

/**
 * Returns up to 3 high-priority candidate actions ordered deterministically from real database facts.
 */
export function computeTodaysFocus(input: TodaysFocusInput): TodaysFocusItem[] {
  const nowMs = (input.now ?? new Date()).getTime();
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  const items: TodaysFocusItem[] = [];

  if (input.pendingOffers.length > 0) {
    const offer = input.pendingOffers[0]!;
    items.push({
      id: `focus-offer-${offer.id}`,
      title: 'Respond to your offer',
      reason: `${offer.jobTitle} at ${offer.companyName} is waiting for your reply.`,
      ctaLabel: 'Review offer',
      href: `/candidate/offers/${offer.id}`,
      kind: 'offer',
    });
  }

  const interviewWithinWeek = input.upcomingInterviews.find((iv) => {
    const startMs = new Date(iv.startsAt).getTime();
    return Number.isFinite(startMs) && startMs >= nowMs && startMs <= nowMs + sevenDaysMs;
  });
  if (interviewWithinWeek && items.length < 3) {
    items.push({
      id: `focus-interview-${interviewWithinWeek.id}`,
      title: 'Prepare for upcoming interview',
      reason: `${interviewWithinWeek.jobTitle} at ${interviewWithinWeek.companyName} starts within 7 days.`,
      ctaLabel: 'Open practice',
      href: `/candidate/practice?jobId=${interviewWithinWeek.jobId}`,
      kind: 'interview',
    });
  }

  if (input.missingCoreItems.length > 0 && items.length < 3) {
    items.push({
      id: 'focus-core-profile',
      title: 'Finish core profile details',
      reason: `Add ${input.missingCoreItems.slice(0, 2).join(' and ')} to qualify for one-click apply.`,
      ctaLabel: 'Complete profile',
      href: '/candidate/profile',
      kind: 'profile',
    });
  } else if (input.resumeCount === 0 && items.length < 3) {
    items.push({
      id: 'focus-resume',
      title: 'Upload your resume',
      reason: 'Attach a PDF or DOCX resume before sending your next application.',
      ctaLabel: 'Upload resume',
      href: '/candidate/profile#profile-resumes',
      kind: 'resume',
    });
  }

  if (input.pendingOnboardingTasks > 0 && items.length < 3) {
    items.push({
      id: 'focus-onboarding',
      title: 'Complete onboarding tasks',
      reason: `You have ${input.pendingOnboardingTasks} pending pre-joining ${
        input.pendingOnboardingTasks === 1 ? 'task' : 'tasks'
      }.`,
      ctaLabel: 'Open onboarding',
      href: '/candidate/onboarding',
      kind: 'onboarding',
    });
  }

  if (input.savedJobsClosingSoon.length > 0 && items.length < 3) {
    const closingJob = input.savedJobsClosingSoon[0]!;
    items.push({
      id: `focus-closing-${closingJob.id}`,
      title: 'Saved job closing soon',
      reason: `${closingJob.title} at ${closingJob.companyName} closes within 7 days.`,
      ctaLabel: 'Review role',
      href: `/jobs/${closingJob.slug}`,
      kind: 'closing_job',
    });
  }

  if (
    (!input.hasSkills || input.missingOptionalItems.length > 0) &&
    items.length < 3 &&
    input.missingCoreItems.length === 0
  ) {
    items.push({
      id: 'focus-links-photo',
      title: input.hasSkills ? 'Add portfolio links or photo' : 'Add your skills for Smart match',
      reason: input.hasSkills
        ? `Optional improvements remaining: ${input.missingOptionalItems.join(' and ')}.`
        : 'Adding your key skills unlocks tailored Smart match scores across open jobs.',
      ctaLabel: 'Update profile',
      href: '/candidate/profile',
      kind: 'profile',
    });
  }

  if (input.strongUnappliedMatches.length > 0 && items.length < 3) {
    const topMatch = input.strongUnappliedMatches[0]!;
    items.push({
      id: `focus-match-${topMatch.slug}`,
      title: `Explore ${topMatch.title}`,
      reason: `${topMatch.companyName} aligns at ${topMatch.score}% Smart match with your skills.`,
      ctaLabel: 'View opening',
      href: `/jobs/${topMatch.slug}`,
      kind: 'match',
    });
  }

  return items.slice(0, 3);
}

export interface ProfileChecklistGroup {
  key: 'personal' | 'skills_experience' | 'resume' | 'links' | 'photo';
  label: string;
  complete: boolean;
  optional: boolean;
  href: string;
  tip: string;
}

/**
 * Maps the canonical 8-item profile strength breakdown into 5 crisp UI checklist groups.
 */
export function buildProfileChecklistGroups(strength: ProfileStrengthResult): ProfileChecklistGroup[] {
  const byKey = new Map(strength.items.map((item) => [item.key, item]));
  const hasName = byKey.get('fullName')?.complete ?? false;
  const hasCity = byKey.get('city')?.complete ?? false;
  const hasHeadline = byKey.get('headline')?.complete ?? false;
  const hasYears = byKey.get('yearsExperience')?.complete ?? false;
  const hasSkills = byKey.get('skills')?.complete ?? false;
  const hasResume = byKey.get('resume')?.complete ?? false;
  const hasLinks = byKey.get('link')?.complete ?? false;
  const hasPhoto = byKey.get('photo')?.complete ?? false;

  const missingPersonal: string[] = [];
  if (!hasName) missingPersonal.push('full name');
  if (!hasCity) missingPersonal.push('city');
  if (!hasHeadline) missingPersonal.push('headline');

  const missingSkillExp: string[] = [];
  if (!hasYears) missingSkillExp.push('years of experience');
  if (!hasSkills) missingSkillExp.push('skills');

  return [
    {
      key: 'personal',
      label: 'Personal information',
      complete: hasName && hasCity && hasHeadline,
      optional: false,
      href: '/candidate/profile',
      tip: missingPersonal.length > 0 ? `Add ${missingPersonal.join(', ')}` : 'Complete',
    },
    {
      key: 'skills_experience',
      label: 'Skills and experience',
      complete: hasYears && hasSkills,
      optional: false,
      href: '/candidate/profile#profile-skills',
      tip: missingSkillExp.length > 0 ? `Add ${missingSkillExp.join(' & ')}` : 'Complete',
    },
    {
      key: 'resume',
      label: 'Resume',
      complete: hasResume,
      optional: false,
      href: '/candidate/profile#profile-resumes',
      tip: hasResume ? 'Uploaded' : 'Upload a PDF or DOCX resume',
    },
    {
      key: 'links',
      label: 'Portfolio links',
      complete: hasLinks,
      optional: true,
      href: '/candidate/profile#profile-links',
      tip: hasLinks ? 'Added' : 'Optional HTTPS GitHub, LinkedIn, or portfolio link',
    },
    {
      key: 'photo',
      label: 'Photo',
      complete: hasPhoto,
      optional: true,
      href: '/candidate/profile#profile-photo',
      tip: hasPhoto ? 'Uploaded (private by default)' : 'Optional profile photo',
    },
  ];
}

export function isTrendDeltaVisible(previousCount: number): boolean {
  return previousCount >= 5;
}

export function hasNonZeroSparklineSeries(series: number[] | null | undefined): boolean {
  return Array.isArray(series) && series.length === 7 && series.some((value) => value > 0);
}

export interface ApplicationJourneyStep {
  key: ApplicationStatus;
  label: string;
  state: 'done' | 'current' | 'upcoming' | 'stopped';
  occurredAt: string | null;
}

const JOURNEY_ORDER: Array<{ key: ApplicationStatus; label: string }> = [
  { key: 'APPLIED', label: 'Submitted' },
  { key: 'SCREENING', label: 'Under review' },
  { key: 'INTERVIEW', label: 'Interview' },
  { key: 'SELECTED', label: 'Selected' },
  { key: 'OFFERED', label: 'Offered' },
  { key: 'HIRED', label: 'Hired' },
];

/**
 * Builds candidate-safe journey steps from real status transition history without exposing internal notes or rejection reasons.
 */
export function buildApplicationJourneySteps(
  status: ApplicationStatus,
  submittedAtIso: string,
  statusChangedAtIso: string,
  history: Array<{ toStatus: ApplicationStatus; createdAt: string }>,
): ApplicationJourneyStep[] {
  const dateByStatus = new Map<ApplicationStatus, string>();
  dateByStatus.set('APPLIED', submittedAtIso);
  for (const h of history) {
    if (!dateByStatus.has(h.toStatus)) {
      dateByStatus.set(h.toStatus, h.createdAt);
    }
  }
  if (!dateByStatus.has(status)) {
    dateByStatus.set(status, statusChangedAtIso);
  }

  const isTerminalExit = status === 'REJECTED' || status === 'WITHDRAWN';
  const currentIdx = JOURNEY_ORDER.findIndex((s) => s.key === status);

  const steps: ApplicationJourneyStep[] = JOURNEY_ORDER.map((stage, idx) => {
    const recordedDate = dateByStatus.get(stage.key) ?? null;
    if (isTerminalExit) {
      return {
        key: stage.key,
        label: stage.label,
        state: recordedDate ? 'done' : 'upcoming',
        occurredAt: recordedDate,
      };
    }

    if (idx < currentIdx || (stage.key === 'HIRED' && status === 'HIRED')) {
      return {
        key: stage.key,
        label: stage.label,
        state: 'done',
        occurredAt: recordedDate,
      };
    }
    if (idx === currentIdx) {
      return {
        key: stage.key,
        label: stage.label,
        state: 'current',
        occurredAt: recordedDate ?? statusChangedAtIso,
      };
    }
    return {
      key: stage.key,
      label: stage.label,
      state: 'upcoming',
      occurredAt: null,
    };
  });

  if (isTerminalExit) {
    steps.push({
      key: status,
      label: status === 'REJECTED' ? 'Rejected' : 'Withdrawn',
      state: 'stopped',
      occurredAt: dateByStatus.get(status) ?? statusChangedAtIso,
    });
  }

  return steps;
}
