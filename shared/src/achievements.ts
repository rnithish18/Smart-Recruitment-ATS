export type AchievementBadgeId =
  | 'PROFILE_COMPLETE'
  | 'RESUME_ADDED'
  | 'PHOTO_ADDED'
  | 'LINK_ADDED'
  | 'FIVE_SKILLS'
  | 'FIRST_APPLICATION'
  | 'INTERVIEW_SCHEDULED'
  | 'OFFER_ACCEPTED'
  | 'ONBOARDING_COMPLETE'
  | 'FIRST_PRACTICE';

export interface AchievementBadge {
  id: AchievementBadgeId;
  title: string;
  description: string;
  earned: boolean;
  current: number;
  target: number;
  progressPercent: number;
}

export interface CandidateAchievementsInput {
  profileCompletedCount: number;
  profileTotalCount: number;
  resumeCount: number;
  hasPhoto: boolean;
  linksCount: number;
  skillsCount: number;
  applicationsCount: number;
  interviewsCount: number;
  acceptedOffersCount: number;
  onboardingCompletedTasks: number;
  onboardingTotalTasks: number;
  practiceSessionsCount: number;
}

export interface CandidateAchievementsResult {
  earnedCount: number;
  totalCount: number;
  levelNumber: number;
  levelTitle: string;
  badges: AchievementBadge[];
}

function makeBadge(
  id: AchievementBadgeId,
  title: string,
  description: string,
  current: number,
  target: number,
  earned: boolean,
): AchievementBadge {
  const clampedTarget = Math.max(1, target);
  const clampedCurrent = Math.min(clampedTarget, Math.max(0, current));
  return {
    id,
    title,
    description,
    earned,
    current: clampedCurrent,
    target: clampedTarget,
    progressPercent: earned ? 100 : Math.round((clampedCurrent / clampedTarget) * 100),
  };
}

/**
 * Computes candidate achievement badges purely from real user events (no streaks, rankings, or cross-candidate comparisons).
 */
export function computeCandidateAchievements(
  input: CandidateAchievementsInput,
): CandidateAchievementsResult {
  const badges: AchievementBadge[] = [
    makeBadge(
      'PROFILE_COMPLETE',
      'Profile complete',
      'Complete all 8 readiness items on your candidate profile.',
      input.profileCompletedCount,
      input.profileTotalCount || 8,
      input.profileTotalCount > 0 && input.profileCompletedCount >= input.profileTotalCount,
    ),
    makeBadge(
      'RESUME_ADDED',
      'Resume added',
      'Upload at least one valid PDF or DOCX resume.',
      input.resumeCount > 0 ? 1 : 0,
      1,
      input.resumeCount > 0,
    ),
    makeBadge(
      'PHOTO_ADDED',
      'Photo added',
      'Upload your optional profile photo.',
      input.hasPhoto ? 1 : 0,
      1,
      input.hasPhoto,
    ),
    makeBadge(
      'LINK_ADDED',
      'Link added',
      'Add at least one verified HTTPS portfolio or coding profile link.',
      input.linksCount > 0 ? 1 : 0,
      1,
      input.linksCount > 0,
    ),
    makeBadge(
      'FIVE_SKILLS',
      '5 skills listed',
      'List at least 5 distinct skills for Smart match scoring.',
      input.skillsCount,
      5,
      input.skillsCount >= 5,
    ),
    makeBadge(
      'FIRST_APPLICATION',
      'First application',
      'Submit your first job application through the ATS.',
      input.applicationsCount > 0 ? 1 : 0,
      1,
      input.applicationsCount > 0,
    ),
    makeBadge(
      'INTERVIEW_SCHEDULED',
      'Interview scheduled',
      'Have at least one scheduled or completed interview.',
      input.interviewsCount > 0 ? 1 : 0,
      1,
      input.interviewsCount > 0,
    ),
    makeBadge(
      'OFFER_ACCEPTED',
      'Offer accepted',
      'Accept an official offer issued by a hiring team.',
      input.acceptedOffersCount > 0 ? 1 : 0,
      1,
      input.acceptedOffersCount > 0,
    ),
    makeBadge(
      'ONBOARDING_COMPLETE',
      'Onboarding complete',
      'Complete all assigned candidate onboarding tasks.',
      input.onboardingCompletedTasks,
      input.onboardingTotalTasks > 0 ? input.onboardingTotalTasks : 1,
      input.onboardingTotalTasks > 0 && input.onboardingCompletedTasks >= input.onboardingTotalTasks,
    ),
    makeBadge(
      'FIRST_PRACTICE',
      'First practice session',
      'Log your first interview self-practice session.',
      input.practiceSessionsCount > 0 ? 1 : 0,
      1,
      input.practiceSessionsCount > 0,
    ),
  ];

  const earnedCount = badges.filter((b) => b.earned).length;
  let levelNumber = 1;
  let levelTitle = 'Starter';
  if (earnedCount >= 9) {
    levelNumber = 4;
    levelTitle = 'Career Ready';
  } else if (earnedCount >= 6) {
    levelNumber = 3;
    levelTitle = 'Contender';
  } else if (earnedCount >= 3) {
    levelNumber = 2;
    levelTitle = 'Explorer';
  }

  return {
    earnedCount,
    totalCount: badges.length,
    levelNumber,
    levelTitle,
    badges,
  };
}
