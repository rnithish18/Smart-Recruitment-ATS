import crypto from 'node:crypto';
import { format } from 'date-fns';
import { OFFER_ESIGNATURE_NOTICE, type AcceptOfferSignatureInput } from '@ats/shared';
import { prisma } from '../db/prisma.js';
import { saveStoredFile } from './fileStorageService.js';
import { generateOfferPdfBuffer } from './pdfService.js';
import { conflict, forbidden, notFound } from '../utils/errors.js';

export function renderOfferTemplate(
  body: string,
  vars: {
    candidate_name: string;
    job_title: string;
    company_name: string;
    salary: string;
    currency: string;
    start_date: string;
    offer_date: string;
  },
): string {
  return body.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
    return (vars as Record<string, string>)[key] ?? '';
  });
}

export async function listOfferTemplates(companyId: string | null) {
  if (!companyId) throw forbidden();
  const rows = await prisma.offerTemplate.findMany({
    where: { companyId },
    include: {
      creator: { select: { fullName: true } },
      approver: { select: { fullName: true } },
    },
    orderBy: { updatedAt: 'desc' },
  });
  return { data: rows };
}

export async function createOfferTemplate(
  companyId: string | null,
  actorId: string,
  input: { name: string; body: string },
) {
  if (!companyId) throw forbidden();
  return prisma.$transaction(async (tx) => {
    const created = await tx.offerTemplate.create({
      data: {
        companyId,
        name: input.name,
        body: input.body,
        status: 'DRAFT',
        createdBy: actorId,
      },
    });
    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'OFFER_TEMPLATE_CREATED',
        entityType: 'offer_template',
        entityId: created.id,
        details: { name: created.name },
      },
    });
    return created;
  });
}

export async function updateOfferTemplate(
  companyId: string | null,
  actorId: string,
  templateId: string,
  input: { name?: string; body?: string },
) {
  if (!companyId) throw forbidden();
  const existing = await prisma.offerTemplate.findFirst({
    where: { id: templateId, companyId },
  });
  if (!existing) throw notFound('Offer template not found');

  return prisma.$transaction(async (tx) => {
    // Editing an approved template returns it to DRAFT
    const updated = await tx.offerTemplate.update({
      where: { id: existing.id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.body !== undefined ? { body: input.body } : {}),
        status: 'DRAFT',
        approvedBy: null,
        approvedAt: null,
      },
    });
    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'OFFER_TEMPLATE_UPDATED',
        entityType: 'offer_template',
        entityId: existing.id,
        details: { name: updated.name, returnedToDraft: existing.status === 'APPROVED' },
      },
    });
    return updated;
  });
}

export async function approveOfferTemplate(
  companyId: string | null,
  actorId: string,
  templateId: string,
) {
  if (!companyId) throw forbidden();
  const existing = await prisma.offerTemplate.findFirst({
    where: { id: templateId, companyId },
  });
  if (!existing) throw notFound('Offer template not found');

  return prisma.$transaction(async (tx) => {
    const updated = await tx.offerTemplate.update({
      where: { id: existing.id },
      data: {
        status: 'APPROVED',
        approvedBy: actorId,
        approvedAt: new Date(),
      },
    });
    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'OFFER_TEMPLATE_APPROVED',
        entityType: 'offer_template',
        entityId: existing.id,
        details: { name: updated.name },
      },
    });
    return updated;
  });
}

export async function listCompanyOffers(companyId: string | null) {
  if (!companyId) throw forbidden();
  const rows = await prisma.offer.findMany({
    where: { application: { job: { companyId } } },
    include: {
      template: { select: { name: true } },
      application: {
        select: {
          id: true,
          candidate: { select: { fullName: true, email: true } },
          job: { select: { title: true } },
        },
      },
    },
    orderBy: { updatedAt: 'desc' },
  });

  return {
    data: rows.map((o) => ({
      id: o.id,
      applicationId: o.applicationId,
      candidateName: o.application.candidate.fullName,
      jobTitle: o.application.job.title,
      templateName: o.template.name,
      salary: o.salary,
      currency: o.currency,
      startDate: o.startDate.toISOString().slice(0, 10),
      status: o.status,
      issuedAt: o.issuedAt?.toISOString() ?? null,
      respondedAt: o.respondedAt?.toISOString() ?? null,
      signedByName: o.signedByName ?? null,
      signedAt: o.signedAt?.toISOString() ?? null,
      hasPdf: Boolean(o.pdfKey),
    })),
  };
}

