import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { CandidateShell } from '../components/layout/AppShell';
import {
  Badge,
  Button,
  Dialog,
  EmptyState,
  ErrorState,
  FileUpload,
  Input,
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
  const [formError, setFormError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ResumeItem | null>(null);

  const profileQuery = useQuery({
    queryKey: ['candidate', 'profile'],
    queryFn: () => apiRequest<{ profile: ProfileData }>('/api/me/profile'),
  });

  const resumesQuery = useQuery({
    queryKey: ['candidate', 'resumes'],
    queryFn: () => apiRequest<{ data: ResumeItem[] }>('/api/me/resumes'),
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
      await queryClient.invalidateQueries({ queryKey: ['candidate', 'profile'] });
      await queryClient.invalidateQueries({ queryKey: ['candidate', 'overview'] });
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
      await queryClient.invalidateQueries({ queryKey: ['candidate', 'resumes'] });
      await queryClient.invalidateQueries({ queryKey: ['candidate', 'overview'] });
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
      await queryClient.invalidateQueries({ queryKey: ['candidate', 'resumes'] });
      await queryClient.invalidateQueries({ queryKey: ['candidate', 'overview'] });
      showToast('Resume deleted');
    },
    onError: (err) => {
      setDeleteTarget(null);
      setUploadError(err instanceof ApiClientError ? err.message : 'Could not delete resume.');
    },
  });

  return (
    <CandidateShell title="Profile and resumes">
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
              className="max-w-[640px] space-y-4 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)] p-5"
            >
              {formError && <ErrorState message={formError} />}
              <Input
                label="Full name"
                error={errors.fullName?.message}
                {...register('fullName')}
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
          <div className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-4">
            <FileUpload
              label="Upload resume"
              disabled={uploading}
              error={uploadError ?? undefined}
              onFileSelect={handleFileUpload}
            />

            {resumesQuery.isLoading && <Skeleton className="h-24 w-full" />}
            {resumesQuery.data && resumesQuery.data.data.length === 0 && (
              <EmptyState message="Upload a PDF or DOCX resume to apply for roles." />
            )}
            {resumesQuery.data && resumesQuery.data.data.length > 0 && (
              <div className="divide-y divide-[var(--color-border)] rounded-[6px] border border-[var(--color-border)]">
                {resumesQuery.data.data.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"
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
                    <div className="flex items-center gap-2">
                      {r.inUse && <Badge tone="info">In use</Badge>}
                      <a
                        href={`/api/me/resumes/${r.id}/file`}
                        className="text-[13px] font-medium text-[var(--color-accent)] hover:underline"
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
    </CandidateShell>
  );
}
