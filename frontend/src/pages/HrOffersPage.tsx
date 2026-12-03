import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import type { OfferStatus } from '@ats/shared';
import { StaffShell } from '../components/layout/AppShell';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Table,
  TableSkeleton,
  useToast,
  type BadgeTone,
} from '../components/ui';
import { ApiClientError, apiRequest } from '../lib/api';

interface OfferRow {
  id: string;
  applicationId: string;
  candidateName: string;
  jobTitle: string;
  templateName: string;
  salary: number;
  currency: string;
  startDate: string;
  status: OfferStatus;
  issuedAt: string | null;
  hasPdf: boolean;
}

const offerTone: Record<OfferStatus, BadgeTone> = {
  DRAFT: 'neutral',
  ISSUED: 'accent',
  ACCEPTED: 'success',
  DECLINED: 'danger',
};

export function HrOffersPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['hr', 'offers'],
    queryFn: () => apiRequest<{ data: OfferRow[] }>('/api/offers'),
  });

  const issueMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/api/offers/${id}/issue`, { method: 'POST' }),
    onSuccess: async () => {
      showToast('Offer issued and PDF generated');
      await queryClient.invalidateQueries({ queryKey: ['hr', 'offers'] });
      await queryClient.invalidateQueries({ queryKey: ['hr', 'pipeline'] });
    },
    onError: (err) => {
      showToast(err instanceof ApiClientError ? err.message : 'Could not issue offer', 'error');
    },
  });

  return (
    <StaffShell
      title="Offers"
      fullWidth
      primaryAction={
        <Link
          to="/hr/offer-templates"
          className="inline-flex min-h-[38px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-4 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
        >
          Manage templates
        </Link>
      }
    >
      {isLoading && <TableSkeleton rows={5} />}
      {isError && <ErrorState message="Could not load offers." onRetry={() => refetch()} />}
      {data && data.data.length === 0 && (
        <EmptyState message="No offers created yet. Select an interviewed candidate first." />
      )}
      {data && data.data.length > 0 && (
        <Table
          data={data.data}
          rowKey={(r) => r.id}
          columns={[
            {
              key: 'candidate',
              header: 'Candidate',
              render: (r) => (
                <Link
                  to={`/hr/applications/${r.applicationId}`}
                  className="font-medium text-[var(--color-text)] hover:text-[var(--color-accent)]"
                >
                  {r.candidateName}
                </Link>
              ),
            },
            { key: 'jobTitle', header: 'Role', render: (r) => r.jobTitle },
            {
              key: 'salary',
              header: 'Compensation',
              align: 'right',
              render: (r) =>
                new Intl.NumberFormat('en-IN', {
                  style: 'currency',
                  currency: r.currency,
                  maximumFractionDigits: 0,
                }).format(r.salary),
            },
            { key: 'startDate', header: 'Start date', render: (r) => r.startDate },
            {
              key: 'status',
              header: 'Status',
              render: (r) => <Badge tone={offerTone[r.status]}>{r.status}</Badge>,
            },
            {
              key: 'actions',
              header: 'Actions',
              align: 'right',
              render: (r) => (
                <div className="inline-flex items-center gap-2">
                  {r.status === 'DRAFT' && (
                    <Button
                      variant="primary"
                      size="sm"
                      loading={issueMutation.isPending}
                      onClick={() => issueMutation.mutate(r.id)}
                    >
                      Issue offer
                    </Button>
                  )}
                  {r.hasPdf && (
                    <a
                      href={`/api/offers/${r.id}/pdf`}
                      className="text-[13px] font-medium text-[var(--color-accent)] hover:underline"
                    >
                      Download PDF
                    </a>
                  )}
                </div>
              ),
            },
          ]}
        />
      )}
    </StaffShell>
  );
}
