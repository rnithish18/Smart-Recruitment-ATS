import { useQuery } from '@tanstack/react-query';
import type { InterviewStatus } from '@ats/shared';
import { CandidateShell } from '../components/layout/AppShell';
import { Badge, EmptyState, ErrorState, TableSkeleton, type BadgeTone } from '../components/ui';
import { apiRequest } from '../lib/api';

interface CandidateInterviewItem {
  id: string;
  jobTitle: string;
  companyName: string;
  title: string;
  type: string;
  startsAt: string;
  endsAt: string;
  timeZone: string;
  locationOrLink: string;
  status: InterviewStatus;
}

const statusTone: Record<InterviewStatus, BadgeTone> = {
  SCHEDULED: 'info',
  COMPLETED: 'success',
  CANCELLED: 'danger',
};

export function CandidateInterviewsPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['candidate', 'interviews'],
    queryFn: () => apiRequest<{ data: CandidateInterviewItem[] }>('/api/me/interviews'),
  });

  return (
    <CandidateShell title="My interviews">
      {isLoading && <TableSkeleton rows={4} />}
      {isError && (
        <ErrorState message="Could not load your interviews." onRetry={() => refetch()} />
      )}
      {data && data.data.length === 0 && (
        <EmptyState message="You have no scheduled or past interviews yet." />
      )}
      {data && data.data.length > 0 && (
        <div className="divide-y divide-[var(--color-border)] rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)]">
          {data.data.map((iv) => (
            <div
              key={iv.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <p className="text-[15px] font-semibold text-[var(--color-text)]">{iv.title}</p>
                  <Badge tone={statusTone[iv.status]}>{iv.status}</Badge>
                </div>
                <p className="text-[13px] text-[var(--color-text-muted)]">
                  {iv.jobTitle} · {iv.companyName} · {iv.type}
                </p>
                {iv.status === 'SCHEDULED' && (
                  <p className="text-[13px] text-[var(--color-text)]">
                    Location / Link: {iv.locationOrLink}
                  </p>
                )}
              </div>
              <p className="text-[13px] text-[var(--color-text)] tabular-nums">
                {new Date(iv.startsAt).toLocaleString('en-IN')} ({iv.timeZone})
              </p>
            </div>
          ))}
        </div>
      )}
    </CandidateShell>
  );
}
