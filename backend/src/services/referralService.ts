import type { CreateReferralInput } from '@ats/shared';
import { prisma } from '../db/prisma.js';
import { deliverInAppNotification } from './inAppNotificationService.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/errors.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function listCandidateReferrals(candidateId: string) {
  const rows = await prisma.candidateReferral.findMany({
    where: { referrerUserId: candidateId },
    include: {
      job: {
        select: {
          id: true,
          slug: true,
          title: true,
          department: true,
          location: true,
          company: { select: { name: true } },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  return rows.map((r) => ({
    id: r.id,
    jobId: r.jobId,
    jobSlug: r.job.slug,
    jobTitle: r.job.title,
    companyName: r.job.company.name,
    referredName: r.referredName,
    referredEmail: r.referredEmail,
    relationship: r.relationship,
    note: r.note,
    consentConfirmed: r.consentConfirmed,
    consentConfirmedAt: r.consentConfirmedAt.toISOString(),
    status: r.status,
    linkedApplicationId: r.linkedApplicationId,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function createCandidateReferral(candidateId: string, input: CreateReferralInput) {
  const referrer = await prisma.user.findUnique({
    where: { id: candidateId },
    select: { id: true, email: true, fullName: true },
  });
  if (!referrer) throw forbidden();

  const normalizedEmail = input.referredEmail.trim().toLowerCase();
  if (normalizedEmail === referrer.email.toLowerCase()) {
    throw badRequest('You cannot refer yourself', {
      referredEmail: 'Enter another person’s email address',
    });
  }

  const job = await prisma.job.findFirst({
    where: { id: input.jobId, status: 'PUBLISHED' },
    include: { company: { select: { name: true } } },
  });
  if (!job) {
    throw notFound('Open published job not found');
  }
  if (job.closingAt && job.closingAt.getTime() < Date.now()) {
    throw conflict('This role is no longer open for referrals');
  }

  const existingDuplicate = await prisma.candidateReferral.findUnique({
    where: {
      referrerUserId_jobId_referredEmail: {
        referrerUserId: candidateId,
        jobId: job.id,
        referredEmail: normalizedEmail,
      },
    },
  });
  if (existingDuplicate && existingDuplicate.status !== 'WITHDRAWN') {
    throw conflict('You already submitted a referral for this contact and role');
  }

  // If the referred contact already applied to this role, link cleanly only if not already referred
  const matchingApp = await prisma.application.findFirst({
    where: {
      jobId: job.id,
      candidate: { email: normalizedEmail },
    },
    select: { id: true, status: true, referral: { select: { id: true } } },
  });
  if (matchingApp?.referral) {
    throw conflict('This candidate already has a referral attached to this application');
  }

  const nextStatus =
    matchingApp?.status === 'HIRED'
      ? 'HIRED'
      : matchingApp
        ? 'APPLIED'
        : 'SUBMITTED';

  const created = await prisma.$transaction(async (tx) => {
    const row = existingDuplicate
      ? await tx.candidateReferral.update({
          where: { id: existingDuplicate.id },
          data: {
            referredName: input.referredName.trim(),
            relationship: input.relationship,
            note: input.note?.trim() || null,
            consentConfirmed: true,
            consentConfirmedAt: new Date(),
            status: nextStatus,
            linkedApplicationId: matchingApp?.id ?? null,
          },
          include: {
            job: { select: { slug: true, title: true, company: { select: { name: true } } } },
          },
        })
      : await tx.candidateReferral.create({
          data: {
            referrerUserId: candidateId,
            jobId: job.id,
            referredName: input.referredName.trim(),
            referredEmail: normalizedEmail,
            relationship: input.relationship,
            note: input.note?.trim() || null,
            consentConfirmed: true,
            consentConfirmedAt: new Date(),
            status: nextStatus,
            linkedApplicationId: matchingApp?.id ?? null,
          },
          include: {
            job: { select: { slug: true, title: true, company: { select: { name: true } } } },
          },
        });

    await deliverInAppNotification(tx, 'MESSAGES', {
      userId: job.createdBy,
      kind: 'APPLICATION',
      title: `Referral received for ${job.title}`,
      detail: `${referrer.fullName} referred ${input.referredName.trim()} (${input.relationship}).`,
      href: matchingApp ? `/hr/applications/${matchingApp.id}` : '/hr/candidates?tab=referrals',
    });

    return row;
  });

  return {
    id: created.id,
    jobId: created.jobId,
    jobSlug: created.job.slug,
    jobTitle: created.job.title,
    companyName: created.job.company.name,
    referredName: created.referredName,
    referredEmail: created.referredEmail,
    relationship: created.relationship,
    note: created.note,
    consentConfirmed: created.consentConfirmed,
    consentConfirmedAt: created.consentConfirmedAt.toISOString(),
    status: created.status,
    linkedApplicationId: created.linkedApplicationId,
    createdAt: created.createdAt.toISOString(),
  };
}

export async function withdrawCandidateReferral(candidateId: string, referralId: string) {
  if (!UUID_REGEX.test(referralId)) throw notFound('Referral not found');
  const existing = await prisma.candidateReferral.findFirst({
    where: { id: referralId, referrerUserId: candidateId },
  });
  if (!existing) throw notFound('Referral not found');
  if (existing.status !== 'SUBMITTED') {
    throw conflict('Only un-applied referrals can be withdrawn');
  }
  const updated = await prisma.candidateReferral.update({
    where: { id: existing.id },
    data: { status: 'WITHDRAWN' },
  });
  return { id: updated.id, status: updated.status };
}

export async function listCompanyReferrals(companyId: string | null) {
  if (!companyId) throw forbidden();
  const rows = await prisma.candidateReferral.findMany({
    where: { job: { companyId }, status: { not: 'WITHDRAWN' } },
    include: {
      referrer: { select: { fullName: true } },
      job: { select: { id: true, title: true, department: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  // Intentionally expose referral source metadata only — zero candidate scores or rankings
  return rows.map((r) => ({
    id: r.id,
    jobId: r.jobId,
    jobTitle: r.job.title,
    department: r.job.department,
    referrerName: r.referrer.fullName,
    referredName: r.referredName,
    referredEmail: r.referredEmail,
    relationship: r.relationship,
    note: r.note,
    consentConfirmed: r.consentConfirmed,
    consentConfirmedAt: r.consentConfirmedAt.toISOString(),
    status: r.status,
    linkedApplicationId: r.linkedApplicationId,
    createdAt: r.createdAt.toISOString(),
  }));
}
