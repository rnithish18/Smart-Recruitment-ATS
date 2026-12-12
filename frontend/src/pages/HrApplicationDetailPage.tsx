import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import {
  getAllowedTransitions,
  REJECTION_REASON_LABELS,
  RejectionReasonCodeSchema,
  type ApplicationStatus,
  type RejectionReasonCode,
} from '@ats/shared';
import { ApplicationMessagesCard } from '../components/ApplicationMessagesCard';
import { StaffShell } from '../components/layout/AppShell';
import {
  Badge,
  Button,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  PersonAvatar,
  ProfileLinksBar,
  Select,
  Skeleton,
  StageBadge,
  Tabs,
  Textarea,
  useToast,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { ApiClientError, apiRequest } from '../lib/api';

interface ApplicationDetailResponse {
  application: {
    id: string;
    status: ApplicationStatus;
    version: number;
    coverNote: string | null;
    submittedAt: string;
    job: { id: string; title: string; department: string; location: string };
    candidate: {
      id: string;
      fullName: string;
      email: string;
      photoUrl?: string | null;
      candidateProfile: {
        phone: string | null;
        city: string | null;
        headline: string | null;
        yearsExperience: number | null;
        skills: string[];
        linkedinUrl?: string | null;
        githubUrl?: string | null;
        leetcodeUrl?: string | null;
        hackerrankUrl?: string | null;
        kaggleUrl?: string | null;
        portfolioUrl?: string | null;
        otherLinkLabel?: string | null;
        otherLinkUrl?: string | null;
      } | null;
    };
    resume: { id: string; originalName: string; sizeBytes: number };
    referralSource?: {
      id: string;
      referrerName: string;
      relationship: string;
      consentConfirmedAt: string;
      createdAt: string;
    } | null;
    history: Array<{
      id: string;
      fromStatus: ApplicationStatus | null;
      toStatus: ApplicationStatus;
      reason: string | null;
      createdAt: string;
      actor: { fullName: string; roleCode: string };
    }>;
    interviews: Array<{
      id: string;
      title: string;
      type: string;
      status: string;
      startsAt: string;
      timeZone: string;
      feedback: Array<{
        id: string;
        rating: number;
        recommendation: string;
        notes: string;
        author: { fullName: string };
      }>;
    }>;
    offer: {
      id: string;
      status: string;
      salary: number;
      currency: string;
      startDate: string;
      pdfKey: string | null;
    } | null;
  };
  activity: Array<{
    id: string;
    action: string;
    createdAt: string;
    actor: { fullName: string } | null;
  }>;
}

interface ApprovedTemplate {
  id: string;
  name: string;
  status: string;
}

const ACTION_LABELS: Partial<Record<ApplicationStatus, string>> = {
  SCREENING: 'Move to screening',
  INTERVIEW: 'Move to interview',
  SELECTED: 'Select candidate',
};

export function HrApplicationDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [actionError, setActionError] = useState<string | null>(null);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReasonCode, setRejectReasonCode] = useState<RejectionReasonCode>('ROLE_FILLED');
  const [rejectReason, setRejectReason] = useState('');

  // Offer draft form state
  const [templateId, setTemplateId] = useState('');
  const [salary, setSalary] = useState('1500000');
  const [currency, setCurrency] = useState('INR');
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().slice(0, 10);
  });

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['hr', 'application', id],
    queryFn: () => apiRequest<ApplicationDetailResponse>(`/api/applications/${id}`),
    enabled: Boolean(id),
  });

  const templatesQuery = useQuery({
    queryKey: ['hr', 'offer-templates'],
    queryFn: () => apiRequest<{ data: ApprovedTemplate[] }>('/api/offer-templates'),
  });

  const approvedTemplates = (templatesQuery.data?.data ?? []).filter(
    (t) => t.status === 'APPROVED',
  );

  const app = data?.application;

  const transitionMutation = useMutation({
    mutationFn: (vars: {
      toStatus: ApplicationStatus;
      reason?: string;
      rejectionReasonCode?: RejectionReasonCode;
    }) =>
      apiRequest(`/api/applications/${id}/transitions`, {
        method: 'POST',
        body: JSON.stringify({
          toStatus: vars.toStatus,
          version: app!.version,
          reason: vars.reason,
          ...(vars.rejectionReasonCode
            ? { rejectionReasonCode: vars.rejectionReasonCode }
            : {}),
        }),
      }),
    onSuccess: async (_res, vars) => {
      setActionError(null);
      setRejectOpen(false);
      setRejectReason('');
      showToast(`Application moved to ${vars.toStatus}`);
      await queryClient.invalidateQueries({ queryKey: ['hr', 'application', id] });
      await queryClient.invalidateQueries({ queryKey: ['hr', 'pipeline'] });
    },
    onError: async (err) => {
      setRejectOpen(false);
      setActionError(err instanceof ApiClientError ? err.message : 'Action failed.');
      if (err instanceof ApiClientError && err.status === 409) {
        await queryClient.invalidateQueries({ queryKey: ['hr', 'application', id] });
      }
    },
  });

  const createOfferMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/api/applications/${id}/offers`, {
        method: 'POST',
        body: JSON.stringify({
          templateId: templateId || approvedTemplates[0]?.id,
          salary: Number(salary),
          currency,
          startDate,
        }),
      }),
    onSuccess: async () => {
      setActionError(null);
      showToast('Draft offer created');
      await queryClient.invalidateQueries({ queryKey: ['hr', 'application', id] });
      await queryClient.invalidateQueries({ queryKey: ['hr', 'offers'] });
    },
    onError: (err) => {
      setActionError(err instanceof ApiClientError ? err.message : 'Could not create offer.');
    },
  });

  const issueOfferMutation = useMutation({
    mutationFn: (offerId: string) => apiRequest(`/api/offers/${offerId}/issue`, { method: 'POST' }),
    onSuccess: async () => {
      setActionError(null);
      showToast('Offer issued and candidate notified');
      await queryClient.invalidateQueries({ queryKey: ['hr', 'application', id] });
      await queryClient.invalidateQueries({ queryKey: ['hr', 'offers'] });
      await queryClient.invalidateQueries({ queryKey: ['hr', 'pipeline'] });
    },
    onError: (err) => {
      setActionError(err instanceof ApiClientError ? err.message : 'Could not issue offer.');
    },
  });

  const allowed = app && user ? getAllowedTransitions(app.status, user.role) : [];
  const nextForward = allowed.find((s) => s !== 'REJECTED');
  const canReject = allowed.includes('REJECTED');

  return (
    <StaffShell
      title={app ? app.candidate.fullName : 'Candidate detail'}
      primaryAction={
        <Link
          to="/hr/pipeline"
          className="inline-flex min-h-[38px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
        >
          Back to pipeline
        </Link>
      }
    >
      {isLoading && <Skeleton className="h-96 w-full" />}
      {isError && (
        <ErrorState message="Could not load application details." onRetry={() => refetch()} />
      )}

      {app && (
        <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
          <div className="min-w-0 space-y-6">
            {actionError && <ErrorState message={actionError} />}

            <Tabs
              items={[
                {
                  value: 'overview',
                  label: 'Overview',
                  content: (
                    <div className="space-y-6">
                      <div className="saas-card p-5 space-y-4">
                        <div className="flex items-start gap-3.5">
                          <PersonAvatar
                            name={app.candidate.fullName}
                            size="lg"
                            photoUrl={app.candidate.photoUrl}
                          />
                          <div className="min-w-0 space-y-1">
                            <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                              Candidate profile
                            </h2>
                            <p className="text-[14px] text-[var(--color-text)]">
                              {app.candidate.candidateProfile?.headline ?? 'No headline provided'}
                            </p>
                            <p className="text-[13px] text-[var(--color-text-muted)]">
                              {app.candidate.candidateProfile?.city ?? 'City not set'} ·{' '}
                              {app.candidate.candidateProfile?.yearsExperience ?? 0} years experience
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {(app.candidate.candidateProfile?.skills ?? []).map((skill) => (
                            <Badge key={skill} tone="neutral">
                              {skill}
                            </Badge>
                          ))}
                        </div>
                        <ProfileLinksBar links={app.candidate.candidateProfile} />
                      </div>

                      <div className="saas-card p-5 space-y-2">
                        <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                          Cover note
                        </h2>
                        <p className="whitespace-pre-line text-[14px] text-[var(--color-text)]">
                          {app.coverNote || 'No cover note submitted.'}
                        </p>
                      </div>

                      {app.referralSource && (
                        <div className="saas-card p-5 space-y-1.5" data-testid="referral-source-card">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                              Referral source
                            </h2>
                            <Badge tone="info">{app.referralSource.relationship}</Badge>
                          </div>
                          <p className="text-[14px] text-[var(--color-text)]">
                            Referred by {app.referralSource.referrerName} ({app.referralSource.relationship}) with candidate consent recorded.
                          </p>
                        </div>
                      )}
                    </div>
                  ),
                },
                {
                  value: 'interviews',
                  label: `Interviews (${app.interviews.length})`,
                  content: (
                    <div className="space-y-4">
                      {app.status === 'INTERVIEW' && (
                        <div className="flex justify-end">
                          <Link
                            to="/hr/interviews"
                            className="inline-flex min-h-[38px] items-center rounded-[10px] px-4 text-[13px] font-medium text-white"
                            style={{ background: 'var(--gradient-brand)' }}
                          >
                            Manage interviews
                          </Link>
                        </div>
                      )}
                      {app.interviews.length === 0 ? (
                        <EmptyState message="No interviews scheduled for this application." />
                      ) : (
                        <div className="space-y-3">
                          {app.interviews.map((iv) => (
                            <div
                              key={iv.id}
                              className="saas-card p-4 space-y-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-[14px] font-medium text-[var(--color-text)]">
                                  {iv.title}
                                </p>
                                <Badge tone="neutral">{iv.status}</Badge>
                              </div>
                              <p className="text-[13px] text-[var(--color-text-muted)] tabular-nums">
                                {new Date(iv.startsAt).toLocaleString('en-IN')} ({iv.timeZone}) ·{' '}
                                {iv.type}
                              </p>
                              {iv.feedback.map((fb) => (
                                <div
                                  key={fb.id}
                                  className="border-t border-[var(--color-border)] pt-2 text-[13px]"
                                >
                                  <p className="font-medium text-[var(--color-text)]">
                                    {fb.author.fullName}: {fb.rating}/5 ({fb.recommendation})
                                  </p>
                                  <p className="text-[var(--color-text-muted)]">{fb.notes}</p>
                                </div>
                              ))}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ),
                },
                {
                  value: 'offer',
                  label: 'Offer',
                  content: app.offer ? (
                    <div className="saas-card p-5 space-y-4">
                      <div className="flex items-center justify-between">
                        <p className="text-[15px] font-semibold text-[var(--color-text)]">
                          Offer ({app.offer.status})
                        </p>
                        <Badge tone="accent">{app.offer.status}</Badge>
                      </div>
                      <p className="text-[14px] text-[var(--color-text)] tabular-nums">
                        {new Intl.NumberFormat('en-IN', {
                          style: 'currency',
                          currency: app.offer.currency,
                          maximumFractionDigits: 0,
                        }).format(app.offer.salary)}{' '}
                        · Start {app.offer.startDate.slice(0, 10)}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {app.offer.status === 'DRAFT' && (
                          <Button
                            variant="primary"
                            loading={issueOfferMutation.isPending}
                            onClick={() => issueOfferMutation.mutate(app.offer!.id)}
                          >
                            Issue offer
                          </Button>
                        )}
                        {app.offer.pdfKey && (
                          <a
                            href={`/api/offers/${app.offer.id}/pdf`}
                            className="inline-flex min-h-[38px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-4 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                          >
                            Download PDF
                          </a>
                        )}
                      </div>
                    </div>
                  ) : app.status === 'SELECTED' ? (
                    <div className="saas-card max-w-[520px] p-5 space-y-4">
                      <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                        Create offer draft
                      </h2>
                      {approvedTemplates.length === 0 ? (
                        <EmptyState message="An approved offer template is required before creating an offer." />
                      ) : (
                        <>
                          <Select
                            label="Approved template"
                            value={templateId || approvedTemplates[0]!.id}
                            onValueChange={setTemplateId}
                            options={approvedTemplates.map((t) => ({
                              value: t.id,
                              label: t.name,
                            }))}
                          />
                          <div className="grid gap-3 sm:grid-cols-2">
                            <Input
                              label="Annual salary"
                              type="number"
                              value={salary}
                              onChange={(e) => setSalary(e.target.value)}
                            />
                            <Input
                              label="Currency"
                              value={currency}
                              onChange={(e) => setCurrency(e.target.value)}
                            />
                          </div>
                          <Input
                            label="Start date"
                            type="date"
                            value={startDate}
                            onChange={(e) => setStartDate(e.target.value)}
                          />
                          <Button
                            variant="primary"
                            loading={createOfferMutation.isPending}
                            onClick={() => createOfferMutation.mutate()}
                          >
                            Create draft offer
                          </Button>
                        </>
                      )}
                    </div>
                  ) : (
                    <EmptyState message="Select the candidate after interview feedback to create an offer." />
                  ),
                },
                {
                  value: 'activity',
                  label: 'Activity',
                  content: (
                    <div className="saas-card divide-y divide-[var(--color-border)]">
                      {app.history.map((h) => (
                        <div
                          key={h.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px]"
                        >
                          <div>
                            <p className="text-[var(--color-text)]">
                              <span className="font-medium">{h.actor.fullName}</span> moved stage{' '}
                              {h.fromStatus ? `${h.fromStatus} to ` : 'to '}
                              <span className="font-medium">{h.toStatus}</span>
                            </p>
                            {h.reason && (
                              <p className="text-[12px] text-[var(--color-text-muted)]">
                                Reason: {h.reason}
                              </p>
                            )}
                          </div>
                          <span className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                            {new Date(h.createdAt).toLocaleString('en-IN')}
                          </span>
                        </div>
                      ))}
                    </div>
                  ),
                },
                {
                  value: 'messages',
                  label: 'Messages',
                  content: <ApplicationMessagesCard mode="staff" applicationId={app.id} />,
                },
              ]}
            />
          </div>

          <aside className="space-y-4">
            <div className="saas-card p-5 space-y-4">
              <div>
                <p className="text-[12px] font-medium uppercase tracking-wide text-[var(--color-text-muted)]">
                  Current stage
                </p>
                <div className="mt-1.5 flex items-center justify-between">
                  <StageBadge status={app.status} />
                  <span className="font-mono-id text-[var(--color-text-muted)]">
                    v{app.version}
                  </span>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                {nextForward && (
                  <Button
                    variant="primary"
                    className="w-full"
                    loading={transitionMutation.isPending}
                    onClick={() => transitionMutation.mutate({ toStatus: nextForward })}
                  >
                    {ACTION_LABELS[nextForward] ?? `Move to ${nextForward}`}
                  </Button>
                )}
                {canReject && (
                  <Button
                    variant="danger"
                    className="w-full"
                    onClick={() => {
                      setRejectReasonCode('ROLE_FILLED');
                      setRejectReason('');
                      setRejectOpen(true);
                    }}
                  >
                    Reject application
                  </Button>
                )}
              </div>

              <div className="border-t border-[var(--color-border)] pt-4 space-y-2 text-[13px]">
                <p className="font-medium text-[var(--color-text)]">{app.job.title}</p>
                <p className="text-[var(--color-text-muted)]">
                  {app.job.department} · {app.job.location}
                </p>
                <p className="text-[var(--color-text)]">{app.candidate.email}</p>
                {app.candidate.candidateProfile?.phone && (
                  <p className="text-[var(--color-text-muted)]">
                    {app.candidate.candidateProfile.phone}
                  </p>
                )}
                <a
                  href={`/api/applications/${app.id}/resume`}
                  className="inline-flex min-h-[38px] w-full items-center justify-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                >
                  Download resume ({Math.round(app.resume.sizeBytes / 1024)} KB)
                </a>
              </div>
            </div>
          </aside>
        </div>
      )}

      <Dialog
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        title={`Reject ${app?.candidate.fullName ?? ''}`}
        description="Select a fixed reason category and optional internal note. The candidate receives a neutral outcome update."
      >
        <div className="space-y-4">
          <Select
            label="Reason category"
            value={rejectReasonCode}
            onValueChange={(v) => setRejectReasonCode(v as RejectionReasonCode)}
            options={RejectionReasonCodeSchema.options.map((code) => ({
              value: code,
              label: REJECTION_REASON_LABELS[code],
            }))}
          />
          <Textarea
            label="Internal note (optional)"
            rows={3}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="e.g. Strong background, but role requires deeper database tuning experience"
          />
          <div className="flex justify-end gap-2">
            <Button variant="quiet" onClick={() => setRejectOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={transitionMutation.isPending}
              onClick={() =>
                transitionMutation.mutate({
                  toStatus: 'REJECTED',
                  rejectionReasonCode: rejectReasonCode,
                  ...(rejectReason.trim() ? { reason: rejectReason.trim() } : {}),
                })
              }
            >
              Reject application
            </Button>
          </div>
        </div>
      </Dialog>
    </StaffShell>
  );
}
