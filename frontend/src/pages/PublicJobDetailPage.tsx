import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark, Check, CheckCircle2, CircleAlert, Clock, MessageSquare, Share2 } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { formatClosingCountdown, type SmartMatchResult } from '@ats/shared';
import { CandidateShell } from '../components/layout/AppShell';
import { PublicHeader } from '../components/layout/PublicHeader';
import {
  Badge,
  Button,
  CompanyTile,
  Dialog,
  ErrorState,
  ProgressBar,
  Skeleton,
  useToast,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { ApiClientError, apiRequest } from '../lib/api';
import { copyTextToClipboard } from '../lib/clipboard';
import { buildJobPostingJsonLd, usePageSeo } from '../lib/seo';
import { formatSalaryRange, type PublicJobSummary } from '../lib/jobs';

interface SimilarJobSummary {
  id: string;
  slug: string;
  title: string;
  department: string;
  location: string;
  workMode: string;
  employmentType: string;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  closingAt: string | null;
  companyName: string;
  similarityReason: string;
}

interface PublicJobDetail extends PublicJobSummary {
  description: string;
  requirements: string;
  closingAt?: string | null;
  similarJobs?: SimilarJobSummary[];
}

interface ResumeSummary {
  id: string;
  originalName: string;
  label?: string | null;
  isDefault?: boolean;
}

export function PublicJobDetailPage() {
  const { slug } = useParams();
  const { user } = useAuth();
  const isCandidate = user?.role === 'CANDIDATE';

  useEffect(() => {
    if (isCandidate) {
      void import('./CandidateApplicationDetailPage');
    }
  }, [isCandidate]);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [quickApplyOpen, setQuickApplyOpen] = useState(false);
  const [quickApplyError, setQuickApplyError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [descExpanded, setDescExpanded] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['public', 'job', slug],
    queryFn: () => apiRequest<{ job: PublicJobDetail }>(`/api/public/jobs/${slug}`),
    enabled: Boolean(slug),
  });

  const job = data?.job;

  const matchQuery = useQuery({
    queryKey: ['candidate', 'job-match', job?.id],
    queryFn: () =>
      apiRequest<{ jobId: string; candidateHasSkills?: boolean; match: SmartMatchResult }>(
        `/api/me/jobs/${job!.id}/match`,
      ),
    enabled: Boolean(isCandidate && job?.id),
  });

  const savedQuery = useQuery({
    queryKey: ['candidate', 'saved-jobs'],
    queryFn: () => apiRequest<{ data: Array<{ job: { id: string } }> }>('/api/me/saved-jobs'),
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
        applications: Array<{ jobSlug?: string; id: string }>;
      }>('/api/me/overview'),
    enabled: isCandidate,
  });

  const resumes = resumesQuery.data?.data ?? [];
  const latestResume = resumes.find((r) => r.isDefault) ?? resumes[0] ?? null;
  const existingApp = overviewQuery.data?.applications.find((a) => a.jobSlug === job?.slug);
  const isSaved = Boolean(job && savedQuery.data?.data.some((s) => s.job.id === job.id));

  const saveToggleMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/api/me/saved-jobs/${job!.id}`, { method: isSaved ? 'DELETE' : 'POST' }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['candidate'] });
      showToast(isSaved ? 'Removed from saved jobs' : 'Saved job');
    },
    onError: () => {
      showToast('Could not update saved jobs', 'error');
    },
  });

  const quickApplyMutation = useMutation({
    mutationFn: async () => {
      if (!job || !latestResume) {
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
      setQuickApplyOpen(false);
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

  const salary = job ? formatSalaryRange(job.salaryMin, job.salaryMax, job.salaryCurrency) : null;
  const match = matchQuery.data?.match;
  const countdown = formatClosingCountdown(job?.closingAt);

  usePageSeo({
    title: job ? `${job.title} at ${job.companyName} | Smart Recruitment ATS` : 'Job details | Smart Recruitment ATS',
    description: job
      ? `${job.title} (${job.department}, ${job.location}, ${job.workMode}) at ${job.companyName}.`
      : 'Review role requirements, compensation range, and application steps.',
    canonicalPath: job ? `/jobs/${job.slug}` : '/jobs',
    ogType: 'article',
    jsonLd:
      job && !countdown?.isExpired
        ? buildJobPostingJsonLd(
            job,
            typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173',
          )
        : null,
  });

  const handleCopyLink = async () => {
    if (!job) return;
    const ok = await copyTextToClipboard(`${window.location.origin}/jobs/${job.slug}`);
    if (ok) {
      setCopiedLink(true);
      showToast('Job link copied');
      window.setTimeout(() => setCopiedLink(false), 2000);
    } else {
      showToast('Could not copy link', 'error');
    }
  };

  const content = (
    <div className="max-w-[920px] min-w-0 space-y-6">
      <Link to="/jobs" className="text-[13px] font-medium text-[var(--color-primary)] hover:underline">
        Back to open jobs
      </Link>

      {isLoading && <Skeleton className="h-64 w-full" />}
      {isError && (
        <ErrorState
          message="This job could not be loaded or is no longer open."
          onRetry={() => refetch()}
        />
      )}

      {job && (
        <>
          <div className="saas-card p-6 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--color-border)] pb-5">
              <div className="flex items-start gap-4">
                <CompanyTile name={job.companyName} size="md" />
                <div className="space-y-1.5">
                  <p className="text-[13px] font-medium text-[var(--color-text-muted)]">
                    {job.companyName} · {job.department}
                  </p>
                  {!isCandidate && (
                    <h1 className="text-[26px] font-semibold leading-tight text-[var(--color-text)]">
                      {job.title}
                    </h1>
                  )}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Badge tone="neutral">{job.location}</Badge>
                    <Badge tone="info">{job.workMode}</Badge>
                    <Badge tone="neutral">{job.employmentType.replace('_', ' ')}</Badge>
                    {job.minExperienceYears != null && (
                      <Badge tone="outline">Min {job.minExperienceYears}+ yrs exp</Badge>
                    )}
                    {salary && <Badge tone="violet">{salary}</Badge>}
                    {countdown && (
                      <Badge tone={countdown.isClosingSoon ? 'warning' : 'outline'}>
                        <Clock className="mr-1 inline h-3 w-3" />
                        {countdown.label}
                      </Badge>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  aria-label={`Copy link for ${job.title}`}
                  onClick={handleCopyLink}
                >
                  {copiedLink ? (
                    <Check className="h-4 w-4 text-[var(--color-success)]" />
                  ) : (
                    <Share2 className="h-4 w-4" />
                  )}
                  {copiedLink ? 'Copied' : 'Copy link'}
                </Button>
                {isCandidate ? (
                  <>
                    <Button
                      type="button"
                      variant="secondary"
                      aria-pressed={isSaved}
                      loading={saveToggleMutation.isPending}
                      onClick={() => saveToggleMutation.mutate()}
                    >
                      <Bookmark
                        className={`h-4 w-4 ${isSaved ? 'fill-current text-[var(--color-primary)]' : ''}`}
                      />
                      {isSaved ? 'Saved' : 'Save job'}
                    </Button>
                    {existingApp ? (
                      <Link
                        to={`/candidate/applications/${existingApp.id}`}
                        className="inline-flex min-h-[38px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-4 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                      >
                        View my application
                      </Link>
                    ) : countdown?.isExpired ? (
                      <Badge tone="danger">Application deadline passed</Badge>
                    ) : (
                      <>
                        <Button
                          variant="primary"
                          onClick={() => {
                            setQuickApplyError(null);
                            setQuickApplyOpen(true);
                          }}
                        >
                          Apply with saved profile
                        </Button>
                        <Link
                          to={`/candidate/apply/${job.id}`}
                          className="inline-flex min-h-[44px] sm:min-h-[38px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-4 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                        >
                          Apply for role
                        </Link>
                      </>
                    )}
                  </>
                ) : user ? null : (
                  <Link
                    to="/login"
                    className="inline-flex min-h-[44px] sm:min-h-[38px] items-center rounded-[10px] px-5 text-[14px] font-medium text-white"
                    style={{ background: 'var(--gradient-brand)' }}
                  >
                    Sign in to apply
                  </Link>
                )}
              </div>
            </div>

            {job.skills && job.skills.length > 0 && (
              <section className="space-y-2">
                <h2 className="text-[15px] font-semibold text-[var(--color-text)]">Required skills</h2>
                <div className="flex flex-wrap gap-2">
                  {job.skills.map((skill) => (
                    <Badge key={skill} tone="neutral">
                      {skill}
                    </Badge>
                  ))}
                </div>
              </section>
            )}

            <section className="space-y-2">
              <h2 className="text-[16px] font-semibold text-[var(--color-text)]">Role overview</h2>
              {(() => {
                const limit = 320;
                const isLong = job.description.length > limit;
                const visibleText =
                  isLong && !descExpanded ? `${job.description.slice(0, limit).trimEnd()}...` : job.description;
                return (
                  <div className="space-y-2">
                    <p className="whitespace-pre-line text-[14px] text-[var(--color-text)]">
                      {visibleText}
                    </p>
                    {isLong && (
                      <Button
                        type="button"
                        variant="quiet"
                        size="sm"
                        aria-expanded={descExpanded}
                        onClick={() => setDescExpanded((v) => !v)}
                      >
                        {descExpanded ? 'Show less' : 'Show full description'}
                      </Button>
                    )}
                  </div>
                );
              })()}
            </section>

            <section className="space-y-2">
              <h2 className="text-[16px] font-semibold text-[var(--color-text)]">Requirements</h2>
              <p className="whitespace-pre-line text-[14px] text-[var(--color-text)]">
                {job.requirements}
              </p>
            </section>
          </div>

          {/* Smart Match & Skill Gap card (Candidate only) */}
          {isCandidate && match && (
            <section className="saas-card p-6 space-y-5">
              {matchQuery.data?.candidateHasSkills === false ? (
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h2 className="text-[18px] font-semibold text-[var(--color-text)]">
                      Smart match & skill gap (rule-based)
                    </h2>
                    <p className="text-[14px] text-[var(--color-text-muted)]">
                      Add your skills to see matches and compare required competencies for this role.
                    </p>
                  </div>
                  <Link
                    to="/candidate/profile#profile-skills"
                    className="inline-flex min-h-[38px] items-center rounded-[10px] px-4 text-[13px] font-medium text-white"
                    style={{ background: 'var(--gradient-brand)' }}
                  >
                    Add skills
                  </Link>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-[18px] font-semibold text-[var(--color-text)]">
                        Smart match & skill gap (rule-based)
                      </h2>
                      <p className="text-[13px] text-[var(--color-text-muted)]">
                        {match.summaryText} · {match.experienceNote}
                      </p>
                    </div>
                    <Badge tone={match.score >= 70 ? 'success' : 'violet'}>
                      {match.score}% match
                    </Badge>
                  </div>

                  <ProgressBar value={match.score} label="Rule-based compatibility (80% skills + 20% experience)" />

                  <div className="grid gap-5 md:grid-cols-2">
                    <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-4 space-y-2">
                      <div className="flex items-center gap-2 text-[14px] font-semibold text-[var(--color-success)]">
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Matched skills ({match.matchedSkills.length})</span>
                      </div>
                      {match.matchedSkills.length === 0 ? (
                        <p className="text-[13px] text-[var(--color-text-muted)]">
                          None of the required skills are on your profile yet.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {match.matchedSkills.map((s) => (
                            <Badge key={s} tone="success">
                              {s}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-4 space-y-2">
                      <div className="flex items-center gap-2 text-[14px] font-semibold text-[var(--color-warning)]">
                        <CircleAlert className="h-4 w-4" />
                        <span>Missing skills & study suggestions ({match.missingSkills.length})</span>
                      </div>
                      {match.missingSkills.length === 0 ? (
                        <p className="text-[13px] text-[var(--color-success)]">
                          Your profile covers every required skill listed for this job.
                        </p>
                      ) : (
                        <ul className="space-y-2 text-[13px]">
                          {match.skillSuggestions.map((item) => (
                            <li key={item.skill} className="space-y-0.5">
                              <span className="font-semibold text-[var(--color-text)]">
                                {item.skill}:
                              </span>{' '}
                              <span className="text-[var(--color-text-muted)]">{item.suggestion}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border)] pt-4">
                    <p className="text-[12px] text-[var(--color-text-muted)]">
                      Shown only to you as guidance; hiring teams do not see this score.
                    </p>
                    <Link
                      to={`/candidate/practice?jobId=${job.id}`}
                      className="inline-flex min-h-[36px] items-center gap-2 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                    >
                      <MessageSquare className="h-4 w-4 text-[var(--color-primary)]" />
                      Practise questions for this role
                    </Link>
                  </div>
                </>
              )}
            </section>
          )}

          {/* Similar open roles (same department or >=40% required-skills overlap) */}
          {job.similarJobs && job.similarJobs.length > 0 && (
            <section className="saas-card p-6 space-y-4">
              <div>
                <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                  Similar open roles
                </h2>
                <p className="text-[12px] text-[var(--color-text-muted)]">
                  Published openings sharing this department or at least 40% of required skills
                </p>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {job.similarJobs.map((sim) => {
                  const simSalary = formatSalaryRange(sim.salaryMin, sim.salaryMax, sim.salaryCurrency);
                  const simCountdown = formatClosingCountdown(sim.closingAt);
                  return (
                    <Link
                      key={sim.id}
                      to={`/jobs/${sim.slug}`}
                      className="block min-w-0 overflow-hidden rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-4 hover:border-[var(--color-primary)] transition-colors"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <CompanyTile name={sim.companyName} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate text-[14px] font-semibold text-[var(--color-text)]">
                              {sim.title}
                            </p>
                            <p className="truncate text-[12px] text-[var(--color-text-muted)]">
                              {sim.companyName} · {sim.location}
                            </p>
                          </div>
                        </div>
                        <Badge tone="violet" className="max-w-full whitespace-normal text-left">
                          {sim.similarityReason}
                        </Badge>
                      </div>
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        <Badge tone="info">{sim.workMode}</Badge>
                        {simSalary && <Badge tone="neutral">{simSalary}</Badge>}
                        {simCountdown && (
                          <Badge tone={simCountdown.isClosingSoon ? 'warning' : 'outline'}>
                            {simCountdown.label}
                          </Badge>
                        )}
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}

      <Dialog
        open={quickApplyOpen && Boolean(job)}
        onOpenChange={(open) => {
          if (!open) setQuickApplyOpen(false);
        }}
        title={job ? `Apply to ${job.title}` : 'Apply with saved profile'}
        description={job ? `Confirm submission to ${job.companyName}.` : undefined}
      >
        {job && (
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
                  <Button variant="quiet" onClick={() => setQuickApplyOpen(false)}>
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
                  <Button variant="quiet" onClick={() => setQuickApplyOpen(false)}>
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
                    Role: {job.title} ({job.companyName})
                  </p>
                  <p className="text-[var(--color-text-muted)]">
                    Resume attached:{' '}
                    <span className="font-medium">
                      {latestResume.label || latestResume.originalName}
                    </span>
                  </p>
                </div>
                <div className="flex justify-end gap-2">
                  <Button variant="quiet" onClick={() => setQuickApplyOpen(false)}>
                    Cancel
                  </Button>
                  <Button
                    variant="primary"
                    loading={quickApplyMutation.isPending}
                    loadingText="Submitting..."
                    onClick={() => quickApplyMutation.mutate()}
                  >
                    Confirm & apply
                  </Button>
                </div>
              </>
            )}
          </div>
        )}
      </Dialog>
    </div>
  );

  if (isCandidate) {
    return (
      <CandidateShell title={job?.title ?? 'Job details'}>{content}</CandidateShell>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--color-canvas)]">
      <PublicHeader />
      <main className="mx-auto max-w-[920px] px-4 py-8 sm:px-6">{content}</main>
    </div>
  );
}
