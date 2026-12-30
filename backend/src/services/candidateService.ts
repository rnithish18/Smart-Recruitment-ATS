import crypto from 'node:crypto';
import path from 'node:path';
import argon2 from 'argon2';
import {
  MAX_JOB_ALERTS_PER_CANDIDATE,
  analyzeResumeText,
  buildApplicationJourneySteps,
  computeProfileStrength,
  computeSmartMatch,
  type ApplicationStatus,
  type CandidateProfileInput,
  type JobAlertInput,
  type SubmitApplicationInput,
  type UpdateJobAlertInput,
  type UpdateResumeInput,
} from '@ats/shared';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { AppError, badRequest, conflict, forbidden, notFound } from '../utils/errors.js';
import { validateAndNormalizePhotoBuffer, validateResumeBuffer } from '../utils/fileCheck.js';
import { extractResumeTextInMemory } from '../utils/resumeParser.js';
import {
  deleteStoredFile,
  deleteStoredFiles,
  getUploadsRoot as getStorageUploadsRoot,
  readStoredFileBuffer,
  saveStoredFile,
} from './fileStorageService.js';
import { generateApplicationDetailsPdfBuffer } from './pdfService.js';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function getUploadsRoot(): string {
  return getStorageUploadsRoot();
}

export function pickProfileLinks(profile: {
  linkedinUrl?: string | null;
  githubUrl?: string | null;
  leetcodeUrl?: string | null;
  hackerrankUrl?: string | null;
  kaggleUrl?: string | null;
  portfolioUrl?: string | null;
  otherLinkLabel?: string | null;
  otherLinkUrl?: string | null;
} | null) {
  return {
    linkedinUrl: profile?.linkedinUrl ?? null,
    githubUrl: profile?.githubUrl ?? null,
    leetcodeUrl: profile?.leetcodeUrl ?? null,
    hackerrankUrl: profile?.hackerrankUrl ?? null,
    kaggleUrl: profile?.kaggleUrl ?? null,
    portfolioUrl: profile?.portfolioUrl ?? null,
    otherLinkLabel: profile?.otherLinkLabel ?? null,
    otherLinkUrl: profile?.otherLinkUrl ?? null,
  };
}

export function hasAnyProfileLink(profile: {
  linkedinUrl?: string | null;
  githubUrl?: string | null;
  leetcodeUrl?: string | null;
  hackerrankUrl?: string | null;
  kaggleUrl?: string | null;
  portfolioUrl?: string | null;
  otherLinkUrl?: string | null;
} | null): boolean {
  if (!profile) return false;
  return Boolean(
    profile.linkedinUrl ||
      profile.githubUrl ||
      profile.leetcodeUrl ||
      profile.hackerrankUrl ||
      profile.kaggleUrl ||
      profile.portfolioUrl ||
      profile.otherLinkUrl,
  );
}

export async function getCandidateProfile(userId: string) {
  const [user, resumes, educations, experiences, projects, certifications, openJobs] =
    await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        include: { candidateProfile: true },
      }),
      prisma.resume.findMany({
        where: { candidateId: userId, deletedAt: null },
        orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
      }),
      prisma.candidateEducation.findMany({
        where: { userId },
        orderBy: [{ startYear: 'desc' }, { createdAt: 'desc' }],
      }),
      prisma.candidateExperience.findMany({
        where: { userId },
        orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }],
      }),
      prisma.candidateProject.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.candidateCertification.findMany({
        where: { userId },
        orderBy: [{ issuedYear: 'desc' }, { createdAt: 'desc' }],
      }),
      prisma.job.findMany({
        where: {
          status: 'PUBLISHED',
          OR: [{ closingAt: null }, { closingAt: { gte: new Date() } }],
        },
        select: { title: true, skills: true, minExperienceYears: true },
      }),
    ]);
  if (!user) throw notFound('Profile not found');

  const p = user.candidateProfile;
  const resumeCount = resumes.length;
  const hasPhoto = Boolean(p?.photoKey);
  const links = pickProfileLinks(p);
  const strength = computeProfileStrength({
    fullName: user.fullName,
    city: p?.city,
    headline: p?.headline,
    yearsExperience: p?.yearsExperience,
    skills: p?.skills,
    resumeCount,
    hasPhoto,
    hasAnyLink: hasAnyProfileLink(p),
  });

  // 30% best-match skill coverage across open roles
  const candidateSkills = p?.skills ?? [];
  let bestSkillCoveragePercent = 0;
  let bestSkillTargetJob: string | null = null;
  for (const job of openJobs) {
    if (!job.skills || job.skills.length === 0) continue;
    const m = computeSmartMatch(
      { skills: job.skills, minExperienceYears: job.minExperienceYears },
      { skills: candidateSkills, yearsExperience: p?.yearsExperience ?? null },
    );
    const cov = m.totalRequiredSkills > 0
      ? Math.round((m.matchedCount / m.totalRequiredSkills) * 100)
      : 0;
    if (cov >= bestSkillCoveragePercent) {
      bestSkillCoveragePercent = cov;
      bestSkillTargetJob = job.title;
    }
  }

  // 20% resume check passed items (evaluated purely in memory on primary resume)
  let resumeCheckPercent = 0;
  let resumePassedChecks = 0;
  let resumeTotalChecks = 8;
  const primaryResume = resumes[0] ?? null;
  if (primaryResume) {
    try {
      const buf = await readStoredFileBuffer(primaryResume.storageKey);
      if (buf) {
        const text = await extractResumeTextInMemory(buf, primaryResume.mimeType);
        const analysis = analyzeResumeText(text, { profileSkills: candidateSkills });
        resumeTotalChecks = analysis.checks.length;
        resumePassedChecks = analysis.checks.filter((c) => c.passed).length;
        resumeCheckPercent =
          resumeTotalChecks > 0 ? Math.round((resumePassedChecks / resumeTotalChecks) * 100) : 0;
      }
    } catch {
      resumeCheckPercent = 0;
    }
  }

  const readinessScore = Math.round(
    strength.percent * 0.5 + bestSkillCoveragePercent * 0.3 + resumeCheckPercent * 0.2,
  );
  const missingParts: string[] = [];
  if (strength.missingCoreItems.length > 0) {
    missingParts.push(`Profile items remaining: ${strength.missingCoreItems.join(', ')}`);
  }
  if (candidateSkills.length === 0) {
    missingParts.push('Add your technical and role skills for job skill coverage');
  } else if (bestSkillCoveragePercent < 100 && bestSkillTargetJob) {
    missingParts.push(`Best skill coverage is ${bestSkillCoveragePercent}% (${bestSkillTargetJob})`);
  }
  if (!primaryResume) {
    missingParts.push('Upload a resume for automated resume structure checks');
  } else if (resumePassedChecks < resumeTotalChecks) {
    missingParts.push(`${resumeTotalChecks - resumePassedChecks} resume check item(s) still missing`);
  }

  return {
    fullName: user.fullName,
    email: user.email,
    phone: p?.phone ?? '',
    city: p?.city ?? '',
    headline: p?.headline ?? '',
    yearsExperience: p?.yearsExperience ?? 0,
    skills: p?.skills ?? [],
    hasPhoto,
    photoUrl: hasPhoto && p ? `/api/me/photo?v=${encodeURIComponent(p.updatedAt.toISOString())}` : null,
    showPhotoToRecruiters: p?.showPhotoToRecruiters ?? false,
    talentPoolOptIn: p?.talentPoolOptIn ?? false,
    talentPoolOptedInAt: p?.talentPoolOptedInAt?.toISOString() ?? null,
    ...links,
    profileStrength: strength,
    educations: educations.map((e) => ({
      id: e.id,
      institution: e.institution,
      degree: e.degree,
      fieldOfStudy: e.fieldOfStudy,
      startYear: e.startYear,
      endYear: e.endYear,
    })),
    experiences: experiences.map((e) => ({
      id: e.id,
      company: e.company,
      roleTitle: e.roleTitle,
      location: e.location,
      startDate: e.startDate,
      endDate: e.endDate,
      isCurrent: e.isCurrent,
      description: e.description,
    })),
    projects: projects.map((pr) => ({
      id: pr.id,
      title: pr.title,
      url: pr.url,
      highlights: pr.highlights,
      skills: pr.skills,
    })),
    certifications: certifications.map((c) => ({
      id: c.id,
      name: c.name,
      issuer: c.issuer,
      issuedYear: c.issuedYear,
      credentialId: c.credentialId,
    })),
    careerReadiness: {
      score: readinessScore,
      formula: '50% profile strength + 30% best-match skill coverage + 20% resume check passed items',
      profileStrengthPercent: strength.percent,
      bestSkillCoveragePercent,
      bestSkillTargetJob,
      resumeCheckPercent,
      resumePassedChecks,
      resumeTotalChecks,
      missingParts,
    },
  };
}

