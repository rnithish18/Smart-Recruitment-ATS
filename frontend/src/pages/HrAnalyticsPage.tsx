import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Printer } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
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
  ProgressBar,
  Select,
  Table,
  TableSkeleton,
} from '../components/ui';
import { useLanguage } from '../context/LanguageContext';
import { apiRequest } from '../lib/api';

interface HiringForecast {
  hasEnoughData: boolean;
  weeksOfHistory: number;
  applicationsObserved: number;
  openingsCount: number;
  activePipelineCount: number;
  weeklyApplicationRate: number | null;
  projectedHiresNext30Days: number | null;
  estimatedWeeksToFillOpenings: number | null;
  reason: string | null;
}

interface RateMetric {
  numerator: number;
  denominator: number;
  percentage: number | null;
}

interface AnalyticsSummary {
  companyName?: string;
  dateRange?: { from: string; to: string; timeZone: string };
  timeZone: string;
  excludedCount: number;
  openings: { publishedJobsCount: number; totalOpenings: number };
  applicationsTotal: number;
  cohortTotal?: number;
  completionRate: RateMetric;
  volumeByWeek: Array<{ weekStart: string; count: number }>;
  funnel: Array<{ stage: string; count: number; conversion: RateMetric }>;
  stageBreakdown: Array<{ status: string; count: number; percentage: number | null }>;
  rejectionBreakdown?: Array<{ code: string; label: string; count: number; percentage: number | null }>;
  rejectedTotal?: number;
  topSkills: Array<{ skill: string; count: number; percentage: number | null }>;
  timeToHire: { sampleSize: number; medianDays: number | null; averageDays: number | null };
  offers: { acceptanceRate: RateMetric; accepted: number; declined: number; pending: number };
  interviews: {
    reliabilityRate: RateMetric;
    cancelledCount: number;
    rescheduleCount: number;
  };
  interviewRatings?: { averageRating: number | null; ratingCount: number };
  notifications: {
    successRate: RateMetric;
    sent: number;
    failed: number;
    simulated: number;
    pending: number;
  };
  hiringForecast?: HiringForecast;
}

interface JobOption {
  id: string;
  title: string;
}

const STAGE_COLOURS: Record<string, string> = {
  APPLIED: '#1D5FA8',
  SCREENING: '#2457D6',
  INTERVIEW: '#8A5A00',
  SELECTED: '#5B3FD0',
  OFFERED: '#3949AB',
  HIRED: '#1F7A4D',
  REJECTED: '#B42318',
  WITHDRAWN: '#54607F',
};

function formatRate(rate: RateMetric, emptyText = 'Not enough data'): string {
  if (rate.percentage === null) return emptyText;
  return `${rate.percentage}% (${rate.numerator}/${rate.denominator})`;
}

