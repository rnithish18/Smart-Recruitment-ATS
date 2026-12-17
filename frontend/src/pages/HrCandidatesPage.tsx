import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { ApplicationStatus, PaginatedResponse, ReferralStatus } from '@ats/shared';
import { StaffShell } from '../components/layout/AppShell';
import {
  Badge,
  Button,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  Pagination,
  PersonAvatar,
  StageBadge,
  Table,
  TableSkeleton,
  Tabs,
  Textarea,
  useToast,
  type BadgeTone,
} from '../components/ui';
import { useLanguage } from '../context/LanguageContext';
import { ApiClientError, apiRequest } from '../lib/api';

interface CandidateRow {
  id: string;
  fullName: string;
  email: string;
  city: string | null;
  headline: string | null;
  yearsExperience: number | null;
  skills: string[];
  photoUrl?: string | null;
  applicationsCount: number;
  latestApplication: {
    id: string;
    jobTitle: string;
    status: ApplicationStatus;
  } | null;
}

interface CompanyReferralRow {
  id: string;
  jobId: string;
  jobTitle: string;
  department: string;
  referrerName: string;
  referredName: string;
  referredEmail: string;
  relationship: string;
  note: string | null;
  consentConfirmed: boolean;
  consentConfirmedAt: string;
  status: ReferralStatus;
  linkedApplicationId: string | null;
  createdAt: string;
}

interface OptedInTalentRow {
  candidateId: string;
  fullName: string;
  email: string;
  city: string | null;
  headline: string | null;
  yearsExperience: number | null;
  skills: string[];
  photoUrl?: string | null;
  optedInAt: string | null;
  savedEntryId: string | null;
  savedTags: string[];
  savedNotes: string | null;
}

interface SavedTalentPoolRow {
  id: string;
  candidateId: string;
  fullName: string;
  email: string;
  city: string | null;
  headline: string | null;
  yearsExperience: number | null;
  skills: string[];
  photoUrl?: string | null;
  tags: string[];
  notes: string | null;
  savedByName: string;
  createdAt: string;
}

const referralStatusTone: Record<ReferralStatus, BadgeTone> = {
  SUBMITTED: 'info',
  APPLIED: 'violet',
  HIRED: 'success',
  WITHDRAWN: 'neutral',
};

