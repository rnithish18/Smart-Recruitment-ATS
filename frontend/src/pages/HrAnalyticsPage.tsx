import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { PaginatedResponse } from '@ats/shared';
import { StaffShell } from '../components/layout/AppShell';
import {
  Button,
  EmptyState,
  ErrorState,
  Input,
  Select,
  Table,
  TableSkeleton,
} from '../components/ui';
import { apiRequest } from '../lib/api';

interface RateMetric {
  numerator: number;
  denominator: number;
  percentage: number | null;
}

interface AnalyticsSummary {
  timeZone: string;
  excludedCount: number;
  openings: { publishedJobsCount: number; totalOpenings: number };
  applicationsTotal: number;
  completionRate: RateMetric;
  volumeByWeek: Array<{ weekStart: string; count: number }>;
  funnel: Array<{ stage: string; count: number; conversion: RateMetric }>;
  timeToHire: { sampleSize: number; medianDays: number | null; averageDays: number | null };
  offers: { acceptanceRate: RateMetric; accepted: number; declined: number; pending: number };
  interviews: {
    reliabilityRate: RateMetric;
    cancelledCount: number;
    rescheduleCount: number;
  };
  notifications: {
    successRate: RateMetric;
    sent: number;
    failed: number;
    simulated: number;
    pending: number;
  };
}

interface JobOption {
  id: string;
  title: string;
}

function formatRate(rate: RateMetric): string {
  if (rate.percentage === null) return 'Not enough data';
  return `${rate.percentage}% (${rate.numerator}/${rate.denominator})`;
}