export async function updateCandidateProfile(userId: string, input: CandidateProfileInput) {
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: { fullName: input.fullName },
    });
    await tx.candidateProfile.upsert({
      where: { userId },
      update: {
        phone: input.phone ?? null,
        city: input.city,
        headline: input.headline,
        yearsExperience: input.yearsExperience,
        skills: input.skills,
        ...(input.showPhotoToRecruiters !== undefined
          ? { showPhotoToRecruiters: input.showPhotoToRecruiters }
          : {}),
        ...(input.linkedinUrl !== undefined ? { linkedinUrl: input.linkedinUrl } : {}),
        ...(input.githubUrl !== undefined ? { githubUrl: input.githubUrl } : {}),
        ...(input.leetcodeUrl !== undefined ? { leetcodeUrl: input.leetcodeUrl } : {}),
        ...(input.hackerrankUrl !== undefined ? { hackerrankUrl: input.hackerrankUrl } : {}),
        ...(input.kaggleUrl !== undefined ? { kaggleUrl: input.kaggleUrl } : {}),
        ...(input.portfolioUrl !== undefined ? { portfolioUrl: input.portfolioUrl } : {}),
        ...(input.otherLinkLabel !== undefined ? { otherLinkLabel: input.otherLinkLabel } : {}),
        ...(input.otherLinkUrl !== undefined ? { otherLinkUrl: input.otherLinkUrl } : {}),
      },
      create: {
        userId,
        phone: input.phone ?? null,
        city: input.city,
        headline: input.headline,
        yearsExperience: input.yearsExperience,
        skills: input.skills,
        showPhotoToRecruiters: input.showPhotoToRecruiters ?? false,
        linkedinUrl: input.linkedinUrl ?? null,
        githubUrl: input.githubUrl ?? null,
        leetcodeUrl: input.leetcodeUrl ?? null,
        hackerrankUrl: input.hackerrankUrl ?? null,
        kaggleUrl: input.kaggleUrl ?? null,
        portfolioUrl: input.portfolioUrl ?? null,
        otherLinkLabel: input.otherLinkLabel ?? null,
        otherLinkUrl: input.otherLinkUrl ?? null,
      },
    });
  });

  return getCandidateProfile(userId);
}

export async function saveCandidatePhoto(
  candidateId: string,
  file: { originalname: string; mimetype: string; buffer: Buffer },
) {
  const checked = await validateAndNormalizePhotoBuffer(
    file.originalname,
    file.mimetype,
    file.buffer,
  );
  if (!checked.ok) {
    const code =
      checked.status === 413
        ? 'FILE_TOO_LARGE'
        : checked.status === 415
          ? 'UNSUPPORTED_MEDIA_TYPE'
          : 'BAD_REQUEST';
    throw new AppError(checked.status, code, checked.reason);
  }

  const storageKey = `photos/${crypto.randomUUID()}.webp`;

  const existingProfile = await prisma.candidateProfile.findUnique({
    where: { userId: candidateId },
    select: { photoKey: true },
  });

  await saveStoredFile(storageKey, checked.webpBuffer, 'image/webp');

  const updated = await prisma.candidateProfile.upsert({
    where: { userId: candidateId },
    update: { photoKey: storageKey },
    create: { userId: candidateId, photoKey: storageKey },
  });

  if (existingProfile?.photoKey && existingProfile.photoKey !== storageKey) {
    await deleteStoredFile(existingProfile.photoKey);
  }

  return {
    hasPhoto: true,
    photoUrl: `/api/me/photo?v=${encodeURIComponent(updated.updatedAt.toISOString())}`,
    showPhotoToRecruiters: updated.showPhotoToRecruiters,
  };
}

export async function getCandidatePhotoRecord(candidateId: string): Promise<Buffer> {
  const profile = await prisma.candidateProfile.findUnique({
    where: { userId: candidateId },
    select: { photoKey: true },
  });
  if (!profile?.photoKey) {
    throw notFound('Profile photo not found');
  }
  const buffer = await readStoredFileBuffer(profile.photoKey);
  if (!buffer) {
    throw notFound('Profile photo not found');
  }
  return buffer;
}

