import { useEffect, useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AI_GENERATED_NOTICE,
  createJobSchema,
  JOB_APPROVAL_LABELS,
  type AiJobDescriptionDraftResponse,
  type CreateJobInput,
  type JobApprovalStatus,
  type JobStatus,
} from '@ats/shared';
import { useRuntimeConfig } from '../context/RuntimeContext';
import { StaffShell } from '../components/layout/AppShell';
import {
  Badge,
  Button,
  Dialog,
  ErrorState,
  Input,
  Select,
  Skeleton,
  Textarea,
  useToast,
} from '../components/ui';
import { ApiClientError, apiRequest } from '../lib/api';

interface JobDetail extends CreateJobInput {
  id: string;
  slug: string;
  status: JobStatus;
  approvalStatus?: JobApprovalStatus;
  approvalNote?: string | null;
  skills: string[];
  minExperienceYears: number | null;
  closingAt?: string | null;
}

export function HrJobEditorPage() {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { aiEnabled } = useRuntimeConfig();
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<'close' | 'archive' | null>(null);
  const [skillDraft, setSkillDraft] = useState('');
  const [aiJdConsent, setAiJdConsent] = useState(false);
  const [aiJdGeneratedNotice, setAiJdGeneratedNotice] = useState<string | null>(null);

  const aiJdMutation = useMutation({
    mutationFn: () =>
      apiRequest<AiJobDescriptionDraftResponse>('/api/jobs/ai-draft', {
        method: 'POST',
        body: JSON.stringify({
          title: watch('title').trim(),
          department: watch('department').trim(),
          location: watch('location').trim(),
          workMode: watch('workMode'),
          employmentType: watch('employmentType'),
          skills: watch('skills') ?? [],
          minExperienceYears: watch('minExperienceYears') || undefined,
          aiConsent: true,
        }),
      }),
    onSuccess: (res) => {
      setValue('description', res.descriptionDraft, { shouldDirty: true, shouldValidate: true });
      setValue('requirements', res.requirementsDraft, { shouldDirty: true, shouldValidate: true });
      if ((watch('skills') ?? []).length === 0 && res.suggestedSkills.length > 0) {
        setValue('skills', res.suggestedSkills, { shouldDirty: true });
      }
      setAiJdGeneratedNotice(res.disclaimer);
      showToast('Job description draft inserted. Check before saving.');
    },
    onError: (err) => {
      setFormError(err instanceof ApiClientError ? err.message : 'Could not draft job description.');
    },
  });

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['hr', 'job', id],
    queryFn: () => apiRequest<{ job: JobDetail }>(`/api/jobs/${id}`),
    enabled: !isNew,
  });

  const job = data?.job;
  const isReadOnly = job?.status === 'CLOSED' || job?.status === 'ARCHIVED';

  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<CreateJobInput>({
    resolver: zodResolver(createJobSchema),
    defaultValues: {
      title: '',
      department: '',
      location: '',
      workMode: 'HYBRID',
      employmentType: 'FULL_TIME',
      description: '',
      requirements: '',
      skills: [],
      minExperienceYears: undefined,
      salaryCurrency: 'INR',
      openingsCount: 1,
      closingAt: '',
    },
  });

  const skillsValue = watch('skills') ?? [];

  useEffect(() => {
    if (job) {
      reset({
        title: job.title,
        department: job.department,
        location: job.location,
        workMode: job.workMode,
        employmentType: job.employmentType,
        description: job.description,
        requirements: job.requirements,
        skills: job.skills ?? [],
        minExperienceYears: job.minExperienceYears ?? undefined,
        salaryMin: job.salaryMin ?? undefined,
        salaryMax: job.salaryMax ?? undefined,
        salaryCurrency: job.salaryCurrency ?? 'INR',
        openingsCount: job.openingsCount,
        closingAt: job.closingAt ? job.closingAt.slice(0, 10) : '',
      });
    }
  }, [job, reset]);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  const addSkillTag = () => {
    const cleaned = skillDraft.trim();
    if (!cleaned) return;
    if (skillsValue.some((s) => s.toLowerCase() === cleaned.toLowerCase())) {
      setSkillDraft('');
      return;
    }
    setValue('skills', [...skillsValue, cleaned].slice(0, 30), { shouldDirty: true });
    setSkillDraft('');
  };

  const removeSkillTag = (skill: string) => {
    setValue(
      'skills',
      skillsValue.filter((s) => s !== skill),
      { shouldDirty: true },
    );
  };

  const saveJob = async (values: CreateJobInput, publishAfter = false) => {
    setFormError(null);
    try {
      const payload = {
        ...values,
        skills: values.skills ?? [],
        minExperienceYears:
          values.minExperienceYears !== undefined && values.minExperienceYears !== null
            ? Number(values.minExperienceYears)
            : null,
        salaryMin: values.salaryMin ? Number(values.salaryMin) : null,
        salaryMax: values.salaryMax ? Number(values.salaryMax) : null,
        closingAt:
          typeof values.closingAt === 'string' && values.closingAt.trim() !== ''
            ? values.closingAt.trim()
            : null,
      };
      let savedId = id;
      if (isNew) {
        const res = await apiRequest<{ job: JobDetail }>('/api/jobs', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        savedId = res.job.id;
      } else {
        await apiRequest<{ job: JobDetail }>(`/api/jobs/${id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      }

      if (publishAfter && savedId) {
        await apiRequest(`/api/jobs/${savedId}/publish`, { method: 'POST' });
        showToast('Job published');
      } else {
        showToast('Job saved');
      }

      await queryClient.invalidateQueries({ queryKey: ['hr', 'jobs'] });
      if (savedId) {
        await queryClient.invalidateQueries({ queryKey: ['hr', 'job', savedId] });
      }
      if (isNew && savedId) {
        navigate(`/hr/jobs/${savedId}`);
      }
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Could not save job.');
    }
  };

  const lifecycleMutation = useMutation({
    mutationFn: (action: 'close' | 'archive') =>
      apiRequest(`/api/jobs/${id}/${action}`, { method: 'POST' }),
    onSuccess: async (_res, action) => {
      setConfirmAction(null);
      showToast(action === 'close' ? 'Job closed' : 'Job archived');
      await queryClient.invalidateQueries({ queryKey: ['hr', 'jobs'] });
      await queryClient.invalidateQueries({ queryKey: ['hr', 'job', id] });
    },
    onError: (err) => {
      setConfirmAction(null);
      setFormError(err instanceof ApiClientError ? err.message : 'Action failed.');
    },
  });

  const submitApprovalMutation = useMutation({
    mutationFn: () => apiRequest(`/api/jobs/${id}/submit-approval`, { method: 'POST' }),
    onSuccess: async () => {
      showToast('Job submitted for admin approval');
      await queryClient.invalidateQueries({ queryKey: ['hr', 'jobs'] });
      await queryClient.invalidateQueries({ queryKey: ['hr', 'job', id] });
    },
    onError: (err) => {
      setFormError(err instanceof ApiClientError ? err.message : 'Could not submit for approval.');
    },
  });

  return (
    <StaffShell
      title={isNew ? 'Create job' : (job?.title ?? 'Job details')}
      primaryAction={
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/hr/jobs"
            className="inline-flex min-h-[38px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
          >
            Back to jobs
          </Link>
          {!isReadOnly && (
            <>
              <Button
                variant="secondary"
                loading={isSubmitting}
                onClick={handleSubmit((v) => saveJob(v, false))}
              >
                Save draft
              </Button>
              {(isNew || job?.status === 'DRAFT') && (
                <Button
                  variant="primary"
                  loading={isSubmitting}
                  onClick={handleSubmit((v) => saveJob(v, true))}
                >
                  Publish job
                </Button>
              )}
            </>
          )}
        </div>
      }
    >
      {!isNew && isLoading && <Skeleton className="h-96 max-w-[700px]" />}
      {!isNew && isError && (
        <ErrorState message="Could not load job details." onRetry={() => refetch()} />
      )}

      {(isNew || job) && (
        <div className="max-w-[700px] space-y-6">
          {job && (
            <div className="saas-card flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13px] text-[var(--color-text-muted)]">Status:</span>
                  <Badge tone="neutral">{job.status}</Badge>
                  {job.approvalStatus && (
                    <Badge
                      tone={
                        job.approvalStatus === 'APPROVED'
                          ? 'success'
                          : job.approvalStatus === 'PENDING_REVIEW'
                            ? 'warning'
                            : 'danger'
                      }
                    >
                      {JOB_APPROVAL_LABELS[job.approvalStatus]}
                    </Badge>
                  )}
                </div>
                {job.approvalNote && (
                  <p className="text-[12px] text-[var(--color-text-muted)]">
                    Admin note: {job.approvalNote}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {job.status === 'DRAFT' && job.approvalStatus !== 'PENDING_REVIEW' && (
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={submitApprovalMutation.isPending}
                    onClick={() => submitApprovalMutation.mutate()}
                  >
                    Submit for admin review
                  </Button>
                )}
                {job.status === 'PUBLISHED' && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setConfirmAction('close')}
                  >
                    Close job
                  </Button>
                )}
                {(job.status === 'DRAFT' || job.status === 'CLOSED') && (
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => setConfirmAction('archive')}
                  >
                    Archive job
                  </Button>
                )}
              </div>
            </div>
          )}

          {formError && <ErrorState message={formError} />}

          <form className="saas-card space-y-5 p-6" onSubmit={handleSubmit((v) => saveJob(v, false))}>
            <Input
              label="Job title"
              disabled={isReadOnly}
              error={errors.title?.message}
              {...register('title')}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Department"
                disabled={isReadOnly}
                error={errors.department?.message}
                {...register('department')}
              />
              <Input
                label="Location"
                disabled={isReadOnly}
                error={errors.location?.message}
                {...register('location')}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <Controller
                control={control}
                name="workMode"
                render={({ field }) => (
                  <Select
                    label="Work mode"
                    disabled={isReadOnly}
                    value={field.value}
                    onValueChange={field.onChange}
                    options={[
                      { value: 'ONSITE', label: 'Onsite' },
                      { value: 'HYBRID', label: 'Hybrid' },
                      { value: 'REMOTE', label: 'Remote' },
                    ]}
                  />
                )}
              />
              <Controller
                control={control}
                name="employmentType"
                render={({ field }) => (
                  <Select
                    label="Employment type"
                    disabled={isReadOnly}
                    value={field.value}
                    onValueChange={field.onChange}
                    options={[
                      { value: 'FULL_TIME', label: 'Full-time' },
                      { value: 'PART_TIME', label: 'Part-time' },
                      { value: 'CONTRACT', label: 'Contract' },
                      { value: 'INTERNSHIP', label: 'Internship' },
                    ]}
                  />
                )}
              />
              <Input
                label="Openings"
                type="number"
                min={1}
                disabled={isReadOnly}
                error={errors.openingsCount?.message}
                {...register('openingsCount')}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Minimum experience (years, optional)"
                type="number"
                min={0}
                max={50}
                disabled={isReadOnly}
                error={errors.minExperienceYears?.message}
                {...register('minExperienceYears')}
              />
              <div className="space-y-1.5">
                <label
                  htmlFor="job-skill-input"
                  className="block text-[13px] font-medium text-[var(--color-text)]"
                >
                  Required skills
                </label>
                <div className="flex gap-2">
                  <input
                    id="job-skill-input"
                    type="text"
                    disabled={isReadOnly}
                    placeholder="e.g. Node.js"
                    value={skillDraft}
                    onChange={(e) => setSkillDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ',') {
                        e.preventDefault();
                        addSkillTag();
                      }
                    }}
                    className="min-h-[44px] sm:min-h-[36px] flex-1 rounded-[10px] border border-[var(--color-input-border)] bg-[var(--color-surface)] px-3 text-[14px] text-[var(--color-text)]"
                  />
                  {!isReadOnly && (
                    <Button type="button" variant="secondary" size="sm" onClick={addSkillTag}>
                      <Plus className="h-4 w-4" />
                      Add
                    </Button>
                  )}
                </div>
              </div>
            </div>

            {skillsValue.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {skillsValue.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-info-soft)] px-3 py-1 text-[12px] font-medium text-[var(--color-info)]"
                  >
                    {skill}
                    {!isReadOnly && (
                      <button
                        type="button"
                        aria-label={`Remove ${skill}`}
                        onClick={() => removeSkillTag(skill)}
                        className="rounded-full p-0.5 hover:bg-[var(--color-info)] hover:text-white cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Input
                label="Minimum salary (optional)"
                type="number"
                disabled={isReadOnly}
                error={errors.salaryMin?.message}
                {...register('salaryMin')}
              />
              <Input
                label="Maximum salary (optional)"
                type="number"
                disabled={isReadOnly}
                error={errors.salaryMax?.message}
                {...register('salaryMax')}
              />
              <Input
                label="Currency"
                disabled={isReadOnly}
                error={errors.salaryCurrency?.message}
                {...register('salaryCurrency')}
              />
              <Input
                label="Application deadline (optional)"
                type="date"
                disabled={isReadOnly}
                error={errors.closingAt?.message}
                {...register('closingAt')}
              />
            </div>

            {aiEnabled && !isReadOnly && (
              <div
                data-testid="hr-ai-jd-assistant"
                className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[13px] font-semibold text-[var(--color-text)]">
                      AI job description draft
                    </p>
                    <p className="text-[12px] text-[var(--color-text-muted)]">
                      Uses only role title, department, location, and required skills. Never uses
                      candidate data.
                    </p>
                  </div>
                  <Badge tone="info">AI</Badge>
                </div>
                <label className="flex items-start gap-2 text-[12px] text-[var(--color-text-muted)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={aiJdConsent}
                    onChange={(e) => setAiJdConsent(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[var(--color-primary)]"
                  />
                  <span>
                    I confirm this prompt contains only role specifications and no candidate data.{' '}
                    {AI_GENERATED_NOTICE}
                  </span>
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    loading={aiJdMutation.isPending}
                    disabled={
                      !aiJdConsent ||
                      !watch('title').trim() ||
                      !watch('department').trim() ||
                      !watch('location').trim()
                    }
                    onClick={() => aiJdMutation.mutate()}
                  >
                    Draft description with AI
                  </Button>
                  {aiJdGeneratedNotice && (
                    <span className="text-[12px] text-[var(--color-text-muted)]">
                      {aiJdGeneratedNotice}
                    </span>
                  )}
                </div>
              </div>
            )}

            <Textarea
              label="Role description"
              rows={5}
              disabled={isReadOnly}
              error={errors.description?.message}
              {...register('description')}
            />

            <Textarea
              label="Requirements"
              rows={4}
              disabled={isReadOnly}
              error={errors.requirements?.message}
              {...register('requirements')}
            />
          </form>

          {job && (
            <Dialog
              open={confirmAction !== null}
              onOpenChange={(open) => !open && setConfirmAction(null)}
              title={
                confirmAction === 'close'
                  ? `Close "${job.title}"`
                  : `Archive "${job.title}"`
              }
              description={
                confirmAction === 'close'
                  ? 'Closing stops new applications. Existing applicants stay in the pipeline.'
                  : 'Archiving hides this job from default views and makes it permanently read-only.'
              }
            >
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="quiet" onClick={() => setConfirmAction(null)}>
                  Cancel
                </Button>
                <Button
                  variant={confirmAction === 'archive' ? 'danger' : 'primary'}
                  loading={lifecycleMutation.isPending}
                  onClick={() => confirmAction && lifecycleMutation.mutate(confirmAction)}
                >
                  {confirmAction === 'close' ? 'Close job' : 'Archive job'}
                </Button>
              </div>
            </Dialog>
          )}
        </div>
      )}
    </StaffShell>
  );
}