export function HrCandidatesPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { t } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const q = searchParams.get('q') ?? '';
  const page = Number(searchParams.get('page') ?? 1) || 1;
  const tabParam = searchParams.get('tab');
  const activeTab =
    tabParam === 'referrals' ? 'referrals' : tabParam === 'talent-pool' ? 'talent-pool' : 'applicants';

  const [poolSearch, setPoolSearch] = useState('');
  const [saveTarget, setSaveTarget] = useState<OptedInTalentRow | null>(null);
  const [poolTagsInput, setPoolTagsInput] = useState('');
  const [poolNotesInput, setPoolNotesInput] = useState('');
  const [removeTarget, setRemoveTarget] = useState<SavedTalentPoolRow | null>(null);

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (!value) next.delete(key);
    else next.set(key, value);
    if (key !== 'page') next.delete('page');
    setSearchParams(next);
  };

  const queryStr = new URLSearchParams({
    ...(q ? { q } : {}),
    page: String(page),
    pageSize: '20',
  }).toString();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['hr', 'candidates', queryStr],
    queryFn: () => apiRequest<PaginatedResponse<CandidateRow>>(`/api/candidates?${queryStr}`),
  });

  const referralsQuery = useQuery({
    queryKey: ['hr', 'referrals'],
    queryFn: () => apiRequest<{ data: CompanyReferralRow[] }>('/api/referrals'),
    enabled: activeTab === 'referrals',
  });

  const savedPoolQuery = useQuery({
    queryKey: ['hr', 'talent-pool'],
    queryFn: () => apiRequest<{ data: SavedTalentPoolRow[] }>('/api/talent-pool'),
    enabled: activeTab === 'talent-pool',
  });

  const discoverPoolQuery = useQuery({
    queryKey: ['hr', 'talent-pool', 'candidates', poolSearch],
    queryFn: () =>
      apiRequest<{ data: OptedInTalentRow[] }>(
        `/api/talent-pool/candidates${poolSearch.trim() ? `?${new URLSearchParams({ q: poolSearch.trim() }).toString()}` : ''}`,
      ),
    enabled: activeTab === 'talent-pool',
  });

  const savePoolMutation = useMutation({
    mutationFn: (vars: { candidateId: string; tags: string[]; notes?: string }) =>
      apiRequest('/api/talent-pool', {
        method: 'POST',
        body: JSON.stringify(vars),
      }),
    onSuccess: async () => {
      setSaveTarget(null);
      setPoolTagsInput('');
      setPoolNotesInput('');
      await queryClient.invalidateQueries({ queryKey: ['hr', 'talent-pool'] });
      await queryClient.refetchQueries({ queryKey: ['hr', 'talent-pool'] }, { cancelRefetch: true });
      showToast(t('talentPool.savedToast'));
    },
    onError: (err) => {
      showToast(err instanceof ApiClientError ? err.message : 'Could not save candidate.', 'error');
    },
  });

  const removePoolMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/api/talent-pool/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      setRemoveTarget(null);
      await queryClient.invalidateQueries({ queryKey: ['hr', 'talent-pool'] });
      await queryClient.refetchQueries({ queryKey: ['hr', 'talent-pool'] }, { cancelRefetch: true });
      showToast(t('talentPool.removedToast'));
    },
    onError: (err) => {
      showToast(err instanceof ApiClientError ? err.message : 'Could not remove entry.', 'error');
    },
  });

  const applicantsView = (
    <div className="space-y-4">
      <div className="saas-card p-4">
        <label htmlFor="cand-search" className="block text-[13px] font-medium text-[var(--color-text)]">
          Search applicants by name, email, or skill
        </label>
        <input
          id="cand-search"
          type="search"
          placeholder="e.g. Asha, PostgreSQL, React"
          value={q}
          onChange={(e) => updateParam('q', e.target.value)}
          className="mt-1.5 min-h-[44px] sm:min-h-[36px] w-full max-w-[460px] rounded-[10px] border border-[var(--color-input-border)] bg-[var(--color-surface)] px-3 text-[14px]"
        />
      </div>

      {isLoading && <TableSkeleton rows={6} />}
      {isError && <ErrorState message="Could not load candidates." onRetry={() => refetch()} />}
      {data && data.data.length === 0 && (
        <EmptyState message="No applicants match your search." />
      )}

      {data && data.data.length > 0 && (
        <div>
          <Table
            data={data.data}
            rowKey={(r) => r.id}
            onRowClick={(r) => {
              if (r.latestApplication) {
                navigate(`/hr/applications/${r.latestApplication.id}`);
              }
            }}
            columns={[
              {
                key: 'fullName',
                header: 'Candidate',
                render: (r) => (
                  <div className="flex items-center gap-3">
                    <PersonAvatar name={r.fullName} size="sm" photoUrl={r.photoUrl} />
                    <div>
                      <p className="font-medium">{r.fullName}</p>
                      <p className="text-[12px] text-[var(--color-text-muted)]">{r.email}</p>
                    </div>
                  </div>
                ),
              },
              {
                key: 'headline',
                header: 'Headline',
                render: (r) => r.headline ?? '—',
              },
              {
                key: 'skills',
                header: 'Skills',
                render: (r) => (
                  <div className="flex flex-wrap gap-1">
                    {r.skills.slice(0, 3).map((s) => (
                      <Badge key={s} tone="neutral">
                        {s}
                      </Badge>
                    ))}
                  </div>
                ),
              },
              {
                key: 'latest',
                header: 'Latest application',
                render: (r) =>
                  r.latestApplication ? (
                    <div className="flex items-center gap-2">
                      <span className="text-[13px]">{r.latestApplication.jobTitle}</span>
                      <StageBadge status={r.latestApplication.status} />
                    </div>
                  ) : (
                    '—'
                  ),
              },
              {
                key: 'yearsExperience',
                header: 'Experience',
                align: 'right',
                render: (r) => (r.yearsExperience != null ? `${r.yearsExperience}y` : '—'),
              },
            ]}
          />
          <Pagination
            page={data.page}
            pageSize={data.pageSize}
            total={data.total}
            onPageChange={(p) => updateParam('page', String(p))}
          />
        </div>
      )}
    </div>
  );

  const referralsList = referralsQuery.data?.data ?? [];

  const referralsView = (
    <div className="space-y-4">
      <div className="saas-card p-4">
        <h2 className="text-[15px] font-semibold text-[var(--color-text)]">
          {t('hrReferrals.title')}
        </h2>
        <p className="mt-1 text-[13px] text-[var(--color-text-muted)]">
          {t('hrReferrals.subtitle')}
        </p>
      </div>

      {referralsQuery.isLoading && <TableSkeleton rows={4} />}
      {referralsQuery.isError && (
        <ErrorState
          message={t('referrals.loadError')}
          onRetry={() => referralsQuery.refetch()}
        />
      )}
      {referralsQuery.data && referralsList.length === 0 && (
        <EmptyState illustration="clipboard" message={t('hrReferrals.empty')} />
      )}
      {referralsList.length > 0 && (
        <Table
          data={referralsList}
          rowKey={(r) => r.id}
          columns={[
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
              key: 'jobTitle',
              header: t('referrals.tableRole'),
              render: (r) => (
                <div>
                  <p className="font-medium text-[var(--color-text)]">{r.jobTitle}</p>
                  <p className="text-[12px] text-[var(--color-text-muted)]">{r.department}</p>
                </div>
              ),
            },
            {
              key: 'referrerName',
              header: t('hrReferrals.referrerCol'),
              render: (r) => (
                <div>
                  <p className="font-medium text-[var(--color-text)]">{r.referrerName}</p>
                  <p className="text-[12px] text-[var(--color-text-muted)]">
                    {r.relationship} · {t('hrReferrals.consentLabel')}
                  </p>
                </div>
              ),
            },
            {
              key: 'status',
              header: t('referrals.tableStatus'),
              render: (r) => <Badge tone={referralStatusTone[r.status]}>{r.status}</Badge>,
            },
            {
              key: 'linkedApplicationId',
              header: t('referrals.tableActions'),
              align: 'right',
              render: (r) =>
                r.linkedApplicationId ? (
                  <Link
                    to={`/hr/applications/${r.linkedApplicationId}`}
                    className="text-[13px] font-medium text-[var(--color-primary)] hover:underline"
                  >
                    {t('hrReferrals.viewApplication')}
                  </Link>
                ) : (
                  '—'
                ),
            },
          ]}
        />
      )}
    </div>
  );

  const savedPool = savedPoolQuery.data?.data ?? [];
  const discoveredPool = discoverPoolQuery.data?.data ?? [];

  const talentPoolView = (
    <div className="space-y-6">
      <div className="saas-card p-5 space-y-3">
        <div>
          <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
            {t('talentPool.title')}
          </h2>
          <p className="text-[12px] text-[var(--color-text-muted)]">{t('talentPool.subtitle')}</p>
        </div>

        {savedPoolQuery.isLoading && <TableSkeleton rows={3} />}
        {savedPoolQuery.isError && (
          <ErrorState
            message={t('talentPool.loadError')}
            onRetry={() => savedPoolQuery.refetch()}
          />
        )}
        {savedPoolQuery.data && savedPool.length === 0 && (
          <EmptyState illustration="clipboard" message={t('talentPool.savedEmpty')} />
        )}
        {savedPool.length > 0 && (
          <div className="divide-y divide-[var(--color-border)] rounded-[12px] border border-[var(--color-border)]">
            {savedPool.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-[13px]"
              >
                <div className="flex items-start gap-3">
                  <PersonAvatar name={entry.fullName} size="sm" photoUrl={entry.photoUrl} />
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[var(--color-text)]">{entry.fullName}</span>
                      <Badge tone="success">{t('talentPool.savedBadge')}</Badge>
                      {entry.tags.map((tg) => (
                        <Badge key={tg} tone="info">
                          {tg}
                        </Badge>
                      ))}
                    </div>
                    <p className="text-[12px] text-[var(--color-text-muted)]">
                      {entry.headline ?? entry.email}
                      {entry.city ? ` · ${entry.city}` : ''}
                    </p>
                    {entry.notes && (
                      <p className="text-[12px] text-[var(--color-text)]">{entry.notes}</p>
                    )}
                  </div>
                </div>
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  onClick={() => setRemoveTarget(entry)}
                >
                  {t('talentPool.removeBtn')}
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="saas-card p-5 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="text-[15px] font-semibold text-[var(--color-text)]">
              {t('talentPool.discoverTitle')}
            </h3>
          </div>
          <div className="w-full max-w-[320px]">
            <Input
              label={t('talentPool.searchPlaceholder')}
              value={poolSearch}
              onChange={(e) => setPoolSearch(e.target.value)}
            />
          </div>
        </div>

        {discoverPoolQuery.isLoading && <TableSkeleton rows={3} />}
        {discoverPoolQuery.isError && (
          <ErrorState
            message={t('talentPool.loadError')}
            onRetry={() => discoverPoolQuery.refetch()}
          />
        )}
        {discoverPoolQuery.data && discoveredPool.length === 0 && (
          <EmptyState illustration="search" message={t('talentPool.discoverEmpty')} />
        )}
        {discoveredPool.length > 0 && (
          <div className="divide-y divide-[var(--color-border)] rounded-[12px] border border-[var(--color-border)]">
            {discoveredPool.map((cand) => (
              <div
                key={cand.candidateId}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-[13px]"
              >
                <div className="flex items-start gap-3">
                  <PersonAvatar name={cand.fullName} size="sm" photoUrl={cand.photoUrl} />
                  <div className="space-y-1">
                    <p className="font-semibold text-[var(--color-text)]">{cand.fullName}</p>
                    <p className="text-[12px] text-[var(--color-text-muted)]">
                      {cand.headline ?? 'Candidate'}
                      {cand.city ? ` · ${cand.city}` : ''}
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {cand.skills.slice(0, 4).map((s) => (
                        <Badge key={s} tone="neutral">
                          {s}
                        </Badge>
                      ))}
                    </div>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setPoolTagsInput(cand.savedTags.join(', '));
                    setPoolNotesInput(cand.savedNotes ?? '');
                    setSaveTarget(cand);
                  }}
                >
                  {cand.savedEntryId ? t('talentPool.savedBadge') : t('talentPool.saveBtn')}
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <StaffShell
      title="Candidates"
      fullWidth
      primaryAction={
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/hr/assessments"
            className="inline-flex min-h-[38px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
          >
            {t('nav.assessments')}
          </Link>
          <a
            href={`/api/candidates/export.csv${q ? `?${new URLSearchParams({ q }).toString()}` : ''}`}
            className="inline-flex min-h-[38px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
          >
            Export CSV
          </a>
        </div>
      }
    >
      <Tabs
        value={activeTab}
        onValueChange={(nextTab) => {
          const next = new URLSearchParams(searchParams);
          if (nextTab === 'referrals' || nextTab === 'talent-pool') next.set('tab', nextTab);
          else next.delete('tab');
          next.delete('page');
          setSearchParams(next);
        }}
        items={[
          { value: 'applicants', label: t('hrReferrals.tabApplicants'), content: applicantsView },
          { value: 'referrals', label: t('hrReferrals.tabReferrals'), content: referralsView },
          { value: 'talent-pool', label: t('talentPool.tab'), content: talentPoolView },
        ]}
      />

      <Dialog
        open={saveTarget !== null}
        onOpenChange={(open) => !open && setSaveTarget(null)}
        title={saveTarget ? `${t('talentPool.saveBtn')}: ${saveTarget.fullName}` : t('talentPool.saveBtn')}
        description={t('talentPool.subtitle')}
      >
        <div className="space-y-4">
          <Input
            label={t('talentPool.tagsLabel')}
            placeholder="e.g. Backend, PostgreSQL"
            value={poolTagsInput}
            onChange={(e) => setPoolTagsInput(e.target.value)}
          />
          <Textarea
            label={t('talentPool.notesLabel')}
            rows={3}
            value={poolNotesInput}
            onChange={(e) => setPoolNotesInput(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="quiet" onClick={() => setSaveTarget(null)}>
              {t('chat.cancel')}
            </Button>
            <Button
              type="button"
              variant="primary"
              loading={savePoolMutation.isPending}
              onClick={() => {
                if (!saveTarget) return;
                const tags = poolTagsInput
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean)
                  .slice(0, 10);
                savePoolMutation.mutate({
                  candidateId: saveTarget.candidateId,
                  tags,
                  notes: poolNotesInput.trim() || undefined,
                });
              }}
            >
              {t('talentPool.saveBtn')}
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={removeTarget !== null}
        onOpenChange={(open) => !open && setRemoveTarget(null)}
        title={t('talentPool.removeConfirmTitle')}
        description={
          removeTarget ? `${t('talentPool.removeConfirmDesc')} ${removeTarget.fullName}` : undefined
        }
      >
        <div className="flex justify-end gap-2">
          <Button type="button" variant="quiet" onClick={() => setRemoveTarget(null)}>
            {t('chat.cancel')}
          </Button>
          <Button
            type="button"
            variant="danger"
            loading={removePoolMutation.isPending}
            onClick={() => removeTarget && removePoolMutation.mutate(removeTarget.id)}
          >
            {t('talentPool.removeBtn')}
          </Button>
        </div>
      </Dialog>
    </StaffShell>
  );
}
