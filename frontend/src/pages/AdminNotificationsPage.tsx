import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import type { NotificationStatus, PaginatedResponse } from '@ats/shared';
import { StaffShell } from '../components/layout/AppShell';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Pagination,
  Select,
  Table,
  TableSkeleton,
  useToast,
  type BadgeTone,
} from '../components/ui';
import { ApiClientError, apiRequest } from '../lib/api';

interface NotificationRow {
  id: string;
  eventType: string;
  toEmail: string;
  subject: string;
  status: NotificationStatus;
  attempts: number;
  lastError: string | null;
  sentAt: string | null;
  createdAt: string;
}

interface NotificationsResponse extends PaginatedResponse<NotificationRow> {
  counts: Record<string, number>;
}

const notifTone: Record<NotificationStatus, BadgeTone> = {
  SENT: 'success',
  FAILED: 'danger',
  PENDING: 'warning',
  SIMULATED: 'neutral',
};

const notifLabel: Record<NotificationStatus, string> = {
  SENT: 'Sent',
  FAILED: 'Failed',
  PENDING: 'Pending',
  SIMULATED: 'Simulated, not sent',
};

export function AdminNotificationsPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const status = searchParams.get('status') ?? 'ALL';
  const page = Number(searchParams.get('page') ?? 1) || 1;

  const queryStr = new URLSearchParams({
    ...(status !== 'ALL' ? { status } : {}),
    page: String(page),
    pageSize: '20',
  }).toString();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin', 'notifications', queryStr],
    queryFn: () => apiRequest<NotificationsResponse>(`/api/admin/notifications?${queryStr}`),
  });

  const retryMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/api/admin/notifications/${id}/retry`, { method: 'POST' }),
    onSuccess: async () => {
      showToast('Notification re-queued and processed');
      await queryClient.invalidateQueries({ queryKey: ['admin', 'notifications'] });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
    },
    onError: (err) => {
      showToast(err instanceof ApiClientError ? err.message : 'Retry failed', 'error');
    },
  });

  const sent = data?.counts.SENT ?? 0;
  const failed = data?.counts.FAILED ?? 0;
  const simulated = data?.counts.SIMULATED ?? 0;
  const deliveredDenom = sent + failed;
  const successRate =
    deliveredDenom > 0 ? `${Math.round((sent / deliveredDenom) * 100)}% (${sent}/${deliveredDenom})` : 'Not enough data';

  return (
    <StaffShell title="Email delivery log" fullWidth>
      <div className="space-y-4">
        {data && (
          <div className="grid gap-4 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:grid-cols-4">
            <div>
              <p className="text-[12px] font-medium uppercase text-[var(--color-text-muted)]">
                Delivery success (SENT / SENT+FAILED)
              </p>
              <p className="mt-1 text-[18px] font-semibold text-[var(--color-text)] tabular-nums">
                {successRate}
              </p>
            </div>
            <div>
              <p className="text-[12px] font-medium uppercase text-[var(--color-text-muted)]">
                Simulated (not counted as sent)
              </p>
              <p className="mt-1 text-[18px] font-semibold text-[var(--color-text)] tabular-nums">
                {simulated}
              </p>
            </div>
            <div>
              <p className="text-[12px] font-medium uppercase text-[var(--color-text-muted)]">
                Failed
              </p>
              <p className="mt-1 text-[18px] font-semibold text-[var(--color-danger)] tabular-nums">
                {failed}
              </p>
            </div>
            <div className="max-w-[200px]">
              <Select
                label="Filter status"
                value={status}
                onValueChange={(v) => {
                  const next = new URLSearchParams();
                  if (v !== 'ALL') next.set('status', v);
                  setSearchParams(next);
                }}
                options={[
                  { value: 'ALL', label: 'All statuses' },
                  { value: 'FAILED', label: 'Failed' },
                  { value: 'SIMULATED', label: 'Simulated' },
                  { value: 'SENT', label: 'Sent' },
                  { value: 'PENDING', label: 'Pending' },
                ]}
              />
            </div>
          </div>
        )}

        {isLoading && <TableSkeleton rows={6} />}
        {isError && (
          <ErrorState message="Could not load email notifications." onRetry={() => refetch()} />
        )}
        {data && data.data.length === 0 && (
          <EmptyState message="No notifications match the selected status." />
        )}
        {data && data.data.length > 0 && (
          <div>
            <Table
              data={data.data}
              rowKey={(r) => r.id}
              columns={[
                { key: 'toEmail', header: 'Recipient', render: (r) => r.toEmail },
                {
                  key: 'subject',
                  header: 'Subject',
                  render: (r) => (
                    <div>
                      <p className="font-medium">{r.subject}</p>
                      {r.lastError && (
                        <p className="text-[12px] text-[var(--color-danger)]">{r.lastError}</p>
                      )}
                    </div>
                  ),
                },
                {
                  key: 'status',
                  header: 'Status',
                  render: (r) => <Badge tone={notifTone[r.status]}>{notifLabel[r.status]}</Badge>,
                },
                { key: 'attempts', header: 'Attempts', align: 'right', render: (r) => r.attempts },
                {
                  key: 'actions',
                  header: 'Actions',
                  align: 'right',
                  render: (r) =>
                    r.status === 'FAILED' ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={retryMutation.isPending}
                        onClick={() => retryMutation.mutate(r.id)}
                      >
                        Retry
                      </Button>
                    ) : (
                      '—'
                    ),
                },
              ]}
            />
            <Pagination
              page={data.page}
              pageSize={data.pageSize}
              total={data.total}
              onPageChange={(p) =>
                setSearchParams({ ...(status !== 'ALL' ? { status } : {}), page: String(p) })
              }
            />
          </div>
        )}
      </div>
    </StaffShell>
  );
}
