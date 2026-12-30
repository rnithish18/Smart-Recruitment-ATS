import crypto from 'node:crypto';
import type { CreateReferenceRequestInput, SubmitReferenceResponseInput } from '@ats/shared';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { deliverInAppNotification } from './inAppNotificationService.js';
import { getMailAdapter } from './mailAdapter.js';
import { conflict, forbidden, gone, notFound } from '../utils/errors.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function hashReferenceToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export async function listApplicationReferences(companyId: string | null, applicationId: string) {
  if (!companyId) throw forbidden();
  if (!UUID_REGEX.test(applicationId)) throw notFound('Application not found');

  const app = await prisma.application.findFirst({
    where: { id: applicationId, job: { companyId } },
    select: { id: true },
  });
  if (!app) throw notFound('Application not found');

  const now = new Date();
  await prisma.referenceRequest.updateMany({
    where: {
      applicationId: app.id,
      status: 'PENDING',
      expiresAt: { lte: now },
    },
    data: { status: 'EXPIRED' },
  });

  const rows = await prisma.referenceRequest.findMany({
    where: { applicationId: app.id, companyId },
    include: { requester: { select: { fullName: true } } },
    orderBy: { createdAt: 'desc' },
  });

  return rows.map((r) => ({
    id: r.id,
    refereeName: r.refereeName,
    refereeEmail: r.refereeEmail,
    relationship: r.relationship,
    status: r.status,
    expiresAt: r.expiresAt.toISOString(),
    refereeConsentConfirmed: r.refereeConsentConfirmed,
    refereeConsentAt: r.refereeConsentAt?.toISOString() ?? null,
    feedbackText: r.feedbackText,
    respondedAt: r.respondedAt?.toISOString() ?? null,
    requestedByName: r.requester.fullName,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function createReferenceRequest(
  companyId: string | null,
  actorId: string,
  applicationId: string,
  input: CreateReferenceRequestInput,
) {
  if (!companyId) throw forbidden();
  if (!UUID_REGEX.test(applicationId)) throw notFound('Application not found');

  const app = await prisma.application.findFirst({
    where: { id: applicationId, job: { companyId } },
    include: {
      candidate: { select: { fullName: true } },
      job: { select: { title: true, company: { select: { name: true } } } },
    },
  });
  if (!app) throw notFound('Application not found');

  const rawToken = crypto.randomBytes(24).toString('base64url');
  const tokenHash = hashReferenceToken(rawToken);
  const expiresAt = new Date(Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000);
  const shareUrl = `${env.PUBLIC_URL}/reference/${rawToken}`;

  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.referenceRequest.create({
      data: {
        applicationId: app.id,
        companyId,
        requestedByUserId: actorId,
        refereeName: input.refereeName.trim(),
        refereeEmail: input.refereeEmail.trim().toLowerCase(),
        relationship: input.relationship.trim(),
        tokenHash,
        expiresAt,
        status: 'PENDING',
      },
    });

    await tx.notification.create({
      data: {
        companyId,
        eventType: 'REFERENCE_REQUEST',
        toEmail: row.refereeEmail,
        subject: `Reference request for ${app.candidate.fullName} (${app.job.title})`,
        body: `Hello ${row.refereeName},\n\n${app.job.company.name} requested a professional reference for ${app.candidate.fullName} regarding ${app.job.title}. Use this single-use expiring link before ${expiresAt.toISOString().slice(0, 10)}: ${shareUrl}`,
        htmlBody: `<p>Hello ${row.refereeName},</p><p><strong>${app.job.company.name}</strong> requested a reference for <strong>${app.candidate.fullName}</strong> (${app.job.title}). Open the expiring link before ${expiresAt.toISOString().slice(0, 10)}: <a href="${shareUrl}">Submit reference feedback</a>.</p>`,
        status: env.MAIL_MODE === 'simulated' ? 'SIMULATED' : 'PENDING',
        idempotencyKey: `ref-req-${row.id}`,
      },
    });

    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'REFERENCE_REQUESTED',
        entityType: 'application',
        entityId: app.id,
        details: {
          referenceRequestId: row.id,
          relationship: row.relationship,
          expiresAt: expiresAt.toISOString(),
        },
      },
    });

    return row;
  });

  // Trigger mail adapter cleanly without logging raw token
  try {
    await getMailAdapter().sendMail({
      to: created.refereeEmail,
      subject: `Reference request for ${app.candidate.fullName} (${app.job.title})`,
      text: `Please submit your consented reference feedback before ${expiresAt.toISOString().slice(0, 10)}: ${shareUrl}`,
    });
  } catch {
    // Delivery record stays tracked safely in notifications outbox
  }

  return {
    request: {
      id: created.id,
      refereeName: created.refereeName,
      refereeEmail: created.refereeEmail,
      relationship: created.relationship,
      status: created.status,
      expiresAt: created.expiresAt.toISOString(),
      refereeConsentConfirmed: created.refereeConsentConfirmed,
      refereeConsentAt: null,
      feedbackText: null,
      respondedAt: null,
      createdAt: created.createdAt.toISOString(),
    },
    shareUrl,
  };
}

