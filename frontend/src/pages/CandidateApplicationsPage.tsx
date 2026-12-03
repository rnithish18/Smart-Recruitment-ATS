import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import type { ApplicationStatus } from '@ats/shared';
import { CandidateShell } from '../components/layout/AppShell';
import {
  CompanyTile,
  EmptyState,
  ErrorState,
  StageBadge,
  Table,
  TableSkeleton,
} from '../components/ui';
import { apiRequest } from '../lib/api';

interface CandidateApplicationRow {
  id: string;
  jobTitle: string;
  companyName: string;
  location: string;
  status: ApplicationStatus;
  submittedAt: string;
  statusChangedAt: string;
}

type FilterTabKey =
  | 'ALL'
  | 'APPLIED'
  | 'SCREENING'
  | 'INTERVIEW'
  | 'SELECTED'
  | 'OFFERED'
  | 'CLOSED';

const CLOSED_STATUSES: ApplicationStatus[] = ['HIRED', 'REJECTED', 'WITHDRAWN'];

const TABS: Array<{ key: FilterTabKey; label: string }> = [
  { key: 'ALL', label: 'All' },
  { key: 'APPLIED', label: 'Applied' },
  { key: 'SCREENING', label: 'Screening' },
  { key: 'INTERVIEW', label: 'Interview' },
  { key: 'SELECTED', label: 'Selected' },
  { key: 'OFFERED', label: 'Offered' },
  { key: 'CLOSED', label: 'Closed' },
];

export function CandidateApplicationsPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<FilterTabKey>('ALL');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['candidate', 'applications'],
    queryFn: () => apiRequest<{ data: CandidateApplicationRow[] }>('/api/me/applications'),
  });

  const rows = useMemo(() => data?.data ?? [], [data]);

  const counts = useMemo(() => {
    const map: Record<FilterTabKey, number> = {
      ALL: rows.length,
      APPLIED: 0,
      SCREENING: 0,
      INTERVIEW: 0,
      SELECTED: 0,
      OFFERED: 0,
      CLOSED: 0,
    };
    for (const r of rows) {
      if (CLOSED_STATUSES.includes(r.status)) {
        map.CLOSED += 1;
      } else if (r.status in map) {
        map[r.status as FilterTabKey] += 1;
      }
    }
    return map;
  }, [rows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (tab === 'CLOSED') {
        if (!CLOSED_STATUSES.includes(r.status)) return false;
      } else if (tab !== 'ALL') {
        if (r.status !== tab) return false;
      }
      if (!q) return true;
      return (
        r.jobTitle.toLowerCase().includes(q) ||
        r.companyName.toLowerCase().includes(q) ||
        r.location.toLowerCase().includes(q)
      );
    });
  }, [rows, tab, search]);

  return (
    <CandidateShell
      title="My applications"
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
      <div className="space-y-5">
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
              <Table
                data={filtered}
                rowKey={(r) => r.id}
                onRowClick={(r) => navigate(`/candidate/applications/${r.id}`)}
                columns={[
                  {
                    key: 'jobTitle',
                    header: 'Role',
                    render: (r) => <span className="font-semibold">{r.jobTitle}</span>,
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
                    render: (r) => new Date(r.submittedAt).toLocaleDateString('en-IN'),
                  },
                ]}
              />
            )}
          </>
        )}
      </div>
    </CandidateShell>
  );
}
