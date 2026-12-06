import fs from 'node:fs';
import path from 'node:path';
import {
  analyzeResumeText,
  buildCareerDnaAnalysis,
  buildCareerPathRecommendation,
  buildCareerRoadmap,
  buildCoverLetterDraft,
  classifySkillToDimension,
  computeCandidateAchievements,
  computeProfileStrength,
  getSkillSearchPhrase,
  getSkillSuggestion,
  type CoverLetterInput,
  type ResumeBuilderInput,
} from '@ats/shared';
import { prisma } from '../db/prisma.js';
import { notFound } from '../utils/errors.js';
import { extractResumeTextInMemory } from '../utils/resumeParser.js';
import { getUploadsRoot, hasAnyProfileLink } from './candidateService.js';
import { generateResumeBuilderPdfBuffer } from './pdfService.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getCandidateCareerDna(userId: string) {
  const profile = await prisma.candidateProfile.findUnique({
    where: { userId },
    select: { skills: true, yearsExperience: true },
  });
  return buildCareerDnaAnalysis({
    skills: profile?.skills ?? [],
    yearsExperience: profile?.yearsExperience ?? 0,
  });
}

export async function getCandidateCareerPath(userId: string) {
  const profile = await prisma.candidateProfile.findUnique({
    where: { userId },
    select: { headline: true, skills: true, yearsExperience: true },
  });
  return buildCareerPathRecommendation({
    headline: profile?.headline ?? null,
    skills: profile?.skills ?? [],
    yearsExperience: profile?.yearsExperience ?? 0,
  });
}

export async function previewCoverLetterTemplate(userId: string, jobId?: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      fullName: true,
      candidateProfile: {
        select: { city: true, headline: true, yearsExperience: true, skills: true },
      },
    },
  });
  if (!user) throw notFound('Candidate not found');

  let jobContext: { title: string; companyName: string; department: string; skills: string[] } | null = null;
  if (jobId) {
    if (!UUID_REGEX.test(jobId)) throw notFound('Job not found');
    const job = await prisma.job.findFirst({
      where: { id: jobId, status: 'PUBLISHED' },
      select: {
        title: true,
        department: true,
        skills: true,
        company: { select: { name: true } },
      },
    });
    if (!job) throw notFound('Published job not found');
    jobContext = {
      title: job.title,
      companyName: job.company.name,
      department: job.department,
      skills: job.skills,
    };
  }

  return buildCoverLetterDraft({
    fullName: user.fullName,
    city: user.candidateProfile?.city,
    headline: user.candidateProfile?.headline,
    yearsExperience: user.candidateProfile?.yearsExperience,
    skills: user.candidateProfile?.skills ?? [],
    job: jobContext,
  });
}

export async function listCandidateCoverLetters(userId: string) {
  const rows = await prisma.coverLetter.findMany({
    where: { userId },
    include: {
      job: { select: { id: true, title: true, company: { select: { name: true } } } },
    },
    orderBy: { updatedAt: 'desc' },
  });
  return rows.map((c) => ({
    id: c.id,
    title: c.title,
    content: c.content,
    jobId: c.jobId,
    jobTitle: c.job?.title ?? null,
    companyName: c.job?.company.name ?? null,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  }));
}

export async function createCandidateCoverLetter(userId: string, input: CoverLetterInput) {
  if (input.jobId) {
    const job = await prisma.job.findFirst({
      where: { id: input.jobId, status: 'PUBLISHED' },
      select: { id: true },
    });
    if (!job) throw notFound('Published job not found');
  }
  const created = await prisma.coverLetter.create({
    data: {
      userId,
      jobId: input.jobId ?? null,
      title: input.title,
      content: input.content,
    },
    include: {
      job: { select: { id: true, title: true, company: { select: { name: true } } } },
    },
  });
  return {
    id: created.id,
    title: created.title,
    content: created.content,
    jobId: created.jobId,
    jobTitle: created.job?.title ?? null,
    companyName: created.job?.company.name ?? null,
    createdAt: created.createdAt.toISOString(),
    updatedAt: created.updatedAt.toISOString(),
  };
}

