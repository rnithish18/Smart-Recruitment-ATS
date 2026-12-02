import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import type { PaginatedResponse } from '@ats/shared';
import { StaffShell } from '../components/layout/AppShell';
import { EmptyState, ErrorState, Pagination, Table, TableSkeleton } from '../components/ui';
import { apiRequest } from '../lib/api';

interface ActivityRow {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  actorName: string;
  createdAt: string;
}

export function AdminActivityPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Number(searchParams.get('page') ?? 1) || 1;

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin', 'activity', page],
    queryFn: () =>
      apiRequest<PaginatedResponse<ActivityRow>>(`/api/admin/activity?page=${page}&pageSize=20`),
  });

  return (
    <StaffShell title="Company activity log" fullWidth>
      {isLoading && <TableSkeleton rows={8} />}
      {isError && <ErrorState message="Could not load activity log." onRetry={() => refetch()} />}
      {data && data.data.length === 0 && <EmptyState message="No activity recorded yet." />}
      {data && data.data.length > 0 && (
        <div>
          <Table
            data={data.data}
            rowKey={(r) => r.id}
            columns={[
              { key: 'actor', header: 'Actor', render: (r) => r.actorName },
              { key: 'action', header: 'Action', render: (r) => r.action },
              { key: 'entityType', header: 'Entity', render: (r) => r.entityType },
              {
                key: 'entityId',
                header: 'Record ID',
                render: (r) => <span className="font-mono-id">{r.entityId.slice(0, 8)}</span>,
              },
              {
                key: 'createdAt',
                header: 'Time',
                align: 'right',
                render: (r) => new Date(r.createdAt).toLocaleString('en-IN'),
              },
            ]}
          />
          <Pagination
            page={data.page}
            pageSize={data.pageSize}
            total={data.total}
            onPageChange={(p) => setSearchParams({ page: String(p) })}
          />
        </div>
      )}
    </StaffShell>
  );
}