export async function deleteCandidatePhoto(candidateId: string) {
  const profile = await prisma.candidateProfile.findUnique({
    where: { userId: candidateId },
    select: { id: true, photoKey: true },
  });
  if (!profile) return;

  await prisma.candidateProfile.update({
    where: { userId: candidateId },
    data: { photoKey: null },
  });

  if (profile.photoKey) {
    await deleteStoredFile(profile.photoKey);
  }
}

export async function updateCandidatePhotoVisibility(
  candidateId: string,
  showPhotoToRecruiters: boolean,
) {
  await prisma.candidateProfile.upsert({
    where: { userId: candidateId },
    update: { showPhotoToRecruiters },
    create: { userId: candidateId, showPhotoToRecruiters },
  });
  return getCandidateProfile(candidateId);
}

export async function listCandidateResumes(candidateId: string) {
  const resumes = await prisma.resume.findMany({
    where: { candidateId, deletedAt: null },
    include: { _count: { select: { applications: true } } },
    orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
  });

  const shaCounts = new Map<string, number>();
  for (const r of resumes) {
    shaCounts.set(r.sha256, (shaCounts.get(r.sha256) ?? 0) + 1);
  }

  return resumes.map((r) => ({
    id: r.id,
    originalName: r.originalName,
    label: r.label,
    isDefault: r.isDefault,
    mimeType: r.mimeType,
    sizeBytes: r.sizeBytes,
    createdAt: r.createdAt.toISOString(),
    inUse: r._count.applications > 0,
    isDuplicateContent: (shaCounts.get(r.sha256) ?? 0) > 1,
  }));
}