export async function getCompanyOffer(companyId: string | null, offerId: string) {
  if (!companyId) throw forbidden();
  const offer = await prisma.offer.findFirst({
    where: { id: offerId, application: { job: { companyId } } },
    include: {
      template: { select: { id: true, name: true, status: true } },
      signatureAudits: { orderBy: { createdAt: 'desc' } },
      application: {
        select: {
          id: true,
          status: true,
          candidate: { select: { fullName: true, email: true } },
          job: { select: { title: true } },
        },
      },
    },
  });
  if (!offer) throw notFound('Offer not found');
  return offer;
}

export async function createDraftOffer(
  companyId: string | null,
  actorId: string,
  applicationId: string,
  input: { templateId: string; salary: number; currency: string; startDate: string },
) {
  if (!companyId) throw forbidden();
  const app = await prisma.application.findFirst({
    where: { id: applicationId, job: { companyId } },
    include: { offer: true },
  });
  if (!app) throw notFound('Application not found');
  if (app.status !== 'SELECTED') {
    throw conflict('Offers can only be created when application is in SELECTED stage');
  }
  if (app.offer) {
    throw conflict('An offer already exists for this application');
  }

  const template = await prisma.offerTemplate.findFirst({
    where: { id: input.templateId, companyId },
  });
  if (!template) throw notFound('Offer template not found');
  if (template.status !== 'APPROVED') {
    throw conflict('Only approved offer templates can be used');
  }

  return prisma.$transaction(async (tx) => {
    const created = await tx.offer.create({
      data: {
        applicationId: app.id,
        templateId: template.id,
        salary: input.salary,
        currency: input.currency.toUpperCase(),
        startDate: new Date(`${input.startDate}T00:00:00.000Z`),
        status: 'DRAFT',
      },
    });
    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'OFFER_DRAFT_CREATED',
        entityType: 'offer',
        entityId: created.id,
        details: { applicationId: app.id, salary: created.salary, currency: created.currency },
      },
    });
    return created;
  });
}

export async function updateDraftOffer(
  companyId: string | null,
  actorId: string,
  offerId: string,
  input: { templateId?: string; salary?: number; currency?: string; startDate?: string },
) {
  if (!companyId) throw forbidden();
  const existing = await prisma.offer.findFirst({
    where: { id: offerId, application: { job: { companyId } } },
  });
  if (!existing) throw notFound('Offer not found');
  if (existing.status !== 'DRAFT') {
    throw conflict('Issued or responded offers cannot be edited');
  }

  if (input.templateId) {
    const template = await prisma.offerTemplate.findFirst({
      where: { id: input.templateId, companyId },
    });
    if (!template) throw notFound('Offer template not found');
    if (template.status !== 'APPROVED') {
      throw conflict('Only approved offer templates can be used');
    }
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.offer.update({
      where: { id: existing.id },
      data: {
        ...(input.templateId !== undefined ? { templateId: input.templateId } : {}),
        ...(input.salary !== undefined ? { salary: input.salary } : {}),
        ...(input.currency !== undefined ? { currency: input.currency.toUpperCase() } : {}),
        ...(input.startDate !== undefined
          ? { startDate: new Date(`${input.startDate}T00:00:00.000Z`) }
          : {}),
      },
    });
    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'OFFER_DRAFT_UPDATED',
        entityType: 'offer',
        entityId: updated.id,
        details: { applicationId: existing.applicationId },
      },
    });
    return updated;
  });
}

