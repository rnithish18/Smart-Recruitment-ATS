import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import type { ApplicationStatus } from '@ats/shared';
import { StaffShell } from '../components/layout/AppShell';
import { EmptyState, ErrorState, StageBadge, TableSkeleton } from '../components/ui';
import { apiRequest } from '../lib/api';

interface HrDashboardData {
  newApplications: Array<{
    id: string;
    candidateName: string;
    jobTitle: string;
    submittedAt: string;
  }>;
  staleApplications: Array<{
    id: string;
    candidateName: string;
    jobTitle: string;
    status: ApplicationStatus;
    statusChangedAt: string;
  }>;
  upcomingInterviews: Array<{
    id: string;
    applicationId: string;
    candidateName: string;
    jobTitle: string;
    startsAt: string;
    timeZone: string;
    type: string;
  }>;
  missingFeedback: Array<{
    id: string;
    applicationId: string;
    candidateName: string;
    jobTitle: string;
    startsAt: string;
  }>;
  pendingOffers: Array<{
    id: string;
    applicationId: string;
    candidateName: string;
    jobTitle: string;
    issuedAt: string | null;
  }>;
}

export function HrDashboardPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['hr', 'dashboard'],
    queryFn: () => apiRequest<HrDashboardData>('/api/dashboard/hr'),
  });

  return (
    <StaffShell
      title="Needs attention"
      primaryAction={
        <Link
          to="/hr/jobs/new"
          className="inline-flex min-h-[36px] items-center rounded-[6px] bg-[var(--color-accent)] px-4 text-[14px] font-medium text-white hover:bg-[var(--color-accent-hover)]"
        >
          Create job
        </Link>
      }
    >
      {isLoading && <TableSkeleton rows={6} />}

      {isError && (
        <ErrorState message="Could not load the HR workspace." onRetry={() => refetch()} />
      )}

      {data && (
        <div className="space-y-8">
          <section className="space-y-3">
            <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
              New applications ({data.newApplications.length})
            </h2>
            {data.newApplications.length === 0 ? (
              <EmptyState message="All new applications have been reviewed." />
            ) : (
              <div className="divide-y divide-[var(--color-border)] rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)]">
                {data.newApplications.map((a) => (
                  <div
                    key={a.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
                  >
                    <div>
                      <p className="text-[14px] font-medium text-[var(--color-text)]">
                        {a.candidateName}
                      </p>
                      <p className="text-[13px] text-[var(--color-text-muted)]">{a.jobTitle}</p>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                        {new Date(a.submittedAt).toLocaleDateString('en-IN')}
                      </span>
                      <Link
                        to={`/hr/applications/${a.id}`}
                        className="text-[13px] font-medium text-[var(--color-accent)] hover:underline"
                      >
                        Review
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
              No stage change for 7+ days ({data.staleApplications.length})
            </h2>
            {data.staleApplications.length === 0 ? (
              <EmptyState message="No applications are waiting over 7 days." />
            ) : (
              <div className="divide-y divide-[var(--color-border)] rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)]">
                {data.staleApplications.map((a) => (
                  <div
                    key={a.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
                  >
                    <div>
                      <p className="text-[14px] font-medium text-[var(--color-text)]">
                        {a.candidateName}
                      </p>
                      <p className="text-[13px] text-[var(--color-text-muted)]">{a.jobTitle}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <StageBadge status={a.status} />
                      <Link
                        to={`/hr/applications/${a.id}`}
                        className="text-[13px] font-medium text-[var(--color-accent)] hover:underline"
                      >
                        Open
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <div className="grid gap-8 lg:grid-cols-2">
            <section className="space-y-3">
              <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                Missing interview feedback ({data.missingFeedback.length})
              </h2>
              {data.missingFeedback.length === 0 ? (
                <EmptyState message="All completed interviews have feedback." />
              ) : (
                <div className="divide-y divide-[var(--color-border)] rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)]">
                  {data.missingFeedback.map((iv) => (
                    <div
                      key={iv.id}
                      className="flex items-center justify-between gap-2 px-4 py-3"
                    >
                      <div>
                        <p className="text-[14px] font-medium text-[var(--color-text)]">
                          {iv.candidateName}
                        </p>
                        <p className="text-[13px] text-[var(--color-text-muted)]">{iv.jobTitle}</p>
                      </div>
                      <Link
                        to={`/hr/applications/${iv.applicationId}`}
                        className="text-[13px] font-medium text-[var(--color-accent)] hover:underline"
                      >
                        Add feedback
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-3">
              <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                Offers awaiting reply ({data.pendingOffers.length})
              </h2>
              {data.pendingOffers.length === 0 ? (
                <EmptyState message="No issued offers are awaiting a response." />
              ) : (
                <div className="divide-y divide-[var(--color-border)] rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)]">
                  {data.pendingOffers.map((o) => (
                    <div key={o.id} className="flex items-center justify-between gap-2 px-4 py-3">
                      <div>
                        <p className="text-[14px] font-medium text-[var(--color-text)]">
                          {o.candidateName}
                        </p>
                        <p className="text-[13px] text-[var(--color-text-muted)]">{o.jobTitle}</p>
                      </div>
                      <Link
                        to={`/hr/applications/${o.applicationId}`}
                        className="text-[13px] font-medium text-[var(--color-accent)] hover:underline"
                      >
                        View offer
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </StaffShell>
  );
}
