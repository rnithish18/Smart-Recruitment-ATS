import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, Download, Search } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import type { ApplicationStatus } from '@ats/shared';
import {
  ApplicationJourney,
  type ApplicationJourneyModel,
} from '../components/ApplicationJourney';
import { CandidateShell } from '../components/layout/AppShell';
import { useLanguage } from '../context/LanguageContext';
import {
  Badge,
  CompanyTile,
  EmptyState,
  ErrorState,
  Pagination,
  StageBadge,
  Table,
  TableSkeleton,
} from '../components/ui';
import { apiRequest } from '../lib/api';
import { formatSalaryRange } from '../lib/jobs';

interface CandidateApplicationRow {
  id: string;
  jobTitle: string;
  companyName: string;
  department?: string;
  location: string;
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryCurrency?: string | null;
  status: ApplicationStatus;
  submittedAt: string;
  statusChangedAt: string;
}

interface ApplicationInsights {
  total: number;
  activeCount: number;
  offeredOrHiredCount: number;
  reachedInterviewCount: number;
  interviewSharePercent: number | null;
}

type FilterTabKey =
  | 'ALL'
  | 'APPLIED'
  | 'SCREENING'
  | 'SELECTED'
  | 'INTERVIEW'
  | 'OFFERED'
  | 'HIRED'
  | 'REJECTED'
  | 'WITHDRAWN';

const TABS: Array<{ key: FilterTabKey; label: string }> = [
  { key: 'ALL', label: 'All' },
  { key: 'APPLIED', label: 'Applied' },
  { key: 'SCREENING', label: 'Under review' },
  { key: 'SELECTED', label: 'Shortlisted' },
  { key: 'INTERVIEW', label: 'Interview' },
  { key: 'OFFERED', label: 'Offered' },
  { key: 'HIRED', label: 'Hired' },
  { key: 'REJECTED', label: 'Rejected' },
  { key: 'WITHDRAWN', label: 'Withdrawn' },
];

