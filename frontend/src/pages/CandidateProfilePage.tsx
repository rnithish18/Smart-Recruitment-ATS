import React, { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Briefcase,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Mail,
  MapPin,
  Pencil,
  Phone,
  ShieldAlert,
  Star,
  Trash2,
  XCircle,
} from 'lucide-react';
import { z } from 'zod';
import {
  validateProfileUrl,
  type PaginatedResponse,
  type ProfileStrengthResult,
  type ResumeAnalysisResult,
} from '@ats/shared';
import {
  CandidateProfileSections,
  type ProfileCertificationItem,
  type ProfileEducationItem,
  type ProfileExperienceItem,
  type ProfileProjectItem,
} from '../components/CandidateProfileSections';
import { CandidateShell } from '../components/layout/AppShell';
import {
  Badge,
  Button,
  Checkbox,
  CompletionRing,
  Dialog,
  EmptyState,
  ErrorState,
  FileUpload,
  Input,
  PersonAvatar,
  ProfileLinksBar,
  ProgressBar,
  Select,
  Skeleton,
  useToast,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { ApiClientError, apiRequest, clearCsrfToken, getCsrfToken } from '../lib/api';

interface ProfileData {
  fullName: string;
  email: string;
  phone: string;
  city: string;
  headline: string;
  yearsExperience: number;
  skills: string[];
  hasPhoto: boolean;
  photoUrl: string | null;
  showPhotoToRecruiters: boolean;
  talentPoolOptIn?: boolean;
  linkedinUrl: string | null;
  githubUrl: string | null;
  leetcodeUrl: string | null;
  hackerrankUrl: string | null;
  kaggleUrl: string | null;
  portfolioUrl: string | null;
  otherLinkLabel: string | null;
  otherLinkUrl: string | null;
  profileStrength: ProfileStrengthResult;
  educations?: ProfileEducationItem[];
  experiences?: ProfileExperienceItem[];
  projects?: ProfileProjectItem[];
  certifications?: ProfileCertificationItem[];
  careerReadiness?: {
    score: number;
    formula: string;
    profileStrengthPercent: number;
    bestSkillCoveragePercent: number;
    bestSkillTargetJob: string | null;
    resumeCheckPercent: number;
    resumePassedChecks: number;
    resumeTotalChecks: number;
    missingParts: string[];
  };
}

interface ResumeItem {
  id: string;
  originalName: string;
  label?: string | null;
  isDefault?: boolean;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  inUse: boolean;
  isDuplicateContent?: boolean;
}

interface DuplicateResumeWarning {
  existingResumeId: string;
  existingOriginalName: string;
  uploadedAt: string;
  message: string;
}

interface JobOption {
  id: string;
  title: string;
}

function optionalUrlField(domain?: string) {
  return z
    .string()
    .trim()
    .optional()
    .superRefine((val, ctx) => {
      if (!val) return;
      const res = validateProfileUrl(val, domain);
      if (!res.ok) {
        ctx.addIssue({
          code: 'custom',
          message: res.message,
        });
      }
    });
}

const formSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name').max(120),
  phone: z.string().trim().max(32).optional(),
  city: z.string().trim().min(2, 'Enter your city').max(100),
  headline: z.string().trim().min(3, 'Enter a short headline').max(180),
  yearsExperience: z.coerce.number().int().min(0).max(60),
  skillsText: z.string().trim().min(1, 'Enter at least one skill separated by commas'),
  linkedinUrl: optionalUrlField('linkedin.com'),
  githubUrl: optionalUrlField('github.com'),
  leetcodeUrl: optionalUrlField('leetcode.com'),
  hackerrankUrl: optionalUrlField('hackerrank.com'),
  kaggleUrl: optionalUrlField('kaggle.com'),
  portfolioUrl: optionalUrlField(),
  otherLinkLabel: z.string().trim().max(60, 'Label must be at most 60 characters').optional(),
  otherLinkUrl: optionalUrlField(),
});

type FormValues = z.infer<typeof formSchema>;

const ALLOWED_PHOTO_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

