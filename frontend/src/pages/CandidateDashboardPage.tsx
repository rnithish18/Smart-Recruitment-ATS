import { useQuery } from '@tanstack/react-query';
import {
  Briefcase,
  Calendar,
  Compass,
  FileText,
  Gift,
  MessageSquare,
  UserCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type { ApplicationStatus, SmartMatchResult } from '@ats/shared';
import { CandidateShell } from '../components/layout/AppShell';
import {
  Badge,
  CompanyTile,
  EmptyState,
  ErrorState,
  ProgressBar,
  Skeleton,
  StageBadge,
  StatTile,
  Table,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';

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
    companyName: string;
  };
  match: SmartMatchResult;
  alreadyApplied: boolean;
}

interface CandidateOverview {
  profileComplete: boolean;
  profileCompletionPercent?: number;
  missingProfileFields: string[];
  openJobsCount?: number;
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
  recommendedJobs?: RecommendedJobEntry[];
}

export function CandidateDashboardPage() {
  const { user } = useAuth();
  const firstName = user?.fullName.split(/\s+/)[0] ?? 'there';

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['candidate', 'overview'],
    queryFn: () => apiRequest<CandidateOverview>('/api/me/overview'),
  });

  const completionPct =
    data?.profileCompletionPercent ??
    (data ? Math.round(((6 - data.missingProfileFields.length) / 6) * 100) : 0);

  return (
    <CandidateShell
      title="Dashboard"
      fullWidth
      primaryAction={
        <Link
          to="/jobs"
          className="inline-flex min-h-[38px] items-center rounded-[10px] px-4 text-[13px] font-medium text-white"
          style={{ background: 'var(--gradient-brand)' }}
        >
          Browse open roles
        </Link>
      }
    >
      <div className="space-y-6">
        <section
          className="rounded-[16px] border border-[var(--color-border)] px-6 py-5"
          style={{ background: 'var(--gradient-header-wash)' }}
        >
          <h2 className="text-[20px] font-semibold text-[var(--color-text)]">
            Welcome back, {firstName}
          </h2>
          <p className="mt-1 text-[14px] text-[var(--color-text-muted)]">
            Track your applications, review rule-based job matches, and prepare for interviews.
          </p>
        </section>

        {isLoading && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Skeleton className="h-28" />
              <Skeleton className="h-28" />
              <Skeleton className="h-28" />
              <Skeleton className="h-28" />
            </div>
            <Skeleton className="h-48 w-full" />
          </div>
        )}

        {isError && (
          <ErrorState
            message="Could not load your candidate overview."
            onRetry={() => refetch()}
          />
        )}

        {data && (
          <>
            {/* Profile completion card */}
            <section className="saas-card p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                    Profile completeness
                  </h2>
                  <p className="text-[13px] text-[var(--color-text-muted)]">
                    {data.profileComplete
                      ? 'All five profile fields and your resume are ready.'
                      : `Missing: ${data.missingProfileFields.join(', ')}.`}
                  </p>
                </div>
                <Link
                  to="/candidate/profile"
                  className="inline-flex min-h-[38px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                >
                  Update profile
                </Link>
              </div>
              <ProgressBar value={completionPct} label={`${completionPct}% complete`} />
            </section>

            {/* Four tinted stat tiles */}
            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatTile
                label="Open jobs"
                value={data.openJobsCount ?? 0}
                sublabel="Published roles"
                tone="blue"
                icon={<Briefcase className="h-5 w-5" />}
              />
              <StatTile
                label="My applications"
                value={data.applicationsCount}
                sublabel="Submitted total"
                tone="violet"
                icon={<FileText className="h-5 w-5" />}
              />
              <StatTile
                label="Upcoming interviews"
                value={data.upcomingInterviews.length}
                sublabel="Scheduled sessions"
                tone="amber"
                icon={<Calendar className="h-5 w-5" />}
              />
              <StatTile
                label="Pending offers"
                value={data.pendingOffers.length}
                sublabel="Awaiting reply"
                tone="green"
                icon={<Gift className="h-5 w-5" />}
              />
            </section>

            {data.pendingOffers.length > 0 && (
              <section className="saas-card p-5 space-y-3">
                <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                  Offers awaiting your reply
                </h2>
                <div className="divide-y divide-[var(--color-border)]">
                  {data.pendingOffers.map((o) => (
                    <div
                      key={o.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
                    >
                      <div className="flex items-center gap-3">
                        <CompanyTile name={o.companyName} size="sm" />
                        <div>
                          <p className="text-[14px] font-semibold text-[var(--color-text)]">
                            {o.jobTitle}
                          </p>
                          <p className="text-[13px] text-[var(--color-text-muted)]">
                            {o.companyName} ·{' '}
                            {new Intl.NumberFormat('en-IN', {
                              style: 'currency',
                              currency: o.currency,
                              maximumFractionDigits: 0,
                            }).format(o.salary)}
                          </p>
                        </div>
                      </div>
                      <Link
                        to={`/candidate/offers/${o.id}`}
                        className="inline-flex min-h-[38px] items-center rounded-[10px] px-4 text-[13px] font-medium text-white"
                        style={{ background: 'var(--gradient-brand)' }}
                      >
                        Review offer
                      </Link>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Recommended jobs + Quick actions */}
            <div className="grid gap-6 lg:grid-cols-3">
              <section className="saas-card p-5 lg:col-span-2 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                      Recommended jobs (rule-based smart match)
                    </h2>
                    <p className="text-[12px] text-[var(--color-text-muted)]">
                      Top roles ranked by your listed skills and years of experience
                    </p>
                  </div>
                  <Link
                    to="/jobs"
                    className="text-[13px] font-medium text-[var(--color-primary)] hover:underline"
                  >
                    See all
                  </Link>
                </div>

                {!data.recommendedJobs || data.recommendedJobs.length === 0 ? (
                  <EmptyState
                    illustration="search"
                    message="No published openings are available right now."
                  />
                ) : (
                  <div className="space-y-3">
                    {data.recommendedJobs.map(({ job, match, alreadyApplied }) => (
                      <div
                        key={job.id}
                        className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-4 flex flex-wrap items-start justify-between gap-3"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <CompanyTile name={job.companyName} size="md" />
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link
                                to={`/jobs/${job.slug}`}
                                className="text-[15px] font-semibold text-[var(--color-text)] hover:text-[var(--color-primary)]"
                              >
                                {job.title}
                              </Link>
                              <Badge tone={match.score >= 70 ? 'success' : 'violet'}>
                                {match.score}% match · {match.summaryText}
                              </Badge>
                              {alreadyApplied && <Badge tone="info">Applied</Badge>}
                            </div>
                            <p className="text-[12px] text-[var(--color-text-muted)]">
                              {job.companyName} · {job.department} · {job.location} ·{' '}
                              {job.workMode.toLowerCase()}
                            </p>
                          </div>
                        </div>
                        <Link
                          to={`/jobs/${job.slug}`}
                          className="inline-flex min-h-[36px] shrink-0 items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                        >
                          View details
                        </Link>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section
                className="flex flex-col justify-between rounded-[16px] p-6 text-white"
                style={{
                  background: 'var(--gradient-brand)',
                  boxShadow: 'var(--shadow-card)',
                }}
              >
                <div className="space-y-1.5">
                  <h2 className="text-[18px] font-semibold text-white">Quick actions</h2>
                  <p className="text-[13px] text-white/90">
                    Find matching openings, keep your profile current, or practise questions.
                  </p>
                </div>
                <div className="mt-5 space-y-2.5">
                  <Link
                    to="/jobs"
                    className="flex min-h-[42px] items-center justify-between rounded-[10px] bg-white px-4 text-[13px] font-semibold text-[var(--color-text)] hover:bg-white/95"
                  >
                    <span>Browse jobs</span>
                    <Compass className="h-4 w-4 text-[var(--color-primary)]" />
                  </Link>
                  <Link
                    to="/candidate/profile"
                    className="flex min-h-[42px] items-center justify-between rounded-[10px] border border-white/30 bg-[#0F1B3D]/35 px-4 text-[13px] font-medium text-white hover:bg-[#0F1B3D]/50"
                  >
                    <span>Update profile</span>
                    <UserCheck className="h-4 w-4" />
                  </Link>
                  <Link
                    to="/candidate/practice"
                    className="flex min-h-[42px] items-center justify-between rounded-[10px] border border-white/30 bg-[#0F1B3D]/35 px-4 text-[13px] font-medium text-white hover:bg-[#0F1B3D]/50"
                  >
                    <span>Practise interview</span>
                    <MessageSquare className="h-4 w-4" />
                  </Link>
                </div>
              </section>
            </div>

            {/* Upcoming interviews + Onboarding progress */}
            <div className="grid gap-6 lg:grid-cols-2">
              <section className="saas-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                    Upcoming interviews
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
                  />
                ) : (
                  <div className="divide-y divide-[var(--color-border)]">
                    {data.upcomingInterviews.map((iv) => (
                      <div
                        key={iv.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-1 last:pb-1"
                      >
                        <div>
                          <p className="text-[14px] font-medium text-[var(--color-text)]">
                            {iv.title} · {iv.jobTitle}
                          </p>
                          <p className="text-[12px] text-[var(--color-text-muted)]">
                            {iv.companyName} · {iv.type}
                          </p>
                        </div>
                        <p className="text-[13px] text-[var(--color-text)] tabular-nums">
                          {new Date(iv.startsAt).toLocaleString('en-IN')} ({iv.timeZone})
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="saas-card p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                    Onboarding progress
                  </h2>
                  <Link
                    to="/candidate/onboarding"
                    className="text-[13px] font-medium text-[var(--color-primary)] hover:underline"
                  >
                    Open checklist
                  </Link>
                </div>
                {data.onboardingTotalTasks && data.onboardingTotalTasks > 0 ? (
                  <div className="space-y-3">
                    <ProgressBar
                      value={data.onboardingPercent ?? 0}
                      label={`${data.onboardingPercent ?? 0}% complete`}
                    />
                    <p className="text-[13px] text-[var(--color-text-muted)] tabular-nums">
                      {data.onboardingCompletedTasks} of {data.onboardingTotalTasks} tasks completed
                      ({data.pendingOnboardingTasks} remaining).
                    </p>
                  </div>
                ) : (
                  <EmptyState
                    illustration="clipboard"
                    message="Onboarding checklist unlocks after you accept an offer."
                  />
                )}
              </section>
            </div>

            {/* Recent applications */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                  Recent applications
                </h2>
                <Link
                  to="/candidate/applications"
                  className="text-[13px] font-medium text-[var(--color-primary)] hover:underline"
                >
                  View all ({data.applicationsCount})
                </Link>
              </div>
              {data.applications.length === 0 ? (
                <EmptyState
                  illustration="search"
                  message="You have not applied to any roles yet."
                  action={
                    <Link
                      to="/jobs"
                      className="inline-flex min-h-[38px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                    >
                      Find open jobs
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
                      header: 'Role',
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
                      header: 'Company',
                      render: (r) => (
                        <div className="flex items-center gap-2.5">
                          <CompanyTile name={r.companyName} size="sm" />
                          <span>{r.companyName}</span>
                        </div>
                      ),
                    },
                    {
                      key: 'status',
                      header: 'Stage',
                      render: (r) => <StageBadge status={r.status} />,
                    },
                    {
                      key: 'submittedAt',
                      header: 'Submitted',
                      align: 'right',
                      render: (r) => new Date(r.submittedAt).toLocaleDateString('en-IN'),
                    },
                  ]}
                />
              )}
            </section>
          </>
        )}
      </div>
    </CandidateShell>
  );
}
