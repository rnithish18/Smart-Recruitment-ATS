import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  COMPANY_VERIFICATION_LABELS,
  CompanyVerificationStatusSchema,
  JOB_APPROVAL_LABELS,
  type CompanyVerificationStatus,
  type JobApprovalStatus,
} from '@ats/shared';
import { StaffShell } from '../components/layout/AppShell';
import {
  Badge,
  Button,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  Select,
  Skeleton,
  Textarea,
  useToast,
} from '../components/ui';
import { ApiClientError, apiRequest } from '../lib/api';

interface CompanyData {
  id: string;
  name: string;
  slug: string;
  timeZone: string;
  currency: string;
  verificationStatus: CompanyVerificationStatus;
  verificationNote: string | null;
  verifiedAt: string | null;
  dataRetentionDays: number | null;
  defaultRetentionDays: number;
  effectiveRetentionDays: number;
}

interface RetentionCleanupSummary {
  dryRun: boolean;
  companyName: string;
  retentionDays: number;
  defaultRetentionDays: number;
  cutoffAt: string;
  expiredCoverNotes: number;
  expiredNotifications: number;
  expiredAbandonedStarts: number;
}

interface AdminJobRow {
  id: string;
  title: string;
  department: string;
  location: string;
  status: string;
  approvalStatus: JobApprovalStatus;
  approvalNote: string | null;
  approvedAt: string | null;
  creatorName: string;
  updatedAt: string;
}

function verificationTone(status: CompanyVerificationStatus) {
  if (status === 'VERIFIED') return 'success' as const;
  if (status === 'PENDING') return 'warning' as const;
  if (status === 'ACTION_REQUIRED') return 'danger' as const;
  return 'neutral' as const;
}

function approvalTone(status: JobApprovalStatus) {
  if (status === 'APPROVED') return 'success' as const;
  if (status === 'PENDING_REVIEW') return 'warning' as const;
  return 'danger' as const;
}

