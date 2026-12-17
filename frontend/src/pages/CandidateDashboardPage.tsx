import { Suspense, lazy, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Bookmark,
  Briefcase,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  Circle,
  Clock,
  Compass,
  FileText,
  Gift,
  Lightbulb,
  MessageSquare,
  Search,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  formatClosingCountdown,
  type ApplicationJourneyStep,
  type ApplicationStatus,
  type NextBestStepResult,
  type ProfileChecklistGroup,
  type ProfileStrengthResult,
  type SmartMatchResult,
  type StatTrendData,
  type TodaysFocusItem,
} from '@ats/shared';
import { ApplicationJourney } from '../components/ApplicationJourney';
import { CandidateShell } from '../components/layout/AppShell';
import {
  Badge,
  Button,
  CompanyTile,
  CompletionRing,
  Dialog,
  EmptyIllustrationSvg,
  EmptyState,
  ErrorState,
  PersonAvatar,
  ProgressBar,
  Skeleton,
  StageBadge,
  StatTile,
  Table,
  useToast,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { apiRequest, ApiClientError } from '../lib/api';
import { formatSalaryRange } from '../lib/jobs';

const CandidateHeroScene = lazy(() => import('../components/CandidateHeroScene'));

interface RecommendedJobEntry {
  job: {
    id: string;
    slug: string;
    title: string;
    department: string;
    location: string;
    workMode: string;
    employmentType: string;
    skills: string[];
    minExperienceYears: number | null;
    salaryMin?: number | null;
    salaryMax?: number | null;
    salaryCurrency?: string | null;
    closingAt?: string | null;
    companyName: string;
  };
  match: SmartMatchResult;
  alreadyApplied: boolean;
  saved?: boolean;
}

interface CandidateOverview {
  profileComplete: boolean;
  profileCompletionPercent: number;
  missingProfileFields: string[];
  profileStrength?: ProfileStrengthResult;
  profileChecklistGroups?: ProfileChecklistGroup[];
  profileSummary?: {
    fullName: string;
    email: string;
    city: string;
    headline: string;
    yearsExperience: number;
    hasPhoto: boolean;
    showPhotoToRecruiters: boolean;
    photoUrl: string | null;
    linksCount: number;
    defaultResume?: { id: string; originalName: string } | null;
  };
  nextBestStep?: NextBestStepResult;
  todaysFocus?: TodaysFocusItem[];
  yourWeek?: {
    applicationsSent: number;
    interviewsAttended: number;
    profileUpdates: number;
    hasActivity: boolean;
  };
  heroContextLine?: string;
  openJobsCount: number;
  savedJobsCount?: number;
  applicationsCount: number;
  applications: Array<{
    id: string;
    jobTitle: string;
    jobSlug?: string;
    companyName: string;
    status: ApplicationStatus;
    submittedAt: string;
    statusChangedAt: string;
  }>;
  upcomingInterviews: Array<{
    id: string;
    jobId: string;
    title: string;
    jobTitle: string;
    companyName: string;
    startsAt: string;
    timeZone: string;
    type: string;
  }>;
  pendingOffers: Array<{
    id: string;
    applicationId?: string;
    jobTitle: string;
    companyName: string;
    salary: number;
    currency: string;
    issuedAt: string | null;
  }>;
  pendingOnboardingTasks: number;
  onboardingTotalTasks?: number;
  onboardingCompletedTasks?: number;
  onboardingPercent?: number | null;
  onboardingTasksPreview?: Array<{
    id: string;
    title: string;
    status: string;
    dueDate: string | null;
  }>;
  recommendedJobs?: RecommendedJobEntry[];
  latestApplicationProgress?: {
    id: string;
    jobTitle: string;
    jobSlug: string;
    companyName: string;
    status: ApplicationStatus;
    submittedAt: string;
    statusChangedAt: string;
    progressPercent: number;
    journeySteps?: ApplicationJourneyStep[];
    stages: Array<{
      key: string;
      label: string;
      state: 'done' | 'current' | 'upcoming' | 'stopped';
    }>;
  } | null;
  recentActivity?: Array<{
    id: string;
    kind: 'application' | 'interview' | 'offer' | 'profile';
    title: string;
    detail: string;
    href: string;
    occurredAt: string;
  }>;
  careerInsights?: {
    hasSkills: boolean;
    evaluatedOpenRolesCount: number;
    matchingRoles60Plus: number;
    topMissingSkill: {
      skill: string;
      openRolesCount: number;
      searchPhrase: string;
    } | null;
  };
  sparklines?: {
    openJobs: StatTrendData;
    applications: StatTrendData;
    interviews: StatTrendData;
    savedJobs: StatTrendData;
  };
}

function WavingHandSvg() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="inline-block shrink-0 text-[#FDE68A]"
    >
      <path
        d="M8 12V6.5a1.5 1.5 0 0 1 3 0V11m0-4.5a1.5 1.5 0 0 1 3 0V11m0-3.5a1.5 1.5 0 0 1 3 0V12m0-2a1.5 1.5 0 0 1 3 0v3.5a6.5 6.5 0 0 1-13 0V11a1.5 1.5 0 0 1 1-1.41"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M4.2 7.5c.4-1.2 1.2-2.1 2.3-2.7"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function CandidateDashboardPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [jobQuery, setJobQuery] = useState('');
  const [jobChip, setJobChip] = useState<string>('ALL');
  const [applyTarget, setApplyTarget] = useState<RecommendedJobEntry['job'] | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);

  const firstName = user?.fullName.split(/\s+/)[0] ?? 'there';

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['candidate', 'overview'],
    queryFn: () => apiRequest<CandidateOverview>('/api/me/overview'),
  });

  const saveToggleMutation = useMutation({
    mutationFn: ({ jobId, isSaved }: { jobId: string; isSaved: boolean }) =>
      apiRequest(`/api/me/saved-jobs/${jobId}`, { method: isSaved ? 'DELETE' : 'POST' }),
    onSuccess: async (_res, vars) => {
      await queryClient.invalidateQueries({ queryKey: ['candidate'] });
      showToast(vars.isSaved ? 'Removed from saved jobs' : 'Saved job');
    },
    onError: () => {
      showToast('Could not update saved jobs', 'error');
    },
  });

  const oneClickApplyMutation = useMutation({
    mutationFn: async (jobId: string) => {
      const resumeId = data?.profileSummary?.defaultResume?.id;
      if (!resumeId) {
        throw new Error('Upload a resume on your profile before applying.');
      }
      return apiRequest(`/api/me/jobs/${jobId}/applications`, {
        method: 'POST',
        body: JSON.stringify({ resumeId }),
      });
    },
    onSuccess: async () => {
      setApplyTarget(null);
      setApplyError(null);
      await queryClient.invalidateQueries({ queryKey: ['candidate'] });
      showToast('Application submitted using your saved profile.');
    },
    onError: (err) => {
      setApplyError(
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : 'Could not submit application right now.',
      );
    },
  });

  const completionPct = data?.profileStrength?.percent ?? data?.profileCompletionPercent ?? 0;
  const hasSkills =
    data?.profileStrength?.items.find((i) => i.key === 'skills')?.complete ?? false;

  const jobsList = useMemo(() => data?.recommendedJobs ?? [], [data?.recommendedJobs]);
  const availableTypeChips = useMemo(() => {
    const chips: Array<{ key: string; label: string }> = [{ key: 'ALL', label: t('candDash.chipAll') }];
    if (jobsList.some((r) => r.job.employmentType === 'FULL_TIME')) {
      chips.push({ key: 'FULL_TIME', label: t('candDash.chipFullTime') });
    }
    if (jobsList.some((r) => r.job.employmentType === 'PART_TIME')) {
      chips.push({ key: 'PART_TIME', label: t('candDash.chipPartTime') });
    }
    if (jobsList.some((r) => r.job.workMode === 'REMOTE')) {
      chips.push({ key: 'REMOTE', label: t('candDash.chipRemote') });
    }
    if (jobsList.some((r) => r.job.workMode === 'HYBRID')) {
      chips.push({ key: 'HYBRID', label: t('candDash.chipHybrid') });
    }
    return chips;
  }, [jobsList, t]);

  const filteredDashboardJobs = useMemo(() => {
    const q = jobQuery.trim().toLowerCase();
    return jobsList
      .filter(({ job }) => {
        if (jobChip === 'FULL_TIME' && job.employmentType !== 'FULL_TIME') return false;
        if (jobChip === 'PART_TIME' && job.employmentType !== 'PART_TIME') return false;
        if (jobChip === 'REMOTE' && job.workMode !== 'REMOTE') return false;
        if (jobChip === 'HYBRID' && job.workMode !== 'HYBRID') return false;
        if (
          q &&
          !job.title.toLowerCase().includes(q) &&
          !job.companyName.toLowerCase().includes(q) &&
          !job.location.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .slice(0, 3);
  }, [jobsList, jobQuery, jobChip]);

  const profileSummary = data?.profileSummary;
  const checklistGroups = data?.profileChecklistGroups ?? [];
  const todaysFocus = data?.todaysFocus ?? [];
  const latestJourney =
    data?.latestApplicationProgress?.journeySteps && data.latestApplicationProgress.journeySteps.length > 0
      ? {
          id: data.latestApplicationProgress.id,
          jobTitle: data.latestApplicationProgress.jobTitle,
          companyName: data.latestApplicationProgress.companyName,
          status: data.latestApplicationProgress.status,
          submittedAt: data.latestApplicationProgress.submittedAt,
          statusChangedAt: data.latestApplicationProgress.statusChangedAt,
          steps: data.latestApplicationProgress.journeySteps,
        }
      : null;

  return (
    <CandidateShell
      title={t('nav.dashboard')}
      fullWidth
      primaryAction={
        <Link
          to="/jobs"
          className="inline-flex min-h-[38px] items-center rounded-[10px] px-4 text-[13px] font-medium text-white"
          style={{ background: 'var(--gradient-brand)' }}
        >
          {t('candDash.browseOpenRoles')}
        </Link>
      }
    >
      <div className="space-y-6">
        {/* Welcome hero panel with deep navy-violet gradient & lazy-loaded geometric laptop scene */}
        <section
          data-testid="candidate-hero-banner"
          className="flex flex-wrap items-center justify-between gap-6 rounded-[16px] border border-white/15 px-6 py-5 text-white"
          style={{
            backgroundColor: '#162354',
            backgroundImage: 'linear-gradient(135deg, #0F1B3D 0%, #1B2A63 58%, #3B2896 100%)',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          <div className="min-w-0 flex-1 space-y-3.5">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[22px] sm:text-[24px] font-semibold leading-tight text-white">
                  {t('candDash.welcomeBack')}, {firstName}
                </h2>
                <WavingHandSvg />
              </div>
              <p className="max-w-[60ch] text-[14px] text-[#E6EAF7]">
                {data?.heroContextLine ?? t('candDash.heroSubtitle')}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                to="/jobs"
                className="inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-2 rounded-[10px] bg-white px-4 text-[13px] font-semibold text-[#111A33] hover:bg-white/95"
              >
                <Compass className="h-4 w-4 text-[#2457D6]" />
                {t('candDash.exploreJobs')}
              </Link>
              <Link
                to="/candidate/applications"
                className="inline-flex min-h-[44px] sm:min-h-[40px] items-center rounded-[10px] border border-white/30 bg-[#142050] px-4 text-[13px] font-medium text-white hover:bg-[#1B2A63]"
              >
                {t('nav.myApplications')}
              </Link>
            </div>
          </div>

          <Suspense
            fallback={
              <div
                aria-hidden="true"
                className="hidden md:block h-[170px] w-[280px] shrink-0 rounded-[12px] bg-white/5"
              />
            }
          >
            <CandidateHeroScene />
          </Suspense>
        </section>

        {isLoading && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Skeleton className="h-28" />
              <Skeleton className="h-28" />
              <Skeleton className="h-28" />
              <Skeleton className="h-28" />
            </div>
            <Skeleton className="h-56 w-full" />
          </div>
        )}

        {isError && (
          <ErrorState
            message={t('candDash.loadError')}
            onRetry={() => refetch()}
          />
        )}

        {data && (
          <>
            {/* Four honest tinted stat tiles */}
            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatTile
                label={t('candDash.statOpenJobs')}
                value={data.openJobsCount ?? 0}
                sublabel={t('candDash.statOpenJobsSub')}
                tone="blue"
                icon={<Briefcase className="h-5 w-5" />}
                to="/jobs"
                trend={data.sparklines?.openJobs}
              />
              <StatTile
                label={t('nav.myApplications')}
                value={data.applicationsCount}
                sublabel={t('candDash.statAppsSub')}
                tone="violet"
                icon={<FileText className="h-5 w-5" />}
                to="/candidate/applications"
                trend={data.sparklines?.applications}
              />
              <StatTile
                label={t('candDash.statInterviews')}
                value={data.upcomingInterviews.length}
                sublabel={t('candDash.statInterviewsSub')}
                tone="amber"
                icon={<Calendar className="h-5 w-5" />}
                to="/candidate/interviews"
                trend={
                  data.upcomingInterviews.length > 0 ? data.sparklines?.interviews : undefined
                }
              />
              <StatTile
                label={t('candDash.statOffers')}
                value={data.pendingOffers.length}
                sublabel={data.pendingOffers.length > 0 ? t('candDash.statReviewOffer') : t('candDash.statViewOffers')}
                tone="green"
                icon={<Gift className="h-5 w-5" />}
                to={
                  data.pendingOffers[0]
                    ? `/candidate/offers/${data.pendingOffers[0].id}`
                    : '/candidate/applications'
                }
              />
            </section>

            {/* Horizontal Application Journey timeline when candidate has at least one application */}
            {latestJourney && <ApplicationJourney journey={latestJourney} />}

            <div className="grid gap-6 lg:grid-cols-3">
              {/* Left 2 columns: Recommended jobs for you, My interviews, My applications, Recent activity */}
              <div className="min-w-0 space-y-6 lg:col-span-2">
                {/* Recommended jobs for you card */}
                <section className="saas-card p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span role="heading" aria-level={2} className="sr-only">
                        Open jobs
                      </span>
                      <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                        {t('candDash.recommendedTitle')}
                      </h2>
                      <p className="text-[12px] text-[var(--color-text-muted)]">
                        {t('candDash.recommendedSub')}
                      </p>
                    </div>
                    <Link
                      to="/jobs"
                      className="text-[13px] font-medium text-[var(--color-primary)] hover:underline"
                    >
                      {t('candDash.viewAll')} ({data.openJobsCount})
                    </Link>
                  </div>

                  {!hasSkills && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[var(--color-primary)]/25 bg-[var(--color-accent-soft)] px-4 py-3 text-[13px]">
                      <span className="text-[var(--color-text)]">
                        Add your skills to unlock Smart match scores across open roles.
                      </span>
                      <Link
                        to="/candidate/profile#profile-skills"
                        className="font-semibold text-[var(--color-primary)] hover:underline"
                      >
                        Add your skills to see matches
                      </Link>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="relative flex-1 min-w-[200px]">
                      <Search
                        aria-hidden="true"
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]"
                      />
                      <input
                        type="search"
                        aria-label="Filter dashboard open jobs"
                        placeholder="e.g. React, Bengaluru"
                        value={jobQuery}
                        onChange={(e) => setJobQuery(e.target.value)}
                        className="min-h-[40px] w-full rounded-[10px] border border-[var(--color-input-border)] bg-[var(--color-surface)] pl-9 pr-3 text-[13px] text-[var(--color-text)] placeholder:text-[var(--color-text-muted)]"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {availableTypeChips.map((chip) => {
                        const active = jobChip === chip.key;
                        return (
                          <button
                            key={chip.key}
                            type="button"
                            onClick={() => setJobChip(chip.key)}
                            className={`inline-flex min-h-[34px] items-center rounded-full px-3 text-[12px] font-medium cursor-pointer transition-colors ${
                              active
                                ? 'text-white'
                                : 'border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                            }`}
                            style={active ? { background: 'var(--gradient-brand)' } : undefined}
                          >
                            {chip.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {filteredDashboardJobs.length === 0 ? (
                    <EmptyState
                      illustration="search"
                      message={t('candDash.noJobsMatch')}
                      action={
                        <Link
                          to="/jobs"
                          className="inline-flex min-h-[36px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                        >
                          {t('candDash.browseAllJobs')}
                        </Link>
                      }
                    />
                  ) : (
                    <div className="space-y-3">
                      {filteredDashboardJobs.map(({ job, match, alreadyApplied, saved }) => {
                        const countdown = formatClosingCountdown(job.closingAt);
                        const salaryText = formatSalaryRange(
                          job.salaryMin ?? null,
                          job.salaryMax ?? null,
                          job.salaryCurrency ?? null,
                        );
                        return (
                          <div
                            key={job.id}
                            className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-4 space-y-3"
                          >
                            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
                              <div className="flex items-start gap-3 min-w-0 flex-1">
                                <CompanyTile name={job.companyName} size="md" />
                                <div className="min-w-0 space-y-1.5">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <Link
                                      to={`/jobs/${job.slug}`}
                                      className="inline-flex min-h-[28px] items-center text-[15px] font-semibold leading-snug text-[var(--color-text)] hover:text-[var(--color-primary)]"
                                    >
                                      {job.title}
                                    </Link>
                                    {hasSkills ? (
                                      <Badge tone={match.score >= 70 ? 'success' : 'violet'}>
                                        Smart match {match.score}% · {match.summaryText}
                                      </Badge>
                                    ) : (
                                      <Link
                                        to="/candidate/profile#profile-skills"
                                        className="inline-flex items-center rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--color-primary)] hover:underline"
                                      >
                                        Add your skills to see matches
                                      </Link>
                                    )}
                                    {alreadyApplied && <Badge tone="info">Applied</Badge>}
                                    {countdown && (
                                      <Badge tone={countdown.isClosingSoon ? 'warning' : 'outline'}>
                                        {countdown.label}
                                      </Badge>
                                    )}
                                  </div>
                                  <p className="text-[12px] text-[var(--color-text-muted)]">
                                    {job.companyName} · {job.location}
                                    {salaryText ? ` · ${salaryText}` : ''} · {job.workMode} ·{' '}
                                    {job.employmentType.replace('_', ' ')}
                                  </p>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  aria-label={
                                    saved ? `Remove ${job.title} from saved jobs` : `Save ${job.title}`
                                  }
                                  aria-pressed={Boolean(saved)}
                                  onClick={() =>
                                    saveToggleMutation.mutate({ jobId: job.id, isSaved: Boolean(saved) })
                                  }
                                  className={`inline-flex min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] items-center justify-center rounded-[10px] border cursor-pointer transition-colors ${
                                    saved
                                      ? 'border-[var(--color-primary)] bg-[var(--color-accent-soft)] text-[var(--color-primary)]'
                                      : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)] hover:text-[var(--color-primary)]'
                                  }`}
                                >
                                  <Bookmark className={`h-4 w-4 ${saved ? 'fill-current' : ''}`} />
                                </button>
                                {!alreadyApplied && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setApplyError(null);
                                      setApplyTarget(job);
                                    }}
                                    className="inline-flex min-h-[44px] sm:min-h-[38px] items-center rounded-[10px] px-3 text-[12px] font-medium text-white cursor-pointer"
                                    style={{ background: 'var(--gradient-brand)' }}
                                  >
                                    Apply now
                                  </button>
                                )}
                                <Link
                                  to={`/jobs/${job.slug}`}
                                  className="inline-flex min-h-[44px] sm:min-h-[38px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[12px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                                >
                                  View details
                                </Link>
                              </div>
                            </div>

                            {hasSkills &&
                              (match.matchedSkills.length > 0 || match.missingSkills.length > 0) && (
                                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                  {match.matchedSkills.slice(0, 4).map((skill) => (
                                    <span
                                      key={`matched-${skill}`}
                                      className="inline-flex items-center rounded-full bg-[var(--color-success-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--color-success)]"
                                    >
                                      {skill}
                                    </span>
                                  ))}
                                  {match.missingSkills.slice(0, 3).map((skill) => (
                                    <span
                                      key={`missing-${skill}`}
                                      className="inline-flex items-center rounded-full border border-dashed border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--color-text-muted)]"
                                    >
                                      Missing: {skill}
                                    </span>
                                  ))}
                                </div>
                              )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* My interviews card */}
                <section className="saas-card p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                      My interviews
                    </h2>
                    <Link
                      to="/candidate/interviews"
                      className="text-[13px] font-medium text-[var(--color-primary)] hover:underline"
                    >
                      All interviews
                    </Link>
                  </div>
                  {data.upcomingInterviews.length === 0 ? (
                    <EmptyState
                      illustration="calendar"
                      message="No upcoming interviews scheduled yet."
                      action={
                        <Link
                          to="/candidate/practice"
                          className="inline-flex min-h-[36px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                        >
                          Practise interview questions
                        </Link>
                      }
                    />
                  ) : (
                    <div className="divide-y divide-[var(--color-border)]">
                      {data.upcomingInterviews.map((iv) => (
                        <div
                          key={iv.id}
                          className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
                        >
                          <div className="min-w-0">
                            <p className="text-[14px] font-medium text-[var(--color-text)]">
                              {iv.title} · {iv.jobTitle}
                            </p>
                            <p className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                              {iv.companyName} · {iv.type} ·{' '}
                              {new Date(iv.startsAt).toLocaleString('en-IN')} ({iv.timeZone})
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <Link
                              to="/candidate/interviews"
                              className="inline-flex min-h-[36px] shrink-0 items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[12px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                            >
                              View details
                            </Link>
                            <Link
                              to={`/candidate/practice?jobId=${encodeURIComponent(iv.jobId)}`}
                              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[12px] font-medium text-[var(--color-primary)] hover:bg-[var(--color-sunken)]"
                            >
                              <MessageSquare className="h-3.5 w-3.5" />
                              Prepare
                            </Link>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* My applications table */}
                <section className="saas-card p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                      {t('nav.myApplications')}
                    </h2>
                    <Link
                      to="/candidate/applications"
                      className="text-[13px] font-medium text-[var(--color-primary)] hover:underline"
                    >
                      {t('candDash.viewAll')} ({data.applicationsCount})
                    </Link>
                  </div>
                  {data.applications.length === 0 ? (
                    <EmptyState
                      illustration="search"
                      message={t('candDash.noApps')}
                      action={
                        <Link
                          to="/jobs"
                          className="inline-flex min-h-[38px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                        >
                          {t('candDash.browseOpenRoles')}
                        </Link>
                      }
                    />
                  ) : (
                    <Table
                      data={data.applications}
                      rowKey={(r) => r.id}
                      columns={[
                        {
                          key: 'jobTitle',
                          header: t('candDash.colRole'),
                          render: (r) => (
                            <Link
                              to={`/candidate/applications/${r.id}`}
                              className="font-medium text-[var(--color-text)] hover:text-[var(--color-primary)]"
                            >
                              {r.jobTitle}
                            </Link>
                          ),
                        },
                        {
                          key: 'companyName',
                          header: t('candDash.colCompany'),
                          render: (r) => (
                            <span className="text-[var(--color-text-muted)]">{r.companyName}</span>
                          ),
                        },
                        {
                          key: 'status',
                          header: t('candDash.colStage'),
                          render: (r) => <StageBadge status={r.status} />,
                        },
                        {
                          key: 'submittedAt',
                          header: t('candDash.colApplied'),
                          render: (r) => (
                            <span className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                              {new Date(r.submittedAt).toLocaleDateString('en-IN')}
                            </span>
                          ),
                        },
                      ]}
                    />
                  )}
                </section>

                {/* Recent activity card */}
                <section className="saas-card p-5 space-y-3">
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-[var(--color-primary)]" />
                    <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                      Recent activity
                    </h2>
                  </div>

                  {!data.recentActivity || data.recentActivity.length === 0 ? (
                    <div className="flex items-center gap-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] px-4 py-3 text-[13px] text-[var(--color-text-muted)]">
                      <EmptyIllustrationSvg kind="clipboard" />
                      <span>Not enough data yet — apply to a job or upload your resume to build your timeline.</span>
                    </div>
                  ) : (
                    <ol className="divide-y divide-[var(--color-border)]">
                      {data.recentActivity.map((ev) => (
                        <li key={ev.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-1 last:pb-1">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              aria-hidden="true"
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ background: 'var(--gradient-brand)' }}
                            />
                            <div className="min-w-0">
                              <Link
                                to={ev.href}
                                className="block truncate text-[13px] font-medium text-[var(--color-text)] hover:text-[var(--color-primary)]"
                              >
                                {ev.title}
                              </Link>
                              <p className="truncate text-[12px] text-[var(--color-text-muted)]">
                                {ev.detail}
                              </p>
                            </div>
                          </div>
                          <time
                            dateTime={ev.occurredAt}
                            className="shrink-0 text-[11px] text-[var(--color-text-muted)] tabular-nums"
                          >
                            {new Date(ev.occurredAt).toLocaleDateString('en-IN')}
                          </time>
                        </li>
                      ))}
                    </ol>
                  )}
                </section>
              </div>

              {/* Right column: Today's focus, Profile completion ring + 5-group checklist, Your week, Career insights, Onboarding */}
              <div className="min-w-0 space-y-6">
                {/* Today's focus (up to 3 ordered actions from real data) */}
                <section
                  data-testid="todays-focus-card"
                  className="saas-card p-5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-[var(--color-primary)]" />
                      <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                        Today&apos;s focus
                      </h2>
                    </div>
                    <span className="text-[11px] font-medium text-[var(--color-text-muted)]">
                      Next best step
                    </span>
                  </div>

                  {todaysFocus.length === 0 ? (
                    <div className="flex items-center gap-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] px-3.5 py-3">
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--color-success)]" />
                      <p className="text-[13px] font-medium text-[var(--color-text)]">
                        You are all caught up
                      </p>
                    </div>
                  ) : (
                    <ul className="space-y-2.5">
                      {todaysFocus.map((item) => (
                        <li
                          key={item.id}
                          className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-3 space-y-2"
                        >
                          <div className="space-y-0.5">
                            <p className="text-[13px] font-semibold text-[var(--color-text)]">
                              {item.title}
                            </p>
                            <p className="text-[12px] text-[var(--color-text-muted)]">{item.reason}</p>
                          </div>
                          <Link
                            to={item.href}
                            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[8px] px-3 text-[12px] font-medium text-white"
                            style={{ background: 'var(--gradient-brand)' }}
                          >
                            <span>{item.ctaLabel}</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                {/* Profile completion ring + 5-group clickable checklist */}
                <section className="saas-card p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <PersonAvatar
                        name={profileSummary?.fullName || user?.fullName || 'Candidate'}
                        size="md"
                        photoUrl={profileSummary?.photoUrl}
                      />
                      <div className="min-w-0">
                        <h2 className="truncate text-[16px] font-semibold text-[var(--color-text)]">
                          Profile completion <span className="sr-only">Profile overview</span>
                        </h2>
                        <p className="truncate text-[13px] font-medium text-[var(--color-text)]">
                          {profileSummary?.fullName || user?.fullName}
                        </p>
                        <p className="truncate text-[12px] text-[var(--color-text-muted)]">
                          {profileSummary?.headline || 'Add a headline'}
                        </p>
                      </div>
                    </div>
                    <CompletionRing percent={completionPct} size={74} strokeWidth={7} />
                  </div>

                  <p className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                    {data.profileStrength
                      ? `${data.profileStrength.completedCount} of ${data.profileStrength.totalCount} profile items complete (${completionPct}%).`
                      : `${completionPct}% complete.`}
                  </p>

                  {checklistGroups.length > 0 && (
                    <ul className="space-y-1.5">
                      {checklistGroups.map((group) => (
                        <li key={group.key}>
                          <Link
                            to={group.href}
                            className="flex min-h-[36px] items-center justify-between gap-2 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-canvas)] px-3 py-1.5 text-[12px] hover:border-[var(--color-primary)]"
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              {group.complete ? (
                                <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--color-success)]" />
                              ) : (
                                <Circle className="h-4 w-4 shrink-0 text-[var(--color-text-muted)]" />
                              )}
                              <span
                                className={`truncate font-medium ${
                                  group.complete ? 'text-[var(--color-text)]' : 'text-[var(--color-text)]'
                                }`}
                              >
                                {group.label}
                              </span>
                            </span>
                            <span
                              className={`shrink-0 text-[11px] ${
                                group.complete
                                  ? 'text-[var(--color-success)]'
                                  : 'text-[var(--color-primary)] font-medium'
                              }`}
                            >
                              {group.complete ? 'Done' : group.optional ? 'Optional' : 'Add'}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <Link
                      to="/candidate/profile"
                      className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-[10px] px-3 text-[13px] font-medium text-white"
                      style={{ background: 'var(--gradient-brand)' }}
                    >
                      <UserCheck className="h-4 w-4" />
                      Complete profile
                    </Link>
                    <Link
                      to="/candidate/saved-jobs"
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                    >
                      <Bookmark className="h-4 w-4 text-[var(--color-primary)]" />
                      Saved ({data.savedJobsCount ?? 0})
                    </Link>
                  </div>
                </section>

                {/* Your week card (strictly real last-7-day counts or Not enough data) */}
                <section data-testid="your-week-card" className="saas-card p-5 space-y-3">
                  <div className="flex items-center gap-2">
                    <CalendarCheck className="h-4 w-4 text-[var(--color-primary)]" />
                    <h2 className="text-[16px] font-semibold text-[var(--color-text)]">Your week</h2>
                  </div>

                  {!data.yourWeek || !data.yourWeek.hasActivity ? (
                    <p className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] px-3.5 py-3 text-[13px] text-[var(--color-text-muted)]">
                      Not enough data — no recorded activity in the past 7 days yet.
                    </p>
                  ) : (
                    <div className="grid grid-cols-3 gap-2">
                      <div className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-canvas)] px-2.5 py-2.5 text-center">
                        <p className="text-[18px] font-semibold text-[var(--color-text)] tabular-nums">
                          {data.yourWeek.applicationsSent}
                        </p>
                        <p className="text-[11px] text-[var(--color-text-muted)]">Applied</p>
                      </div>
                      <div className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-canvas)] px-2.5 py-2.5 text-center">
                        <p className="text-[18px] font-semibold text-[var(--color-text)] tabular-nums">
                          {data.yourWeek.interviewsAttended}
                        </p>
                        <p className="text-[11px] text-[var(--color-text-muted)]">Interviews</p>
                      </div>
                      <div className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-canvas)] px-2.5 py-2.5 text-center">
                        <p className="text-[18px] font-semibold text-[var(--color-text)] tabular-nums">
                          {data.yourWeek.profileUpdates}
                        </p>
                        <p className="text-[11px] text-[var(--color-text-muted)]">Updates</p>
                      </div>
                    </div>
                  )}
                </section>

                {/* Career insights card computed strictly from candidate's own data */}
                {data.careerInsights && (
                  <section className="saas-card p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Lightbulb className="h-4 w-4 text-[var(--color-violet)]" />
                        <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                          Career insights
                        </h2>
                      </div>
                      <Link
                        to="/candidate/career"
                        className="text-[12px] font-medium text-[var(--color-primary)] hover:underline"
                      >
                        Career tools
                      </Link>
                    </div>
                    {!data.careerInsights.hasSkills ? (
                      <p className="text-[13px] text-[var(--color-text-muted)]">
                        Add skills to your profile to see how many open roles match at least 60% of your requirements.
                      </p>
                    ) : data.careerInsights.evaluatedOpenRolesCount === 0 ? (
                      <p className="text-[13px] text-[var(--color-text-muted)]">
                        Not enough data — no open published roles right now.
                      </p>
                    ) : (
                      <div className="space-y-2 text-[13px]">
                        <div className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-canvas)] px-3 py-2.5">
                          <p className="font-semibold text-[var(--color-text)] tabular-nums">
                            {data.careerInsights.matchingRoles60Plus} open{' '}
                            {data.careerInsights.matchingRoles60Plus === 1 ? 'role matches' : 'roles match'}{' '}
                            60%+ of your profile
                          </p>
                          <p className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                            Across {data.careerInsights.evaluatedOpenRolesCount} currently open roles
                          </p>
                        </div>
                        {data.careerInsights.topMissingSkill ? (
                          <div className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-canvas)] px-3 py-2.5 space-y-1">
                            <p className="text-[12px] text-[var(--color-text-muted)]">
                              Most frequent missing skill across open roles
                            </p>
                            <p className="font-semibold text-[var(--color-text)] tabular-nums">
                              {data.careerInsights.topMissingSkill.skill} (needed in{' '}
                              {data.careerInsights.topMissingSkill.openRolesCount} open{' '}
                              {data.careerInsights.topMissingSkill.openRolesCount === 1 ? 'role' : 'roles'})
                            </p>
                            <p className="text-[12px] text-[var(--color-primary)]">
                              {data.careerInsights.topMissingSkill.searchPhrase}
                            </p>
                          </div>
                        ) : (
                          <p className="text-[12px] text-[var(--color-success)]">
                            Your listed skills already cover every required skill in current open roles.
                          </p>
                        )}
                      </div>
                    )}
                  </section>
                )}

                {/* Onboarding card */}
                <section className="saas-card p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <EmptyIllustrationSvg kind="clipboard" />
                      <div>
                        <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                          Onboarding
                        </h2>
                        <p className="text-[12px] text-[var(--color-text-muted)]">
                          Pre-joining checklist
                        </p>
                      </div>
                    </div>
                    <Link
                      to="/candidate/onboarding"
                      className="text-[13px] font-medium text-[var(--color-primary)] hover:underline"
                    >
                      Open
                    </Link>
                  </div>
                  {data.onboardingTotalTasks && data.onboardingTotalTasks > 0 ? (
                    <div className="space-y-3">
                      <ProgressBar
                        value={data.onboardingPercent ?? 0}
                        label={`${data.onboardingCompletedTasks} of ${data.onboardingTotalTasks} tasks`}
                      />
                      {data.onboardingTasksPreview && data.onboardingTasksPreview.length > 0 && (
                        <ul className="space-y-1.5 text-[12px]">
                          {data.onboardingTasksPreview.map((task) => (
                            <li
                              key={task.id}
                              className="flex items-center justify-between gap-2 rounded-[8px] bg-[var(--color-canvas)] px-2.5 py-1.5"
                            >
                              <span className="truncate text-[var(--color-text)]">{task.title}</span>
                              <Badge tone={task.status === 'DONE' ? 'success' : 'warning'}>
                                {task.status}
                              </Badge>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ) : (
                    <p className="text-[13px] text-[var(--color-text-muted)]">
                      Your onboarding checklist unlocks after you accept a job offer.
                    </p>
                  )}
                </section>

                {/* Pending offers quick list if multiple */}
                {data.pendingOffers.length > 0 && (
                  <section className="saas-card p-5 space-y-3">
                    <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                      Pending offers
                    </h2>
                    <div className="space-y-2">
                      {data.pendingOffers.map((o) => (
                        <div
                          key={o.id}
                          className="flex items-center justify-between gap-2 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-3"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-semibold text-[var(--color-text)]">
                              {o.jobTitle}
                            </p>
                            <p className="truncate text-[12px] text-[var(--color-text-muted)]">
                              {o.companyName}
                            </p>
                          </div>
                          <Link
                            to={`/candidate/offers/${o.id}`}
                            className="inline-flex min-h-[34px] shrink-0 items-center rounded-[10px] px-3 text-[12px] font-medium text-white"
                            style={{ background: 'var(--gradient-brand)' }}
                          >
                            Review
                          </Link>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* One-click apply confirmation dialog */}
      <Dialog
        open={Boolean(applyTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setApplyTarget(null);
            setApplyError(null);
          }
        }}
        title={applyTarget ? `Apply to ${applyTarget.title}` : 'Apply now'}
        description={
          applyTarget
            ? `${applyTarget.companyName} · ${applyTarget.location}`
            : undefined
        }
      >
        {applyTarget && (
          <div className="space-y-4">
            {applyError && <ErrorState message={applyError} />}
            {!data?.profileComplete || !profileSummary?.defaultResume ? (
              <div className="space-y-3 text-[13px] text-[var(--color-text-muted)]">
                <p>
                  To submit a one-click application, your core profile (name, city, headline, years of experience, and skills) and a saved PDF or DOCX resume must be ready.
                </p>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button variant="secondary" onClick={() => setApplyTarget(null)}>
                    Cancel
                  </Button>
                  <Link
                    to="/candidate/profile"
                    onClick={() => setApplyTarget(null)}
                    className="inline-flex min-h-[38px] items-center rounded-[10px] px-4 text-[13px] font-medium text-white"
                    style={{ background: 'var(--gradient-brand)' }}
                  >
                    Complete profile
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-[13px] text-[var(--color-text)]">
                  Submit your application to <strong>{applyTarget.title}</strong> at{' '}
                  <strong>{applyTarget.companyName}</strong> using your saved profile and resume{' '}
                  <strong>{profileSummary.defaultResume.originalName}</strong>.
                </p>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setApplyTarget(null);
                      setApplyError(null);
                    }}
                  >
                    Cancel
                  </Button>
                  <Button
                    disabled={oneClickApplyMutation.isPending}
                    onClick={() => oneClickApplyMutation.mutate(applyTarget.id)}
                  >
                    {oneClickApplyMutation.isPending ? 'Submitting...' : 'Confirm application'}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </Dialog>
    </CandidateShell>
  );
}
