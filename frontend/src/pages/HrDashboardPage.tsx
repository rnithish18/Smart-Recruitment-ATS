import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Briefcase,
  Calendar,
  CheckCircle2,
  FileText,
  Plus,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ApplicationStatus, StatTrendData } from '@ats/shared';
import { StaffShell } from '../components/layout/AppShell';
import {
  EmptyState,
  ErrorState,
  PersonAvatar,
  Select,
  Skeleton,
  StageBadge,
  StatTile,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';

interface HrDashboardData {
  openJobsCount: number;
  applicationsCount: number;
  hiredCount: number;
  interviewsThisWeekCount: number;
  newApplications: Array<{
    id: string;
    candidateName: string;
    jobTitle: string;
    submittedAt: string;
  }>;
  staleApplications: Array<{
    id: string;
    candidateName: string;
    jobTitle: string;
    status: ApplicationStatus;
    statusChangedAt: string;
  }>;
  upcomingInterviews: Array<{
    id: string;
    applicationId: string;
    candidateName: string;
    jobTitle: string;
    startsAt: string;
    timeZone: string;
    type: string;
  }>;
  missingFeedback: Array<{
    id: string;
    applicationId: string;
    candidateName: string;
    jobTitle: string;
    startsAt: string;
  }>;
  pendingOffers: Array<{
    id: string;
    applicationId: string;
    candidateName: string;
    jobTitle: string;
    issuedAt: string | null;
  }>;
  sparklines?: {
    openJobs: StatTrendData;
    applications: StatTrendData;
    interviews: StatTrendData;
    hired: StatTrendData;
  };
}

interface VolumeResponse {
  volumeByWeek: Array<{ weekStart: string; count: number }>;
  applicationsTotal: number;
}

export function HrDashboardPage() {
  const { user } = useAuth();
  const [period, setPeriod] = useState('last_90_days');
  const firstName = user?.fullName.split(/\s+/)[0] ?? 'there';

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['hr', 'dashboard'],
    queryFn: () => apiRequest<HrDashboardData>('/api/dashboard/hr'),
  });

  const volumeQuery = useQuery({
    queryKey: ['hr', 'analytics-volume', period],
    queryFn: () => apiRequest<VolumeResponse>(`/api/analytics/volume?period=${period}`),
  });

  return (
    <StaffShell
      title="Dashboard"
      fullWidth
      primaryAction={
        <Link
          to="/hr/jobs/new"
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] px-4 text-[13px] font-medium text-white"
          style={{ background: 'var(--gradient-brand)' }}
        >
          <Plus className="h-4 w-4" />
          Post a job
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
            Review open roles, interview schedules, and pipeline items waiting for your action.
          </p>
        </section>

        {isLoading && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
          </div>
        )}

        {isError && (
          <ErrorState message="Could not load the HR workspace." onRetry={() => refetch()} />
        )}

        {data && (
          <>
            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatTile
                label="Open jobs"
                value={data.openJobsCount}
                sublabel="Published roles"
                tone="blue"
                icon={<Briefcase className="h-5 w-5" />}
                to="/hr/jobs"
                trend={data.sparklines?.openJobs}
              />
              <StatTile
                label="Applications"
                value={data.applicationsCount}
                sublabel="Total submitted"
                tone="violet"
                icon={<FileText className="h-5 w-5" />}
                to="/hr/pipeline"
                trend={data.sparklines?.applications}
              />
              <StatTile
                label="Interviews this week"
                value={data.interviewsThisWeekCount}
                sublabel="Scheduled slots"
                tone="amber"
                icon={<Calendar className="h-5 w-5" />}
                to="/hr/interviews"
                trend={data.sparklines?.interviews}
              />
              <StatTile
                label="Hired"
                value={data.hiredCount}
                sublabel="Accepted & placed"
                tone="green"
                icon={<CheckCircle2 className="h-5 w-5" />}
                to="/hr/offers"
                trend={data.sparklines?.hired}
              />
            </section>

            <div className="grid gap-6 lg:grid-cols-3">
              <section className="saas-card p-5 lg:col-span-2 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                      Hiring analytics
                    </h2>
                    <p className="text-[12px] text-[var(--color-text-muted)]">
                      Applications received per week
                    </p>
                  </div>
                  <div className="w-44">
                    <Select
                      label="Period"
                      value={period}
                      onValueChange={setPeriod}
                      options={[
                        { value: 'this_month', label: 'This month' },
                        { value: 'last_30_days', label: 'Last 30 days' },
                        { value: 'last_90_days', label: 'Last 90 days' },
                      ]}
                    />
                  </div>
                </div>

                {volumeQuery.isLoading ? (
                  <Skeleton className="h-[220px] w-full" />
                ) : volumeQuery.data && volumeQuery.data.volumeByWeek.length > 0 ? (
                  <div className="h-[220px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart
                        data={volumeQuery.data.volumeByWeek}
                        margin={{ top: 8, right: 16, left: -12, bottom: 4 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E1E6F2" />
                        <XAxis dataKey="weekStart" stroke="#54607F" fontSize={12} />
                        <YAxis allowDecimals={false} stroke="#54607F" fontSize={12} />
                        <Tooltip />
                        <Line
                          type="monotone"
                          dataKey="count"
                          name="Applications"
                          stroke="#2457D6"
                          strokeWidth={2.5}
                          dot={{ r: 3.5, fill: '#5B3FD0' }}
                          isAnimationActive={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <EmptyState
                    illustration="clipboard"
                    message="Not enough data for this time period."
                  />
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
                    Jump straight to common hiring tasks for your team.
                  </p>
                </div>
                <div className="mt-5 space-y-2.5">
                  <Link
                    to="/hr/jobs/new"
                    className="flex min-h-[42px] items-center justify-between rounded-[10px] bg-white px-4 text-[13px] font-semibold text-[#111A33] hover:bg-white/95"
                  >
                    <span>Post a job</span>
                    <Briefcase className="h-4 w-4 text-[#2457D6]" />
                  </Link>
                  <Link
                    to="/hr/candidates"
                    className="flex min-h-[42px] items-center justify-between rounded-[10px] border border-white/30 bg-[#0F1B3D]/35 px-4 text-[13px] font-medium text-white hover:bg-[#0F1B3D]/50"
                  >
                    <span>View applications</span>
                    <Users className="h-4 w-4" />
                  </Link>
                  <Link
                    to="/hr/interviews"
                    className="flex min-h-[42px] items-center justify-between rounded-[10px] border border-white/30 bg-[#0F1B3D]/35 px-4 text-[13px] font-medium text-white hover:bg-[#0F1B3D]/50"
                  >
                    <span>Schedule an interview</span>
                    <Calendar className="h-4 w-4" />
                  </Link>
                </div>
              </section>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <section className="saas-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                    New applications ({data.newApplications.length})
                  </h2>
                  <Link
                    to="/hr/pipeline"
                    className="text-[12px] font-medium text-[var(--color-primary)] hover:underline"
                  >
                    Open pipeline
                  </Link>
                </div>
                {data.newApplications.length === 0 ? (
                  <EmptyState
                    illustration="clipboard"
                    message="All new applications have been reviewed."
                  />
                ) : (
                  <div className="divide-y divide-[var(--color-border)]">
                    {data.newApplications.map((a) => (
                      <div
                        key={a.id}
                        className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <PersonAvatar name={a.candidateName} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate text-[14px] font-medium text-[var(--color-text)]">
                              {a.candidateName}
                            </p>
                            <p className="truncate text-[12px] text-[var(--color-text-muted)]">
                              {a.jobTitle}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                            {new Date(a.submittedAt).toLocaleDateString('en-IN')}
                          </span>
                          <Link
                            to={`/hr/applications/${a.id}`}
                            className="text-[13px] font-medium text-[var(--color-primary)] hover:underline"
                          >
                            Review
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="saas-card p-5 space-y-3">
                <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                  Needs attention 7+ days ({data.staleApplications.length})
                </h2>
                {data.staleApplications.length === 0 ? (
                  <EmptyState
                    illustration="clipboard"
                    message="No applications are waiting over 7 days."
                  />
                ) : (
                  <div className="divide-y divide-[var(--color-border)]">
                    {data.staleApplications.map((a) => (
                      <div
                        key={a.id}
                        className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <PersonAvatar name={a.candidateName} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate text-[14px] font-medium text-[var(--color-text)]">
                              {a.candidateName}
                            </p>
                            <p className="truncate text-[12px] text-[var(--color-text-muted)]">
                              {a.jobTitle}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0">
                          <StageBadge status={a.status} />
                          <Link
                            to={`/hr/applications/${a.id}`}
                            className="text-[13px] font-medium text-[var(--color-primary)] hover:underline"
                          >
                            Open
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="saas-card p-5 space-y-3">
                <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                  Missing interview feedback ({data.missingFeedback.length})
                </h2>
                {data.missingFeedback.length === 0 ? (
                  <EmptyState
                    illustration="calendar"
                    message="All completed interviews have feedback."
                  />
                ) : (
                  <div className="divide-y divide-[var(--color-border)]">
                    {data.missingFeedback.map((iv) => (
                      <div
                        key={iv.id}
                        className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <PersonAvatar name={iv.candidateName} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate text-[14px] font-medium text-[var(--color-text)]">
                              {iv.candidateName}
                            </p>
                            <p className="truncate text-[12px] text-[var(--color-text-muted)]">
                              {iv.jobTitle}
                            </p>
                          </div>
                        </div>
                        <Link
                          to={`/hr/applications/${iv.applicationId}`}
                          className="shrink-0 text-[13px] font-medium text-[var(--color-primary)] hover:underline"
                        >
                          Add feedback
                        </Link>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="saas-card p-5 space-y-3">
                <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                  Offers awaiting reply ({data.pendingOffers.length})
                </h2>
                {data.pendingOffers.length === 0 ? (
                  <EmptyState
                    illustration="clipboard"
                    message="No issued offers are awaiting a response."
                  />
                ) : (
                  <div className="divide-y divide-[var(--color-border)]">
                    {data.pendingOffers.map((o) => (
                      <div
                        key={o.id}
                        className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <PersonAvatar name={o.candidateName} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate text-[14px] font-medium text-[var(--color-text)]">
                              {o.candidateName}
                            </p>
                            <p className="truncate text-[12px] text-[var(--color-text-muted)]">
                              {o.jobTitle}
                            </p>
                          </div>
                        </div>
                        <Link
                          to={`/hr/applications/${o.applicationId}`}
                          className="shrink-0 text-[13px] font-medium text-[var(--color-primary)] hover:underline"
                        >
                          View offer
                        </Link>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </>
        )}
      </div>
    </StaffShell>
  );
}
