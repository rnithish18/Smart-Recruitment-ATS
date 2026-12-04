import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, CheckCircle2, Lock, MousePointerClick } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { formatClosingCountdown, type PaginatedResponse } from '@ats/shared';
import { PublicHeader } from '../components/layout/PublicHeader';
import {
  Badge,
  BrandLogo,
  Button,
  CompanyTile,
  EmptyState,
  ErrorState,
  LaptopChecklistIllustration,
  Skeleton,
} from '../components/ui';
import { apiRequest } from '../lib/api';
import { usePageSeo } from '../lib/seo';

export interface PublicJobSummary {
  id: string;
  slug: string;
  title: string;
  department: string;
  location: string;
  workMode: string;
  employmentType: string;
  skills?: string[];
  minExperienceYears?: number | null;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  openingsCount: number;
  publishedAt: string | null;
  closingAt?: string | null;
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

const FEATURES = [
  {
    icon: CheckCircle2,
    title: 'Smart match (rule-based)',
    detail: 'Compare your listed skills and years against published job requirements.',
  },
  {
    icon: MousePointerClick,
    title: 'One-click apply',
    detail: 'Apply using your saved profile and latest resume with confirmation.',
  },
  {
    icon: BarChart3,
    title: 'Hiring analytics',
    detail: 'Real counts across stages, interview ratings, and time-to-hire medians.',
  },
  {
    icon: Lock,
    title: 'Secure uploads',
    detail: 'PDF and DOCX resumes verified by file signature and kept private.',
  },
];

export function PublicHomePage() {
  const [search, setSearch] = useState('');
  const navigate = useNavigate();

  usePageSeo({
    title: 'Open positions | Smart Recruitment ATS',
    description:
      'Browse published roles at hiring companies, apply with your saved profile, and track every stage through onboarding.',
    canonicalPath: '/',
  });

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['public', 'jobs', 'newest'],
    queryFn: () =>
      apiRequest<PaginatedResponse<PublicJobSummary> & { departments?: string[] }>(
        '/api/public/jobs?pageSize=6',
      ),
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

      {/* Slim brand gradient intro band */}
      <section
        className="border-b border-[var(--color-border)] text-white"
        style={{ background: 'var(--gradient-brand)' }}
      >
        <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 space-y-6">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex-1 space-y-4">
              <div className="max-w-[620px] space-y-2.5">
                <div className="flex items-center gap-3 py-1">
                  <BrandLogo alt="Smart Recruitment ATS" />
                  <p className="text-[12px] font-semibold uppercase tracking-wide text-white/95">
                    Hire smarter. Grow faster.
                  </p>
                </div>
                <h1 className="text-[28px] sm:text-[32px] font-semibold leading-tight text-white">
                  Open positions at hiring companies
                </h1>
                <p className="text-[14px] text-white/90">
                  Search published roles, submit your application cleanly, and track every stage
                  through onboarding.
                </p>
              </div>
              <form onSubmit={handleSearch} className="flex w-full max-w-[480px] flex-col gap-2 sm:flex-row">
                <input
                  type="search"
                  aria-label="Search open jobs"
                  placeholder="e.g. Backend Engineer, Engineering, Bengaluru"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="min-h-[44px] sm:min-h-[40px] flex-1 rounded-[10px] border border-white/30 bg-[var(--color-surface)] px-3.5 text-[14px] text-[var(--color-text)] placeholder:text-[var(--color-text-muted)]"
                />
                <Button
                  type="submit"
                  variant="secondary"
                  className="border-white bg-white !text-[#111A33] hover:bg-white/90"
                >
                  Search jobs
                </Button>
              </form>
            </div>

            <LaptopChecklistIllustration />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  className="rounded-[12px] border border-white/25 bg-[#0F1B3D]/35 px-4 py-3"
                >
                  <div className="flex items-center gap-2 text-[13px] font-semibold text-white">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{f.title}</span>
                  </div>
                  <p className="mt-1 text-[12px] text-white/90">{f.detail}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-[20px] font-semibold text-[var(--color-text)]">Newest openings</h2>
          <Link
            to="/jobs"
            className="text-[13px] font-medium text-[var(--color-primary)] hover:underline"
          >
            View all open roles
          </Link>
        </div>

        {isLoading && (
          <div className="grid gap-4 md:grid-cols-2">
            <Skeleton className="h-36 w-full" />
            <Skeleton className="h-36 w-full" />
          </div>
        )}

        {isError && (
          <ErrorState
            message="Could not load published positions right now."
            onRetry={() => refetch()}
          />
        )}

        {data && data.data.length === 0 && (
          <EmptyState
            illustration="search"
            message="No open positions are published at this moment."
          />
        )}

        {data && data.data.length > 0 && (
          <div className="grid gap-4 md:grid-cols-2">
            {data.data.map((job) => {
              const salary = formatSalaryRange(job.salaryMin, job.salaryMax, job.salaryCurrency);
              const countdown = formatClosingCountdown(job.closingAt);
              return (
                <div
                  key={job.id}
                  className="saas-card flex flex-col justify-between gap-4 p-5 transition-colors hover:border-[var(--color-primary)]"
                >
                  <div className="flex items-start gap-3.5">
                    <CompanyTile name={job.companyName} size="md" />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <Link
                        to={`/jobs/${job.slug}`}
                        className="block text-[16px] font-semibold text-[var(--color-text)] hover:text-[var(--color-primary)]"
                      >
                        {job.title}
                      </Link>
                      <p className="text-[13px] text-[var(--color-text-muted)]">
                        {job.companyName} · {job.department} · {job.location}
                      </p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <Badge tone="info">{job.workMode}</Badge>
                        <Badge tone="neutral">{job.employmentType.replace('_', ' ')}</Badge>
                        {salary && <Badge tone="neutral">{salary}</Badge>}
                        {countdown && (
                          <Badge tone={countdown.isClosingSoon ? 'warning' : 'outline'}>
                            {countdown.label}
                          </Badge>
                        )}
                      </div>
                      {job.skills && job.skills.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {job.skills.slice(0, 3).map((s) => (
                            <span
                              key={s}
                              className="rounded-full bg-[var(--color-sunken)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--color-text-muted)]"
                            >
                              {s}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center justify-end border-t border-[var(--color-border)] pt-3">
                    <Link
                      to={`/jobs/${job.slug}`}
                      className="text-[13px] font-medium text-[var(--color-primary)] hover:underline"
                    >
                      View details
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
