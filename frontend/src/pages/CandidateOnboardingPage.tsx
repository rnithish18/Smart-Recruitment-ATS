import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { OnboardingTaskStatus } from '@ats/shared';
import { CandidateShell } from '../components/layout/AppShell';
import { Badge, Button, EmptyState, ErrorState, TableSkeleton, useToast } from '../components/ui';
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

  return (
    <CandidateShell title="Onboarding tasks">
      {isLoading && <TableSkeleton rows={4} />}
      {isError && (
        <ErrorState message="Could not load onboarding tasks." onRetry={() => refetch()} />
      )}
      {data && data.data.length === 0 && (
        <EmptyState message="Onboarding tasks appear once you accept an offer." />
      )}
      {data && data.data.length > 0 && (
        <div className="max-w-[760px] divide-y divide-[var(--color-border)] rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)]">
          {data.data.map((task) => (
            <div
              key={task.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <p className="text-[15px] font-medium text-[var(--color-text)]">{task.title}</p>
                  <Badge tone={task.status === 'DONE' ? 'success' : 'warning'}>
                    {task.status}
                  </Badge>
                </div>
                <p className="text-[13px] text-[var(--color-text-muted)]">
                  {task.jobTitle} · {task.companyName}
                  {task.dueDate ? ` · Due ${task.dueDate}` : ''}
                </p>
                {task.description && (
                  <p className="text-[13px] text-[var(--color-text)]">{task.description}</p>
                )}
              </div>
              {task.status === 'PENDING' && (
                <Button
                  variant="primary"
                  size="sm"
                  loading={completeMutation.isPending}
                  onClick={() => completeMutation.mutate(task.id)}
                >
                  Mark complete
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
    </CandidateShell>
  );
}
