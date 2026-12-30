import crypto from 'node:crypto';
import type { Prisma } from '@prisma/client';
import {
  computeSmartMatch,
  type CreateJobInput,
  type EmploymentType,
  type JobStatus,
  type UpdateJobInput,
  type WorkMode,
} from '@ats/shared';
import { prisma } from '../db/prisma.js';
import { deliverInAppNotifications } from './inAppNotificationService.js';
import { conflict, forbidden, notFound } from '../utils/errors.js';

function makeSlug(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base || 'job'}-${suffix}`;
}

export type PublicJobSort = 'newest' | 'closingSoon' | 'bestMatch';

export async function listPublicJobs(query: {
  q?: string;
  department?: string;
  location?: string;
  workMode?: WorkMode;
  employmentType?: EmploymentType;
  salaryMin?: number;
  salaryMax?: number;
  expMin?: number;
  expMax?: number;
  sort?: PublicJobSort;
  candidateId?: string;
  page?: number;
  pageSize?: number;
}) {
  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20));
  const andFilters: Prisma.JobWhereInput[] = [];

  if (query.salaryMin !== undefined && Number.isFinite(query.salaryMin)) {
    andFilters.push({
      OR: [
        { salaryMax: { gte: query.salaryMin } },
        { AND: [{ salaryMax: null }, { salaryMin: { gte: query.salaryMin } }] },
      ],
    });
  }
  if (query.salaryMax !== undefined && Number.isFinite(query.salaryMax)) {
    andFilters.push({
      OR: [
        { salaryMin: { lte: query.salaryMax } },
        { AND: [{ salaryMin: null }, { salaryMax: { lte: query.salaryMax } }] },
      ],
    });
  }
  if (query.expMax !== undefined && Number.isFinite(query.expMax)) {
    andFilters.push({
      OR: [{ minExperienceYears: null }, { minExperienceYears: { lte: query.expMax } }],
    });
  }
  if (query.expMin !== undefined && Number.isFinite(query.expMin)) {
    andFilters.push({
      minExperienceYears: { gte: query.expMin },
    });
  }

  const where: Prisma.JobWhereInput = {
    status: 'PUBLISHED',
    ...(query.department
      ? { department: { equals: query.department.trim(), mode: 'insensitive' } }
      : {}),
    ...(query.workMode ? { workMode: query.workMode } : {}),
    ...(query.employmentType ? { employmentType: query.employmentType } : {}),
    ...(query.location
      ? { location: { contains: query.location.trim(), mode: 'insensitive' } }
      : {}),
    ...(query.q
      ? {
          OR: [
            { title: { contains: query.q.trim(), mode: 'insensitive' } },
            { department: { contains: query.q.trim(), mode: 'insensitive' } },
            { location: { contains: query.q.trim(), mode: 'insensitive' } },
            { company: { name: { contains: query.q.trim(), mode: 'insensitive' } } },
          ],
        }
      : {}),
    ...(andFilters.length > 0 ? { AND: andFilters } : {}),
  };

  const sortMode = query.sort ?? 'newest';

  const mapRow = (j: {
    id: string;
    slug: string;
    title: string;
    department: string;
    location: string;
    workMode: WorkMode;
    employmentType: EmploymentType;
    skills: string[];
    minExperienceYears: number | null;
    salaryMin: number | null;
    salaryMax: number | null;
    salaryCurrency: string | null;
    openingsCount: number;
    publishedAt: Date | null;
    closingAt: Date | null;
    company: { name: string };
  }) => ({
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
  });

  if (sortMode === 'bestMatch' && query.candidateId) {
    const [allRows, profile, deptRows] = await Promise.all([
      prisma.job.findMany({
        where,
        include: { company: { select: { name: true, slug: true } } },
        orderBy: { publishedAt: 'desc' },
      }),
      prisma.candidateProfile.findUnique({
        where: { userId: query.candidateId },
        select: { skills: true, yearsExperience: true },
      }),
      prisma.job.findMany({
        where: { status: 'PUBLISHED' },
        distinct: ['department'],
        select: { department: true },
        orderBy: { department: 'asc' },
      }),
    ]);

    const candData = {
      skills: profile?.skills ?? [],
      yearsExperience: profile?.yearsExperience ?? null,
    };

    const scored = allRows
      .map((j) => ({
        row: j,
        score: computeSmartMatch(
          { skills: j.skills, minExperienceYears: j.minExperienceYears },
          candData,
        ).score,
      }))
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return (b.row.publishedAt?.getTime() ?? 0) - (a.row.publishedAt?.getTime() ?? 0);
      });

    const total = scored.length;
    const paged = scored.slice((page - 1) * pageSize, page * pageSize).map((x) => mapRow(x.row));

    return {
      data: paged,
      departments: deptRows.map((d) => d.department),
      page,
      pageSize,
      total,
    };
  }

  const orderBy: Prisma.JobOrderByWithRelationInput[] =
    sortMode === 'closingSoon'
      ? [{ closingAt: { sort: 'asc', nulls: 'last' } }, { publishedAt: 'desc' }]
      : [{ publishedAt: 'desc' }];

  const [total, rows, deptRows] = await Promise.all([
    prisma.job.count({ where }),
    prisma.job.findMany({
      where,
      include: { company: { select: { name: true, slug: true } } },
      orderBy,
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.job.findMany({
      where: { status: 'PUBLISHED' },
      distinct: ['department'],
      select: { department: true },
      orderBy: { department: 'asc' },
    }),
  ]);

  return {
    data: rows.map(mapRow),
    departments: deptRows.map((d) => d.department),
    page,
    pageSize,
    total,
  };
}

function computeSkillOverlapRatio(skillsA: string[], skillsB: string[]): number {
  const setA = new Set(skillsA.map((s) => s.trim().toLowerCase()).filter(Boolean));
  const setB = new Set(skillsB.map((s) => s.trim().toLowerCase()).filter(Boolean));
  if (setA.size === 0 || setB.size === 0) return 0;
  let shared = 0;
  for (const s of setA) {
    if (setB.has(s)) shared += 1;
  }
  return shared / Math.max(setA.size, setB.size);
}

export async function getPublicJobBySlug(slug: string) {
  const job = await prisma.job.findFirst({
    where: { slug, status: 'PUBLISHED' },
    include: { company: { select: { name: true, slug: true, timeZone: true } } },
  });
  if (!job) throw notFound('Job not found');

  const candidateOthers = await prisma.job.findMany({
    where: {
      status: 'PUBLISHED',
      id: { not: job.id },
      OR: [{ closingAt: null }, { closingAt: { gte: new Date() } }],
    },
    include: { company: { select: { name: true } } },
    orderBy: { publishedAt: 'desc' },
    take: 40,
  });

  const similarJobs = candidateOthers
    .map((other) => {
      const sameDept = other.department.trim().toLowerCase() === job.department.trim().toLowerCase();
      const overlapRatio = computeSkillOverlapRatio(job.skills, other.skills);
      return { other, sameDept, overlapRatio };
    })
    .filter((entry) => entry.sameDept || entry.overlapRatio >= 0.4)
    .sort((a, b) => {
      if (a.overlapRatio !== b.overlapRatio) return b.overlapRatio - a.overlapRatio;
      if (a.sameDept !== b.sameDept) return a.sameDept ? -1 : 1;
      return (b.other.publishedAt?.getTime() ?? 0) - (a.other.publishedAt?.getTime() ?? 0);
    })
    .slice(0, 4)
    .map(({ other, sameDept, overlapRatio }) => ({
      id: other.id,
      slug: other.slug,
      title: other.title,
      department: other.department,
      location: other.location,
      workMode: other.workMode,
      employmentType: other.employmentType,
      salaryMin: other.salaryMin,
      salaryMax: other.salaryMax,
      salaryCurrency: other.salaryCurrency,
      closingAt: other.closingAt?.toISOString() ?? null,
      companyName: other.company.name,
      similarityReason:
        overlapRatio >= 0.4
          ? `${Math.round(overlapRatio * 100)}% skills overlap`
          : `Same department (${other.department})`,
      sameDepartment: sameDept,
    }));

  return {
    id: job.id,
    slug: job.slug,
    title: job.title,
    department: job.department,
    location: job.location,
    workMode: job.workMode,
    employmentType: job.employmentType,
    description: job.description,
    requirements: job.requirements,
    skills: job.skills,
    minExperienceYears: job.minExperienceYears,
    salaryMin: job.salaryMin,
    salaryMax: job.salaryMax,
    salaryCurrency: job.salaryCurrency,
    openingsCount: job.openingsCount,
    publishedAt: job.publishedAt?.toISOString() ?? null,
    closingAt: job.closingAt?.toISOString() ?? null,
    companyName: job.company.name,
    similarJobs,
  };
}

export async function listStaffJobs(
  companyId: string | null,
  query: {
    q?: string;
    status?: JobStatus;
    includeArchived?: boolean;
    page?: number;
    pageSize?: number;
  },
) {
  if (!companyId) throw forbidden();
  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20));

  const where: Prisma.JobWhereInput = {
    companyId,
    ...(query.status
      ? { status: query.status }
      : query.includeArchived
        ? {}
        : { status: { not: 'ARCHIVED' } }),
    ...(query.q
      ? {
          OR: [
            { title: { contains: query.q.trim(), mode: 'insensitive' } },
            { department: { contains: query.q.trim(), mode: 'insensitive' } },
            { location: { contains: query.q.trim(), mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const [total, rows] = await Promise.all([
    prisma.job.count({ where }),
    prisma.job.findMany({
      where,
      include: { _count: { select: { applications: true } } },
      orderBy: { updatedAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return {
    data: rows.map((j) => ({
      id: j.id,
      slug: j.slug,
      title: j.title,
      department: j.department,
      location: j.location,
      workMode: j.workMode,
      employmentType: j.employmentType,
      skills: j.skills,
      minExperienceYears: j.minExperienceYears,
      openingsCount: j.openingsCount,
      status: j.status,
      approvalStatus: j.approvalStatus,
      approvalNote: j.approvalNote,
      approvedAt: j.approvedAt?.toISOString() ?? null,
      applicationsCount: j._count.applications,
      publishedAt: j.publishedAt?.toISOString() ?? null,
      closingAt: j.closingAt?.toISOString() ?? null,
      updatedAt: j.updatedAt.toISOString(),
    })),
    page,
    pageSize,
    total,
  };
}

export async function getStaffJobById(companyId: string | null, jobId: string) {
  if (!companyId) throw forbidden();
  const job = await prisma.job.findFirst({
    where: { id: jobId, companyId },
    include: {
      company: { select: { name: true, verificationStatus: true, verificationNote: true } },
      _count: { select: { applications: true } },
    },
  });
  if (!job) throw notFound('Job not found');
  return job;
}

export async function submitJobForApproval(
  companyId: string | null,
  actorId: string,
  jobId: string,
) {
  if (!companyId) throw forbidden();
  const existing = await prisma.job.findFirst({ where: { id: jobId, companyId } });
  if (!existing) throw notFound('Job not found');

  return prisma.$transaction(async (tx) => {
    const updated = await tx.job.update({
      where: { id: existing.id },
      data: {
        approvalStatus: 'PENDING_REVIEW',
        approvalNote: null,
      },
    });
    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'JOB_APPROVAL_REQUESTED',
        entityType: 'job',
        entityId: updated.id,
        details: { title: updated.title },
      },
    });
    return updated;
  });
}

export async function createStaffJob(
  companyId: string | null,
  actorId: string,
  input: CreateJobInput,
) {
  if (!companyId) throw forbidden();
  const company = await prisma.company.findUnique({ where: { id: companyId } });
  if (!company) throw forbidden();

  const job = await prisma.$transaction(async (tx) => {
    const created = await tx.job.create({
      data: {
        companyId,
        createdBy: actorId,
        slug: makeSlug(input.title),
        title: input.title,
        department: input.department,
        location: input.location,
        workMode: input.workMode,
        employmentType: input.employmentType,
        description: input.description,
        requirements: input.requirements,
        skills: input.skills ?? [],
        minExperienceYears: input.minExperienceYears ?? null,
        salaryMin: input.salaryMin ?? null,
        salaryMax: input.salaryMax ?? null,
        salaryCurrency: input.salaryCurrency ?? company.currency,
        openingsCount: input.openingsCount,
        closingAt: input.closingAt ? new Date(input.closingAt) : null,
        status: 'DRAFT',
      },
    });

    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'JOB_CREATED',
        entityType: 'job',
        entityId: created.id,
        details: { title: created.title },
      },
    });

    return created;
  });

  return job;
}

export async function updateStaffJob(
  companyId: string | null,
  actorId: string,
  jobId: string,
  input: UpdateJobInput,
) {
  if (!companyId) throw forbidden();
  const existing = await prisma.job.findFirst({ where: { id: jobId, companyId } });
  if (!existing) throw notFound('Job not found');

  if (existing.status === 'CLOSED' || existing.status === 'ARCHIVED') {
    throw conflict('Closed and archived jobs cannot be edited');
  }

  const nextMin = input.salaryMin !== undefined ? input.salaryMin : existing.salaryMin;
  const nextMax = input.salaryMax !== undefined ? input.salaryMax : existing.salaryMax;
  if (nextMin != null && nextMax != null && nextMax < nextMin) {
    throw conflict('Maximum salary must be greater than or equal to minimum salary');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.job.update({
      where: { id: existing.id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.department !== undefined ? { department: input.department } : {}),
        ...(input.location !== undefined ? { location: input.location } : {}),
        ...(input.workMode !== undefined ? { workMode: input.workMode } : {}),
        ...(input.employmentType !== undefined ? { employmentType: input.employmentType } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.requirements !== undefined ? { requirements: input.requirements } : {}),
        ...(input.skills !== undefined ? { skills: input.skills } : {}),
        ...(input.minExperienceYears !== undefined
          ? { minExperienceYears: input.minExperienceYears }
          : {}),
        ...(input.salaryMin !== undefined ? { salaryMin: input.salaryMin } : {}),
        ...(input.salaryMax !== undefined ? { salaryMax: input.salaryMax } : {}),
        ...(input.salaryCurrency !== undefined ? { salaryCurrency: input.salaryCurrency } : {}),
        ...(input.openingsCount !== undefined ? { openingsCount: input.openingsCount } : {}),
        ...(input.closingAt !== undefined
          ? { closingAt: input.closingAt ? new Date(input.closingAt) : null }
          : {}),
      },
    });

    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'JOB_UPDATED',
        entityType: 'job',
        entityId: updated.id,
        details: { title: updated.title },
      },
    });

    return updated;
  });
}

function jobMatchesAlert(
  job: {
    title: string;
    description: string;
    department: string;
    location: string;
    workMode: string;
    employmentType: string;
    skills: string[];
    company?: { name: string } | null;
  },
  alert: {
    q: string | null;
    department: string | null;
    location: string | null;
    workMode: string | null;
    employmentType: string | null;
    skills: string[];
  },
): boolean {
  if (alert.department && job.department.toLowerCase() !== alert.department.toLowerCase()) {
    return false;
  }
  if (alert.workMode && job.workMode !== alert.workMode) {
    return false;
  }
  if (alert.employmentType && job.employmentType !== alert.employmentType) {
    return false;
  }
  if (alert.location && !job.location.toLowerCase().includes(alert.location.toLowerCase())) {
    return false;
  }
  if (alert.q) {
    const qLower = alert.q.toLowerCase();
    const haystack = `${job.title} ${job.department} ${job.location} ${job.description} ${job.company?.name ?? ''} ${job.skills.join(' ')}`.toLowerCase();
    if (!haystack.includes(qLower)) return false;
  }
  if (alert.skills.length > 0) {
    const jobSkills = new Set(job.skills.map((s) => s.toLowerCase()));
    const hasOverlap = alert.skills.some((s) => jobSkills.has(s.toLowerCase()));
    if (!hasOverlap) return false;
  }
  return true;
}

export async function publishStaffJob(companyId: string | null, actorId: string, jobId: string) {
  if (!companyId) throw forbidden();
  const existing = await prisma.job.findFirst({
    where: { id: jobId, companyId },
    include: { company: { select: { verificationStatus: true } } },
  });
  if (!existing) throw notFound('Job not found');

  if (existing.status !== 'DRAFT') {
    throw conflict(`Cannot publish a job in ${existing.status} status`);
  }
  if (existing.company.verificationStatus !== 'VERIFIED') {
    throw conflict('Company verification must be Verified before publishing jobs');
  }
  if (existing.approvalStatus !== 'APPROVED') {
    throw conflict('Admin approval is required before publishing this job');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.job.update({
      where: { id: existing.id },
      data: { status: 'PUBLISHED', publishedAt: new Date() },
      include: { company: { select: { name: true } } },
    });

    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'JOB_PUBLISHED',
        entityType: 'job',
        entityId: updated.id,
        details: { title: updated.title },
      },
    });

    const activeAlerts = await tx.jobAlert.findMany({
      where: { isActive: true, user: { isActive: true, roleCode: 'CANDIDATE' } },
      select: {
        userId: true,
        label: true,
        q: true,
        department: true,
        location: true,
        workMode: true,
        employmentType: true,
        skills: true,
      },
    });

    const notifiedUsers = new Set<string>();
    const alertNotifications: Array<{
      userId: string;
      kind: 'JOB_ALERT';
      title: string;
      detail: string;
      href: string;
    }> = [];

    for (const alert of activeAlerts) {
      if (notifiedUsers.has(alert.userId)) continue;
      if (jobMatchesAlert(updated, alert)) {
        notifiedUsers.add(alert.userId);
        alertNotifications.push({
          userId: alert.userId,
          kind: 'JOB_ALERT',
          title: `New role matching "${alert.label}": ${updated.title}`,
          detail: `${updated.company.name} · ${updated.location} · ${updated.workMode}`,
          href: `/jobs/${updated.slug}`,
        });
      }
    }

    if (alertNotifications.length > 0) {
      await deliverInAppNotifications(tx, 'ALERTS', alertNotifications);
    }

    return updated;
  });
}

export async function closeStaffJob(companyId: string | null, actorId: string, jobId: string) {
  if (!companyId) throw forbidden();
  const existing = await prisma.job.findFirst({ where: { id: jobId, companyId } });
  if (!existing) throw notFound('Job not found');

  if (existing.status !== 'PUBLISHED') {
    throw conflict(`Cannot close a job in ${existing.status} status`);
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.job.update({
      where: { id: existing.id },
      data: { status: 'CLOSED', closedAt: new Date() },
    });

    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'JOB_CLOSED',
        entityType: 'job',
        entityId: updated.id,
        details: { title: updated.title },
      },
    });
    return updated;
  });
}

export async function archiveStaffJob(companyId: string | null, actorId: string, jobId: string) {
  if (!companyId) throw forbidden();
  const existing = await prisma.job.findFirst({ where: { id: jobId, companyId } });
  if (!existing) throw notFound('Job not found');

  if (existing.status !== 'DRAFT' && existing.status !== 'CLOSED') {
    throw conflict(`Cannot archive a job in ${existing.status} status; close it first`);
  }

  const activeAppsCount = await prisma.application.count({
    where: {
      jobId: existing.id,
      status: { in: ['APPLIED', 'SCREENING', 'INTERVIEW', 'SELECTED', 'OFFERED'] },
    },
  });

  if (activeAppsCount > 0) {
    throw conflict(
      `Cannot archive job while ${activeAppsCount} active application(s) remain in the pipeline`,
    );
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.job.update({
      where: { id: existing.id },
      data: { status: 'ARCHIVED', archivedAt: new Date() },
    });

    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'JOB_ARCHIVED',
        entityType: 'job',
        entityId: updated.id,
        details: { title: updated.title },
      },
    });
    return updated;
  });
}