export function HrAnalyticsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [tableView, setTableView] = useState(false);

  const jobId = searchParams.get('jobId') ?? 'ALL';
  const status = searchParams.get('status') ?? 'ALL';
  const dateFrom = searchParams.get('dateFrom') ?? '';
  const dateTo = searchParams.get('dateTo') ?? '';

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === 'ALL') next.delete(key);
    else next.set(key, value);
    setSearchParams(next);
  };

  const jobsQuery = useQuery({
    queryKey: ['hr', 'jobs', 'analytics-filter'],
    queryFn: () => apiRequest<PaginatedResponse<JobOption>>('/api/jobs?includeArchived=true&pageSize=100'),
  });

  const queryStr = new URLSearchParams({
    ...(jobId !== 'ALL' ? { jobId } : {}),
    ...(status !== 'ALL' ? { status } : {}),
    ...(dateFrom ? { dateFrom } : {}),
    ...(dateTo ? { dateTo } : {}),
  }).toString();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['hr', 'analytics', queryStr],
    queryFn: () => apiRequest<AnalyticsSummary>(`/api/analytics/summary?${queryStr}`),
  });

  return (
    <StaffShell
      title="Hiring analytics"
      fullWidth
      primaryAction={
        <Button variant="secondary" size="sm" onClick={() => setTableView((v) => !v)}>
          {tableView ? 'Show charts' : 'Show data tables'}
        </Button>
      }
    >
      <div className="space-y-6">
        <div className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Select
              label="Job"
              value={jobId}
              onValueChange={(v) => updateParam('jobId', v)}
              options={[
                { value: 'ALL', label: 'All jobs' },
                ...(jobsQuery.data?.data.map((j) => ({ value: j.id, label: j.title })) ?? []),
              ]}
            />
            <Input
              label="Submitted from"
              type="date"
              value={dateFrom}
              onChange={(e) => updateParam('dateFrom', e.target.value)}
            />
            <Input
              label="Submitted to"
              type="date"
              value={dateTo}
              onChange={(e) => updateParam('dateTo', e.target.value)}
            />
            <Select
              label="Status (volume only)"
              value={status}
              onValueChange={(v) => updateParam('status', v)}
              options={[
                { value: 'ALL', label: 'All statuses' },
                { value: 'APPLIED', label: 'Applied' },
                { value: 'SCREENING', label: 'Screening' },
                { value: 'INTERVIEW', label: 'Interview' },
                { value: 'SELECTED', label: 'Selected' },
                { value: 'OFFERED', label: 'Offered' },
                { value: 'HIRED', label: 'Hired' },
                { value: 'REJECTED', label: 'Rejected' },
                { value: 'WITHDRAWN', label: 'Withdrawn' },
              ]}
            />
          </div>
          <p className="text-[12px] text-[var(--color-text-muted)]">
            Date filters use the company time zone ({data?.timeZone ?? 'Asia/Kolkata'}). The status
            filter applies only to application volume, not to funnel conversion or rates.
            {data && data.excludedCount > 0
              ? ` Excluded ${data.excludedCount} record(s) with inconsistent timestamps.`
              : ''}
          </p>
        </div>

        {isLoading && <TableSkeleton rows={6} />}
        {isError && (
          <ErrorState message="Could not load hiring analytics." onRetry={() => refetch()} />
        )}

        {data && (
          <>
            {/* Compact headline strip with definitions & numerators/denominators */}
            <section className="grid gap-4 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <p className="text-[12px] font-medium uppercase text-[var(--color-text-muted)]">
                  Job openings
                </p>
                <p className="mt-1 text-[20px] font-semibold text-[var(--color-text)] tabular-nums">
                  {data.openings.publishedJobsCount} published · {data.openings.totalOpenings} seats
                </p>
              </div>
              <div>
                <p className="text-[12px] font-medium uppercase text-[var(--color-text-muted)]">
                  Applications in range
                </p>
                <p className="mt-1 text-[20px] font-semibold text-[var(--color-text)] tabular-nums">
                  {data.applicationsTotal}
                </p>
                <p className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                  Completion: {formatRate(data.completionRate)}
                </p>
              </div>
              <div>
                <p className="text-[12px] font-medium uppercase text-[var(--color-text-muted)]">
                  Time-to-hire
                </p>
                <p className="mt-1 text-[20px] font-semibold text-[var(--color-text)] tabular-nums">
                  {data.timeToHire.medianDays !== null
                    ? `${data.timeToHire.medianDays}d median`
                    : 'Not enough data'}
                </p>
                <p className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                  {data.timeToHire.averageDays !== null
                    ? `Avg ${data.timeToHire.averageDays}d (n=${data.timeToHire.sampleSize})`
                    : 'Submitted to offer accepted'}
                </p>
              </div>
              <div>
                <p className="text-[12px] font-medium uppercase text-[var(--color-text-muted)]">
                  Offer acceptance
                </p>
                <p className="mt-1 text-[20px] font-semibold text-[var(--color-text)] tabular-nums">
                  {formatRate(data.offers.acceptanceRate)}
                </p>
                <p className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                  Pending: {data.offers.pending}
                </p>
              </div>
              <div>
                <p className="text-[12px] font-medium uppercase text-[var(--color-text-muted)]">
                  Interview reliability
                </p>
                <p className="mt-1 text-[16px] font-semibold text-[var(--color-text)] tabular-nums">
                  {formatRate(data.interviews.reliabilityRate)}
                </p>
                <p className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                  Cancelled: {data.interviews.cancelledCount} · Rescheduled:{' '}
                  {data.interviews.rescheduleCount}
                </p>
              </div>
              <div>
                <p className="text-[12px] font-medium uppercase text-[var(--color-text-muted)]">
                  Notification delivery
                </p>
                <p className="mt-1 text-[16px] font-semibold text-[var(--color-text)] tabular-nums">
                  {formatRate(data.notifications.successRate)}
                </p>
                <p className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                  Simulated (not delivered): {data.notifications.simulated}
                </p>
              </div>
            </section>

            <div className="grid gap-6 lg:grid-cols-2">
              <section className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-3">
                <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                  Pipeline conversion cohort
                </h2>
                {tableView ? (
                  <Table
                    data={data.funnel}
                    rowKey={(r) => r.stage}
                    columns={[
                      { key: 'stage', header: 'Stage', render: (r) => r.stage },
                      { key: 'count', header: 'Reached', align: 'right', render: (r) => r.count },
                      {
                        key: 'conversion',
                        header: 'Step conversion',
                        align: 'right',
                        render: (r) => formatRate(r.conversion),
                      },
                    ]}
                  />
                ) : (
                  <div className="h-[280px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={data.funnel}
                        layout="vertical"
                        margin={{ top: 8, right: 24, left: 20, bottom: 8 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#DDE1E6" />
                        <XAxis type="number" allowDecimals={false} stroke="#55616D" fontSize={12} />
                        <YAxis
                          type="category"
                          dataKey="stage"
                          width={90}
                          stroke="#55616D"
                          fontSize={12}
                        />
                        <Tooltip />
                        <Bar dataKey="count" name="Applications" fill="#0F6E6A" radius={[0, 4, 4, 0]} isAnimationActive={false} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </section>

              <section className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-3">
                <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                  Applications per week
                </h2>
                {data.volumeByWeek.length === 0 ? (
                  <EmptyState message="No applications submitted in the selected range." />
                ) : tableView ? (
                  <Table
                    data={data.volumeByWeek}
                    rowKey={(r) => r.weekStart}
                    columns={[
                      { key: 'weekStart', header: 'Week starting', render: (r) => r.weekStart },
                      { key: 'count', header: 'Applications', align: 'right', render: (r) => r.count },
                    ]}
                  />
                ) : (
                  <div className="h-[280px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={data.volumeByWeek}
                        margin={{ top: 8, right: 16, left: 0, bottom: 8 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#DDE1E6" />
                        <XAxis dataKey="weekStart" stroke="#55616D" fontSize={12} />
                        <YAxis allowDecimals={false} stroke="#55616D" fontSize={12} />
                        <Tooltip />
                        <Bar dataKey="count" name="Applications" fill="#1D5FA8" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                      </BarChart>
                    </ResponsiveContainer>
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