export function CandidateApplicationsPage() {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<FilterTabKey>('ALL');
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['candidate', 'applications'],
    queryFn: () =>
      apiRequest<{
        data: CandidateApplicationRow[];
        insights?: ApplicationInsights;
        latestApplicationJourney?: ApplicationJourneyModel | null;
      }>('/api/me/applications'),
  });

  const rows = useMemo(() => data?.data ?? [], [data]);
  const insights = data?.insights;
  const latestJourney = data?.latestApplicationJourney ?? null;

  const counts = useMemo(() => {
    const map: Record<FilterTabKey, number> = {
      ALL: rows.length,
      APPLIED: 0,
      SCREENING: 0,
      SELECTED: 0,
      INTERVIEW: 0,
      OFFERED: 0,
      HIRED: 0,
      REJECTED: 0,
      WITHDRAWN: 0,
    };
    for (const r of rows) {
      if (r.status in map) {
        map[r.status as FilterTabKey] += 1;
      }
    }
    return map;
  }, [rows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (tab !== 'ALL' && r.status !== tab) return false;
      if (!q) return true;
      return (
        r.jobTitle.toLowerCase().includes(q) ||
        r.companyName.toLowerCase().includes(q) ||
        r.location.toLowerCase().includes(q)
      );
    });
  }, [rows, tab, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = useMemo(
    () => filtered.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filtered, safePage],
  );

  return (
    <CandidateShell
      title="My applications"
      fullWidth
      primaryAction={
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/candidate/referrals"
            className="inline-flex min-h-[38px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
          >
            {t('nav.referrals')}
          </Link>
          <Link
            to="/candidate/assessments"
            className="inline-flex min-h-[38px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
          >
            {t('nav.assessments')}
          </Link>
          <Link
            to="/jobs"
            className="inline-flex min-h-[38px] items-center rounded-[10px] px-4 text-[13px] font-medium text-white"
            style={{ background: 'var(--gradient-brand)' }}
          >
            Browse open roles
          </Link>
        </div>
      }
    >
      <div className="space-y-5">
        <section
          className="flex flex-wrap items-center justify-between gap-4 rounded-[16px] border border-[var(--color-border)] px-6 py-5"
          style={{ background: 'var(--gradient-header-wash)' }}
        >
          <div>
            <h2 className="text-[18px] font-semibold text-[var(--color-text)]">
              Application tracker
            </h2>
            <p className="mt-1 text-[13px] text-[var(--color-text-muted)]">
              Follow every stage update from submission to offer and download official summaries anytime.
            </p>
          </div>
          <Badge tone="info" className="tabular-nums">
            {rows.length} {rows.length === 1 ? 'application' : 'applications'}
          </Badge>
        </section>

        {isLoading && <TableSkeleton rows={4} />}
        {isError && (
          <ErrorState message="Could not load your applications." onRetry={() => refetch()} />
        )}

        {data && rows.length === 0 && (
          <EmptyState
            illustration="search"
            message="You have not applied to any positions yet."
            action={
              <Link
                to="/jobs"
                className="inline-flex min-h-[38px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
              >
                Find open jobs
              </Link>
            }
          />
        )}

        {data && rows.length > 0 && (
          <>
            {latestJourney && <ApplicationJourney journey={latestJourney} />}
            {insights && (
              <section className="saas-card p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-[var(--color-primary)]" />
                  <h2 className="text-[15px] font-semibold text-[var(--color-text)]">
                    Application insights
                  </h2>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] px-4 py-3">
                    <p className="text-[12px] text-[var(--color-text-muted)]">Total submitted</p>
                    <p className="text-[20px] font-semibold text-[var(--color-text)] tabular-nums">
                      {insights.total}
                    </p>
                  </div>
                  <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] px-4 py-3">
                    <p className="text-[12px] text-[var(--color-text-muted)]">In progress</p>
                    <p className="text-[20px] font-semibold text-[var(--color-text)] tabular-nums">
                      {insights.activeCount}
                    </p>
                  </div>
                  <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] px-4 py-3">
                    <p className="text-[12px] text-[var(--color-text-muted)]">Offers & hires</p>
                    <p className="text-[20px] font-semibold text-[var(--color-text)] tabular-nums">
                      {insights.offeredOrHiredCount}
                    </p>
                  </div>
                  <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] px-4 py-3">
                    <p className="text-[12px] text-[var(--color-text-muted)]">Reached interview</p>
                    <p className="text-[20px] font-semibold text-[var(--color-text)] tabular-nums">
                      {insights.interviewSharePercent !== null
                        ? `${insights.interviewSharePercent}%`
                        : 'Not enough data'}
                    </p>
                    <p className="text-[11px] text-[var(--color-text-muted)] tabular-nums">
                      {insights.interviewSharePercent !== null
                        ? `${insights.reachedInterviewCount} of ${insights.total} applications`
                        : `Requires 5+ applications (${insights.reachedInterviewCount} so far)`}
                    </p>
                  </div>
                </div>
              </section>
            )}

            <div className="saas-card p-4 space-y-4">
              <div className="relative max-w-[420px]">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]"
                />
                <input
                  type="search"
                  aria-label="Filter applications"
                  placeholder="e.g. Backend Engineer, Tidewell, Bengaluru"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="min-h-[44px] sm:min-h-[38px] w-full rounded-[10px] border border-[var(--color-input-border)] bg-[var(--color-surface)] pl-9 pr-3 text-[14px] placeholder:text-[var(--color-text-muted)]"
                />
              </div>

              <div className="flex flex-wrap gap-2" role="tablist" aria-label="Application status filter">
                {TABS.map((t) => {
                  const active = tab === t.key;
                  return (
                    <button
                      key={t.key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setTab(t.key)}
                      className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3.5 text-[12px] font-medium cursor-pointer transition-colors ${
                        active
                          ? 'text-white'
                          : 'border border-[var(--color-border)] bg-[var(--color-canvas)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                      }`}
                      style={active ? { background: 'var(--gradient-brand)' } : undefined}
                    >
                      <span>{t.label}</span>
                      <span className="tabular-nums opacity-90">({counts[t.key]})</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {filtered.length === 0 ? (
              <EmptyState
                illustration="search"
                message="No applications match the selected stage or search filter."
              />
            ) : (
              <div className="space-y-2">
                <Table
                  data={paginatedRows}
                  rowKey={(r) => r.id}
                onRowClick={(r) => navigate(`/candidate/applications/${r.id}`)}
                columns={[
                  {
                    key: 'jobTitle',
                    header: 'Role',
                    render: (r) => {
                      const salary = formatSalaryRange(
                        r.salaryMin ?? null,
                        r.salaryMax ?? null,
                        r.salaryCurrency ?? null,
                      );
                      return (
                        <div className="space-y-1">
                          <span className="font-semibold text-[var(--color-text)]">{r.jobTitle}</span>
                          {salary && (
                            <div>
                              <Badge tone="violet">{salary}</Badge>
                            </div>
                          )}
                        </div>
                      );
                    },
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
                  { key: 'location', header: 'Location', render: (r) => r.location },
                  { key: 'status', header: 'Stage', render: (r) => <StageBadge status={r.status} /> },
                  {
                    key: 'submittedAt',
                    header: 'Submitted',
                    align: 'right',
                    render: (r) => (
                      <div className="flex items-center justify-end gap-2">
                        <span className="tabular-nums">
                          {new Date(r.submittedAt).toLocaleDateString('en-IN')}
                        </span>
                        <a
                          href={`/api/me/applications/${r.id}/pdf`}
                          download
                          onClick={(e) => e.stopPropagation()}
                          title="Download application details PDF"
                          aria-label={`Download details for ${r.jobTitle}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    ),
                  },
                ]}
                />
                <Pagination
                  page={safePage}
                  pageSize={pageSize}
                  total={filtered.length}
                  onPageChange={setPage}
                />
              </div>
            )}
          </>
        )}
      </div>
    </CandidateShell>
  );
}
