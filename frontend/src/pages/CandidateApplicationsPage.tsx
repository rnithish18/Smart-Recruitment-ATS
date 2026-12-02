import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import type { ApplicationStatus } from '@ats/shared';
import { CandidateShell } from '../components/layout/AppShell';
import { EmptyState, ErrorState, StageBadge, Table, TableSkeleton } from '../components/ui';
import { apiRequest } from '../lib/api';

interface CandidateApplicationRow {
  id: string;
  jobTitle: string;
  companyName: string;
  location: string;
  status: ApplicationStatus;
  submittedAt: string;
  statusChangedAt: string;
}

export function CandidateApplicationsPage() {
  const navigate = useNavigate();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['candidate', 'applications'],
    queryFn: () => apiRequest<{ data: CandidateApplicationRow[] }>('/api/me/applications'),
  });

  return (
    <CandidateShell
      title="My applications"
      primaryAction={
        <Link
          to="/jobs"
          className="inline-flex min-h-[36px] items-center rounded-[6px] bg-[var(--color-accent)] px-4 text-[14px] font-medium text-white hover:bg-[var(--color-accent-hover)]"
        >
          Browse open roles
        </Link>
      }
    >
      {isLoading && <TableSkeleton rows={4} />}
      {isError && <ErrorState message="Could not load your applications." onRetry={() => refetch()} />}
      {data && data.data.length === 0 && (
        <EmptyState
          message="You have not applied to any positions yet."
          action={
            <Link
              to="/jobs"
              className="inline-flex min-h-[36px] items-center rounded-[6px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[13px] font-medium"
            >
              Find open jobs
            </Link>
          }
        />
      )}
      {data && data.data.length > 0 && (
        <Table
          data={data.data}
          rowKey={(r) => r.id}
          onRowClick={(r) => navigate(`/candidate/applications/${r.id}`)}
          columns={[
            { key: 'jobTitle', header: 'Role', render: (r) => <span className="font-medium">{r.jobTitle}</span> },
            { key: 'companyName', header: 'Company', render: (r) => r.companyName },
            { key: 'location', header: 'Location', render: (r) => r.location },
            { key: 'status', header: 'Stage', render: (r) => <StageBadge status={r.status} /> },
            {
              key: 'submittedAt',
              header: 'Submitted',
              align: 'right',
              render: (r) => new Date(r.submittedAt).toLocaleDateString('en-IN'),
            },
          ]}
        />
      )}
    </CandidateShell>
  );
}