export async function updateCandidateCoverLetter(
  userId: string,
  coverLetterId: string,
  input: CoverLetterInput,
) {
  if (!UUID_REGEX.test(coverLetterId)) throw notFound('Cover letter not found');
  const existing = await prisma.coverLetter.findFirst({
    where: { id: coverLetterId, userId },
  });
  if (!existing) throw notFound('Cover letter not found');

  const updated = await prisma.coverLetter.update({
    where: { id: existing.id },
    data: {
      title: input.title,
      jobId: input.jobId !== undefined ? input.jobId : existing.jobId,
      content: input.content,
    },
    include: {
      job: { select: { id: true, title: true, company: { select: { name: true } } } },
    },
  });
  return {
    id: updated.id,
    title: updated.title,
    content: updated.content,
    jobId: updated.jobId,
    jobTitle: updated.job?.title ?? null,
    companyName: updated.job?.company.name ?? null,
    createdAt: updated.createdAt.toISOString(),
    updatedAt: updated.updatedAt.toISOString(),
  };
}

export async function deleteCandidateCoverLetter(userId: string, coverLetterId: string) {
  if (!UUID_REGEX.test(coverLetterId)) throw notFound('Cover letter not found');
  const existing = await prisma.coverLetter.findFirst({
    where: { id: coverLetterId, userId },
  });
  if (!existing) throw notFound('Cover letter not found');
  await prisma.coverLetter.delete({ where: { id: existing.id } });
}

export async function generateCandidateBuiltResumePdf(input: ResumeBuilderInput) {
  return generateResumeBuilderPdfBuffer(input);
}

export async function getCandidateJobMarketInsights() {
  const now = new Date();
  const openJobs = await prisma.job.findMany({
    where: {
      status: 'PUBLISHED',
      OR: [{ closingAt: null }, { closingAt: { gte: now } }],
    },
    select: {
      department: true,
      workMode: true,
      openingsCount: true,
      skills: true,
    },
  });

  const totalOpenJobs = openJobs.length;
  const workModeCounts = { REMOTE: 0, HYBRID: 0, ONSITE: 0 };
  const deptMap = new Map<string, { department: string; jobsCount: number; openingsCount: number }>();
  const skillMap = new Map<string, { skill: string; count: number }>();

  for (const job of openJobs) {
    if (job.workMode in workModeCounts) {
      workModeCounts[job.workMode] += 1;
    }

    const deptKey = job.department.trim().toLowerCase();
    const deptEntry = deptMap.get(deptKey);
    if (deptEntry) {
      deptEntry.jobsCount += 1;
      deptEntry.openingsCount += job.openingsCount;
    } else {
      deptMap.set(deptKey, {
        department: job.department.trim(),
        jobsCount: 1,
        openingsCount: job.openingsCount,
      });
    }

    const seenInJob = new Set<string>();
    for (const rawSkill of job.skills) {
      const clean = rawSkill.trim();
      const key = clean.toLowerCase();
      if (!key || seenInJob.has(key)) continue;
      seenInJob.add(key);
      const existing = skillMap.get(key);
      if (existing) existing.count += 1;
      else skillMap.set(key, { skill: clean, count: 1 });
    }
  }

  return {
    totalOpenJobs,
    remoteSharePercent:
      totalOpenJobs > 0 ? Math.round((workModeCounts.REMOTE / totalOpenJobs) * 100) : null,
    workModes: workModeCounts,
    departments: Array.from(deptMap.values()).sort(
      (a, b) => b.jobsCount - a.jobsCount || a.department.localeCompare(b.department),
    ),
    topSkills: Array.from(skillMap.values())
      .sort((a, b) => b.count - a.count || a.skill.localeCompare(b.skill))
      .slice(0, 12)
      .map((s) => ({
        skill: s.skill,
        jobsCount: s.count,
        sharePercent: totalOpenJobs > 0 ? Math.round((s.count / totalOpenJobs) * 100) : 0,
        searchPhrase: getSkillSearchPhrase(s.skill),
      })),
  };
}

