import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { ApplicationStatus, PaginatedResponse } from '@ats/shared';
import { StaffShell } from '../components/layout/AppShell';
import {
  Badge,
  EmptyState,
  ErrorState,
  Pagination,
  PersonAvatar,
  StageBadge,
  Table,
  TableSkeleton,
} from '../components/ui';
import { apiRequest } from '../lib/api';

interface CandidateRow {
  id: string;
  fullName: string;
  email: string;
  city: string | null;
  headline: string | null;
  yearsExperience: number | null;
  skills: string[];
  photoUrl?: string | null;
  applicationsCount: number;
  latestApplication: {
    id: string;
    jobTitle: string;
    status: ApplicationStatus;
  } | null;
}

export function HrCandidatesPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const q = searchParams.get('q') ?? '';
  const page = Number(searchParams.get('page') ?? 1) || 1;

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (!value) next.delete(key);
    else next.set(key, value);
    if (key !== 'page') next.delete('page');
    setSearchParams(next);
  };

  const queryStr = new URLSearchParams({
    ...(q ? { q } : {}),
    page: String(page),
    pageSize: '20',
  }).toString();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['hr', 'candidates', queryStr],
    queryFn: () => apiRequest<PaginatedResponse<CandidateRow>>(`/api/candidates?${queryStr}`),
  });

  return (
    <StaffShell
      title="Candidates"
      fullWidth
      primaryAction={
        <a
          href={`/api/candidates/export.csv${q ? `?${new URLSearchParams({ q }).toString()}` : ''}`}
          className="inline-flex min-h-[38px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
        >
          Export CSV
        </a>
      }
    >
      <div className="space-y-4">
        <div className="saas-card p-4">
          <label htmlFor="cand-search" className="block text-[13px] font-medium text-[var(--color-text)]">
            Search applicants by name, email, or skill
          </label>
          <input
            id="cand-search"
            type="search"
            placeholder="e.g. Asha, PostgreSQL, React"
            value={q}
            onChange={(e) => updateParam('q', e.target.value)}
            className="mt-1.5 min-h-[44px] sm:min-h-[36px] w-full max-w-[460px] rounded-[10px] border border-[var(--color-input-border)] bg-[var(--color-surface)] px-3 text-[14px]"
          />
        </div>

        {isLoading && <TableSkeleton rows={6} />}
        {isError && <ErrorState message="Could not load candidates." onRetry={() => refetch()} />}
        {data && data.data.length === 0 && (
          <EmptyState message="No applicants match your search." />
        )}

        {data && data.data.length > 0 && (
          <div>
            <Table
              data={data.data}
              rowKey={(r) => r.id}
              onRowClick={(r) => {
                if (r.latestApplication) {
                  navigate(`/hr/applications/${r.latestApplication.id}`);
                }
              }}
              columns={[
                {
                  key: 'fullName',
                  header: 'Candidate',
                  render: (r) => (
                    <div className="flex items-center gap-3">
                      <PersonAvatar name={r.fullName} size="sm" photoUrl={r.photoUrl} />
                      <div>
                        <p className="font-medium">{r.fullName}</p>
                        <p className="text-[12px] text-[var(--color-text-muted)]">{r.email}</p>
                      </div>
                    </div>
                  ),
                },
                {
                  key: 'headline',
                  header: 'Headline',
                  render: (r) => r.headline ?? '—',
                },
                {
                  key: 'skills',
                  header: 'Skills',
                  render: (r) => (
                    <div className="flex flex-wrap gap-1">
                      {r.skills.slice(0, 3).map((s) => (
                        <Badge key={s} tone="neutral">
                          {s}
                        </Badge>
                      ))}
                    </div>
                  ),
                },
                {
                  key: 'latest',
                  header: 'Latest application',
                  render: (r) =>
                    r.latestApplication ? (
                      <div className="flex items-center gap-2">
                        <span className="text-[13px]">{r.latestApplication.jobTitle}</span>
                        <StageBadge status={r.latestApplication.status} />
                      </div>
                    ) : (
                      '—'
                    ),
                },
                {
                  key: 'yearsExperience',
                  header: 'Experience',
                  align: 'right',
                  render: (r) => (r.yearsExperience != null ? `${r.yearsExperience}y` : '—'),
                },
              ]}
            />
            <Pagination
              page={data.page}
              pageSize={data.pageSize}
              total={data.total}
              onPageChange={(p) => updateParam('page', String(p))}
            />
          </div>
        )}
      </div>
    </StaffShell>
  );
}
