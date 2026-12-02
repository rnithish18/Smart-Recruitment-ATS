import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import type { ApplicationStatus } from '@ats/shared';
import { CandidateShell } from '../components/layout/AppShell';
import {
  Badge,
  EmptyState,
  ErrorState,
  Skeleton,
  StageBadge,
  Table,
} from '../components/ui';
import { apiRequest } from '../lib/api';

interface CandidateOverview {
  profileComplete: boolean;
  missingProfileFields: string[];
  applicationsCount: number;
  applications: Array<{
    id: string;
    jobTitle: string;
    companyName: string;
    status: ApplicationStatus;
    submittedAt: string;
    statusChangedAt: string;
  }>;
  upcomingInterviews: Array<{
    id: string;
    title: string;
    jobTitle: string;
    companyName: string;
    startsAt: string;
    timeZone: string;
    type: string;
  }>;
  pendingOffers: Array<{
    id: string;
    jobTitle: string;
    companyName: string;
    salary: number;
    currency: string;
    issuedAt: string | null;
  }>;
  pendingOnboardingTasks: number;
}

export function CandidateDashboardPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['candidate', 'overview'],
    queryFn: () => apiRequest<CandidateOverview>('/api/me/overview'),
  });

  return (
    <CandidateShell
      title="Candidate overview"
      primaryAction={
        <Link
          to="/jobs"
          className="inline-flex min-h-[36px] items-center rounded-[6px] bg-[var(--color-accent)] px-4 text-[14px] font-medium text-white hover:bg-[var(--color-accent-hover)]"
        >
          Browse open roles
        </Link>
      }
    >
      {isLoading && (
        <div className="space-y-4">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      )}

      {isError && (
        <ErrorState
          message="Could not load your candidate overview."
          onRetry={() => refetch()}
        />
      )}

      {data && (
        <div className="space-y-8">
          {!data.profileComplete && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[var(--color-warning)] bg-[var(--color-warning-soft)] px-4 py-3">
              <div>
                <p className="text-[14px] font-medium text-[var(--color-warning)]">
                  Complete your profile before applying
                </p>
                <p className="text-[13px] text-[var(--color-text)]">
                  Missing: {data.missingProfileFields.join(', ')}.
                </p>
              </div>
              <Link
                to="/candidate/profile"
                className="inline-flex min-h-[36px] items-center rounded-[6px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
              >
                Update profile
              </Link>
            </div>
          )}

          {data.pendingOffers.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                Pending offers ({data.pendingOffers.length})
              </h2>
              <div className="divide-y divide-[var(--color-border)] rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)]">
                {data.pendingOffers.map((offer) => (
                  <div
                    key={offer.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div>
                      <p className="text-[14px] font-medium text-[var(--color-text)]">
                        {offer.jobTitle} — {offer.companyName}
                      </p>
                      <p className="text-[13px] text-[var(--color-text-muted)] tabular-nums">
                        {new Intl.NumberFormat('en-IN', {
                          style: 'currency',
                          currency: offer.currency,
                          maximumFractionDigits: 0,
                        }).format(offer.salary)}
                      </p>
                    </div>
                    <Link
                      to={`/candidate/offers/${offer.id}`}
                      className="text-[13px] font-medium text-[var(--color-accent)] hover:underline"
                    >
                      Review offer
                    </Link>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                Recent applications ({data.applicationsCount})
              </h2>
              <Link
                to="/candidate/applications"
                className="text-[13px] font-medium text-[var(--color-accent)] hover:underline"
              >
                View all
              </Link>
            </div>
            {data.applications.length === 0 ? (
              <EmptyState
                message="You have not submitted any applications yet."
                action={
                  <Link
                    to="/jobs"
                    className="inline-flex min-h-[36px] items-center rounded-[6px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                  >
                    Find open jobs
                  </Link>
                }
              />
            ) : (
              <Table
                data={data.applications}
                rowKey={(row) => row.id}
                columns={[
                  { key: 'jobTitle', header: 'Role', render: (r) => r.jobTitle },
                  { key: 'companyName', header: 'Company', render: (r) => r.companyName },
                  {
                    key: 'status',
                    header: 'Stage',
                    render: (r) => <StageBadge status={r.status} />,
                  },
                  {
                    key: 'submittedAt',
                    header: 'Applied',
                    align: 'right',
                    render: (r) => new Date(r.submittedAt).toLocaleDateString('en-IN'),
                  },
                ]}
              />
            )}
          </section>

          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                Upcoming interviews
              </h2>
              {data.pendingOnboardingTasks > 0 && (
                <Badge tone="info">
                  {data.pendingOnboardingTasks} onboarding tasks pending
                </Badge>
              )}
            </div>
            {data.upcomingInterviews.length === 0 ? (
              <EmptyState message="No upcoming interviews scheduled right now." />
            ) : (
              <div className="divide-y divide-[var(--color-border)] rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)]">
                {data.upcomingInterviews.map((iv) => (
                  <div
                    key={iv.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
                  >
                    <div>
                      <p className="text-[14px] font-medium text-[var(--color-text)]">{iv.title}</p>
                      <p className="text-[13px] text-[var(--color-text-muted)]">
                        {iv.jobTitle} · {iv.companyName} · {iv.type}
                      </p>
                    </div>
                    <p className="text-[13px] text-[var(--color-text)] tabular-nums">
                      {new Date(iv.startsAt).toLocaleString('en-IN')} ({iv.timeZone})
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </CandidateShell>
  );
}