export function AdminCompanyPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [name, setName] = useState('');
  const [timeZone, setTimeZone] = useState('');
  const [currency, setCurrency] = useState('');
  const [retentionDaysInput, setRetentionDaysInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [retentionResult, setRetentionResult] = useState<RetentionCleanupSummary | null>(null);
  const [confirmCleanupOpen, setConfirmCleanupOpen] = useState(false);

  const [verifStatus, setVerifStatus] = useState<CompanyVerificationStatus>('VERIFIED');
  const [verifNote, setVerifNote] = useState('');
  const [verifError, setVerifError] = useState<string | null>(null);

  const [decisionTarget, setDecisionTarget] = useState<{
    job: AdminJobRow;
    decision: 'APPROVED' | 'CHANGES_REQUESTED';
  } | null>(null);
  const [decisionNote, setDecisionNote] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin', 'company'],
    queryFn: () => apiRequest<{ company: CompanyData }>('/api/admin/company'),
  });

  const jobsQuery = useQuery({
    queryKey: ['admin', 'jobs'],
    queryFn: () => apiRequest<{ data: AdminJobRow[] }>('/api/admin/jobs'),
  });

  useEffect(() => {
    if (data?.company) {
      setName(data.company.name);
      setTimeZone(data.company.timeZone);
      setCurrency(data.company.currency);
      setRetentionDaysInput(
        data.company.dataRetentionDays ? String(data.company.dataRetentionDays) : '',
      );
      setVerifStatus(data.company.verificationStatus ?? 'VERIFIED');
      setVerifNote(data.company.verificationNote ?? '');
    }
  }, [data]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSaving(true);
    try {
      const parsedRetention = retentionDaysInput.trim() ? Number(retentionDaysInput.trim()) : null;
      await apiRequest('/api/admin/company', {
        method: 'PATCH',
        body: JSON.stringify({
          name,
          timeZone,
          currency,
          dataRetentionDays: parsedRetention,
        }),
      });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'company'] });
      await queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
      showToast('Company settings updated');
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Could not update settings.');
    } finally {
      setSaving(false);
    }
  };

  const retentionMutation = useMutation({
    mutationFn: (dryRun: boolean) =>
      apiRequest<RetentionCleanupSummary>('/api/admin/company/retention-cleanup', {
        method: 'POST',
        body: JSON.stringify({ dryRun }),
      }),
    onSuccess: (summary) => {
      setRetentionResult(summary);
      setConfirmCleanupOpen(false);
      showToast(
        summary.dryRun ? 'Retention preview ready' : 'Retention cleanup completed',
      );
    },
    onError: (err) => {
      setConfirmCleanupOpen(false);
      showToast(
        err instanceof ApiClientError ? err.message : 'Retention check failed.',
        'error',
      );
    },
  });

  const verificationMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ company: CompanyData }>('/api/admin/company/verification', {
        method: 'PATCH',
        body: JSON.stringify({
          status: verifStatus,
          note: verifNote.trim(),
        }),
      }),
    onSuccess: async () => {
      setVerifError(null);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'company'] });
      showToast('Company verification updated');
    },
    onError: (err) => {
      setVerifError(
        err instanceof ApiClientError ? err.message : 'Could not update verification status.',
      );
    },
  });

  const jobDecisionMutation = useMutation({
    mutationFn: (vars: { jobId: string; status: 'APPROVED' | 'CHANGES_REQUESTED'; note: string }) =>
      apiRequest(`/api/admin/jobs/${vars.jobId}/approval`, {
        method: 'POST',
        body: JSON.stringify({ status: vars.status, note: vars.note }),
      }),
    onSuccess: async (_res, vars) => {
      setDecisionTarget(null);
      setDecisionNote('');
      await queryClient.invalidateQueries({ queryKey: ['admin', 'jobs'] });
      await queryClient.invalidateQueries({ queryKey: ['hr', 'jobs'] });
      showToast(vars.status === 'APPROVED' ? 'Job approved' : 'Changes requested for job');
    },
    onError: (err) => {
      showToast(err instanceof ApiClientError ? err.message : 'Decision failed.', 'error');
    },
  });

  const jobsList = jobsQuery.data?.data ?? [];

  return (
    <StaffShell title="Company settings" fullWidth>
      <div className="space-y-6">
        {isLoading && <Skeleton className="h-64 max-w-[640px]" />}
        {isError && (
          <ErrorState message="Could not load company settings." onRetry={() => refetch()} />
        )}

        {data && (
          <div className="grid gap-6 lg:grid-cols-2">
            <form onSubmit={handleSave} className="saas-card space-y-4 p-6">
              <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                Workspace configuration
              </h2>
              {errorMsg && <ErrorState message={errorMsg} />}
              <Input label="Company name" value={name} onChange={(e) => setName(e.target.value)} />
              <Input
                label="Time zone"
                hint="Used for analytics date ranges (e.g. Asia/Kolkata)"
                value={timeZone}
                onChange={(e) => setTimeZone(e.target.value)}
              />
              <Input
                label="Default currency"
                hint="3-letter ISO currency code (e.g. INR, USD)"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
              />
              <Input
                label="Data retention (days)"
                type="number"
                min={30}
                max={3650}
                placeholder={`Default (${data.company.defaultRetentionDays} days)`}
                hint={`Leave blank to use server default (${data.company.defaultRetentionDays} days). Active policy: ${data.company.effectiveRetentionDays} days.`}
                value={retentionDaysInput}
                onChange={(e) => setRetentionDaysInput(e.target.value)}
              />
              <Button type="submit" variant="primary" loading={saving} loadingText="Saving...">
                Save settings
              </Button>
            </form>

            {/* Company verification (#23) */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                verificationMutation.mutate();
              }}
              className="saas-card space-y-4 p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                  Company verification
                </h2>
                <Badge tone={verificationTone(data.company.verificationStatus)}>
                  {COMPANY_VERIFICATION_LABELS[data.company.verificationStatus]}
                </Badge>
              </div>
              <p className="text-[12px] text-[var(--color-text-muted)]">
                Only Verified companies can publish new job openings. Status updates are recorded in the audit log.
              </p>
              {verifError && <ErrorState message={verifError} />}
              <Select
                label="Verification status"
                value={verifStatus}
                onValueChange={(v) => setVerifStatus(v as CompanyVerificationStatus)}
                options={CompanyVerificationStatusSchema.options.map((code) => ({
                  value: code,
                  label: COMPANY_VERIFICATION_LABELS[code],
                }))}
              />
              <Textarea
                label="Verification reason / note"
                rows={3}
                value={verifNote}
                onChange={(e) => setVerifNote(e.target.value)}
                placeholder="e.g. Verified employer domain and hiring team credentials"
              />
              <Button
                type="submit"
                variant="secondary"
                loading={verificationMutation.isPending}
                disabled={verifNote.trim().length < 3}
              >
                Update verification status
              </Button>
            </form>
          </div>
        )}

        {/* Data retention cleanup */}
        {data && (
          <section className="saas-card space-y-4 p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                  Data retention cleanup
                </h2>
                <p className="text-[12px] text-[var(--color-text-muted)]">
                  Clear cover notes on closed applications, old outbound email logs, and abandoned drafts older than {data.company.effectiveRetentionDays} days. Runs only when triggered by an Admin.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={retentionMutation.isPending && retentionMutation.variables === true}
                  onClick={() => retentionMutation.mutate(true)}
                >
                  Preview retention impact
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  onClick={() => setConfirmCleanupOpen(true)}
                >
                  Apply retention cleanup
                </Button>
              </div>
            </div>

            {retentionResult && (
              <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-4 text-[13px] space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={retentionResult.dryRun ? 'info' : 'warning'}>
                    {retentionResult.dryRun ? 'Dry-run preview' : 'Cleanup applied'}
                  </Badge>
                  <span className="text-[12px] text-[var(--color-text-muted)]">
                    Cutoff: {retentionResult.cutoffAt.slice(0, 10)} ({retentionResult.retentionDays} days)
                  </span>
                </div>
                <p className="text-[var(--color-text)] tabular-nums">
                  Closed application cover notes: {retentionResult.expiredCoverNotes} · Old outbound notifications: {retentionResult.expiredNotifications} · Abandoned drafts: {retentionResult.expiredAbandonedStarts}
                </p>
              </div>
            )}
          </section>
        )}

        {/* Job approval moderation queue (#23) */}
        <section className="saas-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                Job approval workflow
              </h2>
              <p className="text-[12px] text-[var(--color-text-muted)]">
                Review job drafts submitted by HR or request updates before publication.
              </p>
            </div>
            <Badge tone="neutral">{jobsList.length} active roles</Badge>
          </div>

          {jobsQuery.isLoading && <Skeleton className="h-32 w-full" />}
          {jobsQuery.isError && (
            <ErrorState message="Could not load jobs list." onRetry={() => jobsQuery.refetch()} />
          )}
          {jobsQuery.data && jobsList.length === 0 && (
            <EmptyState message="No active jobs to moderate." />
          )}
          {jobsList.length > 0 && (
            <div className="divide-y divide-[var(--color-border)] rounded-[12px] border border-[var(--color-border)]">
              {jobsList.map((j) => (
                <div
                  key={j.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-[13px]"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-[var(--color-text)]">{j.title}</p>
                      <Badge tone="neutral">{j.status}</Badge>
                      <Badge tone={approvalTone(j.approvalStatus)}>
                        {JOB_APPROVAL_LABELS[j.approvalStatus]}
                      </Badge>
                    </div>
                    <p className="text-[12px] text-[var(--color-text-muted)]">
                      {j.department} · {j.location} · Created by {j.creatorName}
                    </p>
                    {j.approvalNote && (
                      <p className="text-[12px] text-[var(--color-text-muted)]">
                        Review note: {j.approvalNote}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        setDecisionNote('Approved for publication');
                        setDecisionTarget({ job: j, decision: 'APPROVED' });
                      }}
                    >
                      Approve
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setDecisionNote('');
                        setDecisionTarget({ job: j, decision: 'CHANGES_REQUESTED' });
                      }}
                    >
                      Request changes
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <Dialog
        open={confirmCleanupOpen && Boolean(data?.company)}
        onOpenChange={setConfirmCleanupOpen}
        title={
          data?.company
            ? `Apply retention cleanup for "${data.company.name}"`
            : 'Apply retention cleanup'
        }
        description={
          data?.company
            ? `This erases aged cover notes, notification logs, and abandoned application drafts older than ${data.company.effectiveRetentionDays} days. This cannot be undone.`
            : undefined
        }
      >
        <div className="flex justify-end gap-2">
          <Button variant="quiet" onClick={() => setConfirmCleanupOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={retentionMutation.isPending && retentionMutation.variables === false}
            onClick={() => retentionMutation.mutate(false)}
          >
            Confirm retention cleanup
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={decisionTarget !== null}
        onOpenChange={(open) => !open && setDecisionTarget(null)}
        title={
          decisionTarget
            ? `${decisionTarget.decision === 'APPROVED' ? 'Approve' : 'Request changes for'} "${decisionTarget.job.title}"`
            : 'Job review'
        }
        description="Provide a clear review note recorded in the company audit trail."
      >
        <div className="space-y-4">
          <Textarea
            label="Approval review note"
            rows={3}
            value={decisionNote}
            onChange={(e) => setDecisionNote(e.target.value)}
            placeholder="e.g. Verified compensation band and hiring requirements"
          />
          <div className="flex justify-end gap-2">
            <Button variant="quiet" onClick={() => setDecisionTarget(null)}>
              Cancel
            </Button>
            <Button
              variant={decisionTarget?.decision === 'APPROVED' ? 'primary' : 'danger'}
              disabled={decisionNote.trim().length < 3}
              loading={jobDecisionMutation.isPending}
              onClick={() =>
                decisionTarget &&
                jobDecisionMutation.mutate({
                  jobId: decisionTarget.job.id,
                  status: decisionTarget.decision,
                  note: decisionNote.trim(),
                })
              }
            >
              {decisionTarget?.decision === 'APPROVED' ? 'Confirm approval' : 'Submit feedback'}
            </Button>
          </div>
        </div>
      </Dialog>
    </StaffShell>
  );
}