export async function issueOffer(companyId: string | null, actorId: string, offerId: string) {
  if (!companyId) throw forbidden();
  const existing = await prisma.offer.findFirst({
    where: { id: offerId, application: { job: { companyId } } },
    include: {
      template: true,
      application: {
        include: {
          candidate: { select: { id: true, fullName: true, email: true } },
          job: {
            select: {
              title: true,
              company: { select: { id: true, name: true } },
            },
          },
        },
      },
    },
  });
  if (!existing) throw notFound('Offer not found');
  if (existing.status !== 'DRAFT') {
    throw conflict('Only draft offers can be issued');
  }
  if (existing.application.status !== 'SELECTED') {
    throw conflict('Application must be in SELECTED stage to issue an offer');
  }
  if (existing.template.status !== 'APPROVED') {
    throw conflict('Offer template must be approved before issuing');
  }

  const now = new Date();
  const formattedSalary = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: existing.currency,
    maximumFractionDigits: 0,
  }).format(existing.salary);
  const startDateFormatted = format(existing.startDate, 'd MMM yyyy');
  const offerDateFormatted = format(now, 'd MMM yyyy');

  const letterSnapshot = renderOfferTemplate(existing.template.body, {
    candidate_name: existing.application.candidate.fullName,
    job_title: existing.application.job.title,
    company_name: existing.application.job.company.name,
    salary: formattedSalary,
    currency: existing.currency,
    start_date: startDateFormatted,
    offer_date: offerDateFormatted,
  });

  const pdfBuffer = await generateOfferPdfBuffer({
    companyName: existing.application.job.company.name,
    candidateName: existing.application.candidate.fullName,
    jobTitle: existing.application.job.title,
    offerDate: offerDateFormatted,
    startDate: startDateFormatted,
    formattedSalary,
    letterText: letterSnapshot,
  });

  const pdfKey = `offers/offer-${existing.id}-${crypto.randomBytes(4).toString('hex')}.pdf`;
  await saveStoredFile(pdfKey, pdfBuffer, 'application/pdf');

  return prisma.$transaction(async (tx) => {
    const updatedOffer = await tx.offer.update({
      where: { id: existing.id },
      data: {
        status: 'ISSUED',
        letterSnapshot,
        pdfKey,
        issuedBy: actorId,
        issuedAt: now,
      },
    });

    await tx.application.update({
      where: { id: existing.applicationId },
      data: {
        status: 'OFFERED',
        version: { increment: 1 },
        statusChangedAt: now,
      },
    });

    await tx.applicationStatusHistory.create({
      data: {
        applicationId: existing.applicationId,
        fromStatus: 'SELECTED',
        toStatus: 'OFFERED',
        changedBy: actorId,
        reason: 'Offer issued',
        createdAt: now,
      },
    });

    await tx.notification.create({
      data: {
        companyId,
        recipientUserId: existing.application.candidate.id,
        eventType: 'OFFER_ISSUED',
        toEmail: existing.application.candidate.email,
        subject: `Offer letter from ${existing.application.job.company.name}: ${existing.application.job.title}`,
        body: `Hello ${existing.application.candidate.fullName},\n\nAn offer letter for ${existing.application.job.title} has been issued. Sign in to review and respond.`,
        htmlBody: `<p>Hello ${existing.application.candidate.fullName},</p><p>An offer letter for <strong>${existing.application.job.title}</strong> at ${existing.application.job.company.name} has been issued.</p>`,
        status: 'PENDING',
        idempotencyKey: `offer-issued-${existing.id}`,
      },
    });

    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'OFFER_ISSUED',
        entityType: 'offer',
        entityId: existing.id,
        details: { applicationId: existing.applicationId },
      },
    });

    return updatedOffer;
  });
}

export async function listCandidateOffers(candidateId: string) {
  const rows = await prisma.offer.findMany({
    where: {
      application: { candidateId },
      status: { in: ['ISSUED', 'ACCEPTED', 'DECLINED'] },
    },
    include: {
      application: {
        select: {
          id: true,
          job: { select: { title: true, company: { select: { name: true } } } },
        },
      },
    },
    orderBy: { issuedAt: 'desc' },
  });

  return rows.map((o) => ({
    id: o.id,
    applicationId: o.applicationId,
    jobTitle: o.application.job.title,
    companyName: o.application.job.company.name,
    salary: o.salary,
    currency: o.currency,
    startDate: o.startDate.toISOString().slice(0, 10),
    status: o.status,
    issuedAt: o.issuedAt?.toISOString() ?? null,
    respondedAt: o.respondedAt?.toISOString() ?? null,
  }));
}

