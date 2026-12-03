import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark, Clock } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { SmartMatchResult } from '@ats/shared';
import { CandidateShell } from '../components/layout/AppShell';
import {
  Badge,
  Button,
  CompanyTile,
  EmptyState,
  ErrorState,
  TableSkeleton,
  useToast,
} from '../components/ui';
import { apiRequest } from '../lib/api';
import { formatSalaryRange, type PublicJobSummary } from './PublicHomePage';

interface SavedJobRow {
  savedAt: string;
  alreadyApplied: boolean;
  match: SmartMatchResult;
  job: PublicJobSummary & { closingAt?: string | null };
}

export function CandidateSavedJobsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const savedQuery = useQuery({
    queryKey: ['candidate', 'saved-jobs'],
    queryFn: () => apiRequest<{ data: SavedJobRow[] }>('/api/me/saved-jobs'),
  });

  const overviewQuery = useQuery({
    queryKey: ['candidate', 'overview'],
    queryFn: () =>
      apiRequest<{ profileStrength?: { items: Array<{ key: string; complete: boolean }> } }>(
        '/api/me/overview',
      ),
  });

  const hasSkills =
    overviewQuery.data?.profileStrength?.items.find((i) => i.key === 'skills')?.complete ?? true;

  const removeMutation = useMutation({
    mutationFn: (jobId: string) =>
      apiRequest<void>(`/api/me/saved-jobs/${jobId}`, { method: 'DELETE' }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['candidate'] });
      showToast('Removed from saved jobs');
    },
    onError: () => {
      showToast('Could not remove saved job', 'error');
    },
  });

  const rows = savedQuery.data?.data ?? [];

  return (
    <CandidateShell
      title="Saved jobs"
      primaryAction={
        <Link
          to="/jobs"
          className="inline-flex min-h-[38px] items-center rounded-[10px] px-4 text-[13px] font-medium text-white"
          style={{ background: 'var(--gradient-brand)' }}
        >
          Browse jobs
        </Link>
      }
    >
      {savedQuery.isLoading && <TableSkeleton rows={4} />}
      {savedQuery.isError && (
        <ErrorState
          message="Could not load saved jobs."
          onRetry={() => savedQuery.refetch()}
        />
      )}
      {savedQuery.data && rows.length === 0 && (
        <EmptyState
          illustration="bookmark"
          message="You have not saved any jobs yet. Bookmark open roles to track closing dates and revisit them easily."
          action={
            <Link
              to="/jobs"
              className="inline-flex min-h-[38px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-4 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
            >
              Browse open jobs
            </Link>
          }
        />
      )}

      {rows.length > 0 && (
        <div className="grid max-w-[920px] gap-4 md:grid-cols-2">
          {rows.map(({ job, match, alreadyApplied }) => {
            const salary = formatSalaryRange(job.salaryMin, job.salaryMax, job.salaryCurrency);
            const closingDate = job.closingAt ? new Date(job.closingAt) : null;
            const daysUntilClose =
              closingDate != null
                ? Math.ceil((closingDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24))
                : null;
            const isClosingSoon =
              daysUntilClose !== null && daysUntilClose >= 0 && daysUntilClose <= 7;

            return (
              <div key={job.id} className="saas-card flex flex-col justify-between gap-4 p-5">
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
                      {hasSkills ? (
                        <Badge tone={match.score >= 70 ? 'success' : 'violet'}>
                          {match.score}% match
                        </Badge>
                      ) : (
                        <Badge tone="neutral">Add your skills to see matches</Badge>
                      )}
                    </div>
                    <p className="text-[13px] text-[var(--color-text-muted)]">
                      {job.companyName} · {job.department} · {job.location}
                      {salary ? ` · ${salary}` : ''}
                    </p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <Badge tone="info">{job.workMode}</Badge>
                      <Badge tone="neutral">{job.employmentType.replace('_', ' ')}</Badge>
                      {alreadyApplied && <Badge tone="success">Applied</Badge>}
                      {closingDate && (
                        <Badge tone={isClosingSoon ? 'warning' : 'outline'}>
                          <Clock className="mr-1 inline h-3 w-3" />
                          {isClosingSoon
                            ? `Closes in ${Math.max(1, daysUntilClose!)}d`
                            : `Closes ${closingDate.toLocaleDateString('en-IN')}`}
                        </Badge>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] pt-3">
                  <Link
                    to={`/jobs/${job.slug}`}
                    className="inline-flex min-h-[36px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                  >
                    View details
                  </Link>
                  <Button
                    type="button"
                    variant="quiet"
                    size="sm"
                    loading={removeMutation.isPending}
                    onClick={() => removeMutation.mutate(job.id)}
                  >
                    <Bookmark className="h-3.5 w-3.5 fill-current text-[var(--color-primary)]" />
                    Remove
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </CandidateShell>
  );
}
