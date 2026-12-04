import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  JOB_APPROVAL_LABELS,
  type JobApprovalStatus,
  type JobStatus,
  type PaginatedResponse,
} from '@ats/shared';
import { StaffShell } from '../components/layout/AppShell';
import {
  Badge,
  Checkbox,
  EmptyState,
  ErrorState,
  Pagination,
  Select,
  Table,
  TableSkeleton,
  type BadgeTone,
} from '../components/ui';
import { apiRequest } from '../lib/api';

interface StaffJobRow {
  id: string;
  slug: string;
  title: string;
  department: string;
  location: string;
  workMode: string;
  employmentType: string;
  openingsCount: number;
  status: JobStatus;
  approvalStatus?: JobApprovalStatus;
  applicationsCount: number;
  publishedAt: string | null;
  updatedAt: string;
}

const jobStatusTone: Record<JobStatus, BadgeTone> = {
  DRAFT: 'neutral',
  PUBLISHED: 'success',
  CLOSED: 'warning',
  ARCHIVED: 'outline',
};

export function HrJobsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const q = searchParams.get('q') ?? '';
  const status = searchParams.get('status') ?? 'ALL';
  const includeArchived = searchParams.get('includeArchived') === 'true';
  const page = Number(searchParams.get('page') ?? 1) || 1;

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === 'ALL' || value === 'false') next.delete(key);
    else next.set(key, value);
    if (key !== 'page') next.delete('page');
    setSearchParams(next);
  };

  const queryStr = new URLSearchParams({
    ...(q ? { q } : {}),
    ...(status !== 'ALL' ? { status } : {}),
    ...(includeArchived ? { includeArchived: 'true' } : {}),
    page: String(page),
    pageSize: '20',
  }).toString();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['hr', 'jobs', queryStr],
    queryFn: () => apiRequest<PaginatedResponse<StaffJobRow>>(`/api/jobs?${queryStr}`),
  });

  return (
    <StaffShell
      title="Jobs"
      fullWidth
      primaryAction={
        <Link
          to="/hr/jobs/new"
          className="inline-flex min-h-[38px] items-center rounded-[10px] px-4 text-[13px] font-medium text-white"
          style={{ background: 'var(--gradient-brand)' }}
        >
          Create job
        </Link>
      }
    >
      <div className="space-y-4">
        <div className="saas-card flex flex-wrap items-end gap-4 p-4">
          <div className="flex min-w-[220px] flex-1 flex-col gap-1.5">
            <label htmlFor="hr-jobs-q" className="text-[13px] font-medium text-[var(--color-text)]">
              Search jobs
            </label>
            <input
              id="hr-jobs-q"
              type="search"
              placeholder="e.g. Backend Engineer, Bengaluru"
              value={q}
              onChange={(e) => updateParam('q', e.target.value)}
              className="min-h-[44px] sm:min-h-[36px] rounded-[10px] border border-[var(--color-input-border)] bg-[var(--color-surface)] px-3 text-[14px] placeholder:text-[var(--color-text-muted)]"
            />
          </div>

          <div className="w-48">
            <Select
              label="Status"
              value={status}
              onValueChange={(v) => updateParam('status', v)}
              options={[
                { value: 'ALL', label: 'All active statuses' },
                { value: 'DRAFT', label: 'Draft' },
                { value: 'PUBLISHED', label: 'Published' },
                { value: 'CLOSED', label: 'Closed' },
                { value: 'ARCHIVED', label: 'Archived' },
              ]}
            />
          </div>

          <Checkbox
            label="Show archived"
            checked={includeArchived}
            onCheckedChange={(checked) => updateParam('includeArchived', String(checked))}
          />
        </div>

        {isLoading && <TableSkeleton rows={5} />}
        {isError && <ErrorState message="Could not load jobs." onRetry={() => refetch()} />}

        {data && data.data.length === 0 && (
          <EmptyState
            message="No jobs match your filters."
            action={
              <Link
                to="/hr/jobs/new"
                className="inline-flex min-h-[36px] items-center rounded-[6px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
              >
                Create job
              </Link>
            }
          />
        )}

        {data && data.data.length > 0 && (
          <div>
            <Table
              data={data.data}
              rowKey={(r) => r.id}
              onRowClick={(r) => navigate(`/hr/jobs/${r.id}`)}
              columns={[
                {
                  key: 'title',
                  header: 'Title',
                  render: (r) => <span className="font-medium">{r.title}</span>,
                },
                { key: 'department', header: 'Department', render: (r) => r.department },
                { key: 'location', header: 'Location', render: (r) => r.location },
                {
                  key: 'status',
                  header: 'Status',
                  render: (r) => (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={jobStatusTone[r.status]}>{r.status}</Badge>
                      {r.approvalStatus && r.approvalStatus !== 'APPROVED' && (
                        <Badge
                          tone={
                            r.approvalStatus === 'PENDING_REVIEW' ? 'warning' : 'danger'
                          }
                        >
                          {JOB_APPROVAL_LABELS[r.approvalStatus]}
                        </Badge>
                      )}
                    </div>
                  ),
                },
                {
                  key: 'openingsCount',
                  header: 'Openings',
                  align: 'right',
                  render: (r) => r.openingsCount,
                },
                {
                  key: 'applicationsCount',
                  header: 'Applications',
                  align: 'right',
                  render: (r) => r.applicationsCount,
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
    </StaffShell>
  );
}
