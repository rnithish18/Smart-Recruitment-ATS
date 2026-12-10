import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BellPlus, Bookmark, Clock, GitCompare, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatClosingCountdown, type SmartMatchResult, type WorkMode } from '@ats/shared';
import { CandidatePageBanner } from '../components/CandidatePageBanner';
import { CandidateShell } from '../components/layout/AppShell';
import {
  Badge,
  Button,
  Checkbox,
  CompanyTile,
  EmptyState,
  ErrorState,
  Input,
  Pagination,
  Select,
  TableSkeleton,
  useToast,
} from '../components/ui';
import { ApiClientError, apiRequest } from '../lib/api';
import { formatSalaryRange, type PublicJobSummary } from '../lib/jobs';

interface SavedJobRow {
  savedAt: string;
  alreadyApplied: boolean;
  match: SmartMatchResult;
  job: PublicJobSummary & {
    closingAt?: string | null;
    status?: string;
    isClosed?: boolean;
    isExpired?: boolean;
  };
}

interface JobAlertItem {
  id: string;
  label: string;
  q: string | null;
  department: string | null;
  location: string | null;
  workMode: WorkMode | null;
  employmentType: string | null;
  active: boolean;
  createdAt: string;
}

export function CandidateSavedJobsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [alertLabel, setAlertLabel] = useState('');
  const [alertQueryText, setAlertQueryText] = useState('');
  const [alertDept, setAlertDept] = useState('');
  const [alertLocation, setAlertLocation] = useState('');
  const [alertWorkMode, setAlertWorkMode] = useState<'ANY' | WorkMode>('ANY');
  const [alertError, setAlertError] = useState<string | null>(null);
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [locationFilter, setLocationFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const pageSize = 12;
  const [compareIds, setCompareIds] = useState<string[]>([]);

  const savedQuery = useQuery({
    queryKey: ['candidate', 'saved-jobs'],
    queryFn: () => apiRequest<{ data: SavedJobRow[] }>('/api/me/saved-jobs'),
  });

  const alertsQuery = useQuery({
    queryKey: ['candidate', 'job-alerts'],
    queryFn: () => apiRequest<{ data: JobAlertItem[] }>('/api/me/job-alerts'),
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

  const createAlertMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ alert: JobAlertItem }>('/api/me/job-alerts', {
        method: 'POST',
        body: JSON.stringify({
          label: alertLabel.trim(),
          ...(alertQueryText.trim() ? { q: alertQueryText.trim() } : {}),
          ...(alertDept.trim() ? { department: alertDept.trim() } : {}),
          ...(alertLocation.trim() ? { location: alertLocation.trim() } : {}),
          ...(alertWorkMode !== 'ANY' ? { workMode: alertWorkMode } : {}),
        }),
      }),
    onSuccess: async () => {
      setAlertError(null);
      setAlertLabel('');
      setAlertQueryText('');
      setAlertDept('');
      setAlertLocation('');
      setAlertWorkMode('ANY');
      await queryClient.invalidateQueries({ queryKey: ['candidate', 'job-alerts'] });
      showToast('Job alert created');
    },
    onError: (err) => {
      setAlertError(
        err instanceof ApiClientError ? err.message : 'Enter at least one alert filter.',
      );
    },
  });

  const deleteAlertMutation = useMutation({
    mutationFn: (id: string) => apiRequest<void>(`/api/me/job-alerts/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['candidate', 'job-alerts'] });
      showToast('Job alert removed');
    },
  });

  const rows = useMemo(() => savedQuery.data?.data ?? [], [savedQuery.data]);
  const alerts = alertsQuery.data?.data ?? [];

  const departments = useMemo(
    () => Array.from(new Set(rows.map((r) => r.job.department))).sort(),
    [rows],
  );
  const locations = useMemo(
    () => Array.from(new Set(rows.map((r) => r.job.location))).sort(),
    [rows],
  );

  const filteredRows = useMemo(
    () =>
      rows.filter((r) => {
        if (deptFilter !== 'ALL' && r.job.department !== deptFilter) return false;
        if (locationFilter !== 'ALL' && r.job.location !== locationFilter) return false;
        return true;
      }),
    [rows, deptFilter, locationFilter],
  );

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = useMemo(
    () => filteredRows.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredRows, safePage],
  );

  const comparedRows = useMemo(
    () => rows.filter((r) => compareIds.includes(r.job.id)).slice(0, 3),
    [rows, compareIds],
  );

  const toggleCompare = (jobId: string, checked: boolean) => {
    setCompareIds((prev) => {
      if (checked) {
        if (prev.includes(jobId)) return prev;
        if (prev.length >= 3) {
          showToast('Select up to 3 saved jobs to compare', 'error');
          return prev;
        }
        return [...prev, jobId];
      }
      return prev.filter((id) => id !== jobId);
    });
  };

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
      <div className="space-y-5 max-w-[960px]">
        <CandidatePageBanner
          icon={<Bookmark className="h-5 w-5" />}
          title="Saved roles and alerts"
          description="Keep track of deadlines on bookmarked positions, compare Smart match skills side by side, and configure role alerts."
          rightSlot={
            rows.length > 0 ? (
              <Badge tone="info" className="tabular-nums">
                {rows.length} saved
              </Badge>
            ) : undefined
          }
        />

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
        <div className="space-y-5">
          <div className="saas-card grid gap-3 p-4 sm:grid-cols-3">
            <Select
              label="Filter by department"
              value={deptFilter}
              onValueChange={setDeptFilter}
              options={[
                { value: 'ALL', label: 'All departments' },
                ...departments.map((d) => ({ value: d, label: d })),
              ]}
            />
            <Select
              label="Filter by location"
              value={locationFilter}
              onValueChange={setLocationFilter}
              options={[
                { value: 'ALL', label: 'All locations' },
                ...locations.map((l) => ({ value: l, label: l })),
              ]}
            />
            <div className="flex items-end justify-between gap-2 pb-1">
              <span className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                Showing {filteredRows.length} of {rows.length} saved
              </span>
              {(deptFilter !== 'ALL' || locationFilter !== 'ALL') && (
                <Button
                  type="button"
                  variant="quiet"
                  size="sm"
                  onClick={() => {
                    setDeptFilter('ALL');
                    setLocationFilter('ALL');
                  }}
                >
                  Clear filters
                </Button>
              )}
            </div>
          </div>

          {filteredRows.length === 0 ? (
            <EmptyState
              illustration="search"
              message="No saved jobs match the selected department or location."
            />
          ) : (
            <div className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                {paginatedRows.map(({ job, match, alreadyApplied }) => {
                const salary = formatSalaryRange(job.salaryMin, job.salaryMax, job.salaryCurrency);
                const countdown = formatClosingCountdown(job.closingAt);
                const isClosed = Boolean(job.isClosed || job.status === 'CLOSED');
                const isExpired = Boolean(!isClosed && (job.isExpired || countdown?.isExpired));
                const isCompared = compareIds.includes(job.id);

                return (
                  <div key={job.id} className="saas-card flex flex-col justify-between gap-4 p-5">
                    <div className="flex items-start gap-3.5">
                      <CompanyTile name={job.companyName} size="md" />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          {isClosed ? (
                            <span className="text-[16px] font-semibold text-[var(--color-text)]">
                              {job.title}
                            </span>
                          ) : (
                            <Link
                              to={`/jobs/${job.slug}`}
                              className="text-[16px] font-semibold text-[var(--color-text)] hover:text-[var(--color-primary)]"
                            >
                              {job.title}
                            </Link>
                          )}
                          {isClosed && <Badge tone="danger">Closed</Badge>}
                          {isExpired && <Badge tone="warning">Expired</Badge>}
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
                          {!isClosed && countdown && (
                            <Badge tone={countdown.isClosingSoon ? 'warning' : 'outline'}>
                              <Clock className="mr-1 inline h-3 w-3" />
                              {countdown.label}
                            </Badge>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] pt-3">
                      <div className="flex flex-wrap items-center gap-3">
                        {isClosed ? (
                          <span className="text-[12px] text-[var(--color-text-muted)]">
                            No longer accepting applications
                          </span>
                        ) : (
                          <Link
                            to={`/jobs/${job.slug}`}
                            className="inline-flex min-h-[36px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                          >
                            View details
                          </Link>
                        )}
                        <Checkbox
                          label="Compare"
                          checked={isCompared}
                          onCheckedChange={(chk) => toggleCompare(job.id, chk)}
                        />
                      </div>
                      <Button
                        type="button"
                        variant="quiet"
                        size="sm"
                        loading={removeMutation.isPending}
                        onClick={() => {
                          setCompareIds((prev) => prev.filter((id) => id !== job.id));
                          removeMutation.mutate(job.id);
                        }}
                      >
                        <Bookmark className="h-3.5 w-3.5 fill-current text-[var(--color-primary)]" />
                        Remove
                      </Button>
                    </div>
                  </div>
                );
              })}
              </div>
              <Pagination
                page={safePage}
                pageSize={pageSize}
                total={filteredRows.length}
                onPageChange={setPage}
              />
            </div>
          )}

          {/* Factual side-by-side comparison of 2–3 saved jobs */}
          {comparedRows.length > 0 && (
            <section className="saas-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <GitCompare className="h-4 w-4 text-[var(--color-primary)]" />
                  <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                    Compare saved roles ({comparedRows.length}/3)
                  </h2>
                </div>
                <Button variant="quiet" size="sm" onClick={() => setCompareIds([])}>
                  Clear selection
                </Button>
              </div>
              {comparedRows.length < 2 ? (
                <p className="text-[13px] text-[var(--color-text-muted)]">
                  Select at least 2 saved jobs above to view a side-by-side factual comparison.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-[var(--color-border)] text-[var(--color-text-muted)]">
                        <th className="py-2 pr-4 font-semibold">Attribute</th>
                        {comparedRows.map(({ job }) => (
                          <th key={job.id} className="py-2 px-3 font-semibold text-[var(--color-text)]">
                            {job.title}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border)]">
                      <tr>
                        <th className="py-2.5 pr-4 font-medium text-[var(--color-text-muted)]">Company</th>
                        {comparedRows.map(({ job }) => (
                          <td key={job.id} className="py-2.5 px-3">{job.companyName}</td>
                        ))}
                      </tr>
                      <tr>
                        <th className="py-2.5 pr-4 font-medium text-[var(--color-text-muted)]">Status</th>
                        {comparedRows.map(({ job }) => (
                          <td key={job.id} className="py-2.5 px-3">
                            {job.isClosed ? 'Closed' : job.isExpired ? 'Expired' : 'Open'}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <th className="py-2.5 pr-4 font-medium text-[var(--color-text-muted)]">Department & location</th>
                        {comparedRows.map(({ job }) => (
                          <td key={job.id} className="py-2.5 px-3">{job.department} · {job.location}</td>
                        ))}
                      </tr>
                      <tr>
                        <th className="py-2.5 pr-4 font-medium text-[var(--color-text-muted)]">Work mode</th>
                        {comparedRows.map(({ job }) => (
                          <td key={job.id} className="py-2.5 px-3">{job.workMode} · {job.employmentType.replace('_', ' ')}</td>
                        ))}
                      </tr>
                      <tr>
                        <th className="py-2.5 pr-4 font-medium text-[var(--color-text-muted)]">Salary</th>
                        {comparedRows.map(({ job }) => (
                          <td key={job.id} className="py-2.5 px-3">
                            {formatSalaryRange(job.salaryMin, job.salaryMax, job.salaryCurrency) ?? 'Not listed'}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <th className="py-2.5 pr-4 font-medium text-[var(--color-text-muted)]">Required experience</th>
                        {comparedRows.map(({ job }) => (
                          <td key={job.id} className="py-2.5 px-3 tabular-nums">
                            {job.minExperienceYears != null ? `${job.minExperienceYears}+ yrs` : 'Not specified'}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <th className="py-2.5 pr-4 font-medium text-[var(--color-text-muted)]">Closing date</th>
                        {comparedRows.map(({ job }) => (
                          <td key={job.id} className="py-2.5 px-3 tabular-nums">
                            {job.closingAt ? new Date(job.closingAt).toLocaleDateString('en-IN') : 'Open until filled'}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <th className="py-2.5 pr-4 font-medium text-[var(--color-text-muted)]">Your match score</th>
                        {comparedRows.map(({ job, match }) => (
                          <td key={job.id} className="py-2.5 px-3 tabular-nums">
                            {hasSkills ? `${match.score}%` : 'Add skills first'}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <th className="py-2.5 pr-4 font-medium text-[var(--color-text-muted)]">Required skills</th>
                        {comparedRows.map(({ job }) => (
                          <td key={job.id} className="py-2.5 px-3">
                            {job.skills && job.skills.length > 0 ? job.skills.join(', ') : 'None listed'}
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* Saved job alerts (#14) */}
      <section className="mt-8 max-w-[920px] saas-card p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <BellPlus className="h-4 w-4 text-[var(--color-primary)]" />
              <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                Saved job alerts
              </h2>
            </div>
            <p className="text-[13px] text-[var(--color-text-muted)]">
              Receive an in-app notification in your Notification centre when a published role matches these filters.
            </p>
          </div>
          <Badge tone="neutral">{alerts.length} active</Badge>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            createAlertMutation.mutate();
          }}
          className="grid gap-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-4 sm:grid-cols-2 lg:grid-cols-5"
        >
          <Input
            label="Alert name"
            placeholder="e.g. Bengaluru Engineering"
            value={alertLabel}
            onChange={(e) => setAlertLabel(e.target.value)}
          />
          <Input
            label="Keywords"
            placeholder="e.g. TypeScript"
            value={alertQueryText}
            onChange={(e) => setAlertQueryText(e.target.value)}
          />
          <Input
            label="Department"
            placeholder="e.g. Engineering"
            value={alertDept}
            onChange={(e) => setAlertDept(e.target.value)}
          />
          <Input
            label="Location"
            placeholder="e.g. Bengaluru"
            value={alertLocation}
            onChange={(e) => setAlertLocation(e.target.value)}
          />
          <Select
            label="Work mode"
            value={alertWorkMode}
            onValueChange={(val) => setAlertWorkMode(val as 'ANY' | WorkMode)}
            options={[
              { value: 'ANY', label: 'Any mode' },
              { value: 'REMOTE', label: 'Remote' },
              { value: 'HYBRID', label: 'Hybrid' },
              { value: 'ONSITE', label: 'On-site' },
            ]}
          />
          <div className="sm:col-span-2 lg:col-span-5 flex flex-wrap items-center justify-between gap-2 pt-1">
            {alertError ? <ErrorState message={alertError} /> : <span />}
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={createAlertMutation.isPending}
              disabled={
                alertLabel.trim().length < 2 ||
                (!alertQueryText.trim() &&
                  !alertDept.trim() &&
                  !alertLocation.trim() &&
                  alertWorkMode === 'ANY')
              }
            >
              Create job alert
            </Button>
          </div>
        </form>

        {alerts.length === 0 ? (
          <p className="text-[13px] text-[var(--color-text-muted)]">
            No job alerts created yet.
          </p>
        ) : (
          <div className="divide-y divide-[var(--color-border)] rounded-[12px] border border-[var(--color-border)]">
            {alerts.map((alert) => {
              const parts = [
                alert.q ? `Keyword: ${alert.q}` : null,
                alert.department ? `Dept: ${alert.department}` : null,
                alert.location ? `Location: ${alert.location}` : null,
                alert.workMode ? `Mode: ${alert.workMode}` : null,
              ].filter(Boolean);
              return (
                <div
                  key={alert.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-[13px]"
                >
                  <div className="space-y-0.5">
                    <p className="font-semibold text-[var(--color-text)]">{alert.label}</p>
                    <p className="text-[12px] text-[var(--color-text-muted)]">
                      {parts.join(' · ') || 'All published jobs'}
                    </p>
                    <p className="text-[11px] text-[var(--color-text-muted)] tabular-nums">
                      Created {new Date(alert.createdAt).toLocaleDateString('en-IN')}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="quiet"
                    size="sm"
                    onClick={() => deleteAlertMutation.mutate(alert.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete alert
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </section>
      </div>
    </CandidateShell>
  );
}
