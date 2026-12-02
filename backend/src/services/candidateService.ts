import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { CandidateProfileInput, SubmitApplicationInput } from '@ats/shared';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { badRequest, conflict, notFound } from '../utils/errors.js';
import { validateResumeBuffer } from '../utils/fileCheck.js';

export function getUploadsRoot(): string {
  const root = path.resolve(process.cwd(), env.UPLOAD_DIR);
  fs.mkdirSync(path.join(root, 'resumes'), { recursive: true });
  return root;
}

export async function getCandidateProfile(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { candidateProfile: true },
  });
  if (!user) throw notFound('Profile not found');

  return {
    fullName: user.fullName,
    email: user.email,
    phone: user.candidateProfile?.phone ?? '',
    city: user.candidateProfile?.city ?? '',
    headline: user.candidateProfile?.headline ?? '',
    yearsExperience: user.candidateProfile?.yearsExperience ?? 0,
    skills: user.candidateProfile?.skills ?? [],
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
      },
      create: {
        userId,
        phone: input.phone ?? null,
        city: input.city,
        headline: input.headline,
        yearsExperience: input.yearsExperience,
        skills: input.skills,
      },
    });
  });

  return getCandidateProfile(userId);
}

export async function listCandidateResumes(candidateId: string) {
  const resumes = await prisma.resume.findMany({
    where: { candidateId, deletedAt: null },
    include: { _count: { select: { applications: true } } },
    orderBy: { createdAt: 'desc' },
  });

  return resumes.map((r) => ({
    id: r.id,
    originalName: r.originalName,
    mimeType: r.mimeType,
    sizeBytes: r.sizeBytes,
    createdAt: r.createdAt.toISOString(),
    inUse: r._count.applications > 0,
  }));
}

export async function saveCandidateResume(
  candidateId: string,
  file: { originalname: string; mimetype: string; buffer: Buffer },
) {
  const maxBytes = env.MAX_UPLOAD_MB * 1024 * 1024;
  const check = validateResumeBuffer(file.originalname, file.mimetype, file.buffer, maxBytes);
  if (!check.ok || !check.extension) {
    throw badRequest(check.reason ?? 'Invalid resume file');
  }

  const root = getUploadsRoot();
  const storageKey = `resumes/${crypto.randomUUID()}${check.extension}`;
  const fullPath = path.join(root, storageKey);
  fs.writeFileSync(fullPath, file.buffer);

  const sha256 = crypto.createHash('sha256').update(file.buffer).digest('hex');

  const created = await prisma.resume.create({
    data: {
      candidateId,
      storageKey,
      originalName: path.basename(file.originalname).slice(0, 200),
      mimeType: file.mimetype,
      sizeBytes: file.buffer.length,
      sha256,
    },
  });

  return {
    id: created.id,
    originalName: created.originalName,
    mimeType: created.mimeType,
    sizeBytes: created.sizeBytes,
    createdAt: created.createdAt.toISOString(),
    inUse: false,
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

  const fullPath = path.join(getUploadsRoot(), resume.storageKey);
  if (fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
  }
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
          company: { select: { name: true } },
        },
      },
    },
    orderBy: { submittedAt: 'desc' },
  });

  return rows.map((a) => ({
    id: a.id,
    jobId: a.jobId,
    jobSlug: a.job.slug,
    jobTitle: a.job.title,
    location: a.job.location,
    companyName: a.job.company.name,
    status: a.status,
    version: a.version,
    submittedAt: a.submittedAt.toISOString(),
    statusChangedAt: a.statusChangedAt.toISOString(),
  }));
}

export async function getCandidateApplicationDetail(candidateId: string, applicationId: string) {
  const app = await prisma.application.findFirst({
    where: { id: applicationId, candidateId },
    include: {
      job: {
        select: {
          id: true,
          slug: true,
          title: true,
          location: true,
          department: true,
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
