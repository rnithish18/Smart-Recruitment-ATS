import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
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
import { useLanguage } from '../context/LanguageContext';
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
  const { t } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Number(searchParams.get('page') ?? 1) || 1;
  const actorId = searchParams.get('actorId') ?? '';
  const action = searchParams.get('action') ?? '';
  const entityType = searchParams.get('entityType') ?? '';
  const dateFrom = searchParams.get('dateFrom') ?? '';
  const dateTo = searchParams.get('dateTo') ?? '';

  const mutateSearchParams = (mutator: (next: URLSearchParams) => void) => {
    const next = new URLSearchParams(
      typeof window !== 'undefined' ? window.location.search : searchParams,
    );
    mutator(next);
    setSearchParams(next, { replace: true });
  };

  const updateFilter = (key: string, value: string) => {
    mutateSearchParams((next) => {
      if (!value || value === 'ALL') {
        next.delete(key);
      } else {
        next.set(key, value);
      }
      next.delete('page');
    });
  };

  const filterParams = new URLSearchParams({
    ...(actorId ? { actorId } : {}),
    ...(action ? { action } : {}),
    ...(entityType ? { entityType } : {}),
    ...(dateFrom ? { dateFrom } : {}),
    ...(dateTo ? { dateTo } : {}),
  });

  const queryStr = new URLSearchParams({
    page: String(page),
    pageSize: '20',
    ...(actorId ? { actorId } : {}),
    ...(action ? { action } : {}),
    ...(entityType ? { entityType } : {}),
    ...(dateFrom ? { dateFrom } : {}),
    ...(dateTo ? { dateTo } : {}),
  }).toString();

  const exportHref = `/api/admin/activity/export.csv${
    filterParams.toString() ? `?${filterParams.toString()}` : ''
  }`;

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin', 'activity', queryStr],
    queryFn: () => apiRequest<ActivityResponse>(`/api/admin/activity?${queryStr}`),
    placeholderData: keepPreviousData,
  });

  const hasFilters = Boolean(actorId || action || entityType || dateFrom || dateTo);

  return (
    <StaffShell
      title={t('adminActivity.title')}
      fullWidth
      primaryAction={
        <a
          href={exportHref}
          download
          className="inline-flex min-h-[38px] items-center gap-2 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
        >
          <Download className="h-4 w-4" />
          {t('adminActivity.exportCsv')}
        </a>
      }
    >
      <div className="space-y-4">
        <p className="text-[13px] text-[var(--color-text-muted)]">
          {t('adminActivity.privacyNote')}
        </p>

        <div className="saas-card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6 items-end">
          <Select
            label={t('adminActivity.actor')}
            value={actorId || 'ALL'}
            onValueChange={(v) => updateFilter('actorId', v)}
            options={[
              { value: 'ALL', label: t('adminActivity.allActors') },
              ...(data?.filters?.actors ?? []).map((a) => ({ value: a.id, label: a.fullName })),
            ]}
          />
          <Select
            label={t('adminActivity.action')}
            value={action || 'ALL'}
            onValueChange={(v) => updateFilter('action', v)}
            options={[
              { value: 'ALL', label: t('adminActivity.allActions') },
              ...(data?.filters?.actions ?? []).map((act) => ({ value: act, label: act })),
            ]}
          />
          <Select
            label={t('adminActivity.entity')}
            value={entityType || 'ALL'}
            onValueChange={(v) => updateFilter('entityType', v)}
            options={[
              { value: 'ALL', label: t('adminActivity.allEntities') },
              ...(data?.filters?.entityTypes ?? []).map((et) => ({ value: et, label: et })),
            ]}
          />
          <Input
            label={t('adminActivity.fromDate')}
            type="date"
            value={dateFrom}
            onChange={(e) => updateFilter('dateFrom', e.target.value)}
          />
          <Input
            label={t('adminActivity.toDate')}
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
              {t('adminActivity.clearFilters')}
            </Button>
          </div>
        </div>

        {isLoading && <TableSkeleton rows={8} />}
        {isError && (
          <ErrorState message={t('adminActivity.loadError')} onRetry={() => refetch()} />
        )}
        {data && data.data.length === 0 && (
          <EmptyState message={t('adminActivity.empty')} />
        )}
        {data && data.data.length > 0 && (
          <div>
            <Table
              data={data.data}
              rowKey={(r) => r.id}
              columns={[
                { key: 'actor', header: t('adminActivity.actor'), render: (r) => r.actorName },
                { key: 'action', header: t('adminActivity.action'), render: (r) => r.action },
                { key: 'entityType', header: t('adminActivity.entity'), render: (r) => r.entityType },
                {
                  key: 'entityId',
                  header: t('adminActivity.recordId'),
                  render: (r) => <span className="font-mono-id">{r.entityId.slice(0, 8)}</span>,
                },
                {
                  key: 'createdAt',
                  header: t('adminActivity.time'),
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
                mutateSearchParams((next) => {
                  next.set('page', String(p));
                });
              }}
            />
          </div>
        )}
      </div>
    </StaffShell>
  );
}