function formatIsoDateInZone(iso: string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export function HrAnalyticsPage() {
  const { t } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tableView, setTableView] = useState(false);

  const jobId = searchParams.get('jobId') ?? 'ALL';
  const status = searchParams.get('status') ?? 'ALL';
  const period = searchParams.get('period') ?? 'last_90_days';
  const dateFrom = searchParams.get('dateFrom') ?? '';
  const dateTo = searchParams.get('dateTo') ?? '';

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(
      typeof window !== 'undefined' ? window.location.search : searchParams,
    );
    if (!value || value === 'ALL' || (key === 'period' && value === 'last_90_days')) {
      next.delete(key);
    } else {
      next.set(key, value);
    }
    setSearchParams(next, { replace: true });
  };

  const jobsQuery = useQuery({
    queryKey: ['hr', 'jobs', 'analytics-filter'],
    queryFn: () =>
      apiRequest<PaginatedResponse<JobOption>>('/api/jobs?includeArchived=true&pageSize=100'),
  });

  const queryStr = new URLSearchParams({
    ...(jobId !== 'ALL' ? { jobId } : {}),
    ...(status !== 'ALL' ? { status } : {}),
    ...(period !== 'last_90_days' ? { period } : {}),
    ...(dateFrom ? { dateFrom } : {}),
    ...(dateTo ? { dateTo } : {}),
  }).toString();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['hr', 'analytics', queryStr],
    queryFn: () => apiRequest<AnalyticsSummary>(`/api/analytics/summary?${queryStr}`),
  });

  const activeStages = (data?.stageBreakdown ?? []).filter((s) => s.count > 0);
  const stageTotal = activeStages.reduce((acc, s) => acc + s.count, 0);
  const selectedJobLabel =
    jobId === 'ALL'
      ? t('analytics.allJobs')
      : (jobsQuery.data?.data.find((j) => j.id === jobId)?.title ?? jobId);
  const notEnoughText = t('analytics.notEnoughData');

  return (
    <StaffShell
      title={t('analytics.title')}
      fullWidth
      primaryAction={
        <div className="ats-no-print flex flex-wrap items-center gap-2">
          <a
            href={`/api/analytics/export.pdf${queryStr ? `?${queryStr}` : ''}`}
            download
            className="inline-flex min-h-[34px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
          >
            {t('analytics.exportPdf')}
          </a>
          <a
            href={`/api/analytics/export.xlsx${queryStr ? `?${queryStr}` : ''}`}
            download
            className="inline-flex min-h-[34px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
          >
            {t('analytics.exportXlsx')}
          </a>
          <Button variant="secondary" size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4" aria-hidden="true" />
            {t('analytics.printBtn')}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setTableView((v) => !v)}>
            {tableView ? t('analytics.showCharts') : t('analytics.showTables')}
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        <div className="ats-no-print saas-card p-5 space-y-3 print:hidden">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Select
              label={t('analytics.periodLabel')}
              value={period}
              onValueChange={(v) => updateParam('period', v)}
              options={[
                { value: 'this_month', label: t('analytics.periodThisMonth') },
                { value: 'last_30_days', label: t('analytics.periodLast30') },
                { value: 'last_90_days', label: t('analytics.periodLast90') },
              ]}
            />
            <Select
              label={t('analytics.jobLabel')}
              value={jobId}
              onValueChange={(v) => updateParam('jobId', v)}
              options={[
                { value: 'ALL', label: t('analytics.allJobs') },
                ...(jobsQuery.data?.data.map((j) => ({ value: j.id, label: j.title })) ?? []),
              ]}
            />
            <Input
              label={t('analytics.fromLabel')}
              type="date"
              value={dateFrom}
              onChange={(e) => updateParam('dateFrom', e.target.value)}
            />
            <Input
              label={t('analytics.toLabel')}
              type="date"
              value={dateTo}
              onChange={(e) => updateParam('dateTo', e.target.value)}
            />
            <Select
              label={t('analytics.statusLabel')}
              value={status}
              onValueChange={(v) => updateParam('status', v)}
              options={[
                { value: 'ALL', label: t('analytics.allStatuses') },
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
          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--color-text-muted)]">
            <p>
              {data?.dateRange
                ? `Reporting window: ${formatIsoDateInZone(data.dateRange.from, data.timeZone)} to ${formatIsoDateInZone(data.dateRange.to, data.timeZone)} (${data.timeZone}).`
                : `Date range uses ${data?.timeZone ?? 'Asia/Kolkata'}.`}
              {data && data.excludedCount > 0
                ? ` Excluded ${data.excludedCount} record(s) with inconsistent timestamps.`
                : ''}
            </p>
            {(jobId !== 'ALL' || status !== 'ALL' || dateFrom || dateTo || period !== 'last_90_days') && (
              <Button variant="quiet" size="sm" onClick={() => setSearchParams({})}>
                {t('analytics.clearFilters')}
              </Button>
            )}
          </div>
        </div>

        {isLoading && <TableSkeleton rows={6} />}
        {isError && (
          <ErrorState message={t('analytics.loadError')} onRetry={() => refetch()} />
        )}

        {data && (
          <>
            <section
              data-testid="analytics-print-header"
              className="hidden print:block saas-card p-5 space-y-1.5"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-[20px] font-semibold text-[var(--color-text)]">
                  {data.companyName ? `${data.companyName} — ${t('analytics.printReportTitle')}` : t('analytics.printReportTitle')}
                </h2>
                <span className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                  {data.dateRange
                    ? `${formatIsoDateInZone(data.dateRange.from, data.timeZone)} to ${formatIsoDateInZone(data.dateRange.to, data.timeZone)} (${data.timeZone})`
                    : data.timeZone}
                </span>
              </div>
              <p className="text-[12px] text-[var(--color-text-muted)]">
                {t('analytics.jobLabel')}: {selectedJobLabel} · {t('analytics.statusLabel')}:{' '}
                {status === 'ALL' ? t('analytics.allStatuses') : status}
              </p>
              <p className="text-[12px] font-medium text-[var(--color-text)]">
                {t('analytics.printPrivacyNote')}
              </p>
            </section>

            {/* Summary strip */}
            <section className="saas-card grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <p className="text-[12px] font-medium uppercase text-[var(--color-text-muted)]">
                  {t('analytics.openingsLabel')}
                </p>
                <p className="mt-1 text-[20px] font-semibold text-[var(--color-text)] tabular-nums">
                  {data.openings.publishedJobsCount} published · {data.openings.totalOpenings} seats
                </p>
              </div>
              <div>
                <p className="text-[12px] font-medium uppercase text-[var(--color-text-muted)]">
                  {t('analytics.appsInRangeLabel')}
                </p>
                <p className="mt-1 text-[20px] font-semibold text-[var(--color-text)] tabular-nums">
                  {data.applicationsTotal}
                </p>
                <p className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                  Completion: {formatRate(data.completionRate, notEnoughText)}
                </p>
              </div>
              <div>
                <p className="text-[12px] font-medium uppercase text-[var(--color-text-muted)]">
                  {t('analytics.timeToHireLabel')}
                </p>
                <p className="mt-1 text-[20px] font-semibold text-[var(--color-text)] tabular-nums">
                  {data.timeToHire.averageDays !== null
                    ? `${data.timeToHire.averageDays}d average`
                    : notEnoughText}
                </p>
                <p className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                  {data.timeToHire.medianDays !== null
                    ? `Median ${data.timeToHire.medianDays}d (n=${data.timeToHire.sampleSize})`
                    : 'Submitted to offer accepted'}
                </p>
              </div>
              <div>
                <p className="text-[12px] font-medium uppercase text-[var(--color-text-muted)]">
                  {t('analytics.avgRatingLabel')}
                </p>
                <p className="mt-1 text-[20px] font-semibold text-[var(--color-text)] tabular-nums">
                  {data.interviewRatings && data.interviewRatings.averageRating !== null
                    ? `${data.interviewRatings.averageRating} / 5`
                    : notEnoughText}
                </p>
                <p className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                  {data.interviewRatings
                    ? `Across ${data.interviewRatings.ratingCount} feedback form(s)`
                    : 'From submitted scorecards'}
                </p>
              </div>
              <div>
                <p className="text-[12px] font-medium uppercase text-[var(--color-text-muted)]">
                  {t('analytics.offerAcceptanceLabel')}
                </p>
                <p className="mt-1 text-[16px] font-semibold text-[var(--color-text)] tabular-nums">
                  {formatRate(data.offers.acceptanceRate, notEnoughText)}
                </p>
                <p className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                  Pending: {data.offers.pending}
                </p>
              </div>
              <div>
                <p className="text-[12px] font-medium uppercase text-[var(--color-text-muted)]">
                  {t('analytics.interviewReliabilityLabel')}
                </p>
                <p className="mt-1 text-[16px] font-semibold text-[var(--color-text)] tabular-nums">
                  {formatRate(data.interviews.reliabilityRate, notEnoughText)}
                </p>
                <p className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                  Cancelled: {data.interviews.cancelledCount} · Rescheduled:{' '}
                  {data.interviews.rescheduleCount}
                </p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-[12px] font-medium uppercase text-[var(--color-text-muted)]">
                  {t('analytics.notificationDeliveryLabel')}
                </p>
                <p className="mt-1 text-[16px] font-semibold text-[var(--color-text)] tabular-nums">
                  {formatRate(data.notifications.successRate, notEnoughText)}
                </p>
                <p className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                  Simulated (not delivered): {data.notifications.simulated}
                </p>
              </div>
            </section>

            {/* Stage Donut + Top Skills */}
            <div className="grid gap-6 lg:grid-cols-2">
              <section className="saas-card p-5 space-y-4">
                <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                  {t('analytics.stageBreakdownTitle')}
                </h2>
                {activeStages.length === 0 ? (
                  <EmptyState
                    illustration="clipboard"
                    message={t('analytics.stageEmpty')}
                  />
                ) : tableView ? (
                  <Table
                    data={activeStages}
                    rowKey={(r) => r.status}
                    columns={[
                      { key: 'status', header: 'Stage', render: (r) => r.status },
                      { key: 'count', header: 'Applications', align: 'right', render: (r) => r.count },
                      {
                        key: 'percentage',
                        header: 'Share',
                        align: 'right',
                        render: (r) => (r.percentage !== null ? `${r.percentage}%` : notEnoughText),
                      },
                    ]}
                  />
                ) : (
                  <div className="grid items-center gap-4 sm:grid-cols-2">
                    <div className="relative h-[220px] w-full">
                      <div aria-hidden="true" className="h-full w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart accessibilityLayer={false}>
                            <Pie
                              data={activeStages}
                              dataKey="count"
                              nameKey="status"
                              innerRadius={56}
                              outerRadius={84}
                              paddingAngle={2}
                              rootTabIndex={-1}
                              isAnimationActive={false}
                            >
                              {activeStages.map((entry) => (
                                <Cell
                                  key={entry.status}
                                  fill={STAGE_COLOURS[entry.status] ?? '#2457D6'}
                                />
                              ))}
                            </Pie>
                            <Tooltip />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-[22px] font-semibold text-[var(--color-text)] tabular-nums">
                          {stageTotal}
                        </span>
                        <span className="text-[11px] font-medium text-[var(--color-text-muted)]">
                          Total
                        </span>
                      </div>
                    </div>
                    <ul className="space-y-2 text-[13px]">
                      {activeStages.map((s) => (
                        <li key={s.status} className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-2 text-[var(--color-text)]">
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: STAGE_COLOURS[s.status] ?? '#2457D6' }}
                            />
                            {s.status}
                          </span>
                          <span className="text-[var(--color-text-muted)] tabular-nums">
                            {s.count} ({s.percentage ?? 0}%)
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>

              <section className="saas-card p-5 space-y-4">
                <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                  {t('analytics.topSkillsTitle')}
                </h2>
                {!data.topSkills || data.topSkills.length === 0 ? (
                  <EmptyState
                    illustration="search"
                    message={t('analytics.skillsEmpty')}
                  />
                ) : tableView ? (
                  <Table
                    data={data.topSkills}
                    rowKey={(r) => r.skill}
                    columns={[
                      { key: 'skill', header: 'Skill', render: (r) => r.skill },
                      { key: 'count', header: 'Applicants', align: 'right', render: (r) => r.count },
                      {
                        key: 'percentage',
                        header: 'Share',
                        align: 'right',
                        render: (r) => (r.percentage !== null ? `${r.percentage}%` : notEnoughText),
                      },
                    ]}
                  />
                ) : (
                  <div className="space-y-3">
                    {data.topSkills.map((item) => (
                      <div key={item.skill} className="space-y-1">
                        <div className="flex items-center justify-between text-[13px]">
                          <span className="font-medium text-[var(--color-text)]">{item.skill}</span>
                          <span className="text-[var(--color-text-muted)] tabular-nums">
                            {item.count} ({item.percentage ?? 0}%)
                          </span>
                        </div>
                        <ProgressBar value={item.percentage ?? 0} />
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            {/* Funnel + Applications over time */}
            <div className="grid gap-6 lg:grid-cols-2">
              <section className="saas-card p-5 space-y-3">
                <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                  {t('analytics.funnelTitle')}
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
                        render: (r) => formatRate(r.conversion, notEnoughText),
                      },
                    ]}
                  />
                ) : (
                  <div className="h-[260px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={data.funnel}
                        layout="vertical"
                        margin={{ top: 8, right: 24, left: 20, bottom: 8 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                        <XAxis type="number" allowDecimals={false} stroke="var(--color-text-muted)" fontSize={12} />
                        <YAxis
                          type="category"
                          dataKey="stage"
                          width={90}
                          stroke="var(--color-text-muted)"
                          fontSize={12}
                        />
                        <Tooltip />
                        <Bar
                          dataKey="count"
                          name="Applications"
                          fill="#2457D6"
                          radius={[0, 6, 6, 0]}
                          isAnimationActive={false}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </section>

              <section className="saas-card p-5 space-y-3">
                <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                  {t('analytics.volumeTitle')}
                </h2>
                {data.volumeByWeek.length === 0 ? (
                  <EmptyState
                    illustration="clipboard"
                    message={t('analytics.volumeEmpty')}
                  />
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
                  <div className="h-[260px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart
                        data={data.volumeByWeek}
                        margin={{ top: 8, right: 16, left: -12, bottom: 8 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                        <XAxis dataKey="weekStart" stroke="var(--color-text-muted)" fontSize={12} />
                        <YAxis allowDecimals={false} stroke="var(--color-text-muted)" fontSize={12} />
                        <Tooltip />
                        <Line
                          type="monotone"
                          dataKey="count"
                          name="Applications"
                          stroke="#5B3FD0"
                          strokeWidth={2.5}
                          dot={{ r: 3.5, fill: '#2457D6' }}
                          isAnimationActive={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </section>
            </div>

            {data.rejectionBreakdown && (
              <section className="saas-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                    {t('analytics.rejectionTitle')}
                  </h2>
                  <span className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                    {data.rejectedTotal ?? 0} rejected in cohort
                  </span>
                </div>
                {(data.rejectedTotal ?? 0) === 0 ? (
                  <EmptyState
                    illustration="clipboard"
                    message={t('analytics.rejectionEmpty')}
                  />
                ) : (
                  <Table
                    data={data.rejectionBreakdown.filter((r) => r.count > 0)}
                    rowKey={(r) => r.code}
                    columns={[
                      { key: 'label', header: 'Reason category', render: (r) => r.label },
                      { key: 'count', header: 'Rejected count', align: 'right', render: (r) => r.count },
                      {
                        key: 'percentage',
                        header: 'Share',
                        align: 'right',
                        render: (r) => (r.percentage !== null ? `${r.percentage}%` : notEnoughText),
                      },
                    ]}
                  />
                )}
              </section>
            )}

            {data.hiringForecast && (
              <section data-testid="hiring-forecast-card" className="saas-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                      {t('forecast.title')}
                    </h2>
                    <p className="text-[12px] text-[var(--color-text-muted)]">
                      {t('forecast.subtitle')}
                    </p>
                  </div>
                  <span className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                    {t('forecast.weeksObserved')}: {data.hiringForecast.weeksOfHistory} ·{' '}
                    {t('forecast.activePipeline')}: {data.hiringForecast.activePipelineCount}
                  </span>
                </div>

                {!data.hiringForecast.hasEnoughData ? (
                  <EmptyState
                    illustration="clipboard"
                    message={`${t('forecast.notEnoughData')}. ${t('forecast.thresholdNote')}`}
                  />
                ) : (
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-4">
                      <p className="text-[12px] text-[var(--color-text-muted)]">
                        {t('forecast.weeklyRate')}
                      </p>
                      <p className="mt-1 text-[22px] font-semibold text-[var(--color-text)] tabular-nums">
                        {data.hiringForecast.weeklyApplicationRate ?? t('forecast.notEnoughData')}
                      </p>
                    </div>
                    <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-4">
                      <p className="text-[12px] text-[var(--color-text-muted)]">
                        {t('forecast.projected30')}
                      </p>
                      <p className="mt-1 text-[22px] font-semibold text-[var(--color-text)] tabular-nums">
                        {data.hiringForecast.projectedHiresNext30Days ?? t('forecast.notEnoughData')}
                      </p>
                    </div>
                    <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-4">
                      <p className="text-[12px] text-[var(--color-text-muted)]">
                        {t('forecast.weeksToFill')}
                      </p>
                      <p className="mt-1 text-[22px] font-semibold text-[var(--color-text)] tabular-nums">
                        {data.hiringForecast.estimatedWeeksToFillOpenings ??
                          t('forecast.notEnoughData')}
                      </p>
                    </div>
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </StaffShell>
  );
}
