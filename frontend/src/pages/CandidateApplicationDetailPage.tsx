import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Circle, Download } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { canTransitionStatus, type ApplicationStatus } from '@ats/shared';
import { ApplicationMessagesCard } from '../components/ApplicationMessagesCard';
import { CandidateShell } from '../components/layout/AppShell';
import {
  Badge,
  Button,
  CompanyTile,
  Dialog,
  ErrorState,
  Skeleton,
  StageBadge,
  useToast,
} from '../components/ui';
import { ApiClientError, apiRequest } from '../lib/api';
import { formatSalaryRange } from './PublicHomePage';

interface CandidateAppDetail {
  id: string;
  status: ApplicationStatus;
  version: number;
  coverNote: string | null;
  submittedAt: string;
  job: {
    id: string;
    slug: string;
    title: string;
    location: string;
    department: string;
    workMode?: string;
    employmentType?: string;
    salaryMin?: number | null;
    salaryMax?: number | null;
    salaryCurrency?: string | null;
    companyName: string;
  };
  resume: { id: string; originalName: string };
  offerId: string | null;
  offerStatus: string | null;
  history: Array<{
    id: string;
    fromStatus: ApplicationStatus | null;
    toStatus: ApplicationStatus;
    createdAt: string;
  }>;
}

const STAGE_STEPS: Array<{ key: ApplicationStatus; label: string }> = [
  { key: 'APPLIED', label: 'Applied' },
  { key: 'SCREENING', label: 'Under review' },
  { key: 'INTERVIEW', label: 'Interview' },
  { key: 'SELECTED', label: 'Shortlisted' },
  { key: 'OFFERED', label: 'Offered' },
  { key: 'HIRED', label: 'Hired' },
];

const nextStepSummary: Record<ApplicationStatus, string> = {
  APPLIED: 'Your application is queued for initial review by the hiring team.',
  SCREENING: 'The recruiting team is reviewing your qualifications.',
  INTERVIEW: 'You are in the interview stage. Check your Interviews page for scheduled times.',
  SELECTED: 'You have been selected. The hiring team is preparing your offer.',
  OFFERED: 'An offer letter is ready for your review and response.',
  HIRED: 'You accepted the offer. Complete your candidate tasks on the Onboarding page.',
  REJECTED: 'This application has concluded.',
  WITHDRAWN: 'You withdrew this application.',
};

