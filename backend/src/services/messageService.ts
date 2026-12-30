import { prisma } from '../db/prisma.js';
import { deliverInAppNotification } from './inAppNotificationService.js';
import { badRequest, forbidden, notFound } from '../utils/errors.js';
import { emitApplicationMessage } from './socketService.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function serializeMessage(
  m: {
    id: string;
    applicationId: string;
    senderId: string;
    body: string;
    reportedAt: Date | null;
    createdAt: Date;
    sender: { id: string; fullName: string; roleCode: string };
  },
  viewerUserId: string,
) {
  return {
    id: m.id,
    applicationId: m.applicationId,
    senderId: m.senderId,
    senderName: m.sender.roleCode === 'CANDIDATE' ? m.sender.fullName : `${m.sender.fullName} (Hiring team)`,
    senderRole: m.sender.roleCode,
    isOwn: m.senderId === viewerUserId,
    body: m.body,
    reported: Boolean(m.reportedAt),
    reportedAt: m.reportedAt?.toISOString() ?? null,
    createdAt: m.createdAt.toISOString(),
  };
}

export async function listMessagesForCandidate(candidateId: string, applicationId: string) {
  if (!UUID_REGEX.test(applicationId)) throw notFound('Application not found');
  const app = await prisma.application.findFirst({
    where: { id: applicationId, candidateId },
    select: { id: true },
  });
  if (!app) throw notFound('Application not found');

  const rows = await prisma.applicationMessage.findMany({
    where: { applicationId: app.id },
    include: { sender: { select: { id: true, fullName: true, roleCode: true } } },
    orderBy: { createdAt: 'asc' },
  });
  return rows.map((m) => serializeMessage(m, candidateId));
}

export async function postMessageForCandidate(
  candidateId: string,
  applicationId: string,
  bodyText: string,
) {
  if (!UUID_REGEX.test(applicationId)) throw notFound('Application not found');
  const app = await prisma.application.findFirst({
    where: { id: applicationId, candidateId },
    select: {
      id: true,
      candidate: { select: { fullName: true } },
      job: { select: { title: true, createdBy: true } },
    },
  });
  if (!app) throw notFound('Application not found');

  const created = await prisma.$transaction(async (tx) => {
    const msg = await tx.applicationMessage.create({
      data: {
        applicationId: app.id,
        senderId: candidateId,
        body: bodyText.trim(),
      },
      include: { sender: { select: { id: true, fullName: true, roleCode: true } } },
    });

    await deliverInAppNotification(tx, 'MESSAGES', {
      userId: app.job.createdBy,
      kind: 'APPLICATION',
      title: `Message from ${app.candidate.fullName}`,
      detail: `${app.job.title}: "${bodyText.trim().slice(0, 80)}"`,
      href: `/hr/applications/${app.id}`,
    });

    return msg;
  });

  const serialized = serializeMessage(created, candidateId);
  emitApplicationMessage(app.id, serialized);
  return serialized;
}

export async function reportMessageForCandidate(
  candidateId: string,
  applicationId: string,
  messageId: string,
  reason: string,
) {
  if (!UUID_REGEX.test(applicationId) || !UUID_REGEX.test(messageId)) {
    throw notFound('Message not found');
  }
  const app = await prisma.application.findFirst({
    where: { id: applicationId, candidateId },
    select: { id: true, job: { select: { companyId: true } } },
  });
  if (!app) throw notFound('Message not found');

  const msg = await prisma.applicationMessage.findFirst({
    where: { id: messageId, applicationId: app.id },
  });
  if (!msg) throw notFound('Message not found');
  if (msg.senderId === candidateId) {
    throw badRequest('You cannot report your own message');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.applicationMessage.update({
      where: { id: msg.id },
      data: {
        reportedAt: new Date(),
        reportedById: candidateId,
        reportReason: reason.trim(),
      },
      include: { sender: { select: { id: true, fullName: true, roleCode: true } } },
    });

    await tx.activityLog.create({
      data: {
        companyId: app.job.companyId,
        actorId: candidateId,
        action: 'APPLICATION_MESSAGE_REPORTED',
        entityType: 'application_message',
        entityId: row.id,
        details: { applicationId: app.id, reason: reason.trim() },
      },
    });

    return row;
  });

  return serializeMessage(updated, candidateId);
}

export async function listMessagesForStaff(
  companyId: string | null,
  staffUserId: string,
  applicationId: string,
) {
  if (!companyId) throw forbidden();
  if (!UUID_REGEX.test(applicationId)) throw notFound('Application not found');

  const app = await prisma.application.findFirst({
    where: { id: applicationId, job: { companyId } },
    select: { id: true },
  });
  if (!app) throw notFound('Application not found');

  const rows = await prisma.applicationMessage.findMany({
    where: { applicationId: app.id },
    include: { sender: { select: { id: true, fullName: true, roleCode: true } } },
    orderBy: { createdAt: 'asc' },
  });
  return rows.map((m) => serializeMessage(m, staffUserId));
}

export async function postMessageForStaff(
  companyId: string | null,
  staffUserId: string,
  applicationId: string,
  bodyText: string,
) {
  if (!companyId) throw forbidden();
  if (!UUID_REGEX.test(applicationId)) throw notFound('Application not found');

  const app = await prisma.application.findFirst({
    where: { id: applicationId, job: { companyId } },
    select: {
      id: true,
      candidateId: true,
      job: { select: { title: true, company: { select: { name: true } } } },
    },
  });
  if (!app) throw notFound('Application not found');

  const created = await prisma.$transaction(async (tx) => {
    const msg = await tx.applicationMessage.create({
      data: {
        applicationId: app.id,
        senderId: staffUserId,
        body: bodyText.trim(),
      },
      include: { sender: { select: { id: true, fullName: true, roleCode: true } } },
    });

    await deliverInAppNotification(tx, 'MESSAGES', {
      userId: app.candidateId,
      kind: 'APPLICATION',
      title: `New message from ${app.job.company.name}`,
      detail: `${app.job.title}: "${bodyText.trim().slice(0, 80)}"`,
      href: `/candidate/applications/${app.id}`,
    });

    return msg;
  });

  const serialized = serializeMessage(created, staffUserId);
  emitApplicationMessage(app.id, serialized);
  return serialized;
}

export async function reportMessageForStaff(
  companyId: string | null,
  staffUserId: string,
  applicationId: string,
  messageId: string,
  reason: string,
) {
  if (!companyId) throw forbidden();
  if (!UUID_REGEX.test(applicationId) || !UUID_REGEX.test(messageId)) {
    throw notFound('Message not found');
  }

  const app = await prisma.application.findFirst({
    where: { id: applicationId, job: { companyId } },
    select: { id: true },
  });
  if (!app) throw notFound('Message not found');

  const msg = await prisma.applicationMessage.findFirst({
    where: { id: messageId, applicationId: app.id },
  });
  if (!msg) throw notFound('Message not found');
  if (msg.senderId === staffUserId) {
    throw badRequest('You cannot report your own message');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.applicationMessage.update({
      where: { id: msg.id },
      data: {
        reportedAt: new Date(),
        reportedById: staffUserId,
        reportReason: reason.trim(),
      },
      include: { sender: { select: { id: true, fullName: true, roleCode: true } } },
    });

    await tx.activityLog.create({
      data: {
        companyId,
        actorId: staffUserId,
        action: 'APPLICATION_MESSAGE_REPORTED',
        entityType: 'application_message',
        entityId: row.id,
        details: { applicationId: app.id, reason: reason.trim() },
      },
    });

    return row;
  });

  return serializeMessage(updated, staffUserId);
}
