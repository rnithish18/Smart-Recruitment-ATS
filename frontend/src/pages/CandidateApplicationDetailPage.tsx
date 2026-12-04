import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { canTransitionStatus, type ApplicationStatus } from '@ats/shared';
import { ApplicationMessagesCard } from '../components/ApplicationMessagesCard';
import { CandidateShell } from '../components/layout/AppShell';
import {
  Button,
  CompanyTile,
  Dialog,
  ErrorState,
  Skeleton,
  StageBadge,
  useToast,
} from '../components/ui';
import { ApiClientError, apiRequest } from '../lib/api';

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
                  <div className="mt-1.5 flex items-center gap-2">
                    <StageBadge status={app.status} />
                    <span className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                      Submitted {new Date(app.submittedAt).toLocaleDateString('en-IN')}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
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