export async function getCandidateOffer(candidateId: string, offerId: string) {
  const offer = await prisma.offer.findFirst({
    where: {
      id: offerId,
      application: { candidateId },
      status: { in: ['ISSUED', 'ACCEPTED', 'DECLINED'] },
    },
    include: {
      signatureAudits: { orderBy: { createdAt: 'desc' } },
      application: {
        select: {
          id: true,
          job: { select: { title: true, department: true, company: { select: { name: true } } } },
        },
      },
    },
  });
  if (!offer) throw notFound('Offer not found');
  return offer;
}

export async function acceptCandidateOffer(
  candidateId: string,
  offerId: string,
  signature: AcceptOfferSignatureInput,
  meta: { ipAddress?: string | null; userAgent?: string | null } = {},
) {
  return prisma.$transaction(async (tx) => {
    const offer = await tx.offer.findFirst({
      where: { id: offerId, application: { candidateId } },
      include: {
        issuer: { select: { id: true, email: true, fullName: true } },
        application: {
          include: {
            candidate: { select: { fullName: true } },
            job: { select: { title: true, companyId: true } },
          },
        },
      },
    });
    if (!offer) throw notFound('Offer not found');
    if (offer.status !== 'ISSUED' || offer.application.status !== 'OFFERED') {
      throw conflict('Only issued offers can be accepted');
    }

    const now = new Date();
    const typedName = signature.typedName.trim();
    const ipAddress = meta.ipAddress?.slice(0, 64) || null;
    const userAgent = meta.userAgent?.slice(0, 300) || null;

    const updatedOffer = await tx.offer.update({
      where: { id: offer.id },
      data: {
        status: 'ACCEPTED',
        respondedAt: now,
        signedByName: typedName,
        signedAt: now,
        signedIp: ipAddress,
        signatureUserAgent: userAgent,
        signatureStatement: OFFER_ESIGNATURE_NOTICE,
      },
    });

    await tx.offerSignatureAudit.create({
      data: {
        offerId: offer.id,
        companyId: offer.application.job.companyId,
        actorId: candidateId,
        action: 'SIGNED_ACCEPTED',
        typedName,
        statement: OFFER_ESIGNATURE_NOTICE,
        ipAddress,
        userAgent,
      },
    });

    await tx.application.update({
      where: { id: offer.applicationId },
      data: {
        status: 'HIRED',
        version: { increment: 1 },
        statusChangedAt: now,
      },
    });

    await tx.candidateReferral.updateMany({
      where: { linkedApplicationId: offer.applicationId },
      data: { status: 'HIRED' },
    });

    await tx.applicationStatusHistory.create({
      data: {
        applicationId: offer.applicationId,
        fromStatus: 'OFFERED',
        toStatus: 'HIRED',
        changedBy: candidateId,
        reason: 'Offer accepted',
        createdAt: now,
      },
    });

    const addDays = (days: number) => {
      const d = new Date(now);
      d.setUTCDate(d.getUTCDate() + days);
      return d;
    };

    await tx.onboardingTask.createMany({
      data: [
        {
          applicationId: offer.applicationId,
          title: 'Confirm joining date',
          description: `Confirm your start date (${offer.startDate.toISOString().slice(0, 10)}) with HR.`,
          ownerType: 'CANDIDATE',
          dueDate: addDays(5),
        },
        {
          applicationId: offer.applicationId,
          title: 'Read the company handbook',
          description: 'Review workplace policies and onboarding guide.',
          ownerType: 'CANDIDATE',
          dueDate: addDays(7),
        },
        {
          applicationId: offer.applicationId,
          title: 'Prepare accounts and laptop',
          description: 'Provision email, workspace accounts, and hardware.',
          ownerType: 'HR',
          dueDate: addDays(7),
        },
        {
          applicationId: offer.applicationId,
          title: 'Assign a buddy',
          description: 'Pair new hire with a team onboarding buddy.',
          ownerType: 'HR',
          dueDate: addDays(10),
        },
        {
          applicationId: offer.applicationId,
          title: 'Schedule orientation',
          description: 'Book day-one orientation session.',
          ownerType: 'HR',
          dueDate: addDays(10),
        },
      ],
    });

    if (offer.issuer) {
      await tx.notification.create({
        data: {
          companyId: offer.application.job.companyId,
          recipientUserId: offer.issuer.id,
          eventType: 'OFFER_ACCEPTED',
          toEmail: offer.issuer.email,
          subject: `Offer accepted: ${offer.application.candidate.fullName} (${offer.application.job.title})`,
          body: `${offer.application.candidate.fullName} accepted the offer for ${offer.application.job.title}. Default onboarding tasks have been created.`,
          htmlBody: `<p><strong>${offer.application.candidate.fullName}</strong> accepted the offer for ${offer.application.job.title}. Default onboarding tasks have been created.</p>`,
          status: 'PENDING',
          idempotencyKey: `offer-accepted-${offer.id}`,
        },
      });
    }

    await tx.activityLog.create({
      data: {
        companyId: offer.application.job.companyId,
        actorId: candidateId,
        action: 'OFFER_ACCEPTED',
        entityType: 'offer',
        entityId: offer.id,
        details: {
          applicationId: offer.applicationId,
          signedByName: typedName,
          signedAt: now.toISOString(),
        },
      },
    });

    return updatedOffer;
  });
}

