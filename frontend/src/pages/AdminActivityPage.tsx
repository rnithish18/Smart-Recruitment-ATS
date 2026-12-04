import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import type { PaginatedResponse } from '@ats/shared';
import { StaffShell } from '../components/layout/AppShell';
import {
  Button,
  EmptyState,
  ErrorState,
  Input,
  Pagination,
  Select,
  Table,
  TableSkeleton,
} from '../components/ui';
import { apiRequest } from '../lib/api';

interface ActivityRow {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  actorName: string;
  createdAt: string;
}

interface ActivityResponse extends PaginatedResponse<ActivityRow> {
  filters?: {
    actors: Array<{ id: string; fullName: string }>;
    actions: string[];
    entityTypes: string[];
  };
}

export function AdminActivityPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Number(searchParams.get('page') ?? 1) || 1;
  const actorId = searchParams.get('actorId') ?? '';
  const action = searchParams.get('action') ?? '';
  const entityType = searchParams.get('entityType') ?? '';
  const dateFrom = searchParams.get('dateFrom') ?? '';
  const dateTo = searchParams.get('dateTo') ?? '';

  const updateFilter = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === 'ALL') {
      next.delete(key);
    } else {
      next.set(key, value);
    }
    next.delete('page');
    setSearchParams(next);
  };

  const queryStr = new URLSearchParams({
    page: String(page),
    pageSize: '20',
    ...(actorId ? { actorId } : {}),
    ...(action ? { action } : {}),
    ...(entityType ? { entityType } : {}),
    ...(dateFrom ? { dateFrom } : {}),
    ...(dateTo ? { dateTo } : {}),
  }).toString();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin', 'activity', queryStr],
    queryFn: () => apiRequest<ActivityResponse>(`/api/admin/activity?${queryStr}`),
  });

  const hasFilters = Boolean(actorId || action || entityType || dateFrom || dateTo);

  return (
    <StaffShell title="Company activity log" fullWidth>
      <div className="space-y-4">
        <div className="saas-card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6 items-end">
          <Select
            label="Actor"
            value={actorId || 'ALL'}
            onValueChange={(v) => updateFilter('actorId', v)}
            options={[
              { value: 'ALL', label: 'All actors' },
              ...(data?.filters?.actors ?? []).map((a) => ({ value: a.id, label: a.fullName })),
            ]}
          />
          <Select
            label="Action"
            value={action || 'ALL'}
            onValueChange={(v) => updateFilter('action', v)}
            options={[
              { value: 'ALL', label: 'All actions' },
              ...(data?.filters?.actions ?? []).map((act) => ({ value: act, label: act })),
            ]}
          />
          <Select
            label="Entity"
            value={entityType || 'ALL'}
            onValueChange={(v) => updateFilter('entityType', v)}
            options={[
              { value: 'ALL', label: 'All entities' },
              ...(data?.filters?.entityTypes ?? []).map((et) => ({ value: et, label: et })),
            ]}
          />
          <Input
            label="From date"
            type="date"
            value={dateFrom}
            onChange={(e) => updateFilter('dateFrom', e.target.value)}
          />
          <Input
            label="To date"
            type="date"
            value={dateTo}
            onChange={(e) => updateFilter('dateTo', e.target.value)}
          />
          <div>
            <Button
              type="button"
              variant="secondary"
              className="w-full"
              disabled={!hasFilters}
              onClick={() => setSearchParams({})}
            >
              Clear filters
            </Button>
          </div>
        </div>

        {isLoading && <TableSkeleton rows={8} />}
        {isError && (
          <ErrorState message="Could not load activity log." onRetry={() => refetch()} />
        )}
        {data && data.data.length === 0 && (
          <EmptyState message="No activity matches the selected filters." />
        )}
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
              onPageChange={(p) => {
                const next = new URLSearchParams(searchParams);
                next.set('page', String(p));
                setSearchParams(next);
              }}
            />
          </div>
        )}
      </div>
    </StaffShell>
  );
}
