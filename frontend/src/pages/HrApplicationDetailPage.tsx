import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  OFFER_ESIGNATURE_NOTICE,
  getAllowedTransitions,
  REJECTION_REASON_LABELS,
  RejectionReasonCodeSchema,
  type ApplicationStatus,
  type RejectionReasonCode,
} from '@ats/shared';
import { ApplicationMessagesCard } from '../components/ApplicationMessagesCard';
import { ApplicationScorecardsSection } from '../components/ApplicationScorecardsSection';
import { MessageTemplatePickerDialog } from '../components/MessageTemplatePickerDialog';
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
import { useLanguage } from '../context/LanguageContext';
import { ApiClientError, apiRequest } from '../lib/api';
import { copyTextToClipboard } from '../lib/clipboard';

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
        notes: string | null;
        notesCleared?: boolean;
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
      signedByName?: string | null;
      signedAt?: string | null;
      signatureStatement?: string | null;
      signatureAudits?: Array<{
        id: string;
        action: string;
        typedName: string;
        statement: string;
        createdAt: string;
      }>;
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
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab');
  const validTabs = ['overview', 'interviews', 'offer', 'activity', 'messages', 'references'];
  const defaultTab = initialTab && validTabs.includes(initialTab) ? initialTab : 'overview';
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { t } = useLanguage();

  const [refereeName, setRefereeName] = useState('');
  const [refereeEmail, setRefereeEmail] = useState('');
  const [refRelationship, setRefRelationship] = useState('');
  const [refExpiresDays, setRefExpiresDays] = useState('7');
  const [lastShareUrl, setLastShareUrl] = useState<string | null>(null);
  const [refError, setRefError] = useState<string | null>(null);
  const [cancelRefTarget, setCancelRefTarget] = useState<{ id: string; refereeName: string } | null>(
    null,
  );

  const referencesQuery = useQuery({
    queryKey: ['hr', 'application-references', id],
    queryFn: () =>
      apiRequest<{
        data: Array<{
          id: string;
          refereeName: string;
          refereeEmail: string;
          relationship: string;
          status: string;
          expiresAt: string;
          refereeConsentConfirmed: boolean;
          refereeConsentAt: string | null;
          feedbackText: string | null;
          respondedAt: string | null;
          createdAt: string;
        }>;
      }>(`/api/applications/${id}/reference-requests`),
    enabled: Boolean(id),
  });

  const createRefMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ shareUrl: string }>(`/api/applications/${id}/reference-requests`, {
        method: 'POST',
        body: JSON.stringify({
          refereeName: refereeName.trim(),
          refereeEmail: refereeEmail.trim(),
          relationship: refRelationship.trim(),
          expiresInDays: Math.min(30, Math.max(1, Number(refExpiresDays) || 7)),
        }),
      }),
    onSuccess: async (res) => {
      setRefereeName('');
      setRefereeEmail('');
      setRefRelationship('');
      setLastShareUrl(res.shareUrl);
      setRefError(null);
      await queryClient.invalidateQueries({ queryKey: ['hr', 'application-references', id] });
      showToast(t('references.createdToast'));
    },
    onError: (err) => {
      setRefError(err instanceof ApiClientError ? err.message : 'Could not request reference.');
    },
  });

  const cancelRefMutation = useMutation({
    mutationFn: (requestId: string) =>
      apiRequest(`/api/reference-requests/${requestId}/cancel`, {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    onSuccess: async () => {
      setCancelRefTarget(null);
      await queryClient.invalidateQueries({ queryKey: ['hr', 'application-references', id] });
      showToast(t('references.cancelledToast'));
    },
  });

  const [actionError, setActionError] = useState<string | null>(null);
  const [stageNote, setStageNote] = useState('');
  const [stageTemplateTarget, setStageTemplateTarget] = useState<'stage' | 'reject' | null>(null);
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
      setStageNote('');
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
              defaultValue={defaultTab}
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
                        <div className="flex flex-wrap justify-end gap-2">
                          <Link
                            to={`/hr/interviews?proposeAppId=${encodeURIComponent(app.id)}`}
                            className="inline-flex min-h-[38px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-4 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                          >
                            Propose time slots
                          </Link>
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
                            </div>
                          ))}
                        </div>
                      )}
                      <ApplicationScorecardsSection applicationId={app.id} />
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
                      {app.offer.signedByName && (
                        <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-3.5 text-[13px] space-y-1">
                          <p className="font-semibold text-[var(--color-text)]">
                            {t('esign.sectionTitle')}
                          </p>
                          <p className="text-[var(--color-text)]">
                            {t('esign.signedBy')}: {app.offer.signedByName}
                            {app.offer.signedAt &&
                              ` · ${new Date(app.offer.signedAt).toLocaleString('en-IN')}`}
                          </p>
                          <p className="text-[12px] text-[var(--color-text-muted)]">
                            {app.offer.signatureStatement ?? OFFER_ESIGNATURE_NOTICE}
                          </p>
                        </div>
                      )}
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
                {
                  value: 'references',
                  label: `${t('references.title')} (${referencesQuery.data?.data.length ?? 0})`,
                  content: (
                    <div className="space-y-5">
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          createRefMutation.mutate();
                        }}
                        className="saas-card p-5 space-y-4"
                      >
                        <div>
                          <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                            {t('references.title')}
                          </h2>
                          <p className="text-[12px] text-[var(--color-text-muted)]">
                            {t('references.subtitle')}
                          </p>
                        </div>
                        {refError && <ErrorState message={refError} />}
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Input
                            label={t('references.refereeName')}
                            required
                            value={refereeName}
                            onChange={(e) => setRefereeName(e.target.value)}
                          />
                          <Input
                            label={t('references.refereeEmail')}
                            type="email"
                            required
                            value={refereeEmail}
                            onChange={(e) => setRefereeEmail(e.target.value)}
                          />
                          <Input
                            label={t('references.relationship')}
                            required
                            value={refRelationship}
                            onChange={(e) => setRefRelationship(e.target.value)}
                          />
                          <Input
                            label={t('references.expiresDays')}
                            type="number"
                            min={1}
                            max={30}
                            value={refExpiresDays}
                            onChange={(e) => setRefExpiresDays(e.target.value)}
                          />
                        </div>
                        <div className="flex justify-end">
                          <Button type="submit" variant="primary" size="sm" loading={createRefMutation.isPending}>
                            {t('references.createBtn')}
                          </Button>
                        </div>
                      </form>

                      {lastShareUrl && (
                        <div className="rounded-[12px] border border-[var(--color-primary)]/35 bg-[var(--color-accent-soft)]/30 p-4 space-y-2">
                          <p className="text-[13px] font-medium text-[var(--color-text)]">
                            Expiring referee link (also recorded in outbound notifications):
                          </p>
                          <div className="flex flex-wrap items-center gap-2">
                            <code
                              data-testid="reference-share-url"
                              className="rounded border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1 font-mono text-[12px] select-all"
                            >
                              {lastShareUrl}
                            </code>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={async () => {
                                const ok = await copyTextToClipboard(lastShareUrl);
                                if (ok) showToast(t('references.copiedToast'));
                              }}
                            >
                              {t('references.copyLink')}
                            </Button>
                          </div>
                        </div>
                      )}

                      {referencesQuery.data && referencesQuery.data.data.length === 0 ? (
                        <EmptyState illustration="clipboard" message={t('references.empty')} />
                      ) : (
                        <div className="space-y-3">
                          {(referencesQuery.data?.data ?? []).map((reqItem) => (
                            <div key={reqItem.id} className="saas-card p-4 space-y-2 text-[13px]">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <p className="font-semibold text-[var(--color-text)]">
                                    {reqItem.refereeName} ({reqItem.relationship})
                                  </p>
                                  <p className="text-[12px] text-[var(--color-text-muted)]">
                                    {reqItem.refereeEmail} · Expires{' '}
                                    {new Date(reqItem.expiresAt).toLocaleDateString('en-IN')}
                                  </p>
                                </div>
                                <div className="flex items-center gap-2">
                                  <Badge
                                    tone={
                                      reqItem.status === 'SUBMITTED'
                                        ? 'success'
                                        : reqItem.status === 'PENDING'
                                          ? 'info'
                                          : 'neutral'
                                    }
                                  >
                                    {reqItem.status}
                                  </Badge>
                                  {reqItem.status === 'PENDING' && (
                                    <Button
                                      type="button"
                                      variant="quiet"
                                      size="sm"
                                      onClick={() =>
                                        setCancelRefTarget({
                                          id: reqItem.id,
                                          refereeName: reqItem.refereeName,
                                        })
                                      }
                                    >
                                      {t('references.cancelBtn')}
                                    </Button>
                                  )}
                                </div>
                              </div>
                              {reqItem.feedbackText && (
                                <div className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-3 space-y-1">
                                  <p className="text-[var(--color-text)]">{reqItem.feedbackText}</p>
                                  <p className="text-[11px] text-[var(--color-text-muted)]">
                                    Consent confirmed{' '}
                                    {reqItem.refereeConsentAt
                                      ? new Date(reqItem.refereeConsentAt).toLocaleString('en-IN')
                                      : ''}
                                  </p>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ),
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

              <div className="space-y-3 pt-1">
                {nextForward && (
                  <div className="space-y-2">
                    <Textarea
                      label={t('msgTemplates.stageNoteLabel')}
                      rows={2}
                      maxLength={1000}
                      value={stageNote}
                      placeholder={t('msgTemplates.stageNotePlaceholder')}
                      onChange={(e) => setStageNote(e.target.value)}
                    />
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        variant="quiet"
                        size="sm"
                        className="min-h-[34px]"
                        onClick={() => setStageTemplateTarget('stage')}
                      >
                        {t('msgTemplates.insertBtn')}
                      </Button>
                    </div>
                    <Button
                      variant="primary"
                      className="w-full"
                      loading={transitionMutation.isPending}
                      onClick={() =>
                        transitionMutation.mutate({
                          toStatus: nextForward,
                          ...(stageNote.trim() ? { reason: stageNote.trim() } : {}),
                        })
                      }
                    >
                      {ACTION_LABELS[nextForward] ?? `Move to ${nextForward}`}
                    </Button>
                  </div>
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
          <div className="space-y-2">
            <Textarea
              label="Internal note (optional)"
              rows={3}
              maxLength={1000}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Strong background, but role requires deeper database tuning experience"
            />
            {app && (
              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="min-h-[34px]"
                  onClick={() => setStageTemplateTarget('reject')}
                >
                  {t('msgTemplates.insertBtn')}
                </Button>
              </div>
            )}
          </div>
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

      <Dialog
        open={cancelRefTarget !== null}
        onOpenChange={(open) => !open && setCancelRefTarget(null)}
        title={t('references.cancelBtn')}
        description={
          cancelRefTarget
            ? `Cancel pending reference link for ${cancelRefTarget.refereeName}`
            : undefined
        }
      >
        <div className="flex justify-end gap-2">
          <Button type="button" variant="quiet" onClick={() => setCancelRefTarget(null)}>
            {t('chat.cancel')}
          </Button>
          <Button
            type="button"
            variant="danger"
            loading={cancelRefMutation.isPending}
            onClick={() => cancelRefTarget && cancelRefMutation.mutate(cancelRefTarget.id)}
          >
            {t('references.cancelBtn')}
          </Button>
        </div>
      </Dialog>
      {app && (
        <MessageTemplatePickerDialog
          open={stageTemplateTarget !== null}
          onOpenChange={(open) => !open && setStageTemplateTarget(null)}
          applicationId={app.id}
          target="stageNote"
          defaultCategory={stageTemplateTarget === 'reject' ? 'POLITE_REJECTION' : 'ALL'}
          onInsert={(draft) => {
            if (stageTemplateTarget === 'reject') {
              setRejectReason(draft.slice(0, 1000));
            } else {
              setStageNote(draft.slice(0, 1000));
            }
            showToast(t('msgTemplates.insertedToast'));
          }}
        />
      )}
    </StaffShell>
  );
}
