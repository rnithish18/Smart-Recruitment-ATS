export interface ProfileStrengthInput {
  fullName?: string | null;
  city?: string | null;
  headline?: string | null;
  yearsExperience?: number | null;
  skills?: string[] | null;
  resumeCount: number;
  hasPhoto: boolean;
  hasAnyLink: boolean;
}

export interface ProfileStrengthItem {
  key:
    | 'fullName'
    | 'city'
    | 'headline'
    | 'yearsExperience'
    | 'skills'
    | 'resume'
    | 'photo'
    | 'link';
  label: string;
  complete: boolean;
  optional: boolean;
  tip: string;
  anchor: string;
}

export interface ProfileStrengthResult {
  completedCount: number;
  totalCount: number;
  percent: number;
  coreComplete: boolean;
  missingItems: string[];
  missingCoreItems: string[];
  items: ProfileStrengthItem[];
}

export interface NextBestStepInput {
  now?: Date;
  missingCoreItems: string[];
  resumeCount: number;
  pendingOffers: Array<{
    id: string;
    jobTitle: string;
    companyName: string;
  }>;
  upcomingInterviews: Array<{
    id: string;
    jobId: string;
    jobTitle: string;
    companyName: string;
    startsAt: string;
  }>;
  savedJobs: Array<{
    id: string;
    slug: string;
    title: string;
    companyName: string;
    closingAt: string | null;
    alreadyApplied?: boolean;
  }>;
}

export type NextBestStepKind =
  | 'PROFILE'
  | 'RESUME'
  | 'OFFER'
  | 'INTERVIEW_PREP'
  | 'SAVED_CLOSING_SOON'
  | 'BROWSE_JOBS';

export interface NextBestStepResult {
  kind: NextBestStepKind;
  title: string;
  reason: string;
  ctaLabel: string;
  href: string;
}

export function computeProfileStrength(input: ProfileStrengthInput): ProfileStrengthResult {
  const hasFullName = Boolean(input.fullName && input.fullName.trim().length >= 2);
  const hasCity = Boolean(input.city && input.city.trim().length >= 2);
  const hasHeadline = Boolean(input.headline && input.headline.trim().length >= 3);
  const hasYears =
    input.yearsExperience !== null &&
    input.yearsExperience !== undefined &&
    !Number.isNaN(Number(input.yearsExperience));
  const hasSkills = Array.isArray(input.skills) && input.skills.length > 0;
  const hasResume = input.resumeCount > 0;
  const hasPhoto = Boolean(input.hasPhoto);
  const hasLink = Boolean(input.hasAnyLink);

  const items: ProfileStrengthItem[] = [
    {
      key: 'fullName',
      label: 'Full name',
      complete: hasFullName,
      optional: false,
      tip: 'Add your full name so recruiters know who applied.',
      anchor: 'profile-full-name',
    },
    {
      key: 'city',
      label: 'City',
      complete: hasCity,
      optional: false,
      tip: 'Add your current city for location matching.',
      anchor: 'profile-city',
    },
    {
      key: 'headline',
      label: 'Headline',
      complete: hasHeadline,
      optional: false,
      tip: 'Write a concise headline summarizing your role focus.',
      anchor: 'profile-headline',
    },
    {
      key: 'yearsExperience',
      label: 'Years of experience',
      complete: hasYears,
      optional: false,
      tip: 'Set your total years of experience for smart matching.',
      anchor: 'profile-years',
    },
    {
      key: 'skills',
      label: 'Skills',
      complete: hasSkills,
      optional: false,
      tip: 'List at least one core skill separated by commas.',
      anchor: 'profile-skills',
    },
    {
      key: 'resume',
      label: 'Resume',
      complete: hasResume,
      optional: false,
      tip: 'Upload a PDF or DOCX resume (up to 5 MB).',
      anchor: 'profile-resumes',
    },
    {
      key: 'photo',
      label: 'Profile photo',
      complete: hasPhoto,
      optional: true,
      tip: 'Optionally upload a profile photo (stays private until you share it).',
      anchor: 'profile-photo',
    },
    {
      key: 'link',
      label: 'Profile link',
      complete: hasLink,
      optional: true,
      tip: 'Add at least one HTTPS profile link such as GitHub, LinkedIn, or Portfolio.',
      anchor: 'profile-links',
    },
  ];

  const completedCount = items.filter((item) => item.complete).length;
  const totalCount = items.length;
  const percent = Math.round((completedCount / totalCount) * 100);
  const missingItems = items.filter((item) => !item.complete).map((item) => item.label);
  const missingCoreItems = items
    .filter((item) => !item.optional && item.key !== 'resume' && !item.complete)
    .map((item) => item.label);

  return {
    completedCount,
    totalCount,
    percent,
    coreComplete: missingCoreItems.length === 0,
    missingItems,
    missingCoreItems,
    items,
  };
}

export function computeNextBestStep(input: NextBestStepInput): NextBestStepResult {
  const nowMs = (input.now ?? new Date()).getTime();
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  const horizonMs = nowMs + sevenDaysMs;

  if (input.missingCoreItems.length > 0) {
    return {
      kind: 'PROFILE',
      title: 'Complete your profile',
      reason: `Add ${input.missingCoreItems.join(', ')} so your profile is ready for applications.`,
      ctaLabel: 'Update profile',
      href: '/candidate/profile',
    };
  }

  if (input.resumeCount === 0) {
    return {
      kind: 'RESUME',
      title: 'Upload your resume',
      reason: 'Attach a PDF or DOCX resume before submitting applications.',
      ctaLabel: 'Upload resume',
      href: '/candidate/profile#profile-resumes',
    };
  }

  if (input.pendingOffers.length > 0) {
    const offer = input.pendingOffers[0]!;
    return {
      kind: 'OFFER',
      title: 'Respond to your offer',
      reason: `${offer.jobTitle} at ${offer.companyName} is waiting for your decision.`,
      ctaLabel: 'Review offer',
      href: `/candidate/offers/${offer.id}`,
    };
  }

  const upcomingSoon = [...input.upcomingInterviews]
    .filter((iv) => {
      const t = new Date(iv.startsAt).getTime();
      return Number.isFinite(t) && t >= nowMs && t <= horizonMs;
    })
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());

  if (upcomingSoon.length > 0) {
    const iv = upcomingSoon[0]!;
    return {
      kind: 'INTERVIEW_PREP',
      title: 'Prepare for your interview',
      reason: `Interview for ${iv.jobTitle} at ${iv.companyName} is within the next 7 days.`,
      ctaLabel: 'Practise questions',
      href: `/candidate/practice?jobId=${encodeURIComponent(iv.jobId)}`,
    };
  }

  const closingSoon = [...input.savedJobs]
    .filter((job) => {
      if (job.alreadyApplied || !job.closingAt) return false;
      const t = new Date(job.closingAt).getTime();
      return Number.isFinite(t) && t >= nowMs && t <= horizonMs;
    })
    .sort((a, b) => new Date(a.closingAt!).getTime() - new Date(b.closingAt!).getTime());

  if (closingSoon.length > 0) {
    const job = closingSoon[0]!;
    return {
      kind: 'SAVED_CLOSING_SOON',
      title: 'Saved job closing soon',
      reason: `${job.title} at ${job.companyName} closes within 7 days.`,
      ctaLabel: 'View opening',
      href: `/jobs/${job.slug}`,
    };
  }

  return {
    kind: 'BROWSE_JOBS',
    title: 'Browse jobs',
    reason: 'Your profile and resume are ready. Explore open roles matching your skills.',
    ctaLabel: 'Browse jobs',
    href: '/jobs',
  };
}
