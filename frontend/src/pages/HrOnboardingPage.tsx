import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { OnboardingDocumentType, OnboardingOwnerType, OnboardingTaskStatus } from '@ats/shared';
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
  Textarea,
  useToast,
  type BadgeTone,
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
  documents?: Array<{
    id: string;
    docType: OnboardingDocumentType;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
    status: 'PENDING_REVIEW' | 'VERIFIED' | 'REUPLOAD_REQUESTED';
    reviewNote: string | null;
  }>;
  form?: {
    id: string;
    fullLegalName: string;
    phone: string;
    address: string;
    city: string;
    emergencyContactName: string;
    emergencyContactRelation: string;
    emergencyContactPhone: string;
    status: 'PENDING_REVIEW' | 'APPROVED' | 'CHANGES_REQUESTED';
    reviewNote: string | null;
  } | null;
}

const DOC_STATUS_UI: Record<
  'PENDING_REVIEW' | 'VERIFIED' | 'REUPLOAD_REQUESTED',
  { label: string; tone: BadgeTone }
> = {
  PENDING_REVIEW: { label: 'Pending review', tone: 'warning' },
  VERIFIED: { label: 'Verified', tone: 'success' },
  REUPLOAD_REQUESTED: { label: 'Re-upload requested', tone: 'danger' },
};

const FORM_STATUS_UI: Record<
  'PENDING_REVIEW' | 'APPROVED' | 'CHANGES_REQUESTED',
  { label: string; tone: BadgeTone }
> = {
  PENDING_REVIEW: { label: 'Pending approval', tone: 'warning' },
  APPROVED: { label: 'Approved', tone: 'success' },
  CHANGES_REQUESTED: { label: 'Changes requested', tone: 'danger' },
};

