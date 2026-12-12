import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  REFERRAL_RELATIONSHIPS,
  createReferralSchema,
  type PaginatedResponse,
  type ReferralRelationship,
  type ReferralStatus,
} from '@ats/shared';
import { CandidateShell } from '../components/layout/AppShell';
import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  Select,
  Skeleton,
  Table,
  Textarea,
  useToast,
  type BadgeTone,
} from '../components/ui';
import { useLanguage } from '../context/LanguageContext';
import { ApiClientError, apiRequest } from '../lib/api';

interface ReferralJobOption {
  id: string;
  slug: string;
  title: string;
  companyName: string;
  location: string;
}

interface CandidateReferralRow {
  id: string;
  jobId: string;
  jobSlug: string;
  jobTitle: string;
  companyName: string;
  referredName: string;
  referredEmail: string;
  relationship: ReferralRelationship;
  note: string | null;
  consentConfirmed: boolean;
  consentConfirmedAt: string;
  status: ReferralStatus;
  linkedApplicationId: string | null;
  createdAt: string;
}

const statusToneMap: Record<ReferralStatus, BadgeTone> = {
  SUBMITTED: 'info',
  APPLIED: 'violet',
  HIRED: 'success',
  WITHDRAWN: 'neutral',
};

export function CandidateReferralsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { t } = useLanguage();

  const [jobId, setJobId] = useState('');
  const [referredName, setReferredName] = useState('');
  const [referredEmail, setReferredEmail] = useState('');
  const [relationship, setRelationship] = useState<ReferralRelationship>(REFERRAL_RELATIONSHIPS[0]);
  const [note, setNote] = useState('');
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [withdrawTarget, setWithdrawTarget] = useState<CandidateReferralRow | null>(null);

  const jobsQuery = useQuery({
    queryKey: ['public', 'jobs', 'referral-options'],
    queryFn: () =>
      apiRequest<PaginatedResponse<ReferralJobOption>>('/api/public/jobs?pageSize=50'),
  });

  const referralsQuery = useQuery({
    queryKey: ['candidate', 'referrals'],
    queryFn: () => apiRequest<{ data: CandidateReferralRow[] }>('/api/me/referrals'),
  });

  const relationshipLabels: Record<ReferralRelationship, string> = useMemo(
    () => ({
      'Former colleague': t('referrals.relationshipFormerColleague'),
      Classmate: t('referrals.relationshipClassmate'),
      'Project teammate': t('referrals.relationshipProjectTeammate'),
      'Professional contact': t('referrals.relationshipProfessionalContact'),
    }),
    [t],
  );

  const statusLabels: Record<ReferralStatus, string> = useMemo(
    () => ({
      SUBMITTED: t('referrals.statusSubmitted'),
      APPLIED: t('referrals.statusApplied'),
      HIRED: t('referrals.statusHired'),
      WITHDRAWN: t('referrals.statusWithdrawn'),
    }),
    [t],
  );

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ referral: CandidateReferralRow }>('/api/me/referrals', {
        method: 'POST',
        body: JSON.stringify({
          jobId,
          referredName: referredName.trim(),
          referredEmail: referredEmail.trim(),
          relationship,
          note: note.trim() ? note.trim() : undefined,
          consentConfirmed: true,
        }),
      }),
    onSuccess: async () => {
      setReferredName('');
      setReferredEmail('');
      setNote('');
      setConsentConfirmed(false);
      setFormError(null);
      await queryClient.invalidateQueries({ queryKey: ['candidate', 'referrals'] });
      showToast(t('referrals.submittedToast'));
    },
    onError: (err) => {
      setFormError(err instanceof ApiClientError ? err.message : t('referrals.loadError'));
    },
  });

  const withdrawMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ id: string; status: ReferralStatus }>(`/api/me/referrals/${id}`, {
        method: 'DELETE',
      }),
    onSuccess: async () => {
      setWithdrawTarget(null);
      await queryClient.invalidateQueries({ queryKey: ['candidate', 'referrals'] });
      showToast(t('referrals.withdrawnToast'));
    },
    onError: (err) => {
      showToast(err instanceof ApiClientError ? err.message : t('referrals.loadError'), 'error');
    },
  });

  const openJobs = jobsQuery.data?.data ?? [];
  const referrals = referralsQuery.data?.data ?? [];
  const selectedJobId = jobId || openJobs[0]?.id || '';

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!consentConfirmed) {
      setFormError(t('referrals.consentRequired'));
      return;
    }

    const parsed = createReferralSchema.safeParse({
      jobId: selectedJobId,
      referredName: referredName.trim(),
      referredEmail: referredEmail.trim(),
      relationship,
      note: note.trim() ? note.trim() : undefined,
      consentConfirmed,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? t('referrals.consentRequired'));
      return;
    }

    setFormError(null);
    if (selectedJobId !== jobId) {
      setJobId(selectedJobId);
    }
    createMutation.mutate();
  };

  return (
    <CandidateShell title={t('referrals.pageTitle')} fullWidth>
      <div className="space-y-6">
        <section
          className="rounded-[16px] border border-[var(--color-border)] px-6 py-5"
          style={{ background: 'var(--gradient-header-wash)' }}
        >
          <h2 className="text-[18px] font-semibold text-[var(--color-text)]">
            {t('referrals.formTitle')}
          </h2>
          <p className="mt-1 text-[13px] text-[var(--color-text-muted)]">
            {t('referrals.subtitle')}
          </p>
        </section>

        <section className="saas-card p-6">
          {jobsQuery.isLoading ? (
            <Skeleton className="h-44 w-full" />
          ) : jobsQuery.isError ? (
            <ErrorState message={t('referrals.loadError')} onRetry={() => jobsQuery.refetch()} />
          ) : openJobs.length === 0 ? (
            <EmptyState illustration="search" message={t('referrals.noOpenJobs')} />
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {formError && <ErrorState message={formError} />}
              <div className="grid gap-4 md:grid-cols-2">
                <Select
                  label={t('referrals.selectJob')}
                  value={selectedJobId}
                  onValueChange={setJobId}
                  placeholder={t('referrals.selectJobPlaceholder')}
                  options={openJobs.map((j) => ({
                    value: j.id,
                    label: `${j.title} — ${j.companyName}`,
                  }))}
                />
                <Select
                  label={t('referrals.relationship')}
                  value={relationship}
                  onValueChange={(v) => setRelationship(v as ReferralRelationship)}
                  options={REFERRAL_RELATIONSHIPS.map((rel) => ({
                    value: rel,
                    label: relationshipLabels[rel],
                  }))}
                />
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <Input
                  label={t('referrals.referredName')}
                  required
                  value={referredName}
                  onChange={(e) => setReferredName(e.target.value)}
                />
                <Input
                  label={t('referrals.referredEmail')}
                  type="email"
                  required
                  value={referredEmail}
                  onChange={(e) => setReferredEmail(e.target.value)}
                />
              </div>

              <Textarea
                label={t('referrals.note')}
                rows={3}
                maxLength={500}
                placeholder={t('referrals.notePlaceholder')}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />

              <Checkbox
                label={t('referrals.consentLabel')}
                checked={consentConfirmed}
                onCheckedChange={setConsentConfirmed}
              />

              <div className="flex justify-end">
                <Button
                  type="submit"
                  variant="primary"
                  loading={createMutation.isPending}
                >
                  {createMutation.isPending ? t('referrals.submitting') : t('referrals.submit')}
                </Button>
              </div>
            </form>
          )}
        </section>

        <section className="saas-card p-6 space-y-4">
          <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
            {t('referrals.listTitle')}
          </h2>

          {referralsQuery.isLoading && <Skeleton className="h-32 w-full" />}
          {referralsQuery.isError && (
            <ErrorState message={t('referrals.loadError')} onRetry={() => referralsQuery.refetch()} />
          )}
          {referralsQuery.data && referrals.length === 0 && (
            <EmptyState illustration="clipboard" message={t('referrals.empty')} />
          )}
          {referrals.length > 0 && (
            <Table
              data={referrals}
              rowKey={(r) => r.id}
              columns={[
                {
                  key: 'jobTitle',
                  header: t('referrals.tableRole'),
                  render: (r) => (
                    <div>
                      <p className="font-medium text-[var(--color-text)]">{r.jobTitle}</p>
                      <p className="text-[12px] text-[var(--color-text-muted)]">{r.companyName}</p>
                    </div>
                  ),
                },
                {
                  key: 'referredName',
                  header: t('referrals.tableContact'),
                  render: (r) => (
                    <div>
                      <p className="font-medium text-[var(--color-text)]">{r.referredName}</p>
                      <p className="text-[12px] text-[var(--color-text-muted)]">{r.referredEmail}</p>
                    </div>
                  ),
                },
                {
                  key: 'relationship',
                  header: t('referrals.tableRelationship'),
                  render: (r) => relationshipLabels[r.relationship] ?? r.relationship,
                },
                {
                  key: 'status',
                  header: t('referrals.tableStatus'),
                  render: (r) => (
                    <Badge tone={statusToneMap[r.status]}>{statusLabels[r.status]}</Badge>
                  ),
                },
                {
                  key: 'actions',
                  header: t('referrals.tableActions'),
                  align: 'right',
                  render: (r) =>
                    r.status === 'SUBMITTED' ? (
                      <Button
                        type="button"
                        variant="quiet"
                        size="sm"
                        onClick={() => setWithdrawTarget(r)}
                      >
                        {t('referrals.withdraw')}
                      </Button>
                    ) : (
                      '—'
                    ),
                },
              ]}
            />
          )}
        </section>
      </div>

      <Dialog
        open={withdrawTarget !== null}
        onOpenChange={(open) => !open && setWithdrawTarget(null)}
        title={t('referrals.withdrawConfirmTitle')}
        description={
          withdrawTarget
            ? `${t('referrals.withdrawConfirmDesc')} ${withdrawTarget.referredName}`
            : undefined
        }
      >
        <div className="flex justify-end gap-2">
          <Button type="button" variant="quiet" onClick={() => setWithdrawTarget(null)}>
            {t('chat.cancel')}
          </Button>
          <Button
            type="button"
            variant="danger"
            loading={withdrawMutation.isPending}
            onClick={() => withdrawTarget && withdrawMutation.mutate(withdrawTarget.id)}
          >
            {t('referrals.withdraw')}
          </Button>
        </div>
      </Dialog>
    </CandidateShell>
  );
}