export function CandidateProfilePage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const fullNameInputRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const [formError, setFormError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [resumeLabelInput, setResumeLabelInput] = useState('');
  const [editingResumeId, setEditingResumeId] = useState<string | null>(null);
  const [editingLabel, setEditingLabel] = useState('');
  const [duplicateWarning, setDuplicateWarning] = useState<DuplicateResumeWarning | null>(null);
  const [uploading, setUploading] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoDragging, setPhotoDragging] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [pdfPreviewTarget, setPdfPreviewTarget] = useState<ResumeItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ResumeItem | null>(null);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteAccountError, setDeleteAccountError] = useState<string | null>(null);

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

  const jobsQuery = useQuery({
    queryKey: ['public', 'jobs', 'resume-check-list'],
    queryFn: () => apiRequest<PaginatedResponse<JobOption>>('/api/public/jobs?pageSize=50'),
  });

  const {
    register,
    handleSubmit,
    reset,
    setError,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof formSchema>, unknown, FormValues>({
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
        linkedinUrl: p.linkedinUrl ?? '',
        githubUrl: p.githubUrl ?? '',
        leetcodeUrl: p.leetcodeUrl ?? '',
        hackerrankUrl: p.hackerrankUrl ?? '',
        kaggleUrl: p.kaggleUrl ?? '',
        portfolioUrl: p.portfolioUrl ?? '',
        otherLinkLabel: p.otherLinkLabel ?? '',
        otherLinkUrl: p.otherLinkUrl ?? '',
      });
    }
  }, [profileQuery.data, reset]);

  const scrollToAnchor = (anchorId: string) => {
    const el = document.getElementById(anchorId);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLButtonElement) {
      el.focus();
    } else {
      const innerInput = el.querySelector<HTMLElement>('input, button');
      innerInput?.focus();
    }
  };

  const onSaveProfile = async (values: FormValues) => {
    setFormError(null);
    const skills = values.skillsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (skills.length === 0) {
      setError('skillsText', { type: 'manual', message: 'Add at least one skill' });
      setFocus('skillsText');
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
          linkedinUrl: values.linkedinUrl?.trim() || null,
          githubUrl: values.githubUrl?.trim() || null,
          leetcodeUrl: values.leetcodeUrl?.trim() || null,
          hackerrankUrl: values.hackerrankUrl?.trim() || null,
          kaggleUrl: values.kaggleUrl?.trim() || null,
          portfolioUrl: values.portfolioUrl?.trim() || null,
          otherLinkLabel: values.otherLinkLabel?.trim() || null,
          otherLinkUrl: values.otherLinkUrl?.trim() || null,
        }),
      });
      await queryClient.invalidateQueries({ queryKey: ['candidate'] });
      showToast('Profile saved');
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Could not save profile.');
    }
  };

  const handlePhotoUpload = async (file: File) => {
    setPhotoError(null);
    if (!ALLOWED_PHOTO_TYPES.has(file.type.toLowerCase())) {
      setPhotoError('Choose a JPG, PNG, or WebP image.');
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setPhotoError('Profile photo must be 2 MB or smaller.');
      return;
    }

    setPhotoUploading(true);
    try {
      const token = await getCsrfToken();
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/me/photo', {
        method: 'POST',
        credentials: 'include',
        headers: { 'x-csrf-token': token },
        body: formData,
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        throw new Error(body?.error?.message ?? 'Could not upload photo.');
      }
      await queryClient.invalidateQueries({ queryKey: ['candidate'] });
      showToast('Profile photo updated');
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Could not upload photo.');
    } finally {
      setPhotoUploading(false);
    }
  };

  const removePhotoMutation = useMutation({
    mutationFn: () => apiRequest<void>('/api/me/photo', { method: 'DELETE' }),
    onSuccess: async () => {
      setPhotoError(null);
      await queryClient.invalidateQueries({ queryKey: ['candidate'] });
      showToast('Profile photo removed');
    },
    onError: (err) => {
      setPhotoError(err instanceof ApiClientError ? err.message : 'Could not remove photo.');
    },
  });

  const toggleVisibilityMutation = useMutation({
    mutationFn: (showPhotoToRecruiters: boolean) =>
      apiRequest<{ profile: ProfileData }>('/api/me/photo-visibility', {
        method: 'PATCH',
        body: JSON.stringify({ showPhotoToRecruiters }),
      }),
    onSuccess: async (_res, show) => {
      await queryClient.invalidateQueries({ queryKey: ['candidate'] });
      showToast(show ? 'Recruiters can now see your photo on applications' : 'Photo hidden from recruiters');
    },
    onError: (err) => {
      setPhotoError(
        err instanceof ApiClientError ? err.message : 'Could not update photo privacy.',
      );
    },
  });

  const toggleTalentPoolMutation = useMutation({
    mutationFn: (talentPoolOptIn: boolean) =>
      apiRequest<{ talentPoolOptIn: boolean }>('/api/me/talent-pool-opt-in', {
        method: 'PATCH',
        body: JSON.stringify({ talentPoolOptIn }),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['candidate'] });
      showToast(t('talentPool.optInToast'));
    },
    onError: (err) => {
      setPhotoError(
        err instanceof ApiClientError ? err.message : 'Could not update talent pool setting.',
      );
    },
  });

  const handleFileUpload = async (file: File) => {
    setUploadError(null);
    setDuplicateWarning(null);
    setUploading(true);
    try {
      const token = await getCsrfToken();
      const formData = new FormData();
      formData.append('file', file);
      if (resumeLabelInput.trim()) {
        formData.append('label', resumeLabelInput.trim());
      }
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
      const data = (await res.json().catch(() => null)) as {
        duplicateWarning?: DuplicateResumeWarning | null;
      } | null;
      setResumeLabelInput('');
      await queryClient.invalidateQueries({ queryKey: ['candidate'] });
      if (data?.duplicateWarning) {
        setDuplicateWarning(data.duplicateWarning);
        showToast('Resume saved (matches an existing file)');
      } else {
        showToast('Resume uploaded');
      }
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

  const updateResumeMutation = useMutation({
    mutationFn: (params: { id: string; label?: string; isDefault?: boolean }) =>
      apiRequest<{ resume: ResumeItem }>(`/api/me/resumes/${params.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...(params.label !== undefined ? { label: params.label } : {}),
          ...(params.isDefault !== undefined ? { isDefault: params.isDefault } : {}),
        }),
      }),
    onSuccess: async (_res, vars) => {
      setEditingResumeId(null);
      await queryClient.invalidateQueries({ queryKey: ['candidate'] });
      showToast(vars.isDefault ? 'Default resume updated' : 'Resume label saved');
    },
    onError: (err) => {
      setUploadError(err instanceof ApiClientError ? err.message : 'Could not update resume.');
    },
  });

  const requestVerifyMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ message: string; statusLabel: string }>('/api/auth/verify-email/request', {
        method: 'POST',
      }),
    onSuccess: (res) => {
      setVerifyNotice(`${res.message} (${res.statusLabel})`);
      showToast('Verification request recorded');
    },
    onError: (err) => {
      showToast(err instanceof ApiClientError ? err.message : 'Could not request verification.', 'error');
    },
  });

  const deleteAccountMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ deleted: boolean }>('/api/me/delete-account', {
        method: 'POST',
        body: JSON.stringify({
          password: deletePassword,
          confirmation: deleteConfirmText.trim(),
        }),
      }),
    onSuccess: () => {
      clearCsrfToken();
      queryClient.clear();
      window.location.assign('/login');
    },
    onError: (err) => {
      setDeleteAccountError(
        err instanceof ApiClientError ? err.message : 'Could not delete account.',
      );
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
  const strength = p?.profileStrength;
  const missingTips = strength?.items.filter((i) => !i.complete) ?? [];
  const fullNameField = register('fullName');

  const onPhotoDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setPhotoDragging(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) {
      void handlePhotoUpload(dropped);
    }
  };

  return (
    <CandidateShell title="Profile and resumes" fullWidth>
      <div className="space-y-6">
        {/* Profile summary + 8-item strength + Career readiness header */}
        {p && strength && (
          <section className="grid gap-6 lg:grid-cols-3">
            <div className="saas-card p-6 space-y-5 lg:col-span-2">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-4 min-w-0">
                  <PersonAvatar name={p.fullName} size="lg" photoUrl={p.photoUrl} />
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

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setPreviewOpen(true)}
                  >
                    <Eye className="h-4 w-4" />
                    Preview as recruiter
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      fullNameInputRef.current?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'center',
                      });
                      fullNameInputRef.current?.focus();
                    }}
                  >
                    <Pencil className="h-4 w-4" />
                    Edit profile
                  </Button>
                </div>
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

              <ProfileLinksBar links={p} />
            </div>

            {/* Profile strength card (8 items + clickable tips) */}
            <div className="saas-card p-6 space-y-4">
              <div className="flex items-center gap-4">
                <CompletionRing percent={strength.percent} label="Profile strength" />
                <div>
                  <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                    Profile strength
                  </h2>
                  <p className="text-[13px] text-[var(--color-text-muted)] tabular-nums">
                    {strength.completedCount} of {strength.totalCount} items complete
                  </p>
                </div>
              </div>

              {missingTips.length === 0 ? (
                <p className="rounded-[10px] bg-[var(--color-success-soft)] px-3 py-2 text-[13px] font-medium text-[var(--color-success)]">
                  All eight profile strength items are filled out.
                </p>
              ) : (
                <div className="space-y-2">
                  <p className="text-[12px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
                    Click a tip to finish
                  </p>
                  <ul className="space-y-1.5">
                    {missingTips.map((item) => (
                      <li key={item.key}>
                        <button
                          type="button"
                          onClick={() => scrollToAnchor(item.anchor)}
                          className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-canvas)] px-3 py-2 text-left text-[12px] hover:border-[var(--color-primary)] hover:bg-[var(--color-sunken)] cursor-pointer"
                        >
                          <span className="font-semibold text-[var(--color-primary)]">
                            Add {item.label.toLowerCase()}
                          </span>
                          {item.optional && (
                            <span className="ml-1 text-[var(--color-text-muted)]">(optional)</span>
                          )}
                          <p className="mt-0.5 text-[var(--color-text-muted)]">{item.tip}</p>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {p.careerReadiness && (
              <div className="saas-card p-6 space-y-4 lg:col-span-3">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <CompletionRing
                      percent={p.careerReadiness.score}
                      size={78}
                      strokeWidth={8}
                      label="Career readiness score"
                    />
                    <div>
                      <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                        Career readiness score
                      </h2>
                      <p className="text-[12px] text-[var(--color-text-muted)]">
                        Formula: {p.careerReadiness.formula}
                      </p>
                    </div>
                  </div>
                  <Badge tone={p.careerReadiness.score >= 70 ? 'success' : 'violet'} className="tabular-nums">
                    {p.careerReadiness.score}% ready
                  </Badge>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-3.5 space-y-2">
                    <ProgressBar
                      value={p.careerReadiness.profileStrengthPercent}
                      label={`Profile strength (50% weight): ${p.careerReadiness.profileStrengthPercent}%`}
                    />
                  </div>
                  <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-3.5 space-y-2">
                    <ProgressBar
                      value={p.careerReadiness.bestSkillCoveragePercent}
                      label={`Best-match skills (30% weight): ${p.careerReadiness.bestSkillCoveragePercent}%`}
                    />
                    {p.careerReadiness.bestSkillTargetJob && (
                      <p className="text-[11px] text-[var(--color-text-muted)] truncate">
                        Highest match: {p.careerReadiness.bestSkillTargetJob}
                      </p>
                    )}
                  </div>
                  <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-3.5 space-y-2">
                    <ProgressBar
                      value={p.careerReadiness.resumeCheckPercent}
                      label={`Resume check passed (20% weight): ${p.careerReadiness.resumeCheckPercent}%`}
                    />
                    <p className="text-[11px] text-[var(--color-text-muted)] tabular-nums">
                      {p.careerReadiness.resumePassedChecks} of {p.careerReadiness.resumeTotalChecks} checklist items passed
                    </p>
                  </div>
                </div>

                {p.careerReadiness.missingParts.length > 0 && (
                  <div className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-canvas)] px-4 py-3 text-[12px]">
                    <span className="font-semibold text-[var(--color-text)]">Missing parts: </span>
                    <span className="text-[var(--color-text-muted)]">
                      {p.careerReadiness.missingParts.join(' · ')}
                    </span>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        <div className="grid gap-8 lg:grid-cols-2">
          {/* Left column: Photo card + Details + Links form */}
          <div className="space-y-6">
            {/* Profile photo card */}
            {p && (
              <section id="profile-photo" className="saas-card p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                      Profile photo (optional)
                    </h2>
                    <p className="text-[12px] text-[var(--color-text-muted)]">
                      JPG, PNG, or WebP up to 2 MB. Normalized to 256px WebP with EXIF removed.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      loading={photoUploading}
                      onClick={() => photoInputRef.current?.click()}
                    >
                      <Camera className="h-4 w-4" />
                      Change photo
                    </Button>
                    {p.hasPhoto && (
                      <Button
                        type="button"
                        variant="quiet"
                        size="sm"
                        loading={removePhotoMutation.isPending}
                        onClick={() => removePhotoMutation.mutate()}
                      >
                        <Trash2 className="h-4 w-4" />
                        Remove photo
                      </Button>
                    )}
                  </div>
                </div>

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setPhotoDragging(true);
                  }}
                  onDragLeave={() => setPhotoDragging(false)}
                  onDrop={onPhotoDrop}
                  className={`flex flex-wrap items-center gap-4 rounded-[14px] border border-dashed p-4 transition-colors ${
                    photoDragging
                      ? 'border-[var(--color-primary)] bg-[var(--color-accent-soft)]'
                      : 'border-[var(--color-input-border)] bg-[var(--color-canvas)]'
                  }`}
                >
                  <PersonAvatar name={p.fullName} size="xl" photoUrl={p.photoUrl} />
                  <div className="flex-1 min-w-[200px] space-y-1">
                    <p className="text-[13px] font-medium text-[var(--color-text)]">
                      {p.hasPhoto
                        ? 'Your photo is stored privately.'
                        : 'Drag and drop a photo here, or select Change photo.'}
                    </p>
                    <p className="text-[12px] text-[var(--color-text-muted)]">
                      Initials stay the fallback whenever a photo is absent or unshared.
                    </p>
                  </div>
                  <input
                    ref={photoInputRef}
                    id="profile-photo-file-input"
                    data-testid="photo-file-input"
                    aria-label="Upload profile photo"
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handlePhotoUpload(f);
                      e.target.value = '';
                    }}
                    className="sr-only"
                  />
                </div>

                {photoError && <ErrorState message={photoError} />}

                <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-3.5 space-y-1">
                  <Checkbox
                    label="Show my photo to recruiters"
                    checked={p.showPhotoToRecruiters}
                    disabled={toggleVisibilityMutation.isPending}
                    onCheckedChange={(checked) => toggleVisibilityMutation.mutate(checked)}
                  />
                  <p className="pl-7 text-[12px] text-[var(--color-text-muted)]">
                    Hidden by default to reduce visual bias during initial screening. Recruiters see
                    your initials unless you turn this on.
                  </p>
                </div>

                <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-3.5 space-y-1">
                  <Checkbox
                    label={t('talentPool.optInLabel')}
                    checked={Boolean(p.talentPoolOptIn)}
                    disabled={toggleTalentPoolMutation.isPending}
                    onCheckedChange={(checked) => toggleTalentPoolMutation.mutate(checked)}
                  />
                  <p className="pl-7 text-[12px] text-[var(--color-text-muted)]">
                    {t('talentPool.optInHint')}
                  </p>
                </div>
              </section>
            )}

            <section className="space-y-4">
              <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                Candidate details & links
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
                  noValidate
                  onSubmit={handleSubmit(onSaveProfile)}
                  className="saas-card space-y-4 p-6"
                >
                  {formError && <ErrorState message={formError} />}
                  <Input
                    id="profile-full-name"
                    label="Full name"
                    placeholder="e.g. Asha Nair"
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
                    <Input
                      id="profile-city"
                      label="City"
                      placeholder="e.g. Bengaluru"
                      error={errors.city?.message}
                      {...register('city')}
                    />
                    <Input
                      label="Phone (optional)"
                      placeholder="e.g. +91-9800000010"
                      error={errors.phone?.message}
                      {...register('phone')}
                    />
                  </div>
                  <Input
                    id="profile-headline"
                    label="Headline"
                    placeholder="e.g. Backend Engineer (Node.js & PostgreSQL)"
                    error={errors.headline?.message}
                    {...register('headline')}
                  />
                  <Input
                    id="profile-years"
                    label="Years of experience"
                    type="number"
                    min={0}
                    error={errors.yearsExperience?.message}
                    {...register('yearsExperience')}
                  />
                  <Input
                    id="profile-skills"
                    label="Skills (comma-separated)"
                    placeholder="e.g. TypeScript, Node.js, PostgreSQL"
                    error={errors.skillsText?.message}
                    {...register('skillsText')}
                  />

                  {/* Profile links section */}
                  <div
                    id="profile-links"
                    className="border-t border-[var(--color-border)] pt-4 space-y-3"
                  >
                    <div>
                      <h3 className="text-[14px] font-semibold text-[var(--color-text)]">
                        Profile links (optional, HTTPS only)
                      </h3>
                      <p className="text-[12px] text-[var(--color-text-muted)]">
                        Shared only with companies you apply to. Links are never fetched by the
                        server.
                      </p>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Input
                        label="LinkedIn"
                        placeholder="e.g. https://linkedin.com/in/asha-nair"
                        error={errors.linkedinUrl?.message}
                        {...register('linkedinUrl')}
                      />
                      <Input
                        label="GitHub"
                        placeholder="e.g. https://github.com/asha-nair"
                        error={errors.githubUrl?.message}
                        {...register('githubUrl')}
                      />
                      <Input
                        label="LeetCode"
                        placeholder="e.g. https://leetcode.com/u/asha-nair"
                        error={errors.leetcodeUrl?.message}
                        {...register('leetcodeUrl')}
                      />
                      <Input
                        label="HackerRank"
                        placeholder="e.g. https://hackerrank.com/profile/asha"
                        error={errors.hackerrankUrl?.message}
                        {...register('hackerrankUrl')}
                      />
                      <Input
                        label="Kaggle"
                        placeholder="e.g. https://kaggle.com/ashanair"
                        error={errors.kaggleUrl?.message}
                        {...register('kaggleUrl')}
                      />
                      <Input
                        label="Portfolio website"
                        placeholder="e.g. https://ashanair.dev"
                        error={errors.portfolioUrl?.message}
                        {...register('portfolioUrl')}
                      />
                      <Input
                        label="Other link label"
                        placeholder="e.g. Engineering blog"
                        error={errors.otherLinkLabel?.message}
                        {...register('otherLinkLabel')}
                      />
                      <Input
                        label="Other link URL"
                        placeholder="e.g. https://notes.example.org/asha"
                        error={errors.otherLinkUrl?.message}
                        {...register('otherLinkUrl')}
                      />
                    </div>
                  </div>

                  <Button type="submit" variant="primary" loading={isSubmitting} loadingText="Saving...">
                    Save profile
                  </Button>
                </form>
              )}
            </section>

            {p && (
              <CandidateProfileSections
                educations={p.educations ?? []}
                experiences={p.experiences ?? []}
                projects={p.projects ?? []}
                certifications={p.certifications ?? []}
              />
            )}
          </div>

          {/* Right column: Resumes & Data Privacy */}
          <section id="profile-resumes" className="space-y-6">
            <div className="space-y-4">
              <h2 className="text-[16px] font-semibold text-[var(--color-text)]">Resumes</h2>
              <div className="saas-card p-6 space-y-4">
                <Input
                  label="Version label (optional)"
                  placeholder="e.g. Backend systems CV"
                  value={resumeLabelInput}
                  onChange={(e) => setResumeLabelInput(e.target.value)}
                />
                <FileUpload
                  label="Upload resume"
                  disabled={uploading}
                  error={uploadError ?? undefined}
                  onFileSelect={handleFileUpload}
                />

                {duplicateWarning && (
                  <div
                    role="status"
                    className="rounded-[12px] border border-[var(--color-warning)]/30 bg-[var(--color-warning-soft)] px-4 py-3 text-[13px] text-[var(--color-warning)]"
                  >
                    <p className="font-semibold">Duplicate file warning</p>
                    <p className="mt-0.5">{duplicateWarning.message}</p>
                  </div>
                )}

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
                        <div className="min-w-0 flex-1 space-y-1">
                          {editingResumeId === r.id ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="text"
                                aria-label="Resume label"
                                value={editingLabel}
                                onChange={(e) => setEditingLabel(e.target.value)}
                                className="min-h-[34px] rounded-[8px] border border-[var(--color-input-border)] bg-[var(--color-surface)] px-2.5 text-[13px] text-[var(--color-text)]"
                              />
                              <Button
                                type="button"
                                size="sm"
                                variant="primary"
                                loading={updateResumeMutation.isPending}
                                onClick={() =>
                                  updateResumeMutation.mutate({
                                    id: r.id,
                                    label: editingLabel.trim() || r.originalName,
                                  })
                                }
                              >
                                Save label
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="quiet"
                                onClick={() => setEditingResumeId(null)}
                              >
                                Cancel
                              </Button>
                            </div>
                          ) : (
                            <>
                              <p className="truncate text-[14px] font-medium text-[var(--color-text)]">
                                {r.label || r.originalName}
                              </p>
                              <p className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                                {r.label && r.label !== r.originalName ? `${r.originalName} · ` : ''}
                                {Math.round(r.sizeBytes / 1024)} KB ·{' '}
                                {new Date(r.createdAt).toLocaleDateString('en-IN')}
                              </p>
                            </>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {r.isDefault && <Badge tone="success">Default</Badge>}
                          {r.inUse && <Badge tone="info">In use</Badge>}
                          {r.isDuplicateContent && <Badge tone="warning">Duplicate hash</Badge>}
                          {!r.isDefault && (
                            <Button
                              type="button"
                              variant="quiet"
                              size="sm"
                              onClick={() => updateResumeMutation.mutate({ id: r.id, isDefault: true })}
                            >
                              <Star className="h-3.5 w-3.5" />
                              Set default
                            </Button>
                          )}
                          {editingResumeId !== r.id && (
                            <Button
                              type="button"
                              variant="quiet"
                              size="sm"
                              onClick={() => {
                                setEditingResumeId(r.id);
                                setEditingLabel(r.label || r.originalName);
                              }}
                            >
                              Rename
                            </Button>
                          )}
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => openResumeCheck(r)}
                          >
                            <ClipboardCheck className="h-3.5 w-3.5" />
                            Resume check
                          </Button>
                          {r.mimeType === 'application/pdf' ? (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => setPdfPreviewTarget(r)}
                            >
                              <FileText className="h-3.5 w-3.5" />
                              Preview PDF
                            </Button>
                          ) : (
                            <span className="text-[11px] text-[var(--color-text-muted)]">
                              DOCX download only
                            </span>
                          )}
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
            </div>

            {/* Email status, Data export & Account deletion */}
            <div id="data-privacy" className="space-y-4">
              <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                Account security & data privacy
              </h2>
              <div className="saas-card p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] px-4 py-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-medium text-[var(--color-text)]">
                        Email status
                      </span>
                      <Badge tone={user?.emailVerified ? 'success' : 'warning'}>
                        {user?.emailVerified ? 'Verified' : 'Pending verification'}
                      </Badge>
                    </div>
                    {verifyNotice && (
                      <p className="text-[12px] text-[var(--color-info)]">{verifyNotice}</p>
                    )}
                  </div>
                  {user && !user.emailVerified && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      loading={requestVerifyMutation.isPending}
                      onClick={() => requestVerifyMutation.mutate()}
                    >
                      Send verification email
                    </Button>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border)] pt-4">
                  <div className="space-y-0.5">
                    <p className="text-[14px] font-medium text-[var(--color-text)]">
                      Export my data
                    </p>
                    <p className="text-[12px] text-[var(--color-text-muted)]">
                      Download your profile, resumes metadata, applications, saved jobs, and job alerts as JSON.
                    </p>
                  </div>
                  <a
                    href="/api/me/data-export"
                    download
                    className="inline-flex min-h-[36px] items-center gap-2 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                  >
                    <Download className="h-4 w-4" />
                    Download JSON export
                  </a>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border)] pt-4">
                  <div className="space-y-0.5">
                    <p className="text-[14px] font-medium text-[var(--color-danger)]">
                      Delete candidate account
                    </p>
                    <p className="text-[12px] text-[var(--color-text-muted)]">
                      Erases profile details, resumes, photo, saved jobs, and alerts. Application audit history stays anonymized.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={() => {
                      setDeleteAccountError(null);
                      setDeletePassword('');
                      setDeleteConfirmText('');
                      setDeleteAccountOpen(true);
                    }}
                  >
                    <ShieldAlert className="h-4 w-4" />
                    Delete account
                  </Button>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Preview as recruiter dialog */}
      <Dialog
        open={previewOpen && Boolean(p)}
        onOpenChange={setPreviewOpen}
        title="Preview as recruiter"
        description="This matches the candidate view shown to hiring teams where you have applied."
      >
        {p && (
          <div className="space-y-4">
            <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-4 space-y-3">
              <div className="flex items-start gap-3">
                <PersonAvatar
                  name={p.fullName}
                  size="lg"
                  photoUrl={p.showPhotoToRecruiters ? p.photoUrl : null}
                />
                <div className="min-w-0 space-y-1">
                  <p className="text-[16px] font-semibold text-[var(--color-text)]">{p.fullName}</p>
                  <p className="text-[13px] text-[var(--color-text-muted)]">
                    {p.headline || 'No headline set'}
                  </p>
                  <p className="text-[12px] text-[var(--color-text-muted)]">
                    {p.city || 'City not set'} · {p.yearsExperience ?? 0} yrs experience
                  </p>
                </div>
              </div>

              {p.skills.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {p.skills.map((skill) => (
                    <Badge key={skill} tone="neutral">
                      {skill}
                    </Badge>
                  ))}
                </div>
              )}

              <ProfileLinksBar links={p} />
            </div>

            <p className="text-[12px] text-[var(--color-text-muted)]">
              {p.showPhotoToRecruiters && p.hasPhoto
                ? 'Photo sharing is enabled: recruiters at companies you apply to see your photo.'
                : 'Photo sharing is off: recruiters see your initials instead of a photo.'}
            </p>

            <div className="flex justify-end">
              <Button variant="secondary" onClick={() => setPreviewOpen(false)}>
                Close preview
              </Button>
            </div>
          </div>
        )}
      </Dialog>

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

      {/* Delete candidate account confirmation */}
      <Dialog
        open={deleteAccountOpen}
        onOpenChange={setDeleteAccountOpen}
        title="Delete your candidate account"
        description="This action cannot be undone. Review what is removed and what remains for hiring compliance."
      >
        <div className="space-y-4">
          <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-3.5 text-[12px] space-y-1.5">
            <p className="font-semibold text-[var(--color-text)]">Erased immediately:</p>
            <p className="text-[var(--color-text-muted)]">
              Name, contact phone, headline, skills, profile links, profile photo, resume files, saved jobs, job alerts, and email preferences.
            </p>
            <p className="font-semibold text-[var(--color-text)] pt-1">Retained (anonymized):</p>
            <p className="text-[var(--color-text-muted)]">
              Existing application stage logs and hiring audit records remain unlinked from your personal identity.
            </p>
          </div>
          {deleteAccountError && <ErrorState message={deleteAccountError} />}
          <Input
            label="Current password"
            type="password"
            value={deletePassword}
            onChange={(e) => setDeletePassword(e.target.value)}
          />
          <Input
            label="Type DELETE MY ACCOUNT to confirm"
            placeholder="DELETE MY ACCOUNT"
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="quiet" onClick={() => setDeleteAccountOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={!deletePassword || deleteConfirmText.trim() !== 'DELETE MY ACCOUNT'}
              loading={deleteAccountMutation.isPending}
              onClick={() => deleteAccountMutation.mutate()}
            >
              Delete my account permanently
            </Button>
          </div>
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

      {/* Authorized PDF inline preview dialog */}
      <Dialog
        open={pdfPreviewTarget !== null}
        onOpenChange={(open) => !open && setPdfPreviewTarget(null)}
        title={pdfPreviewTarget ? `Preview: ${pdfPreviewTarget.label || pdfPreviewTarget.originalName}` : 'PDF Preview'}
        description="Served inline to your authenticated session only."
      >
        {pdfPreviewTarget && (
          <div className="space-y-4">
            <iframe
              title={`PDF preview of ${pdfPreviewTarget.originalName}`}
              src={`/api/me/resumes/${pdfPreviewTarget.id}/file?inline=1`}
              className="h-[65vh] w-full rounded-[10px] border border-[var(--color-border)] bg-white"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <a
                href={`/api/me/resumes/${pdfPreviewTarget.id}/file?inline=1`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[13px] font-medium text-[var(--color-primary)] hover:bg-[var(--color-sunken)]"
              >
                Open in new tab
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <Button variant="secondary" onClick={() => setPdfPreviewTarget(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </CandidateShell>
  );
}