export async function getCandidateSkillGapOverview(userId: string) {
  const now = new Date();
  const [profile, openJobs] = await Promise.all([
    prisma.candidateProfile.findUnique({
      where: { userId },
      select: { skills: true },
    }),
    prisma.job.findMany({
      where: {
        status: 'PUBLISHED',
        OR: [{ closingAt: null }, { closingAt: { gte: now } }],
      },
      select: { title: true, skills: true },
    }),
  ]);

  const userSkills = new Set((profile?.skills ?? []).map((s) => s.trim().toLowerCase()).filter(Boolean));
  const missingMap = new Map<string, { skill: string; count: number; sampleRoles: string[] }>();

  for (const job of openJobs) {
    const seen = new Set<string>();
    for (const raw of job.skills) {
      const clean = raw.trim();
      const key = clean.toLowerCase();
      if (!key || userSkills.has(key) || seen.has(key)) continue;
      seen.add(key);
      const existing = missingMap.get(key);
      if (existing) {
        existing.count += 1;
        if (existing.sampleRoles.length < 3) existing.sampleRoles.push(job.title);
      } else {
        missingMap.set(key, { skill: clean, count: 1, sampleRoles: [job.title] });
      }
    }
  }

  return {
    hasSkills: userSkills.size > 0,
    evaluatedOpenJobs: openJobs.length,
    gaps: Array.from(missingMap.values())
      .sort((a, b) => b.count - a.count || a.skill.localeCompare(b.skill))
      .slice(0, 10)
      .map((g) => ({
        skill: g.skill,
        openJobsCount: g.count,
        sampleRoles: g.sampleRoles,
        suggestion: getSkillSuggestion(g.skill),
        searchPhrase: getSkillSearchPhrase(g.skill),
      })),
  };
}

export async function getCandidatePracticeContext(userId: string) {
  const [profile, primaryResume] = await Promise.all([
    prisma.candidateProfile.findUnique({
      where: { userId },
      select: { headline: true, skills: true },
    }),
    prisma.resume.findFirst({
      where: { candidateId: userId, deletedAt: null },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    }),
  ]);

  let resumeGaps: string[] = [];
  if (primaryResume) {
    const uploadsRoot = path.resolve(getUploadsRoot());
    const fullPath = path.resolve(uploadsRoot, primaryResume.storageKey);
    if (fullPath.startsWith(uploadsRoot + path.sep) && fs.existsSync(fullPath)) {
      try {
        const buf = await fs.promises.readFile(fullPath);
        const text = await extractResumeTextInMemory(buf, primaryResume.mimeType);
        const analysis = analyzeResumeText(text, { profileSkills: profile?.skills ?? [] });
        resumeGaps = analysis.checks.filter((c) => !c.passed).map((c) => c.label);
      } catch {
        resumeGaps = [];
      }
    }
  }

  return {
    headline: profile?.headline ?? null,
    skills: profile?.skills ?? [],
    resumeGaps,
  };
}

