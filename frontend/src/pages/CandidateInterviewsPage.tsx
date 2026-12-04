import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { CalendarPlus, MapPin, MessageSquare, Video } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { InterviewStatus } from '@ats/shared';
import { CandidateShell } from '../components/layout/AppShell';
import {
  Badge,
  CompanyTile,
  EmptyState,
  ErrorState,
  TableSkeleton,
  type BadgeTone,
} from '../components/ui';
import { apiRequest } from '../lib/api';

interface CandidateInterviewItem {
  id: string;
  jobId: string;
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
        <EmptyState
          illustration="calendar"
          message="No interviews scheduled yet."
          action={
            <Link
              to="/candidate/applications"
              className="inline-flex min-h-[38px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-4 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
            >
              View my applications
            </Link>
          }
        />
      )}
      {data && data.data.length > 0 && (
        <div className="max-w-[880px] space-y-4">
          {data.data.map((iv) => {
            const start = new Date(iv.startsAt);
            return (
              <div
                key={iv.id}
                className="saas-card flex flex-wrap items-center justify-between gap-4 p-5"
              >
                <div className="flex items-start gap-4 min-w-0">
                  {/* Date block */}
                  <div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-[12px] bg-[var(--color-info-soft)] text-[var(--color-info)]">
                    <span className="text-[11px] font-semibold uppercase">
                      {format(start, 'MMM')}
                    </span>
                    <span className="text-[22px] font-semibold leading-none tabular-nums">
                      {format(start, 'dd')}
                    </span>
                  </div>

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[16px] font-semibold text-[var(--color-text)]">
                        {iv.title}
                      </p>
                      <Badge tone={statusTone[iv.status]}>{iv.status}</Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[13px] text-[var(--color-text-muted)]">
                      <CompanyTile name={iv.companyName} size="sm" />
                      <span>
                        {iv.jobTitle} · {iv.companyName} · {iv.type}
                      </span>
                    </div>
                    {iv.status === 'SCHEDULED' && (
                      <p className="inline-flex items-center gap-1.5 text-[13px] text-[var(--color-text)]">
                        {iv.type === 'VIDEO' ? (
                          <Video className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                        ) : (
                          <MapPin className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                        )}
                        <span>{iv.locationOrLink}</span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-col items-end gap-2 text-right text-[13px] text-[var(--color-text)] tabular-nums">
                  <div>
                    <p className="font-medium">{format(start, 'h:mm a')}</p>
                    <p className="text-[12px] text-[var(--color-text-muted)]">{iv.timeZone}</p>
                  </div>
                  {iv.status === 'SCHEDULED' && (
                    <div className="flex flex-wrap justify-end gap-2">
                      <a
                        href={`/api/me/interviews/${iv.id}/ics`}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[12px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                      >
                        <CalendarPlus className="h-3.5 w-3.5" />
                        Download .ics
                      </a>
                      <Link
                        to={`/candidate/practice?jobId=${encodeURIComponent(iv.jobId)}`}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[12px] font-medium text-[var(--color-primary)] hover:bg-[var(--color-sunken)]"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                        Prepare
                      </Link>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </CandidateShell>
  );
}
