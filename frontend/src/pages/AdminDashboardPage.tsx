import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { StaffShell } from '../components/layout/AppShell';
import { Badge, EmptyState, ErrorState, TableSkeleton } from '../components/ui';
import { apiRequest } from '../lib/api';

interface AdminOverviewData {
  usersByRole: Record<string, number>;
  openJobsCount: number;
  failedEmailsCount: number;
  pendingTemplatesCount: number;
  recentActivity: Array<{
    id: string;
    action: string;
    entityType: string;
    actorName: string;
    createdAt: string;
  }>;
}

export function AdminDashboardPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin', 'overview'],
    queryFn: () => apiRequest<AdminOverviewData>('/api/admin/overview'),
  });

  return (
    <StaffShell
      title="Admin overview"
      primaryAction={
        <Link
          to="/admin/users"
          className="inline-flex min-h-[36px] items-center rounded-[6px] bg-[var(--color-accent)] px-4 text-[14px] font-medium text-white hover:bg-[var(--color-accent-hover)]"
        >
          Manage users
        </Link>
      }
    >
      {isLoading && <TableSkeleton rows={5} />}

      {isError && (
        <ErrorState message="Could not load the admin overview." onRetry={() => refetch()} />
      )}

      {data && (
        <div className="space-y-8">
          <section className="grid gap-4 border-b border-[var(--color-border)] pb-6 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="text-[12px] font-medium uppercase tracking-wide text-[var(--color-text-muted)]">
                Active staff
              </p>
              <p className="mt-1 text-[24px] font-semibold text-[var(--color-text)] tabular-nums">
                {(data.usersByRole.ADMIN ?? 0) + (data.usersByRole.HR ?? 0)}
              </p>
              <p className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                {data.usersByRole.ADMIN ?? 0} Admin · {data.usersByRole.HR ?? 0} HR
              </p>
            </div>
            <div>
              <p className="text-[12px] font-medium uppercase tracking-wide text-[var(--color-text-muted)]">
                Published jobs
              </p>
              <p className="mt-1 text-[24px] font-semibold text-[var(--color-text)] tabular-nums">
                {data.openJobsCount}
              </p>
            </div>
            <div>
              <p className="text-[12px] font-medium uppercase tracking-wide text-[var(--color-text-muted)]">
                Templates awaiting approval
              </p>
              <p className="mt-1 text-[24px] font-semibold text-[var(--color-text)] tabular-nums">
                {data.pendingTemplatesCount}
              </p>
              <Link
                to="/hr/offer-templates"
                className="text-[12px] font-medium text-[var(--color-accent)] hover:underline"
              >
                Review templates
              </Link>
            </div>
            <div>
              <p className="text-[12px] font-medium uppercase tracking-wide text-[var(--color-text-muted)]">
                Failed emails
              </p>
              <div className="mt-1 flex items-center gap-2">
                <p className="text-[24px] font-semibold text-[var(--color-text)] tabular-nums">
                  {data.failedEmailsCount}
                </p>
                {data.failedEmailsCount > 0 && <Badge tone="danger">Needs retry</Badge>}
              </div>
              <Link
                to="/admin/notifications"
                className="text-[12px] font-medium text-[var(--color-accent)] hover:underline"
              >
                Open email log
              </Link>
            </div>
          </section>

          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                Recent company activity
              </h2>
              <Link
                to="/admin/activity"
                className="text-[13px] font-medium text-[var(--color-accent)] hover:underline"
              >
                View full log
              </Link>
            </div>
            {data.recentActivity.length === 0 ? (
              <EmptyState message="No activity recorded yet for this company." />
            ) : (
              <div className="divide-y divide-[var(--color-border)] rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)]">
                {data.recentActivity.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
                  >
                    <p className="text-[14px] text-[var(--color-text)]">
                      <span className="font-medium">{item.actorName}</span> · {item.action} (
                      {item.entityType})
                    </p>
                    <span className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                      {new Date(item.createdAt).toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </StaffShell>
  );
}