export function CandidateApplicationDetailPage() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['candidate', 'application', id],
    queryFn: () => apiRequest<{ application: CandidateAppDetail }>(`/api/me/applications/${id}`),
    enabled: Boolean(id),
  });

  const app = data?.application;

  const withdrawMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/api/me/applications/${id}/withdraw`, {
        method: 'POST',
        body: JSON.stringify({ version: app!.version }),
      }),
    onSuccess: async () => {
      setConfirmWithdraw(false);
      showToast('Application withdrawn');
      await queryClient.invalidateQueries({ queryKey: ['candidate'] });
    },
    onError: (err) => {
      setConfirmWithdraw(false);
      setActionError(err instanceof ApiClientError ? err.message : 'Could not withdraw.');
    },
  });

  return (
    <CandidateShell title={app?.job.title ?? 'Application details'}>
      <div className="mb-4">
        <Link
          to="/candidate/applications"
          className="text-[13px] font-medium text-[var(--color-primary)] hover:underline"
        >
          Back to applications
        </Link>
      </div>

      {isLoading && <Skeleton className="h-64 max-w-[760px]" />}
      {isError && (
        <ErrorState message="Could not load application details." onRetry={() => refetch()} />
      )}

      {app && (
        <div className="max-w-[760px] space-y-6">
          {actionError && <ErrorState message={actionError} />}

          <div className="saas-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3.5">
                <CompanyTile name={app.job.companyName} size="md" />
                <div>
                  <p className="text-[13px] text-[var(--color-text-muted)]">
                    {app.job.companyName} · {app.job.department} · {app.job.location}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <StageBadge status={app.status} />
                    {formatSalaryRange(
                      app.job.salaryMin ?? null,
                      app.job.salaryMax ?? null,
                      app.job.salaryCurrency ?? null,
                    ) && (
                      <Badge tone="violet">
                        {formatSalaryRange(
                          app.job.salaryMin ?? null,
                          app.job.salaryMax ?? null,
                          app.job.salaryCurrency ?? null,
                        )}
                      </Badge>
                    )}
                    <span className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                      Submitted {new Date(app.submittedAt).toLocaleDateString('en-IN')}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={`/api/me/applications/${app.id}/pdf`}
                  download
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                >
                  <Download className="h-4 w-4 text-[var(--color-primary)]" />
                  Download details
                </a>
                {app.offerId && app.offerStatus === 'ISSUED' && (
                  <Link
                    to={`/candidate/offers/${app.offerId}`}
                    className="inline-flex min-h-[38px] items-center rounded-[10px] px-4 text-[13px] font-medium text-white"
                    style={{ background: 'var(--gradient-brand)' }}
                  >
                    Review offer
                  </Link>
                )}
                {canTransitionStatus(app.status, 'WITHDRAWN', 'CANDIDATE') && (
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => setConfirmWithdraw(true)}
                  >
                    Withdraw application
                  </Button>
                )}
              </div>
            </div>
            <p className="text-[14px] text-[var(--color-text)]">{nextStepSummary[app.status]}</p>

            {/* Visual stage stepper */}
            <nav aria-label="Application stage progression" className="border-t border-[var(--color-border)] pt-4">
              {(() => {
                const currentIdx = STAGE_STEPS.findIndex((s) => s.key === app.status);
                const isStopped = app.status === 'REJECTED' || app.status === 'WITHDRAWN';
                return (
                  <ol className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
                    {STAGE_STEPS.map((st, idx) => {
                      const reached = !isStopped && (idx < currentIdx || app.status === 'HIRED');
                      const active = !isStopped && idx === currentIdx;
                      return (
                        <li
                          key={st.key}
                          className={`flex items-center gap-2 rounded-[10px] border px-3 py-2 text-[12px] ${
                            reached
                              ? 'border-[var(--color-success)]/35 bg-[var(--color-success-soft)] text-[var(--color-success)] font-medium'
                              : active
                                ? 'border-[var(--color-primary)] bg-[var(--color-accent-soft)] text-[var(--color-primary)] font-semibold'
                                : 'border-[var(--color-border)] bg-[var(--color-canvas)] text-[var(--color-text-muted)]'
                          }`}
                        >
                          {reached ? (
                            <Check className="h-3.5 w-3.5 shrink-0" />
                          ) : (
                            <Circle className="h-3.5 w-3.5 shrink-0" />
                          )}
                          <span className="truncate">{st.label}</span>
                        </li>
                      );
                    })}
                  </ol>
                );
              })()}
            </nav>
          </div>

          <section className="space-y-3">
            <h2 className="text-[16px] font-semibold text-[var(--color-text)]">Stage history</h2>
            <ol className="saas-card space-y-3 p-5">
              {app.history.map((item, idx) => {
                const isCurrent = idx === app.history.length - 1;
                return (
                  <li key={item.id} className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${
                          isCurrent ? 'bg-[var(--color-primary)]' : 'bg-[var(--color-border)]'
                        }`}
                      />
                      <StageBadge status={item.toStatus} />
                      {isCurrent && (
                        <span className="text-[12px] font-medium text-[var(--color-primary)]">
                          Current stage
                        </span>
                      )}
                    </div>
                    <span className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                      {new Date(item.createdAt).toLocaleString('en-IN')}
                    </span>
                  </li>
                );
              })}
            </ol>
          </section>

          <ApplicationMessagesCard mode="candidate" applicationId={app.id} />

          <Dialog
            open={confirmWithdraw}
            onOpenChange={setConfirmWithdraw}
            title={`Withdraw application for ${app.job.title}`}
            description="Withdrawing is final and cancels any scheduled interviews for this role."
          >
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="quiet" onClick={() => setConfirmWithdraw(false)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                loading={withdrawMutation.isPending}
                onClick={() => withdrawMutation.mutate()}
              >
                Withdraw application
              </Button>
            </div>
          </Dialog>
        </div>
      )}
    </CandidateShell>
  );
}
