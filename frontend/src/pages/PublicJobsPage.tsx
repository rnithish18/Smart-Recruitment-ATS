import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import type { PaginatedResponse } from '@ats/shared';
import { PublicHeader } from '../components/layout/PublicHeader';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Pagination,
  Select,
  TableSkeleton,
} from '../components/ui';
import { apiRequest } from '../lib/api';
import { formatSalaryRange, type PublicJobSummary } from './PublicHomePage';

export function PublicJobsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const q = searchParams.get('q') ?? '';
  const location = searchParams.get('location') ?? '';
  const workMode = searchParams.get('workMode') ?? 'ALL';
  const employmentType = searchParams.get('employmentType') ?? 'ALL';
  const page = Number(searchParams.get('page') ?? 1) || 1;

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === 'ALL') next.delete(key);
    else next.set(key, value);
    if (key !== 'page') next.delete('page');
    setSearchParams(next);
  };

  const queryStr = new URLSearchParams({
    ...(q ? { q } : {}),
    ...(location ? { location } : {}),
    ...(workMode !== 'ALL' ? { workMode } : {}),
    ...(employmentType !== 'ALL' ? { employmentType } : {}),
    page: String(page),
    pageSize: '20',
  }).toString();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['public', 'jobs', queryStr],
    queryFn: () => apiRequest<PaginatedResponse<PublicJobSummary>>(`/api/public/jobs?${queryStr}`),
  });

  return (
    <div className="min-h-screen bg-[var(--color-canvas)]">
      <PublicHeader />

      <main className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-[24px] font-semibold text-[var(--color-text)]">Open jobs</h1>
          {(q || location || workMode !== 'ALL' || employmentType !== 'ALL') && (
            <Button variant="quiet" size="sm" onClick={() => setSearchParams({})}>
              Clear filters
            </Button>
          )}
        </div>

        <div className="grid gap-3 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="jobs-q" className="text-[13px] font-medium text-[var(--color-text)]">
              Keyword
            </label>
            <input
              id="jobs-q"
              type="search"
              placeholder="Title, department, company"
              value={q}
              onChange={(e) => updateParam('q', e.target.value)}
              className="min-h-[44px] sm:min-h-[36px] rounded-[6px] border border-[var(--color-input-border)] bg-[var(--color-surface)] px-3 text-[14px]"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="jobs-loc" className="text-[13px] font-medium text-[var(--color-text)]">
              Location
            </label>
            <input
              id="jobs-loc"
              type="text"
              placeholder="e.g. Bengaluru, Mumbai"
              value={location}
              onChange={(e) => updateParam('location', e.target.value)}
              className="min-h-[44px] sm:min-h-[36px] rounded-[6px] border border-[var(--color-input-border)] bg-[var(--color-surface)] px-3 text-[14px]"
            />
          </div>

          <Select
            label="Work mode"
            value={workMode}
            onValueChange={(v) => updateParam('workMode', v)}
            options={[
              { value: 'ALL', label: 'All work modes' },
              { value: 'ONSITE', label: 'Onsite' },
              { value: 'HYBRID', label: 'Hybrid' },
              { value: 'REMOTE', label: 'Remote' },
            ]}
          />

          <Select
            label="Employment type"
            value={employmentType}
            onValueChange={(v) => updateParam('employmentType', v)}
            options={[
              { value: 'ALL', label: 'All types' },
              { value: 'FULL_TIME', label: 'Full-time' },
              { value: 'PART_TIME', label: 'Part-time' },
              { value: 'CONTRACT', label: 'Contract' },
              { value: 'INTERNSHIP', label: 'Internship' },
            ]}
          />
        </div>

        {isLoading && <TableSkeleton rows={5} />}
        {isError && <ErrorState message="Could not load open jobs." onRetry={() => refetch()} />}

        {data && data.data.length === 0 && (
          <EmptyState
            message="No published jobs match your current filters."
            action={
              <Button variant="secondary" size="sm" onClick={() => setSearchParams({})}>
                Reset filters
              </Button>
            }
          />
        )}

        {data && data.data.length > 0 && (
          <div>
            <div className="divide-y divide-[var(--color-border)] rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)]">
              {data.data.map((job) => {
                const salary = formatSalaryRange(job.salaryMin, job.salaryMax, job.salaryCurrency);
                return (
                  <div
                    key={job.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-4"
                  >
                    <div className="space-y-1">
                      <Link
                        to={`/jobs/${job.slug}`}
                        className="text-[15px] font-semibold text-[var(--color-text)] hover:text-[var(--color-accent)]"
                      >
                        {job.title}
                      </Link>
                      <p className="text-[13px] text-[var(--color-text-muted)]">
                        {job.companyName} · {job.department} · {job.location} ·{' '}
                        {job.workMode.toLowerCase()}
                        {salary ? ` · ${salary}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge tone="neutral">{job.employmentType.replace('_', ' ')}</Badge>
                      <Link
                        to={`/jobs/${job.slug}`}
                        className="inline-flex min-h-[36px] items-center rounded-[6px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                      >
                        View details
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
            <Pagination
              page={data.page}
              pageSize={data.pageSize}
              total={data.total}
              onPageChange={(p) => updateParam('page', String(p))}
            />
          </div>
        )}
      </main>
    </div>
  );
}