export function HrOnboardingPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [addTargetAppId, setAddTargetAppId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [ownerType, setOwnerType] = useState<OnboardingOwnerType>('HR');
  const [dueDate, setDueDate] = useState('');

  const [reuploadTargetDoc, setReuploadTargetDoc] = useState<{
    id: string;
    label: string;
  } | null>(null);
  const [reuploadReason, setReuploadReason] = useState('');

  const [changesTargetAppId, setChangesTargetAppId] = useState<string | null>(null);
  const [changesReason, setChangesReason] = useState('');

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

  const reviewDocMutation = useMutation({
    mutationFn: ({
      docId,
      action,
      note,
    }: {
      docId: string;
      action: 'VERIFY' | 'REQUEST_REUPLOAD';
      note?: string;
    }) =>
      apiRequest(`/api/onboarding/documents/${docId}/review`, {
        method: 'POST',
        body: JSON.stringify({ action, ...(note ? { note } : {}) }),
      }),
    onSuccess: async (_res, vars) => {
      setReuploadTargetDoc(null);
      setReuploadReason('');
      showToast(vars.action === 'VERIFY' ? 'Document marked verified' : 'Re-upload requested');
      await queryClient.invalidateQueries({ queryKey: ['hr', 'onboarding'] });
    },
    onError: (err) => {
      showToast(err instanceof ApiClientError ? err.message : 'Document update failed', 'error');
    },
  });

  const reviewFormMutation = useMutation({
    mutationFn: ({
      applicationId,
      action,
      note,
    }: {
      applicationId: string;
      action: 'APPROVE' | 'REQUEST_CHANGES';
      note?: string;
    }) =>
      apiRequest(`/api/onboarding/forms/${applicationId}/review`, {
        method: 'POST',
        body: JSON.stringify({ action, ...(note ? { note } : {}) }),
      }),
    onSuccess: async (_res, vars) => {
      setChangesTargetAppId(null);
      setChangesReason('');
      showToast(vars.action === 'APPROVE' ? 'Employee info approved' : 'Changes requested');
      await queryClient.invalidateQueries({ queryKey: ['hr', 'onboarding'] });
    },
    onError: (err) => {
      showToast(err instanceof ApiClientError ? err.message : 'Form review failed', 'error');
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
              className="saas-card p-5 space-y-3"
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

              {/* Documents verification panel */}
              <div className="border-t border-[var(--color-border)] pt-3 space-y-2.5">
                <h3 className="text-[14px] font-semibold text-[var(--color-text)]">
                  Verification documents
                </h3>
                {!group.documents || group.documents.length === 0 ? (
                  <p className="text-[12px] text-[var(--color-text-muted)]">
                    No documents uploaded by the candidate yet.
                  </p>
                ) : (
                  <div className="grid gap-3 md:grid-cols-2">
                    {group.documents.map((doc) => {
                      const docLabel =
                        doc.docType === 'ID_PROOF' ? 'ID Proof' : 'Education Certificate';
                      const badge = DOC_STATUS_UI[doc.status];
                      return (
                        <div
                          key={doc.id}
                          className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-3.5 space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[13px] font-semibold text-[var(--color-text)]">
                              {docLabel}
                            </span>
                            <Badge tone={badge.tone}>{badge.label}</Badge>
                          </div>
                          <p className="truncate text-[12px] text-[var(--color-text-muted)]">
                            {doc.originalName} ({Math.max(1, Math.round(doc.sizeBytes / 1024))} KB)
                          </p>
                          {doc.reviewNote && (
                            <p className="text-[12px] text-[var(--color-danger)]">
                              Note: {doc.reviewNote}
                            </p>
                          )}
                          <div className="flex flex-wrap gap-2 pt-1">
                            <a
                              href={`/api/onboarding/documents/${doc.id}/file`}
                              download
                              className="inline-flex min-h-[32px] items-center gap-1 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-[12px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                            >
                              <Download className="h-3.5 w-3.5" />
                              View
                            </a>
                            {doc.status !== 'VERIFIED' && (
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                loading={
                                  reviewDocMutation.isPending &&
                                  reviewDocMutation.variables?.docId === doc.id &&
                                  reviewDocMutation.variables?.action === 'VERIFY'
                                }
                                onClick={() =>
                                  reviewDocMutation.mutate({ docId: doc.id, action: 'VERIFY' })
                                }
                              >
                                Verify
                              </Button>
                            )}
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                setReuploadReason('');
                                setReuploadTargetDoc({ id: doc.id, label: docLabel });
                              }}
                            >
                              Request re-upload
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Employee information form review panel */}
              <div className="border-t border-[var(--color-border)] pt-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-[14px] font-semibold text-[var(--color-text)]">
                    Employee information form
                  </h3>
                  {group.form && (
                    <Badge tone={FORM_STATUS_UI[group.form.status].tone}>
                      {FORM_STATUS_UI[group.form.status].label}
                    </Badge>
                  )}
                </div>
                {!group.form ? (
                  <p className="text-[12px] text-[var(--color-text-muted)]">
                    Employee information form not submitted yet.
                  </p>
                ) : (
                  <div className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-3.5 space-y-2 text-[13px]">
                    <div className="grid gap-2 sm:grid-cols-2">
                      <p>
                        <span className="text-[var(--color-text-muted)]">Legal name:</span>{' '}
                        <span className="font-medium">{group.form.fullLegalName}</span>
                      </p>
                      <p>
                        <span className="text-[var(--color-text-muted)]">Phone:</span>{' '}
                        <span className="font-medium">{group.form.phone}</span>
                      </p>
                      <p className="sm:col-span-2">
                        <span className="text-[var(--color-text-muted)]">Address:</span>{' '}
                        <span className="font-medium">
                          {group.form.address}, {group.form.city}
                        </span>
                      </p>
                      <p className="sm:col-span-2">
                        <span className="text-[var(--color-text-muted)]">Emergency contact:</span>{' '}
                        <span className="font-medium">
                          {group.form.emergencyContactName} ({group.form.emergencyContactRelation}) ·{' '}
                          {group.form.emergencyContactPhone}
                        </span>
                      </p>
                    </div>
                    {group.form.reviewNote && (
                      <p className="text-[12px] text-[var(--color-warning)]">
                        Review note: {group.form.reviewNote}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2 pt-1">
                      {group.form.status !== 'APPROVED' && (
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          loading={reviewFormMutation.isPending}
                          onClick={() =>
                            reviewFormMutation.mutate({
                              applicationId: group.applicationId,
                              action: 'APPROVE',
                            })
                          }
                        >
                          Approve form
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setChangesReason('');
                          setChangesTargetAppId(group.applicationId);
                        }}
                      >
                        Request changes
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </section>
          ))}
        </div>
      )}

      <Dialog
        open={reuploadTargetDoc !== null}
        onOpenChange={(open) => !open && setReuploadTargetDoc(null)}
        title={`Request re-upload: ${reuploadTargetDoc?.label ?? ''}`}
      >
        <div className="space-y-3">
          <Textarea
            label="Reason for re-upload"
            rows={3}
            value={reuploadReason}
            onChange={(e) => setReuploadReason(e.target.value)}
            placeholder="e.g. Uploaded scan is cropped; include the full document header."
          />
          <div className="flex justify-end gap-2">
            <Button variant="quiet" onClick={() => setReuploadTargetDoc(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={reuploadReason.trim().length < 5}
              loading={reviewDocMutation.isPending}
              onClick={() =>
                reviewDocMutation.mutate({
                  docId: reuploadTargetDoc!.id,
                  action: 'REQUEST_REUPLOAD',
                  note: reuploadReason.trim(),
                })
              }
            >
              Send request
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={changesTargetAppId !== null}
        onOpenChange={(open) => !open && setChangesTargetAppId(null)}
        title="Request employee form updates"
      >
        <div className="space-y-3">
          <Textarea
            label="Reason / requested changes"
            rows={3}
            value={changesReason}
            onChange={(e) => setChangesReason(e.target.value)}
            placeholder="e.g. Confirm emergency contact country dialing code."
          />
          <div className="flex justify-end gap-2">
            <Button variant="quiet" onClick={() => setChangesTargetAppId(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={changesReason.trim().length < 5}
              loading={reviewFormMutation.isPending}
              onClick={() =>
                reviewFormMutation.mutate({
                  applicationId: changesTargetAppId!,
                  action: 'REQUEST_CHANGES',
                  note: changesReason.trim(),
                })
              }
            >
              Request updates
            </Button>
          </div>
        </div>
      </Dialog>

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