export async function saveCandidateResume(
  candidateId: string,
  file: { originalname: string; mimetype: string; buffer: Buffer },
  label?: string,
) {
  const maxBytes = env.MAX_UPLOAD_MB * 1024 * 1024;
  const check = validateResumeBuffer(file.originalname, file.mimetype, file.buffer, maxBytes);
  if (!check.ok || !check.extension) {
    throw badRequest(check.reason ?? 'Invalid resume file');
  }

  const sha256 = crypto.createHash('sha256').update(file.buffer).digest('hex');
  const [existingDuplicate, activeCount] = await Promise.all([
    prisma.resume.findFirst({
      where: { candidateId, sha256, deletedAt: null },
      select: { id: true, originalName: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.resume.count({ where: { candidateId, deletedAt: null } }),
  ]);

  const storageKey = `resumes/${crypto.randomUUID()}${check.extension}`;
  await saveStoredFile(storageKey, file.buffer, file.mimetype);

  const cleanLabel = label && label.trim().length > 0 ? label.trim().slice(0, 80) : null;
  const created = await prisma.resume.create({
    data: {
      candidateId,
      storageKey,
      originalName: path.basename(file.originalname).slice(0, 200),
      label: cleanLabel,
      isDefault: activeCount === 0,
      mimeType: file.mimetype,
      sizeBytes: file.buffer.length,
      sha256,
    },
  });

  return {
    resume: {
      id: created.id,
      originalName: created.originalName,
      label: created.label,
      isDefault: created.isDefault,
      mimeType: created.mimeType,
      sizeBytes: created.sizeBytes,
      createdAt: created.createdAt.toISOString(),
      inUse: false,
      isDuplicateContent: Boolean(existingDuplicate),
    },
    duplicateWarning: existingDuplicate
      ? {
          existingResumeId: existingDuplicate.id,
          existingOriginalName: existingDuplicate.originalName,
          uploadedAt: existingDuplicate.createdAt.toISOString(),
          message: `This file matches "${existingDuplicate.originalName}" you previously uploaded. Both versions are kept.`,
        }
      : null,
  };
}

export async function updateCandidateResume(
  candidateId: string,
  resumeId: string,
  input: UpdateResumeInput,
) {
  if (!UUID_REGEX.test(resumeId)) {
    throw notFound('Resume not found');
  }

  const existing = await prisma.resume.findFirst({
    where: { id: resumeId, candidateId, deletedAt: null },
    include: { _count: { select: { applications: true } } },
  });
  if (!existing) throw notFound('Resume not found');

  const updated = await prisma.$transaction(async (tx) => {
    if (input.isDefault) {
      await tx.resume.updateMany({
        where: { candidateId, deletedAt: null, id: { not: existing.id } },
        data: { isDefault: false },
      });
    }
    return tx.resume.update({
      where: { id: existing.id },
      data: {
        ...(input.label !== undefined ? { label: input.label } : {}),
        ...(input.isDefault !== undefined ? { isDefault: input.isDefault } : {}),
      },
      include: { _count: { select: { applications: true } } },
    });
  });

  return {
    id: updated.id,
    originalName: updated.originalName,
    label: updated.label,
    isDefault: updated.isDefault,
    mimeType: updated.mimeType,
    sizeBytes: updated.sizeBytes,
    createdAt: updated.createdAt.toISOString(),
    inUse: updated._count.applications > 0,
  };
}

export async function getCandidateResumeRecord(candidateId: string, resumeId: string) {
  const resume = await prisma.resume.findFirst({
    where: { id: resumeId, candidateId, deletedAt: null },
  });
  if (!resume) throw notFound('Resume not found');
  return resume;
}

export async function deleteCandidateResume(candidateId: string, resumeId: string) {
  const resume = await prisma.resume.findFirst({
    where: { id: resumeId, candidateId, deletedAt: null },
    include: { _count: { select: { applications: true } } },
  });
  if (!resume) throw notFound('Resume not found');

  if (resume._count.applications > 0) {
    throw conflict('This resume is attached to an application and cannot be deleted');
  }

  await prisma.resume.update({
    where: { id: resume.id },
    data: { deletedAt: new Date() },
  });

  await deleteStoredFile(resume.storageKey);
}

export async function recordApplicationStart(candidateId: string, jobId: string) {
  const job = await prisma.job.findFirst({ where: { id: jobId, status: 'PUBLISHED' } });
  if (!job) throw notFound('Published job not found');

  await prisma.$executeRaw`
    INSERT INTO application_starts (id, job_id, candidate_id, started_at)
    VALUES (gen_random_uuid(), ${jobId}::uuid, ${candidateId}::uuid, NOW())
    ON CONFLICT (job_id, candidate_id) DO NOTHING
  `;
}

export async function submitCandidateApplication(
  candidateId: string,
  jobId: string,
  input: SubmitApplicationInput,
) {
  return prisma.$transaction(async (tx) => {
    const job = await tx.job.findFirst({
      where: { id: jobId, status: 'PUBLISHED' },
      include: { company: { select: { name: true } } },
    });
    if (!job) {
      throw conflict('This job is no longer accepting applications');
    }
    if (job.closingAt && job.closingAt.getTime() < Date.now()) {
      throw conflict('The application deadline for this job has passed');
    }

    const existing = await tx.application.findUnique({
      where: { jobId_candidateId: { jobId, candidateId } },
    });
    if (existing) {
      throw conflict('You have already applied to this job');
    }

    const user = await tx.user.findUnique({
      where: { id: candidateId },
      include: { candidateProfile: true },
    });
    const prof = user?.candidateProfile;
    if (
      !user?.fullName ||
      !prof?.city ||
      !prof?.headline ||
      prof.yearsExperience === null ||
      prof.yearsExperience === undefined ||
      prof.skills.length === 0
    ) {
      throw badRequest('Complete your profile before applying');
    }

    const resume = await tx.resume.findFirst({
      where: { id: input.resumeId, candidateId, deletedAt: null },
    });
    if (!resume) {
      throw badRequest('Select a valid resume from your profile', {
        resumeId: 'Select a valid resume',
      });
    }

    const now = new Date();
    const app = await tx.application.create({
      data: {
        jobId,
        candidateId,
        resumeId: resume.id,
        coverNote: input.coverNote?.trim() || null,
        status: 'APPLIED',
        version: 1,
        submittedAt: now,
        statusChangedAt: now,
      },
    });

    await tx.applicationStatusHistory.create({
      data: {
        applicationId: app.id,
        fromStatus: null,
        toStatus: 'APPLIED',
        changedBy: candidateId,
        createdAt: now,
      },
    });

    await tx.applicationStart.upsert({
      where: { jobId_candidateId: { jobId, candidateId } },
      update: { completedAt: now },
      create: { jobId, candidateId, startedAt: now, completedAt: now },
    });

    const pendingReferral = await tx.candidateReferral.findFirst({
      where: {
        jobId,
        referredEmail: user.email.toLowerCase(),
        status: 'SUBMITTED',
        linkedApplicationId: null,
      },
      orderBy: { createdAt: 'asc' },
    });
    if (pendingReferral) {
      await tx.candidateReferral.update({
        where: { id: pendingReferral.id },
        data: { linkedApplicationId: app.id, status: 'APPLIED' },
      });
    }

    await tx.notification.create({
      data: {
        companyId: job.companyId,
        recipientUserId: user.id,
        eventType: 'APPLICATION_RECEIVED',
        toEmail: user.email,
        subject: `Application received: ${job.title}`,
        body: `Hello ${user.fullName},\n\nWe received your application for ${job.title} at ${job.company.name}.`,
        htmlBody: `<p>Hello ${user.fullName},</p><p>We received your application for <strong>${job.title}</strong> at ${job.company.name}.</p>`,
        status: 'PENDING',
        idempotencyKey: `app-received-${app.id}`,
      },
    });

    return app;
  });
}

const PUBLIC_STAGE_LABEL: Record<string, string> = {
  APPLIED: 'Applied',
  SCREENING: 'Under review',
  INTERVIEW: 'Interview',
  SELECTED: 'Shortlisted',
  OFFERED: 'Offered',
  HIRED: 'Hired',
  REJECTED: 'Rejected',
  WITHDRAWN: 'Withdrawn',
};

function formatCompensationText(min: number | null, max: number | null, currency: string | null): string | null {
  if (min == null && max == null) return null;
  const cur = currency || 'INR';
  const fmt = new Intl.NumberFormat('en-IN', { style: 'currency', currency: cur, maximumFractionDigits: 0 });
  if (min != null && max != null) return `${fmt.format(min)} – ${fmt.format(max)}`;
  if (min != null) return `From ${fmt.format(min)}`;
  return `Up to ${fmt.format(max!)}`;
}

export async function listCandidateApplications(candidateId: string) {
  const rows = await prisma.application.findMany({
    where: { candidateId },
    include: {
      job: {
        select: {
          id: true,
          slug: true,
          title: true,
          location: true,
          department: true,
          salaryMin: true,
          salaryMax: true,
          salaryCurrency: true,
          closingAt: true,
          company: { select: { name: true } },
        },
      },
      history: {
        select: { toStatus: true, createdAt: true },
        orderBy: { createdAt: 'asc' },
      },
    },
    orderBy: { submittedAt: 'desc' },
  });

  const interviewReachedStatuses = new Set(['INTERVIEW', 'SELECTED', 'OFFERED', 'HIRED']);
  const activeStatuses = new Set(['APPLIED', 'SCREENING', 'INTERVIEW', 'SELECTED', 'OFFERED']);
  let reachedInterviewCount = 0;
  let activeCount = 0;
  let offeredOrHiredCount = 0;

  const data = rows.map((a) => {
    const reachedInterview =
      interviewReachedStatuses.has(a.status) ||
      a.history.some((h) => interviewReachedStatuses.has(h.toStatus));
    if (reachedInterview) reachedInterviewCount += 1;
    if (activeStatuses.has(a.status)) activeCount += 1;
    if (a.status === 'OFFERED' || a.status === 'HIRED') offeredOrHiredCount += 1;

    return {
      id: a.id,
      jobId: a.jobId,
      jobSlug: a.job.slug,
      jobTitle: a.job.title,
      department: a.job.department,
      location: a.job.location,
      salaryMin: a.job.salaryMin,
      salaryMax: a.job.salaryMax,
      salaryCurrency: a.job.salaryCurrency,
      closingAt: a.job.closingAt?.toISOString() ?? null,
      companyName: a.job.company.name,
      status: a.status,
      version: a.version,
      submittedAt: a.submittedAt.toISOString(),
      statusChangedAt: a.statusChangedAt.toISOString(),
    };
  });

  const latestRow =
    rows.find((a) => a.status !== 'WITHDRAWN' && a.status !== 'REJECTED') ?? rows[0] ?? null;
  const latestApplicationJourney = latestRow
    ? {
        id: latestRow.id,
        jobTitle: latestRow.job.title,
        jobSlug: latestRow.job.slug,
        companyName: latestRow.job.company.name,
        status: latestRow.status,
        submittedAt: latestRow.submittedAt.toISOString(),
        statusChangedAt: latestRow.statusChangedAt.toISOString(),
        steps: buildApplicationJourneySteps(
          latestRow.status as ApplicationStatus,
          latestRow.submittedAt.toISOString(),
          latestRow.statusChangedAt.toISOString(),
          latestRow.history.map((h) => ({
            toStatus: h.toStatus as ApplicationStatus,
            createdAt: h.createdAt.toISOString(),
          })),
        ),
      }
    : null;

  return {
    data,
    latestApplicationJourney,
    insights: {
      total: rows.length,
      activeCount,
      offeredOrHiredCount,
      reachedInterviewCount,
      interviewSharePercent:
        rows.length >= 5 ? Math.round((reachedInterviewCount / rows.length) * 100) : null,
    },
  };
}

export async function getCandidateApplicationDetail(candidateId: string, applicationId: string) {
  if (!UUID_REGEX.test(applicationId)) throw notFound('Application not found');
  const app = await prisma.application.findFirst({
    where: { id: applicationId, candidateId },
    include: {
      candidate: { select: { fullName: true, email: true } },
      job: {
        select: {
          id: true,
          slug: true,
          title: true,
          location: true,
          department: true,
          workMode: true,
          employmentType: true,
          salaryMin: true,
          salaryMax: true,
          salaryCurrency: true,
          company: { select: { name: true } },
        },
      },
      resume: { select: { id: true, originalName: true } },
      // Candidate sees stages and dates only — never internal reasons or notes
      history: {
        select: { id: true, fromStatus: true, toStatus: true, createdAt: true },
        orderBy: { createdAt: 'asc' },
      },
      offer: {
        select: { id: true, status: true },
      },
    },
  });
  if (!app) throw notFound('Application not found');

  return {
    id: app.id,
    status: app.status,
    version: app.version,
    coverNote: app.coverNote,
    submittedAt: app.submittedAt.toISOString(),
    statusChangedAt: app.statusChangedAt.toISOString(),
    job: {
      id: app.job.id,
      slug: app.job.slug,
      title: app.job.title,
      location: app.job.location,
      department: app.job.department,
      workMode: app.job.workMode,
      employmentType: app.job.employmentType,
      salaryMin: app.job.salaryMin,
      salaryMax: app.job.salaryMax,
      salaryCurrency: app.job.salaryCurrency,
      companyName: app.job.company.name,
    },
    resume: app.resume,
    offerId: app.offer?.id ?? null,
    offerStatus: app.offer?.status ?? null,
    history: app.history.map((h) => ({
      id: h.id,
      fromStatus: h.fromStatus,
      toStatus: h.toStatus,
      createdAt: h.createdAt.toISOString(),
    })),
  };
}

export async function generateCandidateApplicationPdf(candidateId: string, applicationId: string) {
  if (!UUID_REGEX.test(applicationId)) throw notFound('Application not found');
  const app = await prisma.application.findFirst({
    where: { id: applicationId, candidateId },
    include: {
      candidate: { select: { fullName: true, email: true } },
      job: {
        select: {
          slug: true,
          title: true,
          department: true,
          location: true,
          workMode: true,
          employmentType: true,
          salaryMin: true,
          salaryMax: true,
          salaryCurrency: true,
          company: { select: { name: true } },
        },
      },
      resume: { select: { originalName: true } },
      // Strict projection: no rejection reasons or staff notes ever included
      history: {
        select: { toStatus: true, createdAt: true },
        orderBy: { createdAt: 'asc' },
      },
    },
  });
  if (!app) throw notFound('Application not found');

  const pdf = await generateApplicationDetailsPdfBuffer({
    applicationId: app.id,
    candidateName: app.candidate.fullName,
    candidateEmail: app.candidate.email,
    companyName: app.job.company.name,
    jobTitle: app.job.title,
    department: app.job.department,
    location: app.job.location,
    workMode: app.job.workMode,
    employmentType: app.job.employmentType,
    salaryText: formatCompensationText(app.job.salaryMin, app.job.salaryMax, app.job.salaryCurrency),
    currentStageLabel: PUBLIC_STAGE_LABEL[app.status] ?? app.status,
    submittedAt: app.submittedAt.toLocaleDateString('en-IN'),
    resumeName: app.resume.originalName,
    coverNote: app.coverNote,
    history: app.history.map((h) => ({
      stageLabel: PUBLIC_STAGE_LABEL[h.toStatus] ?? h.toStatus,
      changedAt: h.createdAt.toLocaleString('en-IN'),
    })),
  });

  const safeSlug = app.job.slug.replace(/[^a-z0-9-]+/gi, '-').slice(0, 48) || 'application';
  return { filename: `application-${safeSlug}.pdf`, pdf };
}

export async function listSavedJobs(candidateId: string) {
  const [profile, savedRows, apps] = await Promise.all([
    prisma.candidateProfile.findUnique({
      where: { userId: candidateId },
      select: { skills: true, yearsExperience: true },
    }),
    prisma.savedJob.findMany({
      where: {
        candidateId,
        job: { status: { in: ['PUBLISHED', 'CLOSED'] } },
      },
      include: {
        job: {
          include: { company: { select: { name: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.application.findMany({
      where: { candidateId },
      select: { jobId: true },
    }),
  ]);

  const appliedIds = new Set(apps.map((a) => a.jobId));
  const candData = {
    skills: profile?.skills ?? [],
    yearsExperience: profile?.yearsExperience ?? null,
  };
  const nowMs = Date.now();

  return savedRows.map((row) => ({
    savedAt: row.createdAt.toISOString(),
    alreadyApplied: appliedIds.has(row.jobId),
    match: computeSmartMatch(
      { skills: row.job.skills, minExperienceYears: row.job.minExperienceYears },
      candData,
    ),
    job: {
      id: row.job.id,
      slug: row.job.slug,
      title: row.job.title,
      department: row.job.department,
      location: row.job.location,
      workMode: row.job.workMode,
      employmentType: row.job.employmentType,
      skills: row.job.skills,
      minExperienceYears: row.job.minExperienceYears,
      salaryMin: row.job.salaryMin,
      salaryMax: row.job.salaryMax,
      salaryCurrency: row.job.salaryCurrency,
      openingsCount: row.job.openingsCount,
      status: row.job.status,
      isClosed: row.job.status === 'CLOSED',
      isExpired: Boolean(row.job.closingAt && row.job.closingAt.getTime() < nowMs),
      publishedAt: row.job.publishedAt?.toISOString() ?? null,
      closingAt: row.job.closingAt?.toISOString() ?? null,
      companyName: row.job.company.name,
    },
  }));
}

export async function saveCandidateJob(candidateId: string, jobId: string) {
  if (!UUID_REGEX.test(jobId)) {
    throw notFound('Published job not found');
  }
  const job = await prisma.job.findFirst({
    where: { id: jobId, status: 'PUBLISHED' },
    select: { id: true },
  });
  if (!job) {
    throw notFound('Published job not found');
  }

  const saved = await prisma.savedJob.upsert({
    where: { candidateId_jobId: { candidateId, jobId } },
    update: {},
    create: { candidateId, jobId },
  });

  return { saved: true, jobId: saved.jobId, savedAt: saved.createdAt.toISOString() };
}

export async function removeSavedJob(candidateId: string, jobId: string) {
  if (!UUID_REGEX.test(jobId)) {
    throw notFound('Saved job not found');
  }
  await prisma.savedJob.deleteMany({
    where: { candidateId, jobId },
  });
}

export async function exportCandidateDataJson(candidateId: string) {
  const user = await prisma.user.findUnique({
    where: { id: candidateId },
    include: {
      candidateProfile: true,
      educations: { orderBy: { startYear: 'desc' } },
      experiences: { orderBy: { startDate: 'desc' } },
      projects: { orderBy: { createdAt: 'desc' } },
      certifications: { orderBy: { issuedYear: 'desc' } },
      resumes: { where: { deletedAt: null }, orderBy: { createdAt: 'desc' } },
      applications: {
        include: {
          job: { select: { title: true, slug: true, company: { select: { name: true } } } },
          history: { select: { fromStatus: true, toStatus: true, createdAt: true }, orderBy: { createdAt: 'asc' } },
        },
        orderBy: { submittedAt: 'desc' },
      },
      savedJobs: {
        include: { job: { select: { slug: true, title: true, company: { select: { name: true } } } } },
      },
      jobAlerts: { orderBy: { createdAt: 'desc' } },
      coverLetters: { orderBy: { updatedAt: 'desc' } },
      assistantMessages: { orderBy: { createdAt: 'asc' } },
      notificationPrefs: true,
      onboardingDocs: {
        select: { id: true, docType: true, originalName: true, status: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
      },
      onboardingForms: {
        select: {
          id: true,
          status: true,
          fullLegalName: true,
          phone: true,
          address: true,
          city: true,
          emergencyContactName: true,
          emergencyContactRelation: true,
          emergencyContactPhone: true,
          createdAt: true,
        },
        orderBy: { updatedAt: 'desc' },
      },
      referrals: {
        select: {
          id: true,
          jobId: true,
          referredName: true,
          referredEmail: true,
          relationship: true,
          status: true,
          consentConfirmedAt: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
      },
      assessmentSubmissions: {
        select: {
          id: true,
          assessmentId: true,
          scorePoints: true,
          maxPoints: true,
          percentage: true,
          submittedAt: true,
        },
        orderBy: { submittedAt: 'desc' },
      },
    },
  });
  if (!user) throw notFound('Candidate account not found');

  return {
    exportedAt: new Date().toISOString(),
    retentionPolicyDays: env.DATA_RETENTION_DAYS,
    retentionNote:
      'If you delete your account, personal profile data, links, uploaded resume/photo/onboarding files, alerts, and credentials are erased immediately; de-identified application audit counts remain for employer hiring compliance.',
    account: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      emailVerified: Boolean(user.emailVerifiedAt),
      themePreference: user.themePreference,
      accessibility: {
        textScale: user.textScale,
        reducedMotion: user.reducedMotion,
        highContrast: user.highContrast,
      },
      practiceSessionsCount: user.practiceSessionsCount,
      privacyConsent: {
        acceptedAt: user.privacyAcceptedAt?.toISOString() ?? null,
        noticeVersion: user.privacyNoticeVersion ?? null,
      },
      createdAt: user.createdAt.toISOString(),
    },
    profile: user.candidateProfile
      ? {
          phone: user.candidateProfile.phone,
          city: user.candidateProfile.city,
          headline: user.candidateProfile.headline,
          yearsExperience: user.candidateProfile.yearsExperience,
          skills: user.candidateProfile.skills,
          hasPhoto: Boolean(user.candidateProfile.photoKey),
          showPhotoToRecruiters: user.candidateProfile.showPhotoToRecruiters,
          talentPoolOptIn: user.candidateProfile.talentPoolOptIn,
          talentPoolOptedInAt: user.candidateProfile.talentPoolOptedInAt?.toISOString() ?? null,
          ...pickProfileLinks(user.candidateProfile),
        }
      : null,
    resumes: user.resumes.map((r) => ({
      id: r.id,
      originalName: r.originalName,
      label: r.label,
      isDefault: r.isDefault,
      mimeType: r.mimeType,
      sizeBytes: r.sizeBytes,
      createdAt: r.createdAt.toISOString(),
    })),
    applications: user.applications.map((a) => ({
      id: a.id,
      jobTitle: a.job.title,
      companyName: a.job.company.name,
      status: a.status,
      coverNote: a.coverNote,
      submittedAt: a.submittedAt.toISOString(),
      history: a.history.map((h) => ({
        fromStatus: h.fromStatus,
        toStatus: h.toStatus,
        createdAt: h.createdAt.toISOString(),
      })),
    })),
    savedJobs: user.savedJobs.map((s) => ({
      slug: s.job.slug,
      title: s.job.title,
      companyName: s.job.company.name,
      savedAt: s.createdAt.toISOString(),
    })),
    jobAlerts: user.jobAlerts.map((a) => ({
      id: a.id,
      label: a.label,
      q: a.q,
      department: a.department,
      location: a.location,
      workMode: a.workMode,
      employmentType: a.employmentType,
      skills: a.skills,
      createdAt: a.createdAt.toISOString(),
    })),
    coverLetters: user.coverLetters.map((c) => ({
      id: c.id,
      title: c.title,
      content: c.content,
      createdAt: c.createdAt.toISOString(),
    })),
      notificationPreferences: user.notificationPrefs.map((p) => ({
      eventType: p.eventType,
      enabled: p.enabled,
    })),
    educations: user.educations,
    experiences: user.experiences,
    projects: user.projects,
    certifications: user.certifications,
    assistantMessages: user.assistantMessages.map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      createdAt: m.createdAt.toISOString(),
    })),
    onboardingDocuments: user.onboardingDocs.map((d) => ({
      id: d.id,
      docType: d.docType,
      originalName: d.originalName,
      status: d.status,
      createdAt: d.createdAt.toISOString(),
    })),
    onboardingForms: user.onboardingForms.map((f) => ({
      id: f.id,
      status: f.status,
      fullLegalName: f.fullLegalName,
      phone: f.phone,
      address: f.address,
      city: f.city,
      emergencyContactName: f.emergencyContactName,
      emergencyContactRelation: f.emergencyContactRelation,
      emergencyContactPhone: f.emergencyContactPhone,
      createdAt: f.createdAt.toISOString(),
    })),
    referrals: user.referrals.map((r) => ({
      id: r.id,
      jobId: r.jobId,
      referredName: r.referredName,
      referredEmail: r.referredEmail,
      relationship: r.relationship,
      status: r.status,
      consentConfirmedAt: r.consentConfirmedAt.toISOString(),
      createdAt: r.createdAt.toISOString(),
    })),
    assessmentSubmissions: user.assessmentSubmissions.map((s) => ({
      id: s.id,
      assessmentId: s.assessmentId,
      scorePoints: s.scorePoints,
      maxPoints: s.maxPoints,
      percentage: s.percentage,
      submittedAt: s.submittedAt.toISOString(),
    })),
  };
}

export async function deleteCandidateAccount(candidateId: string, password: string) {
  const user = await prisma.user.findUnique({
    where: { id: candidateId },
    include: { resumes: true, candidateProfile: true, onboardingDocs: true },
  });
  if (!user || user.roleCode !== 'CANDIDATE' || !user.isActive) {
    throw forbidden();
  }

  const valid = await argon2.verify(user.passwordHash, password);
  if (!valid) {
    throw badRequest('Incorrect password', { password: 'Enter your current password to confirm' });
  }

  const keysToDelete = [
    ...user.resumes.map((r) => r.storageKey),
    ...user.onboardingDocs.map((d) => d.storageKey),
    ...(user.candidateProfile?.photoKey ? [user.candidateProfile.photoKey] : []),
  ];

  await prisma.$transaction(async (tx) => {
    if (keysToDelete.length > 0) {
      await tx.storedFile.deleteMany({ where: { storageKey: { in: keysToDelete } } });
    }
    await tx.resume.updateMany({
      where: { candidateId: user.id },
      data: { originalName: 'deleted-resume.pdf', label: null, isDefault: false, deletedAt: new Date() },
    });
    await tx.onboardingDocument.deleteMany({ where: { candidateId: user.id } });
    await tx.onboardingFormSubmission.deleteMany({ where: { candidateId: user.id } });
    await tx.interviewPreparationChecklist.deleteMany({ where: { candidateId: user.id } });
    await tx.candidateEducation.deleteMany({ where: { userId: user.id } });
    await tx.candidateExperience.deleteMany({ where: { userId: user.id } });
    await tx.candidateProject.deleteMany({ where: { userId: user.id } });
    await tx.candidateCertification.deleteMany({ where: { userId: user.id } });
    await tx.candidateProfile.deleteMany({ where: { userId: user.id } });
    await tx.talentPoolEntry.deleteMany({ where: { candidateId: user.id } });
    await tx.assessmentSubmission.deleteMany({ where: { candidateId: user.id } });
    await tx.savedJob.deleteMany({ where: { candidateId: user.id } });
    await tx.jobAlert.deleteMany({ where: { userId: user.id } });
    await tx.coverLetter.deleteMany({ where: { userId: user.id } });
    await tx.candidateReferral.deleteMany({ where: { referrerUserId: user.id } });
    await tx.applicationMessage.updateMany({
      where: { senderId: user.id },
      data: { body: '[Message removed upon account deletion]' },
    });
    await tx.inAppNotification.deleteMany({ where: { userId: user.id } });
    await tx.assistantMessage.deleteMany({ where: { userId: user.id } });
    await tx.userNotificationPreference.deleteMany({ where: { userId: user.id } });
    await tx.authToken.deleteMany({ where: { userId: user.id } });
    await tx.application.updateMany({
      where: { candidateId: user.id },
      data: { coverNote: null },
    });
    await tx.interviewFeedback.updateMany({
      where: { interview: { application: { candidateId: user.id } } },
      data: { notes: null },
    });
    await tx.user.update({
      where: { id: user.id },
      data: {
        email: `deleted-${user.id}@anonymized.invalid`,
        fullName: 'Deleted Candidate',
        passwordHash: 'ANONYMIZED',
        isActive: false,
        emailVerifiedAt: null,
        googleSub: null,
        practiceSessionsCount: 0,
        privacyAcceptedAt: null,
        privacyNoticeVersion: null,
      },
    });
    await tx.$executeRaw`DELETE FROM sessions WHERE sess::jsonb ->> 'userId' = ${user.id}`;
  });

  await deleteStoredFiles(keysToDelete);

  return {
    deleted: true,
    erasedData: [
      'Profile details, photo, and external links',
      'Uploaded resume files and filenames',
      'Saved jobs, job alerts, and notification settings',
      'Account credentials and active sessions',
    ],
    retainedForAudit: [
      'De-identified application counts and stage timestamps required for company hiring audit trails',
    ],
  };
}

function formatJobAlertRow(a: {
  id: string;
  label: string;
  q: string | null;
  department: string | null;
  location: string | null;
  workMode: string | null;
  employmentType: string | null;
  skills: string[];
  isActive: boolean;
  createdAt: Date;
}) {
  return {
    id: a.id,
    label: a.label,
    q: a.q,
    department: a.department,
    location: a.location,
    workMode: a.workMode,
    employmentType: a.employmentType,
    skills: a.skills,
    isActive: a.isActive,
    createdAt: a.createdAt.toISOString(),
  };
}

export async function listCandidateJobAlerts(candidateId: string) {
  const rows = await prisma.jobAlert.findMany({
    where: { userId: candidateId },
    orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }],
  });
  return rows.map(formatJobAlertRow);
}

export async function createCandidateJobAlert(candidateId: string, input: JobAlertInput) {
  const created = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${candidateId}::uuid FOR UPDATE`;
    const count = await tx.jobAlert.count({ where: { userId: candidateId } });
    if (count >= MAX_JOB_ALERTS_PER_CANDIDATE) {
      throw conflict(
        `Maximum of ${MAX_JOB_ALERTS_PER_CANDIDATE} saved job alerts reached. Delete an existing alert first.`,
      );
    }
    return tx.jobAlert.create({
      data: {
        userId: candidateId,
        label: input.label.trim(),
        q: input.q?.trim() || null,
        department: input.department?.trim() || null,
        location: input.location?.trim() || null,
        workMode: input.workMode ?? null,
        employmentType: input.employmentType ?? null,
        skills: input.skills ?? [],
        isActive: true,
      },
    });
  });
  return formatJobAlertRow(created);
}

export async function updateCandidateJobAlert(
  candidateId: string,
  alertId: string,
  input: UpdateJobAlertInput,
) {
  if (!UUID_REGEX.test(alertId)) {
    throw notFound('Job alert not found');
  }
  const existing = await prisma.jobAlert.findFirst({
    where: { id: alertId, userId: candidateId },
  });
  if (!existing) throw notFound('Job alert not found');

  const updated = await prisma.jobAlert.update({
    where: { id: existing.id },
    data: {
      ...(input.label !== undefined ? { label: input.label.trim() } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
  });
  return formatJobAlertRow(updated);
}

export async function deleteCandidateJobAlert(candidateId: string, alertId: string) {
  if (!UUID_REGEX.test(alertId)) {
    throw notFound('Job alert not found');
  }
  const existing = await prisma.jobAlert.findFirst({
    where: { id: alertId, userId: candidateId },
  });
  if (!existing) throw notFound('Job alert not found');
  await prisma.jobAlert.delete({ where: { id: existing.id } });
}

export async function createCandidateEducation(
  userId: string,
  input: {
    institution: string;
    degree: string;
    fieldOfStudy?: string | null;
    startYear: number;
    endYear?: number | null;
  },
) {
  return prisma.candidateEducation.create({
    data: {
      userId,
      institution: input.institution,
      degree: input.degree,
      fieldOfStudy: input.fieldOfStudy?.trim() || null,
      startYear: input.startYear,
      endYear: input.endYear ?? null,
    },
  });
}

export async function updateCandidateEducation(
  userId: string,
  id: string,
  input: {
    institution: string;
    degree: string;
    fieldOfStudy?: string | null;
    startYear: number;
    endYear?: number | null;
  },
) {
  if (!UUID_REGEX.test(id)) throw notFound('Education record not found');
  const existing = await prisma.candidateEducation.findFirst({ where: { id, userId } });
  if (!existing) throw notFound('Education record not found');
  return prisma.candidateEducation.update({
    where: { id: existing.id },
    data: {
      institution: input.institution,
      degree: input.degree,
      fieldOfStudy: input.fieldOfStudy?.trim() || null,
      startYear: input.startYear,
      endYear: input.endYear ?? null,
    },
  });
}

export async function deleteCandidateEducation(userId: string, id: string) {
  if (!UUID_REGEX.test(id)) throw notFound('Education record not found');
  const existing = await prisma.candidateEducation.findFirst({ where: { id, userId } });
  if (!existing) throw notFound('Education record not found');
  await prisma.candidateEducation.delete({ where: { id: existing.id } });
}

export async function createCandidateExperience(
  userId: string,
  input: {
    company: string;
    roleTitle: string;
    location?: string | null;
    startDate: string;
    endDate?: string | null;
    isCurrent: boolean;
    description?: string | null;
  },
) {
  return prisma.candidateExperience.create({
    data: {
      userId,
      company: input.company,
      roleTitle: input.roleTitle,
      location: input.location?.trim() || null,
      startDate: input.startDate,
      endDate: input.isCurrent ? null : input.endDate || null,
      isCurrent: input.isCurrent,
      description: input.description?.trim() || null,
    },
  });
}

export async function updateCandidateExperience(
  userId: string,
  id: string,
  input: {
    company: string;
    roleTitle: string;
    location?: string | null;
    startDate: string;
    endDate?: string | null;
    isCurrent: boolean;
    description?: string | null;
  },
) {
  if (!UUID_REGEX.test(id)) throw notFound('Experience record not found');
  const existing = await prisma.candidateExperience.findFirst({ where: { id, userId } });
  if (!existing) throw notFound('Experience record not found');
  return prisma.candidateExperience.update({
    where: { id: existing.id },
    data: {
      company: input.company,
      roleTitle: input.roleTitle,
      location: input.location?.trim() || null,
      startDate: input.startDate,
      endDate: input.isCurrent ? null : input.endDate || null,
      isCurrent: input.isCurrent,
      description: input.description?.trim() || null,
    },
  });
}

export async function deleteCandidateExperience(userId: string, id: string) {
  if (!UUID_REGEX.test(id)) throw notFound('Experience record not found');
  const existing = await prisma.candidateExperience.findFirst({ where: { id, userId } });
  if (!existing) throw notFound('Experience record not found');
  await prisma.candidateExperience.delete({ where: { id: existing.id } });
}

export async function createCandidateProject(
  userId: string,
  input: { title: string; url?: string | null; highlights: string; skills: string[] },
) {
  return prisma.candidateProject.create({
    data: {
      userId,
      title: input.title,
      url: input.url?.trim() || null,
      highlights: input.highlights,
      skills: input.skills,
    },
  });
}

export async function updateCandidateProject(
  userId: string,
  id: string,
  input: { title: string; url?: string | null; highlights: string; skills: string[] },
) {
  if (!UUID_REGEX.test(id)) throw notFound('Project record not found');
  const existing = await prisma.candidateProject.findFirst({ where: { id, userId } });
  if (!existing) throw notFound('Project record not found');
  return prisma.candidateProject.update({
    where: { id: existing.id },
    data: {
      title: input.title,
      url: input.url?.trim() || null,
      highlights: input.highlights,
      skills: input.skills,
    },
  });
}

export async function deleteCandidateProject(userId: string, id: string) {
  if (!UUID_REGEX.test(id)) throw notFound('Project record not found');
  const existing = await prisma.candidateProject.findFirst({ where: { id, userId } });
  if (!existing) throw notFound('Project record not found');
  await prisma.candidateProject.delete({ where: { id: existing.id } });
}

export async function createCandidateCertification(
  userId: string,
  input: { name: string; issuer: string; issuedYear: number; credentialId?: string | null },
) {
  return prisma.candidateCertification.create({
    data: {
      userId,
      name: input.name,
      issuer: input.issuer,
      issuedYear: input.issuedYear,
      credentialId: input.credentialId?.trim() || null,
    },
  });
}

export async function updateCandidateCertification(
  userId: string,
  id: string,
  input: { name: string; issuer: string; issuedYear: number; credentialId?: string | null },
) {
  if (!UUID_REGEX.test(id)) throw notFound('Certification record not found');
  const existing = await prisma.candidateCertification.findFirst({ where: { id, userId } });
  if (!existing) throw notFound('Certification record not found');
  return prisma.candidateCertification.update({
    where: { id: existing.id },
    data: {
      name: input.name,
      issuer: input.issuer,
      issuedYear: input.issuedYear,
      credentialId: input.credentialId?.trim() || null,
    },
  });
}

export async function deleteCandidateCertification(userId: string, id: string) {
  if (!UUID_REGEX.test(id)) throw notFound('Certification record not found');
  const existing = await prisma.candidateCertification.findFirst({ where: { id, userId } });
  if (!existing) throw notFound('Certification record not found');
  await prisma.candidateCertification.delete({ where: { id: existing.id } });
}
