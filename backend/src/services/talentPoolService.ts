import type { SaveTalentPoolEntryInput } from '@ats/shared';
import { prisma } from '../db/prisma.js';
import { conflict, forbidden, notFound } from '../utils/errors.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function updateCandidateTalentPoolOptIn(candidateId: string, optIn: boolean) {
  const now = optIn ? new Date() : null;
  const profile = await prisma.candidateProfile.upsert({
    where: { userId: candidateId },
    update: {
      talentPoolOptIn: optIn,
      talentPoolOptedInAt: now,
    },
    create: {
      userId: candidateId,
      talentPoolOptIn: optIn,
      talentPoolOptedInAt: now,
    },
  });

  return {
    talentPoolOptIn: profile.talentPoolOptIn,
    talentPoolOptedInAt: profile.talentPoolOptedInAt?.toISOString() ?? null,
  };
}

export async function listOptedInCandidatesForStaff(companyId: string | null, q?: string) {
  if (!companyId) throw forbidden();

  const search = q?.trim().toLowerCase() ?? '';
  const candidates = await prisma.user.findMany({
    where: {
      roleCode: 'CANDIDATE',
      isActive: true,
      candidateProfile: {
        is: { talentPoolOptIn: true },
      },
    },
    select: {
      id: true,
      fullName: true,
      email: true,
      candidateProfile: {
        select: {
          city: true,
          headline: true,
          yearsExperience: true,
          skills: true,
          photoKey: true,
          showPhotoToRecruiters: true,
          talentPoolOptedInAt: true,
        },
      },
      talentPoolSaves: {
        where: { companyId },
        select: { id: true, tags: true, notes: true },
      },
    },
    orderBy: { updatedAt: 'desc' },
    take: 50,
  });

  const filtered = search
    ? candidates.filter((c) => {
        const cp = c.candidateProfile;
        return (
          c.fullName.toLowerCase().includes(search) ||
          (cp?.city ?? '').toLowerCase().includes(search) ||
          (cp?.headline ?? '').toLowerCase().includes(search) ||
          (cp?.skills ?? []).some((s) => s.toLowerCase().includes(search))
        );
      })
    : candidates;

  // Never compute or include candidate rankings or scores
  return filtered.map((c) => {
    const cp = c.candidateProfile;
    const saved = c.talentPoolSaves[0] ?? null;
    const canShowPhoto = Boolean(cp?.photoKey && cp.showPhotoToRecruiters);
    return {
      candidateId: c.id,
      fullName: c.fullName,
      email: c.email,
      city: cp?.city ?? null,
      headline: cp?.headline ?? null,
      yearsExperience: cp?.yearsExperience ?? null,
      skills: cp?.skills ?? [],
      photoUrl: canShowPhoto ? `/api/candidates/${c.id}/photo` : null,
      optedInAt: cp?.talentPoolOptedInAt?.toISOString() ?? null,
      savedEntryId: saved?.id ?? null,
      savedTags: saved?.tags ?? [],
      savedNotes: saved?.notes ?? null,
    };
  });
}

export async function listCompanyTalentPoolEntries(companyId: string | null) {
  if (!companyId) throw forbidden();

  const entries = await prisma.talentPoolEntry.findMany({
    where: {
      companyId,
      candidate: {
        isActive: true,
        candidateProfile: { is: { talentPoolOptIn: true } },
      },
    },
    include: {
      candidate: {
        select: {
          id: true,
          fullName: true,
          email: true,
          candidateProfile: {
            select: {
              city: true,
              headline: true,
              yearsExperience: true,
              skills: true,
              photoKey: true,
              showPhotoToRecruiters: true,
              talentPoolOptedInAt: true,
            },
          },
        },
      },
      savedBy: { select: { fullName: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  return entries.map((e) => {
    const cp = e.candidate.candidateProfile;
    const canShowPhoto = Boolean(cp?.photoKey && cp.showPhotoToRecruiters);
    return {
      id: e.id,
      candidateId: e.candidateId,
      fullName: e.candidate.fullName,
      email: e.candidate.email,
      city: cp?.city ?? null,
      headline: cp?.headline ?? null,
      yearsExperience: cp?.yearsExperience ?? null,
      skills: cp?.skills ?? [],
      photoUrl: canShowPhoto ? `/api/candidates/${e.candidateId}/photo` : null,
      tags: e.tags,
      notes: e.notes,
      savedByName: e.savedBy.fullName,
      createdAt: e.createdAt.toISOString(),
      updatedAt: e.updatedAt.toISOString(),
    };
  });
}

export async function saveCandidateToTalentPool(
  companyId: string | null,
  actorId: string,
  input: SaveTalentPoolEntryInput,
) {
  if (!companyId) throw forbidden();
  if (!UUID_REGEX.test(input.candidateId)) throw notFound('Candidate not found');

  const candidate = await prisma.user.findFirst({
    where: { id: input.candidateId, roleCode: 'CANDIDATE', isActive: true },
    include: { candidateProfile: true },
  });
  if (!candidate) throw notFound('Candidate not found');

  if (!candidate.candidateProfile?.talentPoolOptIn) {
    throw conflict('Only candidates who opted in can be saved to the talent pool');
  }

  const normalizedTags = Array.from(new Set(input.tags.map((t) => t.trim()).filter(Boolean))).slice(
    0,
    10,
  );

  const entry = await prisma.$transaction(async (tx) => {
    const row = await tx.talentPoolEntry.upsert({
      where: {
        companyId_candidateId: {
          companyId,
          candidateId: candidate.id,
        },
      },
      update: {
        savedByUserId: actorId,
        tags: normalizedTags,
        notes: input.notes?.trim() || null,
      },
      create: {
        companyId,
        candidateId: candidate.id,
        savedByUserId: actorId,
        tags: normalizedTags,
        notes: input.notes?.trim() || null,
      },
    });

    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'TALENT_POOL_SAVED',
        entityType: 'talent_pool',
        entityId: row.id,
        details: { candidateId: candidate.id, tags: normalizedTags },
      },
    });

    return row;
  });

  return {
    id: entry.id,
    candidateId: entry.candidateId,
    tags: entry.tags,
    notes: entry.notes,
    createdAt: entry.createdAt.toISOString(),
    updatedAt: entry.updatedAt.toISOString(),
  };
}

export async function removeTalentPoolEntry(
  companyId: string | null,
  actorId: string,
  entryId: string,
) {
  if (!companyId) throw forbidden();
  if (!UUID_REGEX.test(entryId)) throw notFound('Talent pool entry not found');

  const existing = await prisma.talentPoolEntry.findFirst({
    where: { id: entryId, companyId },
  });
  if (!existing) throw notFound('Talent pool entry not found');

  await prisma.$transaction(async (tx) => {
    await tx.talentPoolEntry.delete({ where: { id: existing.id } });
    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'TALENT_POOL_REMOVED',
        entityType: 'talent_pool',
        entityId: existing.id,
        details: { candidateId: existing.candidateId },
      },
    });
  });

  return { removed: true, id: existing.id };
}
