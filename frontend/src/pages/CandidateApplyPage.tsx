import React, { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { submitApplicationSchema } from '@ats/shared';
import { CandidateShell } from '../components/layout/AppShell';
import {
  Button,
  EmptyState,
  ErrorState,
  Select,
  Skeleton,
  Textarea,
  useToast,
} from '../components/ui';
import { ApiClientError, apiRequest } from '../lib/api';

interface ResumeItem {
  id: string;
  originalName: string;
  label?: string | null;
  isDefault?: boolean;
}

export function CandidateApplyPage() {
  const { jobId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [resumeId, setResumeId] = useState('');
  const [selectedCoverLetterId, setSelectedCoverLetterId] = useState('NONE');
  const [coverNote, setCoverNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ resumeId?: string; coverNote?: string }>({});

  const startedRef = useRef<string | null>(null);
  const resumeTriggerRef = useRef<HTMLButtonElement>(null);
  const coverNoteRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (jobId && startedRef.current !== jobId) {
      startedRef.current = jobId;
      apiRequest<void>(`/api/me/jobs/${jobId}/application-start`, { method: 'POST' }).catch(
        () => undefined,
      );
    }
  }, [jobId]);

  const overviewQuery = useQuery({
    queryKey: ['candidate', 'overview'],
    queryFn: () =>
      apiRequest<{ profileComplete: boolean; missingProfileFields: string[] }>('/api/me/overview'),
  });

  const resumesQuery = useQuery({
    queryKey: ['candidate', 'resumes'],
    queryFn: () => apiRequest<{ data: ResumeItem[] }>('/api/me/resumes'),
  });

  const coverLettersQuery = useQuery({
    queryKey: ['candidate', 'cover-letters'],
    queryFn: () =>
      apiRequest<{ data: Array<{ id: string; title: string; content: string }> }>(
        '/api/me/cover-letters',
      ),
  });

  useEffect(() => {
    const list = resumesQuery.data?.data ?? [];
    const preferred = list.find((r) => r.isDefault) ?? list[0];
    if (preferred && !resumeId) {
      setResumeId(preferred.id);
    }
  }, [resumesQuery.data, resumeId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const effectiveResumeId = resumeId === 'NONE' ? '' : resumeId;
    const trimmedNote = coverNote.trim();
    const parsed = submitApplicationSchema.safeParse({
      resumeId: effectiveResumeId,
      coverNote: trimmedNote || undefined,
    });
    if (!parsed.success) {
      const nextErrors: { resumeId?: string; coverNote?: string } = {};
      for (const iss of parsed.error.issues) {
        const key = iss.path[0];
        if (key === 'resumeId' && !nextErrors.resumeId) nextErrors.resumeId = iss.message;
        if (key === 'coverNote' && !nextErrors.coverNote) nextErrors.coverNote = iss.message;
      }
      setFieldErrors(nextErrors);
      if (nextErrors.resumeId) {
        resumeTriggerRef.current?.focus();
      } else if (nextErrors.coverNote) {
        coverNoteRef.current?.focus();
      }
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      const res = await apiRequest<{ application: { id: string } }>(
        `/api/me/jobs/${jobId}/applications`,
        {
          method: 'POST',
          body: JSON.stringify(parsed.data),
        },
      );
      await queryClient.invalidateQueries({ queryKey: ['candidate'] });
      showToast('Application submitted');
      navigate(`/candidate/applications/${res.application.id}`);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not submit application.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <CandidateShell title="Submit application">
      {(overviewQuery.isLoading || resumesQuery.isLoading) && (
        <Skeleton className="h-64 max-w-[640px]" />
      )}

      {overviewQuery.data && !overviewQuery.data.profileComplete && (
        <div className="max-w-[640px] space-y-4">
          <ErrorState
            message={`Complete your profile before applying. Missing: ${overviewQuery.data.missingProfileFields.join(', ')}.`}
          />
          <Link
            to="/candidate/profile"
            className="inline-flex min-h-[38px] items-center rounded-[10px] px-4 text-[14px] font-medium text-white"
            style={{ background: 'var(--gradient-brand)' }}
          >
            Go to profile
          </Link>
        </div>
      )}

      {overviewQuery.data?.profileComplete && resumesQuery.data && (
        <div className="max-w-[640px]">
          {resumesQuery.data.data.length === 0 ? (
            <EmptyState
              message="Upload a resume on your profile before applying."
              action={
                <Link
                  to="/candidate/profile"
                  className="inline-flex min-h-[38px] items-center rounded-[10px] px-4 text-[13px] font-medium text-white"
                  style={{ background: 'var(--gradient-brand)' }}
                >
                  Upload resume
                </Link>
              }
            />
          ) : (
            <form
              noValidate
              onSubmit={handleSubmit}
              className="saas-card space-y-4 p-6"
            >
              {error && <ErrorState message={error} />}

              <Select
                ref={resumeTriggerRef}
                label="Resume"
                value={resumeId || 'NONE'}
                onValueChange={(val) => {
                  setResumeId(val);
                  if (fieldErrors.resumeId) {
                    setFieldErrors((prev) => ({ ...prev, resumeId: undefined }));
                  }
                }}
                error={fieldErrors.resumeId}
                options={[
                  { value: 'NONE', label: 'Select a resume' },
                  ...resumesQuery.data.data.map((r) => ({
                    value: r.id,
                    label: r.label ? `${r.label} (${r.originalName})` : r.originalName,
                  })),
                ]}
              />

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-medium text-[var(--color-text-muted)]">
                    Need a reusable draft?
                  </span>
                  <Link
                    to="/candidate/career?tab=cover-letters"
                    className="text-[12px] font-medium text-[var(--color-primary)] hover:underline"
                  >
                    Open cover letter builder
                  </Link>
                </div>
                {(coverLettersQuery.data?.data ?? []).length > 0 && (
                  <Select
                    label="Insert saved cover letter (optional)"
                    value={selectedCoverLetterId}
                    onValueChange={(idVal) => {
                      setSelectedCoverLetterId(idVal);
                      const chosen = coverLettersQuery.data?.data.find((c) => c.id === idVal);
                      if (chosen) {
                        setCoverNote(chosen.content.slice(0, 2000));
                      }
                    }}
                    options={[
                      { value: 'NONE', label: 'Write custom cover note' },
                      ...(coverLettersQuery.data?.data ?? []).map((cl) => ({
                        value: cl.id,
                        label: cl.title,
                      })),
                    ]}
                  />
                )}
              </div>

              <Textarea
                ref={coverNoteRef}
                label="Cover note (optional)"
                rows={5}
                value={coverNote}
                onChange={(e) => {
                  setCoverNote(e.target.value);
                  if (fieldErrors.coverNote && e.target.value.trim().length <= 2000) {
                    setFieldErrors((prev) => ({ ...prev, coverNote: undefined }));
                  }
                }}
                error={fieldErrors.coverNote}
                hint={`${coverNote.length}/2000 characters`}
              />

              <div className="flex items-center gap-3 pt-2">
                <Button type="submit" variant="primary" loading={submitting} loadingText="Submitting...">
                  Submit application
                </Button>
                <Link
                  to="/jobs"
                  className="text-[13px] font-medium text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
                >
                  Cancel
                </Link>
              </div>
            </form>
          )}
        </div>
      )}
    </CandidateShell>
  );
}
