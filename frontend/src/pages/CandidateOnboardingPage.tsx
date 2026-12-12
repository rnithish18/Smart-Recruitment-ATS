import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Award,
  Check,
  CheckCircle2,
  Circle,
  Download,
  FileCheck2,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import type { OnboardingDocumentType, OnboardingTaskStatus } from '@ats/shared';
import { CandidatePageBanner } from '../components/CandidatePageBanner';
import { CandidateShell } from '../components/layout/AppShell';
import {
  Badge,
  Button,
  Checkbox,
  CompanyTile,
  EmptyState,
  ErrorState,
  Input,
  ProgressBar,
  TableSkeleton,
  useToast,
  type BadgeTone,
} from '../components/ui';
import { useRuntimeConfig } from '../context/RuntimeContext';
import { ApiClientError, apiRequest, clearCsrfToken, getCsrfToken } from '../lib/api';

interface CandidateTaskItem {
  id: string;
  applicationId?: string;
  jobTitle: string;
  companyName: string;
  title: string;
  description: string | null;
  dueDate: string | null;
  status: OnboardingTaskStatus;
}

interface OnboardingDocItem {
  id: string;
  docType: OnboardingDocumentType;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  status: 'PENDING_REVIEW' | 'VERIFIED' | 'REUPLOAD_REQUESTED';
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

interface OnboardingFormItem {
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
  reviewedAt: string | null;
  updatedAt: string;
}

interface OnboardingWorkflow {
  applicationId: string;
  jobTitle: string;
  department: string;
  companyName: string;
  offerAcceptedAt: string;
  completionPercent: number;
  allComplete: boolean;
  pendingReminders: string[];
  stepper: Array<{
    key: string;
    label: string;
    state: 'done' | 'current' | 'action_required' | 'upcoming';
  }>;
  documents: OnboardingDocItem[];
  form: OnboardingFormItem | null;
  tasks: CandidateTaskItem[];
}

const DOC_LABELS: Record<OnboardingDocumentType, { title: string; formatHint: string }> = {
  ID_PROOF: {
    title: 'Identity proof (sample)',
    formatHint: 'Synthetic ID sample in PDF, JPG, or PNG format',
  },
  EDUCATION_CERTIFICATE: {
    title: 'Education certificate (sample)',
    formatHint: 'Sample degree or diploma document in PDF, JPG, or PNG format',
  },
};

const DOC_STATUS_UI: Record<
  OnboardingDocItem['status'],
  { label: string; tone: BadgeTone }
> = {
  PENDING_REVIEW: { label: 'Pending verification', tone: 'warning' },
  VERIFIED: { label: 'Verified', tone: 'success' },
  REUPLOAD_REQUESTED: { label: 'Re-upload requested', tone: 'danger' },
};

const FORM_STATUS_UI: Record<
  OnboardingFormItem['status'],
  { label: string; tone: BadgeTone }
> = {
  PENDING_REVIEW: { label: 'Pending HR approval', tone: 'warning' },
  APPROVED: { label: 'Approved', tone: 'success' },
  CHANGES_REQUESTED: { label: 'Changes requested', tone: 'danger' },
};

function OnboardingWorkflowCard({
  wf,
  onCompleteTask,
  completePending,
  onRefresh,
}: {
  wf: OnboardingWorkflow;
  onCompleteTask: (taskId: string) => void;
  completePending: boolean;
  onRefresh: () => Promise<void>;
}) {
  const { showToast } = useToast();
  const { maxUploadMb, demoMode } = useRuntimeConfig();
  const maxDocLimitMb = Math.min(5, maxUploadMb);
  const [uploadingType, setUploadingType] = useState<OnboardingDocumentType | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [fullLegalName, setFullLegalName] = useState(wf.form?.fullLegalName ?? '');
  const [phone, setPhone] = useState(wf.form?.phone ?? '');
  const [address, setAddress] = useState(wf.form?.address ?? '');
  const [city, setCity] = useState(wf.form?.city ?? '');
  const [emergencyContactName, setEmergencyContactName] = useState(
    wf.form?.emergencyContactName ?? '',
  );
  const [emergencyContactRelation, setEmergencyContactRelation] = useState(
    wf.form?.emergencyContactRelation ?? '',
  );
  const [emergencyContactPhone, setEmergencyContactPhone] = useState(
    wf.form?.emergencyContactPhone ?? '',
  );

  useEffect(() => {
    if (wf.form) {
      setFullLegalName(wf.form.fullLegalName);
      setPhone(wf.form.phone);
      setAddress(wf.form.address);
      setCity(wf.form.city);
      setEmergencyContactName(wf.form.emergencyContactName);
      setEmergencyContactRelation(wf.form.emergencyContactRelation);
      setEmergencyContactPhone(wf.form.emergencyContactPhone);
    }
  }, [wf.form]);

  const formMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/api/me/onboarding/${wf.applicationId}/form`, {
        method: 'PUT',
        body: JSON.stringify({
          fullLegalName,
          phone,
          address,
          city,
          emergencyContactName,
          emergencyContactRelation,
          emergencyContactPhone,
        }),
      }),
    onSuccess: async () => {
      setFormError(null);
      showToast('Employee information submitted for HR review');
      await onRefresh();
    },
    onError: (err) => {
      setFormError(err instanceof ApiClientError ? err.message : 'Could not save employee info');
    },
  });

  const handleDocUpload = async (docType: OnboardingDocumentType, file: File) => {
    setUploadError(null);
    setUploadingType(docType);
    try {
      const token = await getCsrfToken();
      const body = new FormData();
      body.append('file', file);
      const res = await fetch(
        `/api/me/onboarding/${wf.applicationId}/documents/${docType}`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'x-csrf-token': token },
          body,
        },
      );
      if (!res.ok) {
        if (res.status === 403) clearCsrfToken();
        const errBody = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        throw new Error(errBody?.error?.message ?? 'Document upload failed');
      }
      showToast(`${DOC_LABELS[docType].title} uploaded`);
      await onRefresh();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Document upload failed');
    } finally {
      setUploadingType(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + 5-step real-state stepper */}
      <section className="saas-card p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <CompanyTile name={wf.companyName} size="md" />
            <div>
              <h2 className="text-[18px] font-semibold text-[var(--color-text)]">
                {wf.jobTitle} — {wf.companyName}
              </h2>
              <p className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                Offer accepted on {new Date(wf.offerAcceptedAt).toLocaleDateString('en-IN')} ·{' '}
                {wf.department}
              </p>
            </div>
          </div>
          <Badge tone={wf.allComplete ? 'success' : 'info'} className="tabular-nums">
            {wf.completionPercent}% complete
          </Badge>
        </div>

        <ProgressBar value={wf.completionPercent} label={`Overall onboarding progress: ${wf.completionPercent}%`} />

        <nav aria-label="Onboarding steps">
          <ol className="grid gap-2 sm:grid-cols-5">
            {wf.stepper.map((step) => (
              <li
                key={step.key}
                className={`flex items-center gap-2 rounded-[10px] border px-3 py-2 text-[12px] ${
                  step.state === 'done'
                    ? 'border-[var(--color-success)]/35 bg-[var(--color-success-soft)] text-[var(--color-success)] font-medium'
                    : step.state === 'action_required'
                      ? 'border-[var(--color-danger)]/40 bg-[var(--color-danger-soft)] text-[var(--color-danger)] font-semibold'
                      : step.state === 'current'
                        ? 'border-[var(--color-primary)] bg-[var(--color-accent-soft)] text-[var(--color-primary)] font-semibold'
                        : 'border-[var(--color-border)] bg-[var(--color-canvas)] text-[var(--color-text-muted)]'
                }`}
              >
                {step.state === 'done' ? (
                  <Check className="h-3.5 w-3.5 shrink-0" />
                ) : step.state === 'action_required' ? (
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <Circle className="h-3.5 w-3.5 shrink-0" />
                )}
                <span className="truncate">{step.label}</span>
              </li>
            ))}
          </ol>
        </nav>

        {/* Welcome message & completion certificate PDF */}
        {wf.allComplete ? (
          <div
            className="flex flex-wrap items-center justify-between gap-4 rounded-[12px] border border-[var(--color-success)]/40 bg-[var(--color-success-soft)] p-4"
          >
            <div className="flex items-start gap-3">
              <Award className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-success)]" />
              <div className="space-y-0.5">
                <p className="text-[14px] font-semibold text-[var(--color-success)]">
                  Welcome to {wf.companyName} — onboarding complete
                </p>
                <p className="text-[12px] text-[var(--color-text)]">
                  Your documents are verified, your employee information form is approved, and every checklist item is finished.
                </p>
              </div>
            </div>
            <a
              href={`/api/me/onboarding/${wf.applicationId}/certificate.pdf`}
              download
              className="inline-flex min-h-[38px] items-center gap-2 rounded-[10px] px-4 text-[13px] font-medium text-white"
              style={{ background: 'var(--gradient-brand)' }}
            >
              <Download className="h-4 w-4" />
              Download completion certificate
            </a>
          </div>
        ) : (
          wf.pendingReminders.length > 0 && (
            <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-4 space-y-1.5">
              <p className="text-[13px] font-semibold text-[var(--color-text)]">
                Pending items ({wf.pendingReminders.length})
              </p>
              <ul className="list-disc pl-5 text-[12px] text-[var(--color-text-muted)] space-y-0.5">
                {wf.pendingReminders.map((rem) => (
                  <li key={rem}>{rem}</li>
                ))}
              </ul>
            </div>
          )
        )}
      </section>

      {/* Documents upload section */}
      <section className="saas-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[16px] font-semibold text-[var(--color-text)]">
              Verification documents
            </h3>
            <p className="text-[12px] text-[var(--color-text-muted)]">
              Private upload (PDF, JPG, PNG · max {maxDocLimitMb} MB · server signature verification). Bank details are intentionally not collected here.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-2.5 rounded-[10px] border border-[var(--color-info)]/30 bg-[var(--color-info-soft)] px-3.5 py-2.5 text-[12px] text-[var(--color-info)]">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {demoMode
              ? 'Simulated demo notice: upload synthetic or sample PDF/image files only. Never upload real government IDs or confidential personal documents.'
              : 'Verification documents are stored privately outside the public web root and checked by file signature. Bank details are not collected.'}
          </span>
        </div>

        {uploadError && <ErrorState message={uploadError} />}

        <div className="grid gap-4 md:grid-cols-2">
          {(['ID_PROOF', 'EDUCATION_CERTIFICATE'] as OnboardingDocumentType[]).map((docType) => {
            const existing = wf.documents.find((d) => d.docType === docType);
            const meta = DOC_LABELS[docType];
            const statusCfg = existing ? DOC_STATUS_UI[existing.status] : null;
            return (
              <div
                key={docType}
                className="flex flex-col justify-between gap-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-4"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[14px] font-semibold text-[var(--color-text)]">{meta.title}</p>
                    {statusCfg ? (
                      <Badge tone={statusCfg.tone}>{statusCfg.label}</Badge>
                    ) : (
                      <Badge tone="neutral">Not uploaded</Badge>
                    )}
                  </div>
                  <p className="text-[12px] text-[var(--color-text-muted)]">
                    {meta.formatHint} (max {maxDocLimitMb} MB).
                  </p>

                  {existing && (
                    <div className="pt-1 text-[12px] space-y-1">
                      <p className="flex items-center gap-1.5 font-medium text-[var(--color-text)]">
                        <FileCheck2 className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                        <span className="truncate">{existing.originalName}</span>
                      </p>
                      {existing.reviewNote && (
                        <p className="rounded-[8px] border border-[var(--color-danger)]/30 bg-[var(--color-danger-soft)] px-2.5 py-1.5 text-[var(--color-danger)]">
                          HR note: {existing.reviewNote}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {existing && (
                    <a
                      href={`/api/me/onboarding/documents/${existing.id}/file`}
                      download
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[12px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      View file
                    </a>
                  )}
                  <label className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[12px] font-medium text-[var(--color-primary)] hover:bg-[var(--color-sunken)]">
                    <Upload className="h-3.5 w-3.5" />
                    <span>
                      {uploadingType === docType
                        ? 'Uploading...'
                        : existing
                          ? 'Replace file'
                          : 'Upload file'}
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                      className="sr-only"
                      disabled={uploadingType !== null}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleDocUpload(docType, f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Employee info form */}
      <section className="saas-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[16px] font-semibold text-[var(--color-text)]">
              Employee information form
            </h3>
            <p className="text-[12px] text-[var(--color-text-muted)]">
              Personal contact and emergency details for HR approval. Payroll bank information is not collected in this portal.
            </p>
          </div>
          {wf.form && (
            <Badge tone={FORM_STATUS_UI[wf.form.status].tone}>
              {FORM_STATUS_UI[wf.form.status].label}
            </Badge>
          )}
        </div>

        {wf.form?.reviewNote && (
          <div className="rounded-[10px] border border-[var(--color-warning)]/35 bg-[var(--color-warning-soft)] px-3.5 py-2.5 text-[12px] text-[var(--color-warning)]">
            HR review note: {wf.form.reviewNote}
          </div>
        )}
        {formError && <ErrorState message={formError} />}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            formMutation.mutate();
          }}
          className="space-y-3"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Full legal name"
              value={fullLegalName}
              onChange={(e) => setFullLegalName(e.target.value)}
              required
            />
            <Input
              label="Contact phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91-9800000010"
              required
            />
            <Input
              label="Current street address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              required
            />
            <Input
              label="City"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              required
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3 pt-1">
            <Input
              label="Emergency contact name"
              value={emergencyContactName}
              onChange={(e) => setEmergencyContactName(e.target.value)}
              required
            />
            <Input
              label="Relationship"
              value={emergencyContactRelation}
              onChange={(e) => setEmergencyContactRelation(e.target.value)}
              placeholder="e.g. Parent, Spouse"
              required
            />
            <Input
              label="Emergency contact phone"
              value={emergencyContactPhone}
              onChange={(e) => setEmergencyContactPhone(e.target.value)}
              required
            />
          </div>

          <div className="flex justify-end pt-2">
            <Button
              type="submit"
              variant="primary"
              loading={formMutation.isPending}
              disabled={wf.form?.status === 'APPROVED'}
            >
              {wf.form?.status === 'APPROVED' ? (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Approved by HR
                </>
              ) : wf.form ? (
                'Update & resubmit form'
              ) : (
                'Submit employee info form'
              )}
            </Button>
          </div>
        </form>
      </section>

      {/* Pre-joining checklist tasks */}
      {wf.tasks.length > 0 && (
        <section className="saas-card divide-y divide-[var(--color-border)]">
          <div className="px-5 py-4">
            <h3 className="text-[16px] font-semibold text-[var(--color-text)]">
              Pre-joining tasks ({wf.tasks.filter((t) => t.status === 'DONE').length}/{wf.tasks.length})
            </h3>
          </div>
          {wf.tasks.map((task) => {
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
                      disabled={isDone || completePending}
                      onCheckedChange={(checked) => {
                        if (checked && !isDone) {
                          onCompleteTask(task.id);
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
                    {task.dueDate && (
                      <span className="inline-block rounded-full bg-[var(--color-sunken)] px-2.5 py-0.5 text-[12px] text-[var(--color-text-muted)] tabular-nums">
                        Due {task.dueDate}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}

export function CandidateOnboardingPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['candidate', 'onboarding'],
    queryFn: () =>
      apiRequest<{ data: CandidateTaskItem[]; workflows?: OnboardingWorkflow[] }>(
        '/api/me/onboarding',
      ),
  });

  const refreshOnboarding = async () => {
    await queryClient.invalidateQueries({ queryKey: ['candidate', 'onboarding'] });
    await queryClient.invalidateQueries({ queryKey: ['candidate', 'overview'] });
  };

  const completeMutation = useMutation({
    mutationFn: (taskId: string) =>
      apiRequest(`/api/me/onboarding/${taskId}/complete`, { method: 'POST' }),
    onSuccess: async () => {
      showToast('Task marked complete');
      await refreshOnboarding();
    },
    onError: (err) => {
      showToast(err instanceof ApiClientError ? err.message : 'Could not complete task', 'error');
    },
  });

  const tasks = data?.data ?? [];
  const workflows = data?.workflows ?? [];

  return (
    <CandidateShell title="Onboarding tasks">
      <div className="max-w-[920px] space-y-6">
        <CandidatePageBanner
          icon={<FileCheck2 className="h-5 w-5" />}
          title="Pre-joining checklist & documents"
          description="Submit your employee information form, upload required onboarding documents, and unlock your completion certificate once every item is verified."
          rightSlot={
            workflows.length > 0 ? (
              <Badge tone="info" className="tabular-nums">
                {workflows.length} active {workflows.length === 1 ? 'workflow' : 'workflows'}
              </Badge>
            ) : undefined
          }
        />

      {isLoading && <TableSkeleton rows={4} />}
      {isError && (
        <ErrorState message="Could not load onboarding tasks." onRetry={() => refetch()} />
      )}
      {data && workflows.length === 0 && tasks.length === 0 && (
        <EmptyState
          illustration="clipboard"
          message="Onboarding tasks, document verification, and forms appear once you accept an offer."
        />
      )}
      {data && workflows.length > 0 && (
        <div className="space-y-8">
          {workflows.map((wf) => (
            <OnboardingWorkflowCard
              key={wf.applicationId}
              wf={wf}
              onCompleteTask={(taskId) => completeMutation.mutate(taskId)}
              completePending={completeMutation.isPending}
              onRefresh={refreshOnboarding}
            />
          ))}
        </div>
      )}
      </div>
    </CandidateShell>
  );
}
