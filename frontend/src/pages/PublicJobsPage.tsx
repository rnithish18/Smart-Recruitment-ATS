import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BellPlus, Bookmark, Check, Clock, Share2 } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  MAX_JOB_ALERTS_PER_CANDIDATE,
  formatClosingCountdown,
  type EmploymentType,
  type PaginatedResponse,
  type SmartMatchResult,
  type WorkMode,
} from '@ats/shared';
import { CandidateShell } from '../components/layout/AppShell';
import { PublicHeader } from '../components/layout/PublicHeader';
import {
  Badge,
  Button,
  CompanyTile,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  Pagination,
  Select,
  TableSkeleton,
  useToast,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { ApiClientError, apiRequest } from '../lib/api';
import { copyTextToClipboard } from '../lib/clipboard';
import { usePageSeo } from '../lib/seo';
import { formatSalaryRange, type PublicJobSummary } from '../lib/jobs';

interface RecommendedJobEntry {
  job: PublicJobSummary & { closingAt?: string | null };
  match: SmartMatchResult;
  alreadyApplied: boolean;
  saved?: boolean;
}

interface ResumeSummary {
  id: string;
  originalName: string;
}

export function PublicJobsPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const isCandidate = user?.role === 'CANDIDATE';
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [searchParams, setSearchParams] = useSearchParams();
  const q = searchParams.get('q') ?? '';
  const department = searchParams.get('department') ?? '';
  const location = searchParams.get('location') ?? '';
  const workMode = searchParams.get('workMode') ?? 'ALL';
  const employmentType = searchParams.get('employmentType') ?? 'ALL';
  const salaryMin = searchParams.get('salaryMin') ?? '';
  const salaryMax = searchParams.get('salaryMax') ?? '';
  const expLevel = searchParams.get('expLevel') ?? 'ALL';
  const sort = searchParams.get('sort') ?? 'newest';
  const page = Number(searchParams.get('page') ?? 1) || 1;

  const filterSummary = [q.trim(), department.trim(), location.trim()].filter(Boolean).join(' · ');
  usePageSeo({
    title: filterSummary
      ? `Jobs: ${filterSummary} | Smart Recruitment ATS`
      : 'Browse open jobs | Smart Recruitment ATS',
    description:
      'Filter published roles by department, location, work mode, experience level, and compensation range.',
    canonicalPath: '/jobs',
  });

  const [quickApplyJob, setQuickApplyJob] = useState<PublicJobSummary | null>(null);
  const [quickApplyError, setQuickApplyError] = useState<string | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [saveSearchOpen, setSaveSearchOpen] = useState(false);
  const [saveSearchLabel, setSaveSearchLabel] = useState('');
  const [saveSearchError, setSaveSearchError] = useState<string | null>(null);

  const hasAlertCriteria = Boolean(
    q.trim() ||
      department.trim() ||
      location.trim() ||
      workMode !== 'ALL' ||
      employmentType !== 'ALL',
  );

  const alertsQuery = useQuery({
    queryKey: ['candidate', 'job-alerts'],
    queryFn: () =>
      apiRequest<{ data: Array<{ id: string }>; limit?: number }>('/api/me/job-alerts'),
    enabled: isCandidate,
  });
  const alertLimit = alertsQuery.data?.limit ?? MAX_JOB_ALERTS_PER_CANDIDATE;
  const alertCount = alertsQuery.data?.data.length ?? 0;

  const openSaveSearchDialog = () => {
    const parts = [q.trim(), department.trim(), location.trim()].filter(Boolean);
    setSaveSearchLabel(parts.join(' · ') || 'Saved job search');
    setSaveSearchError(null);
    setSaveSearchOpen(true);
  };

  const saveSearchMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ alert: { id: string } }>('/api/me/job-alerts', {
        method: 'POST',
        body: JSON.stringify({
          label: saveSearchLabel.trim(),
          ...(q.trim() ? { q: q.trim() } : {}),
          ...(department.trim() ? { department: department.trim() } : {}),
          ...(location.trim() ? { location: location.trim() } : {}),
          ...(workMode !== 'ALL' ? { workMode: workMode as WorkMode } : {}),
          ...(employmentType !== 'ALL'
            ? { employmentType: employmentType as EmploymentType }
            : {}),
        }),
      }),
    onSuccess: async () => {
      setSaveSearchOpen(false);
      setSaveSearchError(null);
      await queryClient.invalidateQueries({ queryKey: ['candidate', 'job-alerts'] });
      showToast(t('jobsBoard.saveSearchCreatedToast'));
    },
    onError: (err) => {
      setSaveSearchError(
        err instanceof ApiClientError ? err.message : t('jobsBoard.saveSearchNeedFilter'),
      );
    },
  });

  const handleCopyJobLink = async (slug: string) => {
    const url = `${window.location.origin}/jobs/${slug}`;
    const ok = await copyTextToClipboard(url);
    if (ok) {
      setCopiedSlug(slug);
      showToast('Job link copied');
      window.setTimeout(() => setCopiedSlug((curr) => (curr === slug ? null : curr)), 2000);
    } else {
      showToast('Could not copy link', 'error');
    }
  };

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(
      typeof window !== 'undefined' ? window.location.search : searchParams,
    );
    if (!value || value === 'ALL') next.delete(key);
    else next.set(key, value);
    if (key !== 'page') next.delete('page');
    setSearchParams(next, { replace: true });
  };

  const effectiveSort = sort === 'bestMatch' && !isCandidate ? 'newest' : sort;

  const queryParams = new URLSearchParams({
    page: String(page),
    pageSize: '20',
  });
  if (q) queryParams.set('q', q);
  if (department) queryParams.set('department', department);
  if (location) queryParams.set('location', location);
  if (workMode !== 'ALL') queryParams.set('workMode', workMode);
  if (employmentType !== 'ALL') queryParams.set('employmentType', employmentType);
  if (salaryMin && /^\d+$/.test(salaryMin)) queryParams.set('salaryMin', salaryMin);
  if (salaryMax && /^\d+$/.test(salaryMax)) queryParams.set('salaryMax', salaryMax);
  if (expLevel === 'ENTRY_0_1') queryParams.set('expMax', '1');
  else if (expLevel === 'UP_TO_3') queryParams.set('expMax', '3');
  else if (expLevel === 'UP_TO_5') queryParams.set('expMax', '5');
  else if (expLevel === 'SENIOR_5_PLUS') queryParams.set('expMin', '5');
  if (effectiveSort !== 'newest') queryParams.set('sort', effectiveSort);
  const queryStr = queryParams.toString();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['public', 'jobs', queryStr],
    queryFn: () =>
      apiRequest<PaginatedResponse<PublicJobSummary> & { departments?: string[] }>(
        `/api/public/jobs?${queryStr}`,
      ),
  });

  const recQuery = useQuery({
    queryKey: ['candidate', 'recommended-jobs'],
    queryFn: () =>
      apiRequest<{ candidateHasSkills?: boolean; data: RecommendedJobEntry[] }>(
        '/api/me/recommended-jobs',
      ),
    enabled: isCandidate,
  });

  const resumesQuery = useQuery({
    queryKey: ['candidate', 'resumes'],
    queryFn: () => apiRequest<{ data: ResumeSummary[] }>('/api/me/resumes'),
    enabled: isCandidate,
  });

  const overviewQuery = useQuery({
    queryKey: ['candidate', 'overview'],
    queryFn: () =>
      apiRequest<{
        profileComplete: boolean;
        missingProfileFields: string[];
        profileStrength?: { missingCoreItems: string[] };
      }>('/api/me/overview'),
    enabled: isCandidate,
  });

  const saveToggleMutation = useMutation({
    mutationFn: ({ jobId, isSaved }: { jobId: string; isSaved: boolean }) =>
      apiRequest(`/api/me/saved-jobs/${jobId}`, { method: isSaved ? 'DELETE' : 'POST' }),
    onSuccess: async (_res, vars) => {
      await queryClient.invalidateQueries({ queryKey: ['candidate'] });
      showToast(vars.isSaved ? 'Removed from saved jobs' : 'Saved job');
    },
    onError: () => {
      showToast('Could not update saved jobs', 'error');
    },
  });

  const matchByJobId = new Map<string, RecommendedJobEntry>();
  for (const entry of recQuery.data?.data ?? []) {
    matchByJobId.set(entry.job.id, entry);
  }
  const candidateHasSkills = recQuery.data?.candidateHasSkills ?? true;

  const latestResume = resumesQuery.data?.data[0] ?? null;

  const quickApplyMutation = useMutation({
    mutationFn: async (job: PublicJobSummary) => {
      if (!latestResume) {
        throw new Error('Upload a resume on your Profile page before applying.');
      }
      await apiRequest<void>(`/api/me/jobs/${job.id}/application-start`, { method: 'POST' }).catch(
        () => undefined,
      );
      return apiRequest<{ application: { id: string } }>(`/api/me/jobs/${job.id}/applications`, {
        method: 'POST',
        body: JSON.stringify({ resumeId: latestResume.id }),
      });
    },
    onSuccess: async (res) => {
      setQuickApplyJob(null);
      setQuickApplyError(null);
      await queryClient.invalidateQueries({ queryKey: ['candidate'] });
      showToast('Application submitted with saved profile');
      navigate(`/candidate/applications/${res.application.id}`);
    },
    onError: (err) => {
      setQuickApplyError(
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : 'Could not submit application.',
      );
    },
  });

  const departments = data?.departments ?? [];
  const hasActiveFilters = Boolean(
    q ||
      department ||
      location ||
      workMode !== 'ALL' ||
      employmentType !== 'ALL' ||
      salaryMin ||
      salaryMax ||
      expLevel !== 'ALL' ||
      effectiveSort !== 'newest',
  );

  const chipClass = (active: boolean) =>
    `inline-flex min-h-[34px] items-center rounded-full px-3.5 text-[12px] font-medium transition-colors cursor-pointer ${
      active
        ? 'text-white'
        : 'border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
    }`;

  const content = (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {!isCandidate && (
          <h1 className="text-[28px] font-semibold text-[var(--color-text)]">{t('jobsBoard.title')}</h1>
        )}
        <div className="flex flex-wrap items-center gap-2 ml-auto">
          <a
            href="/api/public/feed.json"
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-[34px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[12px] font-medium text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
          >
            {t('feeds.jsonFeed')}
          </a>
          <a
            href="/api/public/feed.xml"
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-[34px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[12px] font-medium text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
          >
            {t('feeds.rssFeed')}
          </a>
          {isCandidate && (
            <Button type="button" variant="secondary" size="sm" onClick={openSaveSearchDialog}>
              <BellPlus className="h-3.5 w-3.5" />
              {t('jobsBoard.saveSearchBtn')}
            </Button>
          )}
          {hasActiveFilters && (
            <Button variant="quiet" size="sm" onClick={() => setSearchParams({})}>
              {t('jobsBoard.clearFilters')}
            </Button>
          )}
        </div>
      </div>

      {/* Filters card */}
      <div className="saas-card p-5 space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="jobs-q" className="text-[13px] font-medium text-[var(--color-text)]">
              {t('jobsBoard.keywordLabel')}
            </label>
            <input
              id="jobs-q"
              type="search"
              placeholder="e.g. React, Engineering, Tidewell"
              value={q}
              onChange={(e) => updateParam('q', e.target.value)}
              className="min-h-[44px] sm:min-h-[38px] rounded-[10px] border border-[var(--color-input-border)] bg-[var(--color-surface)] px-3 text-[14px] placeholder:text-[var(--color-text-muted)]"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="jobs-loc" className="text-[13px] font-medium text-[var(--color-text)]">
              {t('jobsBoard.locationLabel')}
            </label>
            <input
              id="jobs-loc"
              type="text"
              placeholder="e.g. Bengaluru, Mumbai"
              value={location}
              onChange={(e) => updateParam('location', e.target.value)}
              className="min-h-[44px] sm:min-h-[38px] rounded-[10px] border border-[var(--color-input-border)] bg-[var(--color-surface)] px-3 text-[14px] placeholder:text-[var(--color-text-muted)]"
            />
          </div>
        </div>

        {/* Salary range, experience level & sort controls */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Input
            id="jobs-salary-min"
            label={t('jobsBoard.minSalary')}
            type="number"
            min={0}
            placeholder="e.g. 600000"
            value={salaryMin}
            onChange={(e) => updateParam('salaryMin', e.target.value.replace(/[^0-9]/g, ''))}
          />
          <Input
            id="jobs-salary-max"
            label={t('jobsBoard.maxSalary')}
            type="number"
            min={0}
            placeholder="e.g. 2500000"
            value={salaryMax}
            onChange={(e) => updateParam('salaryMax', e.target.value.replace(/[^0-9]/g, ''))}
          />
          <Select
            label={t('jobsBoard.expLabel')}
            value={expLevel}
            onValueChange={(val) => updateParam('expLevel', val)}
            options={[
              { value: 'ALL', label: t('jobsBoard.expAny') },
              { value: 'ENTRY_0_1', label: 'Entry (0–1 yr)' },
              { value: 'UP_TO_3', label: 'Up to 3 yrs' },
              { value: 'UP_TO_5', label: 'Up to 5 yrs' },
              { value: 'SENIOR_5_PLUS', label: '5+ yrs' },
            ]}
          />
          <Select
            label={t('jobsBoard.sortBy')}
            value={effectiveSort}
            onValueChange={(val) => updateParam('sort', val === 'newest' ? '' : val)}
            options={[
              { value: 'newest', label: t('jobsBoard.sortNewest') },
              { value: 'closingSoon', label: t('jobsBoard.sortClosingSoon') },
              ...(isCandidate ? [{ value: 'bestMatch', label: t('jobsBoard.sortBestMatch') }] : []),
            ]}
          />
        </div>

        {/* Department category chips built from real values */}
        {departments.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[12px] font-medium text-[var(--color-text-muted)]">{t('jobsBoard.department')}</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => updateParam('department', '')}
                className={chipClass(!department)}
                style={!department ? { background: 'var(--gradient-brand)' } : undefined}
              >
                {t('jobsBoard.allDepartments')}
              </button>
              {departments.map((dept) => {
                const active = department.toLowerCase() === dept.toLowerCase();
                return (
                  <button
                    key={dept}
                    type="button"
                    onClick={() => updateParam('department', active ? '' : dept)}
                    className={chipClass(active)}
                    style={active ? { background: 'var(--gradient-brand)' } : undefined}
                  >
                    {dept}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Work mode and employment type chips */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <p className="text-[12px] font-medium text-[var(--color-text-muted)]">{t('jobsBoard.workMode')}</p>
            <div className="flex flex-wrap gap-2">
              {[
                { value: 'ALL', label: 'All' },
                { value: 'HYBRID', label: 'Hybrid' },
                { value: 'REMOTE', label: 'Remote' },
                { value: 'ONSITE', label: 'Onsite' },
              ].map((opt) => {
                const active = workMode === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => updateParam('workMode', opt.value)}
                    className={chipClass(active)}
                    style={active ? { background: 'var(--gradient-brand)' } : undefined}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-[12px] font-medium text-[var(--color-text-muted)]">
              {t('jobsBoard.employmentType')}
            </p>
            <div className="flex flex-wrap gap-2">
              {[
                { value: 'ALL', label: 'All' },
                { value: 'FULL_TIME', label: 'Full-time' },
                { value: 'PART_TIME', label: 'Part-time' },
                { value: 'CONTRACT', label: 'Contract' },
                { value: 'INTERNSHIP', label: 'Internship' },
              ].map((opt) => {
                const active = employmentType === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => updateParam('employmentType', opt.value)}
                    className={chipClass(active)}
                    style={active ? { background: 'var(--gradient-brand)' } : undefined}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {isLoading && <TableSkeleton rows={5} />}
      {isError && <ErrorState message={t('jobsBoard.loadError')} onRetry={() => refetch()} />}

      {data && data.data.length === 0 && (
        <EmptyState
          illustration="search"
          message={t('jobsBoard.empty')}
          action={
            <Button variant="secondary" size="sm" onClick={() => setSearchParams({})}>
              {t('jobsBoard.resetFilters')}
            </Button>
          }
        />
      )}

      {data && data.data.length > 0 && (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            {data.data.map((job) => {
              const salary = formatSalaryRange(job.salaryMin, job.salaryMax, job.salaryCurrency);
              const recEntry = matchByJobId.get(job.id);
              const countdown = formatClosingCountdown(job.closingAt);
              return (
                <div
                  key={job.id}
                  className="saas-card flex flex-col justify-between gap-4 p-5"
                >
                  <div className="flex items-start gap-3.5">
                    <CompanyTile name={job.companyName} size="md" />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/jobs/${job.slug}`}
                          className="text-[16px] font-semibold text-[var(--color-text)] hover:text-[var(--color-primary)]"
                        >
                          {job.title}
                        </Link>
                        {isCandidate &&
                          recEntry &&
                          (candidateHasSkills ? (
                            <Badge tone={recEntry.match.score >= 70 ? 'success' : 'violet'}>
                              {recEntry.match.score}% match
                            </Badge>
                          ) : (
                            <Badge tone="neutral">Add your skills to see matches</Badge>
                          ))}
                      </div>
                      <p className="text-[13px] text-[var(--color-text-muted)]">
                        {job.companyName} · {job.department} · {job.location}
                        {salary ? ` · ${salary}` : ''}
                      </p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <Badge tone="info">{job.workMode}</Badge>
                        <Badge tone="neutral">{job.employmentType.replace('_', ' ')}</Badge>
                        {job.minExperienceYears != null && (
                          <Badge tone="outline">Min {job.minExperienceYears}y exp</Badge>
                        )}
                        {countdown && (
                          <Badge tone={countdown.isClosingSoon ? 'warning' : 'outline'}>
                            <Clock className="mr-1 inline h-3 w-3" />
                            {countdown.label}
                          </Badge>
                        )}
                      </div>
                      {job.skills && job.skills.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {job.skills.slice(0, 4).map((skill) => (
                            <span
                              key={skill}
                              className="rounded-full bg-[var(--color-sunken)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--color-text-muted)]"
                            >
                              {skill}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] pt-3">
                    <div className="flex items-center gap-2">
                      <Link
                        to={`/jobs/${job.slug}`}
                        className="inline-flex min-h-[36px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                      >
                        {t('jobsBoard.viewDetails')}
                      </Link>
                      <Button
                        type="button"
                        variant="quiet"
                        size="sm"
                        aria-label={`Copy link for ${job.title}`}
                        onClick={() => handleCopyJobLink(job.slug)}
                      >
                        {copiedSlug === job.slug ? (
                          <Check className="h-3.5 w-3.5 text-[var(--color-success)]" />
                        ) : (
                          <Share2 className="h-3.5 w-3.5" />
                        )}
                        {copiedSlug === job.slug ? 'Copied' : 'Copy link'}
                      </Button>
                    </div>

                    {isCandidate && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          aria-label={
                            recEntry?.saved ? `Remove ${job.title} from saved jobs` : `Save ${job.title}`
                          }
                          aria-pressed={Boolean(recEntry?.saved)}
                          onClick={() =>
                            saveToggleMutation.mutate({
                              jobId: job.id,
                              isSaved: Boolean(recEntry?.saved),
                            })
                          }
                          className={`inline-flex h-9 w-9 items-center justify-center rounded-[10px] border cursor-pointer transition-colors ${
                            recEntry?.saved
                              ? 'border-[var(--color-primary)] bg-[var(--color-accent-soft)] text-[var(--color-primary)]'
                              : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)] hover:text-[var(--color-primary)]'
                          }`}
                        >
                          <Bookmark className={`h-4 w-4 ${recEntry?.saved ? 'fill-current' : ''}`} />
                        </button>
                        {recEntry?.alreadyApplied ? (
                          <Badge tone="success">Already applied</Badge>
                        ) : (
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => {
                              setQuickApplyError(null);
                              setQuickApplyJob(job);
                            }}
                          >
                            Apply with saved profile
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <Pagination
            page={data.page}
            pageSize={data.pageSize}
            total={data.total}
            onPageChange={(p) => updateParam('page', String(p))}
          />
        </div>
      )}

      {/* One-click apply confirmation dialog */}
      <Dialog
        open={quickApplyJob !== null}
        onOpenChange={(open) => {
          if (!open) {
            setQuickApplyJob(null);
            setQuickApplyError(null);
          }
        }}
        title={quickApplyJob ? `Apply to ${quickApplyJob.title}` : 'Apply with saved profile'}
        description={
          quickApplyJob
            ? `Submit your saved profile to ${quickApplyJob.companyName}.`
            : undefined
        }
      >
        {quickApplyJob && (
          <div className="space-y-4">
            {quickApplyError && <ErrorState message={quickApplyError} />}

            {overviewQuery.data && !overviewQuery.data.profileComplete ? (
              <div className="space-y-3">
                <ErrorState
                  message={`Complete your profile before applying. Missing: ${(
                    overviewQuery.data.profileStrength?.missingCoreItems ??
                    overviewQuery.data.missingProfileFields
                  ).join(', ')}.`}
                />
                <div className="flex justify-end gap-2">
                  <Button variant="quiet" onClick={() => setQuickApplyJob(null)}>
                    Cancel
                  </Button>
                  <Link
                    to="/candidate/profile"
                    className="inline-flex min-h-[38px] items-center rounded-[10px] px-4 text-[13px] font-medium text-white"
                    style={{ background: 'var(--gradient-brand)' }}
                  >
                    Go to profile
                  </Link>
                </div>
              </div>
            ) : !latestResume ? (
              <div className="space-y-3">
                <ErrorState message="Upload a PDF or DOCX resume before submitting." />
                <div className="flex justify-end gap-2">
                  <Button variant="quiet" onClick={() => setQuickApplyJob(null)}>
                    Cancel
                  </Button>
                  <Link
                    to="/candidate/profile"
                    className="inline-flex min-h-[38px] items-center rounded-[10px] px-4 text-[13px] font-medium text-white"
                    style={{ background: 'var(--gradient-brand)' }}
                  >
                    Upload resume
                  </Link>
                </div>
              </div>
            ) : (
              <>
                <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-3.5 text-[13px] space-y-1">
                  <p className="font-medium text-[var(--color-text)]">
                    Role: {quickApplyJob.title} ({quickApplyJob.companyName})
                  </p>
                  <p className="text-[var(--color-text-muted)]">
                    Resume attached: <span className="font-medium">{latestResume.originalName}</span>
                  </p>
                </div>
                <div className="flex justify-end gap-2">
                  <Button variant="quiet" onClick={() => setQuickApplyJob(null)}>
                    Cancel
                  </Button>
                  <Button
                    variant="primary"
                    loading={quickApplyMutation.isPending}
                    loadingText="Submitting..."
                    onClick={() => quickApplyMutation.mutate(quickApplyJob)}
                  >
                    Confirm & apply
                  </Button>
                </div>
              </>
            )}
          </div>
        )}
      </Dialog>

      <Dialog
        open={saveSearchOpen}
        onOpenChange={setSaveSearchOpen}
        title={t('jobsBoard.saveSearchTitle')}
        description={t('jobsBoard.saveSearchDesc')}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!hasAlertCriteria) {
              setSaveSearchError(t('jobsBoard.saveSearchNeedFilter'));
              return;
            }
            saveSearchMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="flex items-center justify-between gap-2 text-[12px] text-[var(--color-text-muted)]">
            <span className="tabular-nums">
              {alertCount} / {alertLimit} {t('savedAlerts.quotaSuffix')}
            </span>
            <Link to="/candidate/saved-jobs#saved-alerts" className="font-medium text-[var(--color-primary)] hover:underline">
              {t('savedAlerts.title')}
            </Link>
          </div>
          {alertCount >= alertLimit && <ErrorState message={t('savedAlerts.limitReached')} />}
          {!hasAlertCriteria && <ErrorState message={t('jobsBoard.saveSearchNeedFilter')} />}
          {saveSearchError && <ErrorState message={saveSearchError} />}
          <Input
            label={t('savedAlerts.labelInput')}
            value={saveSearchLabel}
            onChange={(e) => setSaveSearchLabel(e.target.value)}
          />
          <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-3 text-[12px] text-[var(--color-text-muted)] space-y-1">
            {q.trim() && <p>{t('savedAlerts.keywordsInput')}: {q.trim()}</p>}
            {department.trim() && <p>{t('savedAlerts.departmentInput')}: {department.trim()}</p>}
            {location.trim() && <p>{t('savedAlerts.locationInput')}: {location.trim()}</p>}
            {workMode !== 'ALL' && <p>{t('savedAlerts.workModeInput')}: {workMode}</p>}
            {employmentType !== 'ALL' && (
              <p>{t('savedAlerts.workTypeInput')}: {employmentType.replace('_', ' ')}</p>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="quiet" onClick={() => setSaveSearchOpen(false)}>
              {t('savedAlerts.cancelBtn')}
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={saveSearchMutation.isPending}
              disabled={
                !hasAlertCriteria ||
                saveSearchLabel.trim().length < 2 ||
                alertCount >= alertLimit
              }
            >
              {t('savedAlerts.createBtn')}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );

  if (isCandidate) {
    return (
      <CandidateShell title="Open jobs" fullWidth>
        {content}
      </CandidateShell>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--color-canvas)]">
      <PublicHeader />
      <main className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6">{content}</main>
    </div>
  );
}
