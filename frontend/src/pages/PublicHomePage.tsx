import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import type { PaginatedResponse } from '@ats/shared';
import { PublicHeader } from '../components/layout/PublicHeader';
import { Badge, Button, EmptyState, ErrorState, Skeleton } from '../components/ui';
import { apiRequest } from '../lib/api';

export interface PublicJobSummary {
  id: string;
  slug: string;
  title: string;
  department: string;
  location: string;
  workMode: string;
  employmentType: string;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  openingsCount: number;
  publishedAt: string | null;
  companyName: string;
}

export function formatSalaryRange(
  min: number | null,
  max: number | null,
  currency: string | null,
): string | null {
  if (min == null && max == null) return null;
  const cur = currency || 'INR';
  const fmt = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: cur,
    maximumFractionDigits: 0,
  });
  if (min != null && max != null) return `${fmt.format(min)} – ${fmt.format(max)}`;
  if (min != null) return `From ${fmt.format(min)}`;
  return `Up to ${fmt.format(max!)}`;
}

export function PublicHomePage() {
  const [search, setSearch] = useState('');
  const navigate = useNavigate();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['public', 'jobs', 'newest'],
    queryFn: () => apiRequest<PaginatedResponse<PublicJobSummary>>('/api/public/jobs?pageSize=6'),
  });

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (search.trim()) params.set('q', search.trim());
    navigate(`/jobs${params.toString() ? `?${params.toString()}` : ''}`);
  };

  return (
    <div className="min-h-screen bg-[var(--color-canvas)]">
      <PublicHeader />

      <main className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6 space-y-10">
        <section className="max-w-[680px] space-y-4">
          <h1 className="text-[28px] font-semibold leading-tight text-[var(--color-text)]">
            Open positions at hiring companies
          </h1>
          <p className="text-[14px] text-[var(--color-text-muted)]">
            Search published roles, submit your application, and track every stage through
            onboarding.
          </p>
          <form onSubmit={handleSearch} className="flex flex-col gap-2 sm:flex-row">
            <input
              type="search"
              aria-label="Search open jobs"
              placeholder="Search by job title, department, or city"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="min-h-[44px] sm:min-h-[36px] flex-1 rounded-[6px] border border-[var(--color-input-border)] bg-[var(--color-surface)] px-3 text-[14px] text-[var(--color-text)] placeholder:text-[var(--color-text-muted)]"
            />
            <Button type="submit" variant="primary">
              Search jobs
            </Button>
          </form>
        </section>

        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[16px] font-semibold text-[var(--color-text)]">Newest openings</h2>
            <Link
              to="/jobs"
              className="text-[13px] font-medium text-[var(--color-accent)] hover:underline"
            >
              View all open roles
            </Link>
          </div>

          {isLoading && (
            <div className="space-y-3">
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
            </div>
          )}

          {isError && (
            <ErrorState message="Could not load open jobs." onRetry={() => refetch()} />
          )}

          {data && data.data.length === 0 && (
            <EmptyState message="No open positions are published right now." />
          )}

          {data && data.data.length > 0 && (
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
                        {job.companyName} · {job.location} · {job.workMode.toLowerCase()} ·{' '}
                        {job.openingsCount} opening{job.openingsCount === 1 ? '' : 's'}
                        {salary ? ` · ${salary}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge tone="neutral">{job.employmentType.replace('_', ' ')}</Badge>
                      <Link
                        to={`/jobs/${job.slug}`}
                        className="text-[13px] font-medium text-[var(--color-accent)] hover:underline"
                      >
                        View role
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