export async function declineCandidateOffer(
  candidateId: string,
  offerId: string,
  reason?: string,
) {
  return prisma.$transaction(async (tx) => {
    const offer = await tx.offer.findFirst({
      where: { id: offerId, application: { candidateId } },
      include: {
        issuer: { select: { id: true, email: true, fullName: true } },
        application: {
          include: {
            candidate: { select: { fullName: true } },
            job: { select: { title: true, companyId: true } },
          },
        },
      },
    });
    if (!offer) throw notFound('Offer not found');
    if (offer.status !== 'ISSUED' || offer.application.status !== 'OFFERED') {
      throw conflict('Only issued offers can be declined');
    }

    const now = new Date();
    const updatedOffer = await tx.offer.update({
      where: { id: offer.id },
      data: {
        status: 'DECLINED',
        respondedAt: now,
        declineReason: reason?.trim() || null,
      },
    });

    await tx.application.update({
      where: { id: offer.applicationId },
      data: {
        status: 'WITHDRAWN',
        version: { increment: 1 },
        statusChangedAt: now,
      },
    });

    await tx.applicationStatusHistory.create({
      data: {
        applicationId: offer.applicationId,
        fromStatus: 'OFFERED',
        toStatus: 'WITHDRAWN',
        changedBy: candidateId,
        reason: 'offer declined',
        createdAt: now,
      },
    });

    if (offer.issuer) {
      await tx.notification.create({
        data: {
          companyId: offer.application.job.companyId,
          recipientUserId: offer.issuer.id,
          eventType: 'OFFER_DECLINED',
          toEmail: offer.issuer.email,
          subject: `Offer declined: ${offer.application.candidate.fullName} (${offer.application.job.title})`,
          body: `${offer.application.candidate.fullName} declined the offer for ${offer.application.job.title}.`,
          htmlBody: `<p><strong>${offer.application.candidate.fullName}</strong> declined the offer for ${offer.application.job.title}.</p>`,
          status: 'PENDING',
          idempotencyKey: `offer-declined-${offer.id}`,
        },
      });
    }

    await tx.activityLog.create({
      data: {
        companyId: offer.application.job.companyId,
        actorId: candidateId,
        action: 'OFFER_DECLINED',
        entityType: 'offer',
        entityId: offer.id,
        details: { applicationId: offer.applicationId },
      },
    });

    return updatedOffer;
  });
}
