import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  Mail,
  MapPin,
  Pencil,
  Phone,
  XCircle,
} from 'lucide-react';
import { z } from 'zod';
import type { PaginatedResponse, ResumeAnalysisResult } from '@ats/shared';
import { CandidateShell } from '../components/layout/AppShell';
import {
  Badge,
  Button,
  Dialog,
  EmptyState,
  ErrorState,
  FileUpload,
  Input,
  PersonAvatar,
  ProgressBar,
  Select,
  Skeleton,
  useToast,
} from '../components/ui';
import { ApiClientError, apiRequest, getCsrfToken } from '../lib/api';

interface ProfileData {
  fullName: string;
  email: string;
  phone: string;
  city: string;
  headline: string;
  yearsExperience: number;
  skills: string[];
}

interface ResumeItem {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  inUse: boolean;
}

interface JobOption {
  id: string;
  title: string;
}

const formSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name').max(120),
  phone: z.string().trim().max(32).optional(),
  city: z.string().trim().min(2, 'Enter your city').max(100),
  headline: z.string().trim().min(3, 'Enter a short headline').max(180),
  yearsExperience: z.coerce.number().int().min(0).max(60),
  skillsText: z.string().trim().min(1, 'Enter at least one skill separated by commas'),
});

type FormValues = z.infer<typeof formSchema>;