export async function getCandidateCareerRoadmap(userId: string, requestedRoleKey?: string) {
  const now = new Date();
  const [profile, openJobs] = await Promise.all([
    prisma.candidateProfile.findUnique({
      where: { userId },
      select: { headline: true, skills: true, yearsExperience: true },
    }),
    prisma.job.findMany({
      where: {
        status: 'PUBLISHED',
        OR: [{ closingAt: null }, { closingAt: { gte: now } }],
      },
      select: { skills: true },
    }),
  ]);

  const demand: Record<string, number> = {};
  for (const job of openJobs) {
    const seen = new Set<string>();
    for (const sk of job.skills) {
      const key = sk.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      demand[key] = (demand[key] ?? 0) + 1;
    }
  }

  let effectiveRoleKey = requestedRoleKey;
  if (!effectiveRoleKey) {
    const careerPath = buildCareerPathRecommendation({
      headline: profile?.headline ?? null,
      skills: profile?.skills ?? [],
      yearsExperience: profile?.yearsExperience ?? 0,
    });
    const recTrack = careerPath.tracks.find((t) => t.id === careerPath.recommendedTrackId) ?? careerPath.tracks[0];
    const targetStep =
      recTrack?.steps.find((s) => s.isNext) ??
      recTrack?.steps[Math.min((recTrack?.currentStepIndex ?? 0) + 1, (recTrack?.steps.length ?? 1) - 1)];
    if (recTrack && targetStep) {
      effectiveRoleKey = `${recTrack.id}:${targetStep.level}`;
    }
  }

  const roadmap = buildCareerRoadmap({
    roleKey: effectiveRoleKey,
    candidateSkills: profile?.skills ?? [],
    jobSkillDemand: demand,
  });

  const missingConstellationNodes = roadmap.steps
    .filter((s) => !s.owned)
    .map((s) => ({
      skill: s.skill,
      dimension: classifySkillToDimension(s.skill),
      searchPhrase: s.searchPhrase,
    }));

  return {
    ...roadmap,
    missingConstellationNodes,
  };
}

export async function getCandidateAchievements(userId: string) {
  const [user, profile, resumeCount, applicationsCount, interviewsCount, acceptedOffersCount, onboardingTasks] =
    await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { fullName: true, practiceSessionsCount: true },
      }),
      prisma.candidateProfile.findUnique({ where: { userId } }),
      prisma.resume.count({ where: { candidateId: userId, deletedAt: null } }),
      prisma.application.count({ where: { candidateId: userId } }),
      prisma.interview.count({
        where: { application: { candidateId: userId }, status: { in: ['SCHEDULED', 'COMPLETED'] } },
      }),
      prisma.offer.count({
        where: { application: { candidateId: userId }, status: 'ACCEPTED' },
      }),
      prisma.onboardingTask.findMany({
        where: { application: { candidateId: userId }, ownerType: 'CANDIDATE' },
        select: { status: true },
      }),
    ]);

  const hasPhoto = Boolean(profile?.photoKey);
  const linksCount = [
    profile?.linkedinUrl,
    profile?.githubUrl,
    profile?.leetcodeUrl,
    profile?.hackerrankUrl,
    profile?.kaggleUrl,
    profile?.portfolioUrl,
    profile?.otherLinkUrl,
  ].filter(Boolean).length;

  const strength = computeProfileStrength({
    fullName: user?.fullName,
    city: profile?.city,
    headline: profile?.headline,
    yearsExperience: profile?.yearsExperience,
    skills: profile?.skills,
    resumeCount,
    hasPhoto,
    hasAnyLink: hasAnyProfileLink(profile),
  });

  const onboardingTotalTasks = onboardingTasks.length;
  const onboardingCompletedTasks = onboardingTasks.filter((t) => t.status === 'DONE').length;

  return computeCandidateAchievements({
    profileCompletedCount: strength.completedCount,
    profileTotalCount: strength.totalCount,
    resumeCount,
    hasPhoto,
    linksCount,
    skillsCount: profile?.skills?.length ?? 0,
    applicationsCount,
    interviewsCount,
    acceptedOffersCount,
    onboardingCompletedTasks,
    onboardingTotalTasks,
    practiceSessionsCount: user?.practiceSessionsCount ?? 0,
  });
}

export async function recordCandidatePracticeSession(userId: string) {
  const updated = await prisma.user.update({
    where: { id: userId },
    data: { practiceSessionsCount: { increment: 1 } },
    select: { practiceSessionsCount: true },
  });
  return { practiceSessionsCount: updated.practiceSessionsCount };
}
