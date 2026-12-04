import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Briefcase,
  Calendar,
  CheckCircle2,
  FileText,
  Mail,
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
import type { StatTrendData } from '@ats/shared';
import { StaffShell } from '../components/layout/AppShell';
import {
  Badge,
  EmptyState,
  ErrorState,
  PersonAvatar,
  Select,
  Skeleton,
  StatTile,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';

interface AdminOverviewData {
  usersByRole: Record<string, number>;
  openJobsCount: number;
  applicationsCount?: number;
  interviewsThisWeekCount?: number;
  hiredCount?: number;
  failedEmailsCount: number;
  pendingTemplatesCount: number;
  recentActivity: Array<{
    id: string;
    action: string;
    entityType: string;
    actorName: string;
    createdAt: string;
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

export function AdminDashboardPage() {
  const { user } = useAuth();
  const [period, setPeriod] = useState('last_90_days');
  const firstName = user?.fullName.split(/\s+/)[0] ?? 'there';

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin', 'overview'],
    queryFn: () => apiRequest<AdminOverviewData>('/api/admin/overview'),
  });

  const volumeQuery = useQuery({
    queryKey: ['admin', 'analytics-volume', period],
    queryFn: () => apiRequest<VolumeResponse>(`/api/analytics/volume?period=${period}`),
  });

  return (
    <StaffShell
      title="Admin overview"
      fullWidth
      primaryAction={
        <Link
          to="/admin/users"
          className="inline-flex min-h-[38px] items-center rounded-[10px] px-4 text-[13px] font-medium text-white"
          style={{ background: 'var(--gradient-brand)' }}
        >
          Manage users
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
            Company hiring metrics, staff access summary, email delivery health, and audit log.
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
          <ErrorState message="Could not load the admin overview." onRetry={() => refetch()} />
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
                trend={data.sparklines?.openJobs}
              />
              <StatTile
                label="Applications"
                value={data.applicationsCount ?? 0}
                sublabel="Across company roles"
                tone="violet"
                icon={<FileText className="h-5 w-5" />}
                trend={data.sparklines?.applications}
              />
              <StatTile
                label="Interviews this week"
                value={data.interviewsThisWeekCount ?? 0}
                sublabel="Scheduled slots"
                tone="amber"
                icon={<Calendar className="h-5 w-5" />}
                trend={data.sparklines?.interviews}
              />
              <StatTile
                label="Hired"
                value={data.hiredCount ?? 0}
                sublabel="Accepted offers"
                tone="green"
                icon={<CheckCircle2 className="h-5 w-5" />}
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
                      Weekly application volume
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
                    Post jobs, review applications, or schedule interviews.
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
              <section className="saas-card p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                    Users by role & email health
                  </h2>
                  <Link
                    to="/admin/users"
                    className="text-[12px] font-medium text-[var(--color-primary)] hover:underline"
                  >
                    Manage staff
                  </Link>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-4">
                    <p className="text-[12px] font-medium text-[var(--color-text-muted)]">
                      Administrators
                    </p>
                    <p className="mt-1 text-[22px] font-semibold text-[var(--color-text)] tabular-nums">
                      {data.usersByRole.ADMIN ?? 0}
                    </p>
                  </div>
                  <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-4">
                    <p className="text-[12px] font-medium text-[var(--color-text-muted)]">
                      HR recruiters
                    </p>
                    <p className="mt-1 text-[22px] font-semibold text-[var(--color-text)] tabular-nums">
                      {data.usersByRole.HR ?? 0}
                    </p>
                  </div>
                  <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-4">
                    <p className="text-[12px] font-medium text-[var(--color-text-muted)]">
                      Templates pending approval
                    </p>
                    <p className="mt-1 text-[22px] font-semibold text-[var(--color-text)] tabular-nums">
                      {data.pendingTemplatesCount}
                    </p>
                    <Link
                      to="/hr/offer-templates"
                      className="mt-1 inline-block text-[12px] font-medium text-[var(--color-primary)] hover:underline"
                    >
                      Review templates
                    </Link>
                  </div>
                  <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-4">
                    <div className="flex items-center justify-between">
                      <p className="text-[12px] font-medium text-[var(--color-text-muted)]">
                        Failed emails
                      </p>
                      <Mail className="h-4 w-4 text-[var(--color-text-muted)]" />
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <p className="text-[22px] font-semibold text-[var(--color-text)] tabular-nums">
                        {data.failedEmailsCount}
                      </p>
                      {data.failedEmailsCount > 0 && <Badge tone="danger">Needs retry</Badge>}
                    </div>
                    <Link
                      to="/admin/notifications"
                      className="mt-1 inline-block text-[12px] font-medium text-[var(--color-primary)] hover:underline"
                    >
                      Open email log
                    </Link>
                  </div>
                </div>
              </section>

              <section className="saas-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                    Recent activity
                  </h2>
                  <Link
                    to="/admin/activity"
                    className="text-[12px] font-medium text-[var(--color-primary)] hover:underline"
                  >
                    View all
                  </Link>
                </div>

                {data.recentActivity.length === 0 ? (
                  <EmptyState
                    illustration="clipboard"
                    message="No company activity has been recorded yet."
                  />
                ) : (
                  <div className="divide-y divide-[var(--color-border)]">
                    {data.recentActivity.map((log) => (
                      <div
                        key={log.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-1 last:pb-1 text-[13px]"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <PersonAvatar name={log.actorName} size="sm" />
                          <div className="min-w-0">
                            <span className="font-medium text-[var(--color-text)]">
                              {log.action.replace(/_/g, ' ')}
                            </span>
                            <span className="text-[var(--color-text-muted)]">
                              {' '}
                              · {log.actorName} ({log.entityType})
                            </span>
                          </div>
                        </div>
                        <span className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                          {new Date(log.createdAt).toLocaleString('en-IN')}
                        </span>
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
