import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { OfferStatus } from '@ats/shared';
import { CandidateShell } from '../components/layout/AppShell';
import {
  Badge,
  Button,
  Dialog,
  ErrorState,
  Skeleton,
  Textarea,
  useToast,
} from '../components/ui';
import { ApiClientError, apiRequest } from '../lib/api';

interface CandidateOfferDetail {
  id: string;
  applicationId: string;
  salary: number;
  currency: string;
  startDate: string;
  status: OfferStatus;
  letterSnapshot: string | null;
  issuedAt: string | null;
  respondedAt: string | null;
  application: {
    id: string;
    job: { title: string; department: string; company: { name: string } };
  };
}

export function CandidateOfferPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [confirmMode, setConfirmMode] = useState<'accept' | 'decline' | null>(null);
  const [declineReason, setDeclineReason] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['candidate', 'offer', id],
    queryFn: () => apiRequest<{ offer: CandidateOfferDetail }>(`/api/me/offers/${id}`),
    enabled: Boolean(id),
  });

  const offer = data?.offer;

  const acceptMutation = useMutation({
    mutationFn: () => apiRequest(`/api/me/offers/${id}/accept`, { method: 'POST' }),
    onSuccess: async () => {
      setConfirmMode(null);
      showToast('Offer accepted. Onboarding tasks are ready.');
      await queryClient.invalidateQueries({ queryKey: ['candidate'] });
      navigate('/candidate/onboarding');
    },
    onError: (err) => {
      setConfirmMode(null);
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Could not accept offer.');
    },
  });

  const declineMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/api/me/offers/${id}/decline`, {
        method: 'POST',
        body: JSON.stringify({ reason: declineReason.trim() || undefined }),
      }),
    onSuccess: async () => {
      setConfirmMode(null);
      showToast('Offer declined');
      await queryClient.invalidateQueries({ queryKey: ['candidate'] });
      navigate('/candidate/applications');
    },
    onError: (err) => {
      setConfirmMode(null);
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Could not decline offer.');
    },
  });

  return (
    <CandidateShell title={offer ? `Offer: ${offer.application.job.title}` : 'Offer letter'}>
      {isLoading && <Skeleton className="h-72 max-w-[760px]" />}
      {isError && <ErrorState message="Could not load offer letter." onRetry={() => refetch()} />}

      {offer && (
        <div className="max-w-[760px] space-y-6">
          {errorMsg && <ErrorState message={errorMsg} />}

          <div className="saas-card p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--color-border)] pb-4">
              <div>
                <p className="text-[13px] text-[var(--color-text-muted)]">
                  {offer.application.job.company.name} · {offer.application.job.department}
                </p>
                <p className="mt-1 text-[20px] font-semibold text-[var(--color-text)] tabular-nums">
                  {new Intl.NumberFormat('en-IN', {
                    style: 'currency',
                    currency: offer.currency,
                    maximumFractionDigits: 0,
                  }).format(offer.salary)}
                </p>
                <p className="text-[13px] text-[var(--color-text-muted)] tabular-nums">
                  Start date: {offer.startDate.slice(0, 10)}
                </p>
              </div>
              <Badge
                tone={
                  offer.status === 'ACCEPTED'
                    ? 'success'
                    : offer.status === 'DECLINED'
                      ? 'danger'
                      : 'accent'
                }
              >
                {offer.status}
              </Badge>
            </div>

            <pre className="whitespace-pre-wrap font-[var(--font-sans)] text-[14px] leading-relaxed text-[var(--color-text)] rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-4">
              {offer.letterSnapshot}
            </pre>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border)] pt-4">
              <a
                href={`/api/me/offers/${offer.id}/pdf`}
                className="inline-flex min-h-[38px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-4 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
              >
                Download offer PDF
              </a>

              {offer.status === 'ISSUED' && (
                <div className="flex items-center gap-2">
                  <Button variant="danger" onClick={() => setConfirmMode('decline')}>
                    Decline offer
                  </Button>
                  <Button variant="primary" onClick={() => setConfirmMode('accept')}>
                    Accept offer
                  </Button>
                </div>
              )}

              {offer.status === 'ACCEPTED' && (
                <Link
                  to="/candidate/onboarding"
                  className="text-[13px] font-medium text-[var(--color-accent)] hover:underline"
                >
                  Open onboarding checklist
                </Link>
              )}
            </div>
          </div>

          <Dialog
            open={confirmMode === 'accept'}
            onOpenChange={(o) => !o && setConfirmMode(null)}
            title={`Accept offer for ${offer.application.job.title}`}
            description="Confirming acceptance marks your application as Hired and opens your onboarding checklist."
          >
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="quiet" onClick={() => setConfirmMode(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                loading={acceptMutation.isPending}
                onClick={() => acceptMutation.mutate()}
              >
                Confirm acceptance
              </Button>
            </div>
          </Dialog>

          <Dialog
            open={confirmMode === 'decline'}
            onOpenChange={(o) => !o && setConfirmMode(null)}
            title={`Decline offer for ${offer.application.job.title}`}
            description="Declining an offer ends this application."
          >
            <div className="space-y-4">
              <Textarea
                label="Reason (optional)"
                rows={3}
                value={declineReason}
                onChange={(e) => setDeclineReason(e.target.value)}
              />
              <div className="flex justify-end gap-2">
                <Button variant="quiet" onClick={() => setConfirmMode(null)}>
                  Cancel
                </Button>
                <Button
                  variant="danger"
                  loading={declineMutation.isPending}
                  onClick={() => declineMutation.mutate()}
                >
                  Confirm decline
                </Button>
              </div>
            </div>
          </Dialog>
        </div>
      )}
    </CandidateShell>
  );
}
