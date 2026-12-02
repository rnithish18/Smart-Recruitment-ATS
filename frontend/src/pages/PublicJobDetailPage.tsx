import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { PublicHeader } from '../components/layout/PublicHeader';
import { Badge, ErrorState, Skeleton } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { formatSalaryRange, type PublicJobSummary } from './PublicHomePage';

interface PublicJobDetail extends PublicJobSummary {
  description: string;
  requirements: string;
}

export function PublicJobDetailPage() {
  const { slug } = useParams();
  const { user } = useAuth();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['public', 'job', slug],
    queryFn: () => apiRequest<{ job: PublicJobDetail }>(`/api/public/jobs/${slug}`),
    enabled: Boolean(slug),
  });

  const job = data?.job;
  const salary = job ? formatSalaryRange(job.salaryMin, job.salaryMax, job.salaryCurrency) : null;

  return (
    <div className="min-h-screen bg-[var(--color-canvas)]">
      <PublicHeader />

      <main className="mx-auto max-w-[900px] px-4 py-8 sm:px-6 space-y-6">
        <Link to="/jobs" className="text-[13px] font-medium text-[var(--color-accent)] hover:underline">
          Back to open jobs
        </Link>

        {isLoading && <Skeleton className="h-64 w-full" />}
        {isError && (
          <ErrorState
            message="This job could not be loaded or is no longer open."
            onRetry={() => refetch()}
          />
        )}

        {job && (
          <div className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--color-border)] pb-5">
              <div className="space-y-1.5">
                <p className="text-[13px] font-medium text-[var(--color-text-muted)]">
                  {job.companyName} · {job.department}
                </p>
                <h1 className="text-[24px] font-semibold text-[var(--color-text)]">{job.title}</h1>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Badge tone="neutral">{job.location}</Badge>
                  <Badge tone="info">{job.workMode}</Badge>
                  <Badge tone="neutral">{job.employmentType.replace('_', ' ')}</Badge>
                  {salary && <Badge tone="accent">{salary}</Badge>}
                </div>
              </div>

              {user?.role === 'CANDIDATE' ? (
                <Link
                  to={`/candidate/apply/${job.id}`}
                  className="inline-flex min-h-[44px] sm:min-h-[36px] items-center rounded-[6px] bg-[var(--color-accent)] px-5 text-[14px] font-medium text-white hover:bg-[var(--color-accent-hover)]"
                >
                  Apply for role
                </Link>
              ) : user ? null : (
                <Link
                  to="/login"
                  className="inline-flex min-h-[44px] sm:min-h-[36px] items-center rounded-[6px] bg-[var(--color-accent)] px-5 text-[14px] font-medium text-white hover:bg-[var(--color-accent-hover)]"
                >
                  Sign in to apply
                </Link>
              )}
            </div>

            <section className="space-y-2">
              <h2 className="text-[16px] font-semibold text-[var(--color-text)]">Role overview</h2>
              <p className="whitespace-pre-line text-[14px] text-[var(--color-text)]">
                {job.description}
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-[16px] font-semibold text-[var(--color-text)]">Requirements</h2>
              <p className="whitespace-pre-line text-[14px] text-[var(--color-text)]">
                {job.requirements}
              </p>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