export function CandidateProfilePage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const fullNameInputRef = useRef<HTMLInputElement | null>(null);

  const [formError, setFormError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ResumeItem | null>(null);

  const [checkResumeTarget, setCheckResumeTarget] = useState<ResumeItem | null>(null);
  const [checkJobId, setCheckJobId] = useState('NONE');
  const [checkResult, setCheckResult] = useState<ResumeAnalysisResult | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);

  const profileQuery = useQuery({
    queryKey: ['candidate', 'profile'],
    queryFn: () => apiRequest<{ profile: ProfileData }>('/api/me/profile'),
  });

  const resumesQuery = useQuery({
    queryKey: ['candidate', 'resumes'],
    queryFn: () => apiRequest<{ data: ResumeItem[] }>('/api/me/resumes'),
  });

  const overviewQuery = useQuery({
    queryKey: ['candidate', 'overview'],
    queryFn: () =>
      apiRequest<{
        profileCompletionPercent?: number;
        missingProfileFields: string[];
      }>('/api/me/overview'),
  });

  const jobsQuery = useQuery({
    queryKey: ['public', 'jobs', 'resume-check-list'],
    queryFn: () => apiRequest<PaginatedResponse<JobOption>>('/api/public/jobs?pageSize=50'),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
  });

  useEffect(() => {
    const p = profileQuery.data?.profile;
    if (p) {
      reset({
        fullName: p.fullName,
        phone: p.phone ?? '',
        city: p.city ?? '',
        headline: p.headline ?? '',
        yearsExperience: p.yearsExperience ?? 0,
        skillsText: p.skills.join(', '),
      });
    }
  }, [profileQuery.data, reset]);

  const onSaveProfile = async (values: FormValues) => {
    setFormError(null);
    const skills = values.skillsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (skills.length === 0) {
      setFormError('Add at least one skill');
      return;
    }

    try {
      await apiRequest('/api/me/profile', {
        method: 'PUT',
        body: JSON.stringify({
          fullName: values.fullName,
          phone: values.phone || null,
          city: values.city,
          headline: values.headline,
          yearsExperience: Number(values.yearsExperience),
          skills,
        }),
      });
      await queryClient.invalidateQueries({ queryKey: ['candidate'] });
      showToast('Profile saved');
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Could not save profile.');
    }
  };

  const handleFileUpload = async (file: File) => {
    setUploadError(null);
    setUploading(true);
    try {
      const token = await getCsrfToken();
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/me/resumes', {
        method: 'POST',
        credentials: 'include',
        headers: { 'x-csrf-token': token },
        body: formData,
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        throw new Error(body?.error?.message ?? 'Upload failed');
      }
      await queryClient.invalidateQueries({ queryKey: ['candidate'] });
      showToast('Resume uploaded');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not upload resume.');
    } finally {
      setUploading(false);
    }
  };

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest<void>(`/api/me/resumes/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      setDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: ['candidate'] });
      showToast('Resume deleted');
    },
    onError: (err) => {
      setDeleteTarget(null);
      setUploadError(err instanceof ApiClientError ? err.message : 'Could not delete resume.');
    },
  });

  const analyzeMutation = useMutation({
    mutationFn: (params: { resumeId: string; jobId?: string }) =>
      apiRequest<{ analysis: ResumeAnalysisResult }>(
        `/api/me/resumes/${params.resumeId}/analysis`,
        {
          method: 'POST',
          body: JSON.stringify(params.jobId ? { jobId: params.jobId } : {}),
        },
      ),
    onSuccess: (res) => {
      setCheckError(null);
      setCheckResult(res.analysis);
    },
    onError: (err) => {
      setCheckResult(null);
      setCheckError(
        err instanceof ApiClientError ? err.message : 'Could not check resume right now.',
      );
    },
  });

  const openResumeCheck = (resume: ResumeItem) => {
    setCheckResumeTarget(resume);
    setCheckResult(null);
    setCheckError(null);
    const chosenJob = checkJobId !== 'NONE' ? checkJobId : undefined;
    analyzeMutation.mutate({ resumeId: resume.id, jobId: chosenJob });
  };

  const p = profileQuery.data?.profile;
  const completionPct =
    overviewQuery.data?.profileCompletionPercent ??
    (overviewQuery.data
      ? Math.round(((6 - overviewQuery.data.missingProfileFields.length) / 6) * 100)
      : 0);

  const fullNameField = register('fullName');

  return (
    <CandidateShell title="Profile and resumes" fullWidth>
      <div className="space-y-6">
        {/* Profile summary card */}
        {p && (
          <section className="saas-card p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-4 min-w-0">
                <PersonAvatar name={p.fullName} size="lg" />
                <div className="min-w-0 space-y-1">
                  <h2 className="text-[20px] font-semibold text-[var(--color-text)]">
                    {p.fullName}
                  </h2>
                  <p className="text-[14px] text-[var(--color-text-muted)]">
                    {p.headline || 'Add a headline to highlight your background'}
                  </p>
                  <div className="flex flex-wrap items-center gap-4 pt-1 text-[13px] text-[var(--color-text-muted)]">
                    <span className="inline-flex items-center gap-1.5">
                      <Mail className="h-4 w-4 text-[var(--color-primary)]" />
                      {p.email}
                    </span>
                    {p.city && (
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-4 w-4 text-[var(--color-primary)]" />
                        {p.city}
                      </span>
                    )}
                    {p.phone && (
                      <span className="inline-flex items-center gap-1.5">
                        <Phone className="h-4 w-4 text-[var(--color-primary)]" />
                        {p.phone}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1.5">
                      <Briefcase className="h-4 w-4 text-[var(--color-primary)]" />
                      {p.yearsExperience ?? 0} yrs experience
                    </span>
                  </div>
                </div>
              </div>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  fullNameInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  fullNameInputRef.current?.focus();
                }}
              >
                <Pencil className="h-4 w-4" />
                Edit profile
              </Button>
            </div>

            {p.skills.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {p.skills.map((skill) => (
                  <Badge key={skill} tone="info">
                    {skill}
                  </Badge>
                ))}
              </div>
            )}

            <ProgressBar value={completionPct} label={`Profile completeness: ${completionPct}%`} />
          </section>
        )}

        <div className="grid gap-8 lg:grid-cols-2">
          <section className="space-y-4">
            <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
              Candidate details
            </h2>
            {profileQuery.isLoading && <Skeleton className="h-72 w-full" />}
            {profileQuery.isError && (
              <ErrorState
                message="Could not load profile."
                onRetry={() => profileQuery.refetch()}
              />
            )}
            {profileQuery.data && (
              <form
                onSubmit={handleSubmit(onSaveProfile)}
                className="saas-card max-w-[640px] space-y-4 p-6"
              >
                {formError && <ErrorState message={formError} />}
                <Input
                  id="profile-fullname"
                  label="Full name"
                  error={errors.fullName?.message}
                  name={fullNameField.name}
                  onChange={fullNameField.onChange}
                  onBlur={fullNameField.onBlur}
                  ref={(el) => {
                    fullNameField.ref(el);
                    fullNameInputRef.current = el;
                  }}
                />
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input label="City" error={errors.city?.message} {...register('city')} />
                  <Input
                    label="Phone (optional)"
                    error={errors.phone?.message}
                    {...register('phone')}
                  />
                </div>
                <Input
                  label="Headline"
                  placeholder="Backend Engineer (Node.js & PostgreSQL)"
                  error={errors.headline?.message}
                  {...register('headline')}
                />
                <Input
                  label="Years of experience"
                  type="number"
                  min={0}
                  error={errors.yearsExperience?.message}
                  {...register('yearsExperience')}
                />
                <Input
                  label="Skills (comma-separated)"
                  placeholder="TypeScript, Node.js, PostgreSQL"
                  error={errors.skillsText?.message}
                  {...register('skillsText')}
                />
                <Button type="submit" variant="primary" loading={isSubmitting} loadingText="Saving...">
                  Save profile
                </Button>
              </form>
            )}
          </section>

          <section className="space-y-4">
            <h2 className="text-[16px] font-semibold text-[var(--color-text)]">Resumes</h2>
            <div className="saas-card p-6 space-y-4">
              <FileUpload
                label="Upload resume"
                disabled={uploading}
                error={uploadError ?? undefined}
                onFileSelect={handleFileUpload}
              />

              {resumesQuery.isLoading && <Skeleton className="h-24 w-full" />}
              {resumesQuery.data && resumesQuery.data.data.length === 0 && (
                <EmptyState
                  illustration="clipboard"
                  message="Upload a PDF or DOCX resume to apply for roles."
                />
              )}
              {resumesQuery.data && resumesQuery.data.data.length > 0 && (
                <div className="divide-y divide-[var(--color-border)] rounded-[12px] border border-[var(--color-border)]">
                  {resumesQuery.data.data.map((r) => (
                    <div
                      key={r.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-medium text-[var(--color-text)]">
                          {r.originalName}
                        </p>
                        <p className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                          {Math.round(r.sizeBytes / 1024)} KB ·{' '}
                          {new Date(r.createdAt).toLocaleDateString('en-IN')}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {r.inUse && <Badge tone="info">In use</Badge>}
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => openResumeCheck(r)}
                        >
                          <ClipboardCheck className="h-3.5 w-3.5" />
                          Resume check
                        </Button>
                        <a
                          href={`/api/me/resumes/${r.id}/file`}
                          className="text-[13px] font-medium text-[var(--color-primary)] hover:underline"
                        >
                          Download
                        </a>
                        {!r.inUse && (
                          <Button
                            variant="quiet"
                            size="sm"
                            onClick={() => setDeleteTarget(r)}
                          >
                            Delete
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* Delete confirmation */}
      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={`Delete "${deleteTarget?.originalName ?? ''}"`}
        description="This removes the uploaded resume permanently."
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="quiet" onClick={() => setDeleteTarget(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={deleteMutation.isPending}
            onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
          >
            Delete resume
          </Button>
        </div>
      </Dialog>

      {/* Rule-based Resume check dialog */}
      <Dialog
        open={checkResumeTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setCheckResumeTarget(null);
            setCheckResult(null);
            setCheckError(null);
          }
        }}
        title={
          checkResumeTarget
            ? `Resume check: ${checkResumeTarget.originalName}`
            : 'Resume check'
        }
        description="Automated checklist, not a hiring decision. Text is inspected in memory and never stored."
      >
        {checkResumeTarget && (
          <div className="max-h-[70vh] overflow-y-auto space-y-4 pr-1">
            <Select
              label="Optional target job to compare keywords"
              value={checkJobId}
              onValueChange={(val) => {
                setCheckJobId(val);
                analyzeMutation.mutate({
                  resumeId: checkResumeTarget.id,
                  jobId: val !== 'NONE' ? val : undefined,
                });
              }}
              options={[
                { value: 'NONE', label: 'No job selected (general checklist)' },
                ...(jobsQuery.data?.data.map((j) => ({ value: j.id, label: j.title })) ?? []),
              ]}
            />

            {analyzeMutation.isPending && <Skeleton className="h-40 w-full" />}
            {checkError && <ErrorState message={checkError} />}

            {checkResult && (
              <div className="space-y-4">
                <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-info-soft)] px-3.5 py-2.5 text-[12px] font-semibold text-[var(--color-info)]">
                  {checkResult.disclaimer} · {checkResult.wordCount} words detected
                </div>

                <ul className="space-y-2">
                  {checkResult.checks.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-start gap-2.5 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-canvas)] px-3 py-2 text-[13px]"
                    >
                      {item.passed ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-success)]" />
                      ) : (
                        <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-warning)]" />
                      )}
                      <div>
                        <p className="font-medium text-[var(--color-text)]">{item.label}</p>
                        <p className="text-[12px] text-[var(--color-text-muted)]">{item.detail}</p>
                      </div>
                    </li>
                  ))}
                </ul>

                {checkResult.matchedJobSkills.length + checkResult.missingJobSkills.length > 0 && (
                  <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-3.5 space-y-2 text-[13px]">
                    <p className="font-semibold text-[var(--color-text)]">
                      Target job keyword coverage ({checkResult.jobTitle})
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {checkResult.matchedJobSkills.map((s) => (
                        <Badge key={s} tone="success">
                          {s}
                        </Badge>
                      ))}
                      {checkResult.missingJobSkills.map((s) => (
                        <Badge key={s} tone="warning">
                          Missing: {s}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end pt-2">
              <Button variant="secondary" onClick={() => setCheckResumeTarget(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </CandidateShell>
  );
}
