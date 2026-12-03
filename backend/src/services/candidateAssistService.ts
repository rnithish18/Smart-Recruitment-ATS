import fs from 'node:fs';
import path from 'node:path';
import { analyzeResumeText, computeSmartMatch } from '@ats/shared';
import { prisma } from '../db/prisma.js';
import { notFound } from '../utils/errors.js';
import { extractResumeTextInMemory } from '../utils/resumeParser.js';
import { getUploadsRoot } from './candidateService.js';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getRecommendedJobs(candidateId: string, limit = 50) {
  const [profile, jobs, existingApps, savedJobs] = await Promise.all([
    prisma.candidateProfile.findUnique({ where: { userId: candidateId } }),
    prisma.job.findMany({
      where: { status: 'PUBLISHED' },
      include: { company: { select: { name: true } } },
      orderBy: { publishedAt: 'desc' },
    }),
    prisma.application.findMany({
      where: { candidateId },
      select: { jobId: true },
    }),
    prisma.savedJob.findMany({
      where: { candidateId },
      select: { jobId: true },
    }),
  ]);

  const appliedJobIds = new Set(existingApps.map((a) => a.jobId));
  const savedJobIds = new Set(savedJobs.map((s) => s.jobId));
  const candidateData = {
    skills: profile?.skills ?? [],
    yearsExperience: profile?.yearsExperience ?? null,
  };

  const ranked = jobs
    .map((j) => {
      const match = computeSmartMatch(
        { skills: j.skills, minExperienceYears: j.minExperienceYears },
        candidateData,
      );
      return {
        job: {
          id: j.id,
          slug: j.slug,
          title: j.title,
          department: j.department,
          location: j.location,
          workMode: j.workMode,
          employmentType: j.employmentType,
          skills: j.skills,
          minExperienceYears: j.minExperienceYears,
          salaryMin: j.salaryMin,
          salaryMax: j.salaryMax,
          salaryCurrency: j.salaryCurrency,
          openingsCount: j.openingsCount,
          publishedAt: j.publishedAt?.toISOString() ?? null,
          closingAt: j.closingAt?.toISOString() ?? null,
          companyName: j.company.name,
        },
        match,
        alreadyApplied: appliedJobIds.has(j.id),
        saved: savedJobIds.has(j.id),
      };
    })
    .sort((a, b) => {
      if (b.match.score !== a.match.score) {
        return b.match.score - a.match.score;
      }
      if (a.alreadyApplied !== b.alreadyApplied) {
        return a.alreadyApplied ? 1 : -1;
      }
      return (b.job.publishedAt ?? '').localeCompare(a.job.publishedAt ?? '');
    })
    .slice(0, Math.min(100, Math.max(1, limit)));

  return {
    candidateHasSkills: (profile?.skills?.length ?? 0) > 0,
    data: ranked,
  };
}

export async function getJobMatchForCandidate(candidateId: string, jobIdOrSlug: string) {
  const isUuid = UUID_REGEX.test(jobIdOrSlug);
  const job = await prisma.job.findFirst({
    where: isUuid ? { id: jobIdOrSlug } : { slug: jobIdOrSlug },
    select: {
      id: true,
      slug: true,
      title: true,
      department: true,
      skills: true,
      minExperienceYears: true,
      status: true,
      applications: {
        where: { candidateId },
        select: { id: true },
        take: 1,
      },
    },
  });

  if (!job || (job.status !== 'PUBLISHED' && job.applications.length === 0)) {
    throw notFound('Job not found');
  }

  const profile = await prisma.candidateProfile.findUnique({
    where: { userId: candidateId },
    select: { skills: true, yearsExperience: true },
  });

  const match = computeSmartMatch(
    { skills: job.skills, minExperienceYears: job.minExperienceYears },
    {
      skills: profile?.skills ?? [],
      yearsExperience: profile?.yearsExperience ?? null,
    },
  );

  return {
    jobId: job.id,
    slug: job.slug,
    title: job.title,
    candidateHasSkills: (profile?.skills?.length ?? 0) > 0,
    match,
  };
}

export async function analyzeCandidateResume(
  candidateId: string,
  resumeId: string,
  jobId?: string,
) {
  if (!UUID_REGEX.test(resumeId)) {
    throw notFound('Resume not found');
  }

  const resume = await prisma.resume.findFirst({
    where: { id: resumeId, candidateId, deletedAt: null },
  });
  if (!resume) {
    throw notFound('Resume not found');
  }

  const uploadsRoot = path.resolve(getUploadsRoot());
  const fullPath = path.resolve(uploadsRoot, resume.storageKey);
  if (!fullPath.startsWith(uploadsRoot + path.sep) || !fs.existsSync(fullPath)) {
    throw notFound('Resume file not found');
  }

  const [fileBuffer, profile, targetJob] = await Promise.all([
    fs.promises.readFile(fullPath),
    prisma.candidateProfile.findUnique({
      where: { userId: candidateId },
      select: { skills: true },
    }),
    jobId && UUID_REGEX.test(jobId)
      ? prisma.job.findFirst({
          where: { id: jobId, status: 'PUBLISHED' },
          select: { title: true, skills: true },
        })
      : Promise.resolve(null),
  ]);

  if (jobId && !targetJob) {
    throw notFound('Target job not found');
  }

  // Extract in memory only; never log or persist resume text.
  const extractedText = await extractResumeTextInMemory(fileBuffer, resume.mimeType);
  const analysis = analyzeResumeText(extractedText, {
    profileSkills: profile?.skills ?? [],
    ...(targetJob ? { jobTitle: targetJob.title, jobSkills: targetJob.skills } : {}),
  });

  return {
    resumeId: resume.id,
    originalName: resume.originalName,
    analysis,
  };
}
