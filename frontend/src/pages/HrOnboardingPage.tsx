import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import type { OnboardingOwnerType, OnboardingTaskStatus } from '@ats/shared';
import { StaffShell } from '../components/layout/AppShell';
import {
  Badge,
  Button,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  Select,
  TableSkeleton,
  useToast,
} from '../components/ui';
import { ApiClientError, apiRequest } from '../lib/api';

interface OnboardingGroup {
  applicationId: string;
  candidateName: string;
  candidateEmail: string;
  jobTitle: string;
  tasks: Array<{
    id: string;
    title: string;
    ownerType: OnboardingOwnerType;
    dueDate: string | null;
    status: OnboardingTaskStatus;
  }>;
}

export function HrOnboardingPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [addTargetAppId, setAddTargetAppId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [ownerType, setOwnerType] = useState<OnboardingOwnerType>('HR');
  const [dueDate, setDueDate] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['hr', 'onboarding'],
    queryFn: () => apiRequest<{ data: OnboardingGroup[] }>('/api/onboarding'),
  });

  const toggleMutation = useMutation({
    mutationFn: (vars: { id: string; status: OnboardingTaskStatus }) =>
      apiRequest(`/api/onboarding-tasks/${vars.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: vars.status }),
      }),
    onSuccess: async () => {
      showToast('Task updated');
      await queryClient.invalidateQueries({ queryKey: ['hr', 'onboarding'] });
    },
    onError: (err) => {
      showToast(err instanceof ApiClientError ? err.message : 'Update failed', 'error');
    },
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/api/applications/${addTargetAppId}/onboarding-tasks`, {
        method: 'POST',
        body: JSON.stringify({
          title,
          ownerType,
          dueDate: dueDate || null,
        }),
      }),
    onSuccess: async () => {
      setAddTargetAppId(null);
      setTitle('');
      setDueDate('');
      showToast('Onboarding task added');
      await queryClient.invalidateQueries({ queryKey: ['hr', 'onboarding'] });
    },
  });

  return (
    <StaffShell title="Onboarding">
      {isLoading && <TableSkeleton rows={5} />}
      {isError && <ErrorState message="Could not load onboarding." onRetry={() => refetch()} />}
      {data && data.data.length === 0 && (
        <EmptyState message="No hired candidates with onboarding checklists yet." />
      )}
      {data && data.data.length > 0 && (
        <div className="space-y-6">
          {data.data.map((group) => (
            <section
              key={group.applicationId}
              className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] pb-3">
                <div>
                  <Link
                    to={`/hr/applications/${group.applicationId}`}
                    className="text-[16px] font-semibold text-[var(--color-text)] hover:text-[var(--color-accent)]"
                  >
                    {group.candidateName}
                  </Link>
                  <p className="text-[13px] text-[var(--color-text-muted)]">
                    {group.jobTitle} · {group.candidateEmail}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setAddTargetAppId(group.applicationId)}
                >
                  Add task
                </Button>
              </div>
              <div className="divide-y divide-[var(--color-border)]">
                {group.tasks.map((t) => (
                  <div
                    key={t.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                  >
                    <div className="flex items-center gap-2">
                      <Badge tone={t.ownerType === 'HR' ? 'info' : 'neutral'}>{t.ownerType}</Badge>
                      <span
                        className={`text-[14px] ${
                          t.status === 'DONE'
                            ? 'line-through text-[var(--color-text-muted)]'
                            : 'text-[var(--color-text)]'
                        }`}
                      >
                        {t.title}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      {t.dueDate && (
                        <span className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                          Due {t.dueDate}
                        </span>
                      )}
                      <Button
                        variant={t.status === 'DONE' ? 'quiet' : 'secondary'}
                        size="sm"
                        onClick={() =>
                          toggleMutation.mutate({
                            id: t.id,
                            status: t.status === 'DONE' ? 'PENDING' : 'DONE',
                          })
                        }
                      >
                        {t.status === 'DONE' ? 'Reopen' : 'Mark done'}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <Dialog
        open={addTargetAppId !== null}
        onOpenChange={(open) => !open && setAddTargetAppId(null)}
        title="Add onboarding task"
      >
        <div className="space-y-3">
          <Input label="Task title" value={title} onChange={(e) => setTitle(e.target.value)} />
          <Select
            label="Owner"
            value={ownerType}
            onValueChange={(v) => setOwnerType(v as OnboardingOwnerType)}
            options={[
              { value: 'HR', label: 'HR' },
              { value: 'CANDIDATE', label: 'Candidate' },
            ]}
          />
          <Input
            label="Due date (optional)"
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="quiet" onClick={() => setAddTargetAppId(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={title.trim().length < 2}
              loading={createMutation.isPending}
              onClick={() => createMutation.mutate()}
            >
              Add task
            </Button>
          </div>
        </div>
      </Dialog>
    </StaffShell>
  );
}
