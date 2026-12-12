import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { ApplicationStatus, PaginatedResponse, ReferralStatus } from '@ats/shared';
import { StaffShell } from '../components/layout/AppShell';
import {
  Badge,
  EmptyState,
  ErrorState,
  Pagination,
  PersonAvatar,
  StageBadge,
  Table,
  TableSkeleton,
  Tabs,
  type BadgeTone,
} from '../components/ui';
import { useLanguage } from '../context/LanguageContext';
import { apiRequest } from '../lib/api';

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

const referralStatusTone: Record<ReferralStatus, BadgeTone> = {
  SUBMITTED: 'info',
  APPLIED: 'violet',
  HIRED: 'success',
  WITHDRAWN: 'neutral',
};

export function HrCandidatesPage() {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const q = searchParams.get('q') ?? '';
  const page = Number(searchParams.get('page') ?? 1) || 1;
  const activeTab = searchParams.get('tab') === 'referrals' ? 'referrals' : 'applicants';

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

  return (
    <StaffShell
      title="Candidates"
      fullWidth
      primaryAction={
        <a
          href={`/api/candidates/export.csv${q ? `?${new URLSearchParams({ q }).toString()}` : ''}`}
          className="inline-flex min-h-[38px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
        >
          Export CSV
        </a>
      }
    >
      <Tabs
        value={activeTab}
        onValueChange={(nextTab) => {
          const next = new URLSearchParams(searchParams);
          if (nextTab === 'referrals') next.set('tab', 'referrals');
          else next.delete('tab');
          next.delete('page');
          setSearchParams(next);
        }}
        items={[
          { value: 'applicants', label: t('hrReferrals.tabApplicants'), content: applicantsView },
          { value: 'referrals', label: t('hrReferrals.tabReferrals'), content: referralsView },
        ]}
      />
    </StaffShell>
  );
}
