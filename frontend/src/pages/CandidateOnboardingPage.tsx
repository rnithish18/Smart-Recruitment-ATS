import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { OnboardingTaskStatus } from '@ats/shared';
import { CandidateShell } from '../components/layout/AppShell';
import {
  Badge,
  Checkbox,
  CompanyTile,
  EmptyState,
  ErrorState,
  ProgressBar,
  TableSkeleton,
  useToast,
} from '../components/ui';
import { ApiClientError, apiRequest } from '../lib/api';

interface CandidateTaskItem {
  id: string;
  jobTitle: string;
  companyName: string;
  title: string;
  description: string | null;
  dueDate: string | null;
  status: OnboardingTaskStatus;
}

export function CandidateOnboardingPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['candidate', 'onboarding'],
    queryFn: () => apiRequest<{ data: CandidateTaskItem[] }>('/api/me/onboarding'),
  });

  const completeMutation = useMutation({
    mutationFn: (taskId: string) =>
      apiRequest(`/api/me/onboarding/${taskId}/complete`, { method: 'POST' }),
    onSuccess: async () => {
      showToast('Task marked complete');
      await queryClient.invalidateQueries({ queryKey: ['candidate', 'onboarding'] });
      await queryClient.invalidateQueries({ queryKey: ['candidate', 'overview'] });
    },
    onError: (err) => {
      showToast(err instanceof ApiClientError ? err.message : 'Could not complete task', 'error');
    },
  });

  const tasks = data?.data ?? [];
  const completedCount = tasks.filter((t) => t.status === 'DONE').length;
  const percent = tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0;

  return (
    <CandidateShell title="Onboarding tasks">
      {isLoading && <TableSkeleton rows={4} />}
      {isError && (
        <ErrorState message="Could not load onboarding tasks." onRetry={() => refetch()} />
      )}
      {data && tasks.length === 0 && (
        <EmptyState
          illustration="clipboard"
          message="Onboarding tasks appear once you accept an offer."
        />
      )}
      {data && tasks.length > 0 && (
        <div className="max-w-[820px] space-y-6">
          <div className="saas-card flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="flex-1 min-w-[220px] space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                  Checklist progress
                </h2>
                <span className="text-[13px] font-medium text-[var(--color-text-muted)] tabular-nums">
                  {completedCount} of {tasks.length} tasks
                </span>
              </div>
              <ProgressBar value={percent} label={`${percent}% complete`} />
            </div>

            {/* Simple original inline clipboard SVG */}
            <svg
              aria-hidden="true"
              viewBox="0 0 64 64"
              className="h-14 w-14 shrink-0"
              fill="none"
            >
              <rect x="14" y="12" width="36" height="44" rx="8" fill="#E7EFF9" stroke="#2457D6" strokeWidth="2" />
              <rect x="24" y="8" width="16" height="8" rx="3" fill="#5B3FD0" />
              <path d="M23 29L27 33L35 25" stroke="#1F7A4D" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              <line x1="23" y1="41" x2="41" y2="41" stroke="#54607F" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </div>

          <div className="saas-card divide-y divide-[var(--color-border)]">
            {tasks.map((task) => {
              const isDone = task.status === 'DONE';
              return (
                <div
                  key={task.id}
                  className="flex flex-wrap items-start justify-between gap-3 px-5 py-4"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="pt-0.5">
                      <Checkbox
                        label=""
                        aria-label={`Mark ${task.title} complete`}
                        checked={isDone}
                        disabled={isDone || completeMutation.isPending}
                        onCheckedChange={(checked) => {
                          if (checked && !isDone) {
                            completeMutation.mutate(task.id);
                          }
                        }}
                      />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[15px] font-semibold text-[var(--color-text)]">
                          {task.title}
                        </p>
                        <Badge tone={isDone ? 'success' : 'warning'}>{task.status}</Badge>
                      </div>
                      {task.description && (
                        <p className="text-[13px] text-[var(--color-text-muted)]">
                          {task.description}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[12px] text-[var(--color-text-muted)]">
                        <span className="inline-flex items-center gap-1.5">
                          <CompanyTile name={task.companyName} size="sm" />
                          <span>
                            {task.jobTitle} · {task.companyName}
                          </span>
                        </span>
                        {task.dueDate && (
                          <span className="rounded-full bg-[var(--color-sunken)] px-2.5 py-0.5 tabular-nums">
                            Due {task.dueDate}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </CandidateShell>
  );
}