export async function cancelReferenceRequest(
  companyId: string | null,
  actorId: string,
  requestId: string,
) {
  if (!companyId) throw forbidden();
  if (!UUID_REGEX.test(requestId)) throw notFound('Reference request not found');

  const existing = await prisma.referenceRequest.findFirst({
    where: { id: requestId, companyId },
  });
  if (!existing) throw notFound('Reference request not found');
  if (existing.status !== 'PENDING') {
    throw conflict('Only pending reference requests can be cancelled');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.referenceRequest.update({
      where: { id: existing.id },
      data: { status: 'CANCELLED' },
    });
    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'REFERENCE_CANCELLED',
        entityType: 'application',
        entityId: existing.applicationId,
        details: { referenceRequestId: existing.id },
      },
    });
    return row;
  });

  return { id: updated.id, status: updated.status };
}

export async function getPublicReferencePrompt(rawToken: string) {
  const tokenHash = hashReferenceToken(rawToken);
  const row = await prisma.referenceRequest.findUnique({
    where: { tokenHash },
    include: {
      company: { select: { name: true } },
      application: {
        select: {
          candidate: { select: { fullName: true } },
          job: { select: { title: true } },
        },
      },
    },
  });

  if (!row) throw notFound('Reference link is invalid or unavailable');
  if (row.status === 'CANCELLED') {
    throw gone('This reference request was cancelled by the hiring team');
  }

  const now = new Date();
  if (row.status === 'PENDING' && row.expiresAt <= now) {
    await prisma.referenceRequest.update({
      where: { id: row.id },
      data: { status: 'EXPIRED' },
    });
    throw gone('This reference request link has expired');
  }
  if (row.status === 'EXPIRED') {
    throw gone('This reference request link has expired');
  }

  return {
    status: row.status,
    refereeName: row.refereeName,
    relationship: row.relationship,
    candidateName: row.application.candidate.fullName,
    jobTitle: row.application.job.title,
    companyName: row.company.name,
    expiresAt: row.expiresAt.toISOString(),
    respondedAt: row.respondedAt?.toISOString() ?? null,
  };
}

export async function submitPublicReferenceResponse(
  rawToken: string,
  input: SubmitReferenceResponseInput,
) {
  const tokenHash = hashReferenceToken(rawToken);
  const row = await prisma.referenceRequest.findUnique({
    where: { tokenHash },
    include: {
      application: {
        select: {
          id: true,
          candidate: { select: { fullName: true } },
        },
      },
    },
  });

  if (!row) throw notFound('Reference link is invalid or unavailable');
  if (row.status === 'CANCELLED') {
    throw gone('This reference request was cancelled by the hiring team');
  }
  if (row.status === 'SUBMITTED') {
    throw conflict('Reference feedback has already been submitted');
  }

  const now = new Date();
  if (row.status === 'EXPIRED' || row.expiresAt <= now) {
    if (row.status === 'PENDING') {
      await prisma.referenceRequest.update({
        where: { id: row.id },
        data: { status: 'EXPIRED' },
      });
    }
    throw gone('This reference request link has expired');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const saved = await tx.referenceRequest.update({
      where: { id: row.id },
      data: {
        status: 'SUBMITTED',
        refereeConsentConfirmed: true,
        refereeConsentAt: now,
        feedbackText: input.feedbackText.trim(),
        respondedAt: now,
      },
    });

    await deliverInAppNotification(tx, 'STATUS_CHANGES', {
      userId: row.requestedByUserId,
      kind: 'SYSTEM',
      title: `Reference submitted for ${row.application.candidate.fullName}`,
      detail: `${row.refereeName} (${row.relationship}) submitted consented reference feedback.`,
      href: `/hr/applications/${row.application.id}`,
    });

    await tx.activityLog.create({
      data: {
        companyId: row.companyId,
        action: 'REFERENCE_SUBMITTED',
        entityType: 'application',
        entityId: row.application.id,
        details: {
          referenceRequestId: row.id,
          refereeConsentConfirmed: true,
        },
      },
    });

    return saved;
  });

  return {
    submitted: true,
    status: updated.status,
    respondedAt: updated.respondedAt!.toISOString(),
  };
}
