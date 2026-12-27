import {
  analyzeTemplatePlaceholders,
  MAX_MESSAGE_TEMPLATES_PER_COMPANY,
  renderMessageTemplate,
  STARTER_MESSAGE_TEMPLATES,
  type CreateMessageTemplateInput,
  type MessageTemplateCategory,
  type MessageTemplateWarning,
  type PreviewApplicationMessageTemplateInput,
  type UpdateMessageTemplateInput,
} from '@ats/shared';
import { prisma } from '../db/prisma.js';
import { conflict, forbidden, notFound } from '../utils/errors.js';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface MessageTemplateDto {
  id: string;
  category: MessageTemplateCategory;
  name: string;
  subject: string;
  body: string;
  isStarter: boolean;
  createdBy: string;
  creatorName: string;
  updatedBy: string | null;
  updaterName: string | null;
  createdAt: string;
  updatedAt: string;
  warnings: MessageTemplateWarning[];
}

function buildAuthorWarnings(subject: string, body: string): MessageTemplateWarning[] {
  const analysis = analyzeTemplatePlaceholders(subject, body);
  return [
    ...analysis.unknownPlaceholders.map((p) => ({
      code: 'UNKNOWN_PLACEHOLDER' as const,
      placeholder: p,
      message: `Unknown placeholder {${p}} will be omitted when inserting a draft.`,
    })),
    ...(analysis.hasUnmatchedBraces
      ? [
          {
            code: 'MALFORMED_BRACES' as const,
            message: 'Unmatched brace characters will be removed when inserting a draft.',
          },
        ]
      : []),
  ];
}

function serializeTemplate(row: {
  id: string;
  category: string;
  name: string;
  subject: string;
  body: string;
  isStarter: boolean;
  createdBy: string;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
  creator: { fullName: string };
  updater: { fullName: string } | null;
}): MessageTemplateDto {
  return {
    id: row.id,
    category: row.category as MessageTemplateCategory,
    name: row.name,
    subject: row.subject,
    body: row.body,
    isStarter: row.isStarter,
    createdBy: row.createdBy,
    creatorName: row.creator.fullName,
    updatedBy: row.updatedBy,
    updaterName: row.updater?.fullName ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    warnings: buildAuthorWarnings(row.subject, row.body),
  };
}

function formatInterviewTime(startsAt: Date, timeZone: string): string {
  try {
    const formatted = new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone,
    }).format(startsAt);
    return `${formatted} (${timeZone})`;
  } catch {
    return `${startsAt.toISOString()} (${timeZone})`;
  }
}

export async function ensureStarterMessageTemplates(
  companyId: string,
  actorId: string,
): Promise<void> {
  const companyMeta = await prisma.company.findUnique({
    where: { id: companyId },
    select: { id: true, messageTemplatesSeededAt: true },
  });
  if (!companyMeta || companyMeta.messageTemplatesSeededAt !== null) {
    return;
  }

  await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<
      Array<{ id: string; message_templates_seeded_at: Date | null }>
    >`
      SELECT id, message_templates_seeded_at
      FROM companies
      WHERE id = ${companyId}::uuid
      FOR UPDATE
    `;
    const row = locked[0];
    if (!row || row.message_templates_seeded_at !== null) {
      return;
    }

    await tx.messageTemplate.createMany({
      data: STARTER_MESSAGE_TEMPLATES.map((starter) => ({
        companyId,
        category: starter.category,
        name: starter.name,
        subject: starter.subject,
        body: starter.body,
        isStarter: true,
        createdBy: actorId,
      })),
      skipDuplicates: true,
    });

    await tx.company.update({
      where: { id: companyId },
      data: { messageTemplatesSeededAt: new Date() },
    });
  });
}

export async function listMessageTemplates(companyId: string | null, actorId: string) {
  if (!companyId) throw forbidden();
  await ensureStarterMessageTemplates(companyId, actorId);

  const rows = await prisma.messageTemplate.findMany({
    where: { companyId },
    include: {
      creator: { select: { fullName: true } },
      updater: { select: { fullName: true } },
    },
    orderBy: [{ isStarter: 'asc' }, { updatedAt: 'desc' }],
  });

  return {
    data: rows.map(serializeTemplate),
    meta: {
      totalCount: rows.length,
      maxTemplates: MAX_MESSAGE_TEMPLATES_PER_COMPANY,
    },
  };
}

export async function createMessageTemplate(
  companyId: string | null,
  actorId: string,
  input: CreateMessageTemplateInput,
) {
  if (!companyId) throw forbidden();
  await ensureStarterMessageTemplates(companyId, actorId);

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM companies WHERE id = ${companyId}::uuid FOR UPDATE
    `;

    const currentCount = await tx.messageTemplate.count({
      where: { companyId },
    });
    if (currentCount >= MAX_MESSAGE_TEMPLATES_PER_COMPANY) {
      throw conflict(
        `Maximum of ${MAX_MESSAGE_TEMPLATES_PER_COMPANY} message templates allowed per company`,
      );
    }

    const duplicate = await tx.messageTemplate.findFirst({
      where: {
        companyId,
        name: { equals: input.name, mode: 'insensitive' },
      },
      select: { id: true },
    });
    if (duplicate) {
      throw conflict('A message template with that name already exists');
    }

    const created = await tx.messageTemplate.create({
      data: {
        companyId,
        category: input.category,
        name: input.name,
        subject: input.subject,
        body: input.body,
        isStarter: false,
        createdBy: actorId,
      },
      include: {
        creator: { select: { fullName: true } },
        updater: { select: { fullName: true } },
      },
    });

    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'MESSAGE_TEMPLATE_CREATED',
        entityType: 'message_template',
        entityId: created.id,
        details: { category: created.category, name: created.name },
      },
    });

    const template = serializeTemplate(created);
    return {
      template,
      warnings: template.warnings,
    };
  });
}

export async function updateMessageTemplate(
  companyId: string | null,
  actorId: string,
  templateId: string,
  input: UpdateMessageTemplateInput,
) {
  if (!companyId) throw forbidden();
  if (!UUID_REGEX.test(templateId)) throw notFound('Message template not found');

  return prisma.$transaction(async (tx) => {
    const existing = await tx.messageTemplate.findFirst({
      where: { id: templateId, companyId },
    });
    if (!existing) throw notFound('Message template not found');

    if (input.name !== undefined) {
      const duplicate = await tx.messageTemplate.findFirst({
        where: {
          companyId,
          id: { not: existing.id },
          name: { equals: input.name, mode: 'insensitive' },
        },
        select: { id: true },
      });
      if (duplicate) {
        throw conflict('A message template with that name already exists');
      }
    }

    const updated = await tx.messageTemplate.update({
      where: { id: existing.id },
      data: {
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.subject !== undefined ? { subject: input.subject } : {}),
        ...(input.body !== undefined ? { body: input.body } : {}),
        updatedBy: actorId,
      },
      include: {
        creator: { select: { fullName: true } },
        updater: { select: { fullName: true } },
      },
    });

    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'MESSAGE_TEMPLATE_UPDATED',
        entityType: 'message_template',
        entityId: updated.id,
        details: { category: updated.category, name: updated.name },
      },
    });

    const template = serializeTemplate(updated);
    return {
      template,
      warnings: template.warnings,
    };
  });
}

export async function deleteMessageTemplate(
  companyId: string | null,
  actorId: string,
  templateId: string,
) {
  if (!companyId) throw forbidden();
  if (!UUID_REGEX.test(templateId)) throw notFound('Message template not found');

  return prisma.$transaction(async (tx) => {
    const existing = await tx.messageTemplate.findFirst({
      where: { id: templateId, companyId },
    });
    if (!existing) throw notFound('Message template not found');

    await tx.messageTemplate.delete({ where: { id: existing.id } });

    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'MESSAGE_TEMPLATE_DELETED',
        entityType: 'message_template',
        entityId: existing.id,
        details: { name: existing.name },
      },
    });

    return { deleted: true, id: existing.id };
  });
}

export async function previewApplicationMessageTemplate(
  companyId: string | null,
  actorId: string,
  applicationId: string,
  input: PreviewApplicationMessageTemplateInput,
) {
  if (!companyId) throw forbidden();
  if (!UUID_REGEX.test(applicationId)) throw notFound('Application not found');

  await ensureStarterMessageTemplates(companyId, actorId);

  const app = await prisma.application.findFirst({
    where: {
      id: applicationId,
      job: { companyId },
    },
    select: {
      id: true,
      candidate: { select: { fullName: true } },
      job: {
        select: {
          title: true,
          department: true,
          company: { select: { name: true, timeZone: true } },
        },
      },
      interviews: {
        where: { status: 'SCHEDULED' },
        orderBy: { startsAt: 'asc' },
        take: 1,
        select: { startsAt: true, timeZone: true },
      },
    },
  });

  if (!app) {
    throw notFound('Application not found');
  }

  let subjectSource = input.subject ?? '';
  let bodySource = input.body ?? '';
  let resolvedTemplateId: string | null = null;
  let templateName: string | null = null;

  if (input.templateId) {
    if (!UUID_REGEX.test(input.templateId)) throw notFound('Message template not found');
    const tpl = await prisma.messageTemplate.findFirst({
      where: { id: input.templateId, companyId },
    });
    if (!tpl) {
      throw notFound('Message template not found');
    }
    subjectSource = tpl.subject;
    bodySource = tpl.body;
    resolvedTemplateId = tpl.id;
    templateName = tpl.name;
  }

  const nextInterview = app.interviews[0] ?? null;
  const interviewTime = nextInterview
    ? formatInterviewTime(
        nextInterview.startsAt,
        nextInterview.timeZone || app.job.company.timeZone || 'Asia/Kolkata',
      )
    : null;

  const contextValues = {
    candidate_name: app.candidate.fullName,
    job_title: app.job.title,
    company_name: app.job.company.name,
    department: app.job.department,
    interview_time: interviewTime,
  };

  const rendered = renderMessageTemplate(
    { subject: subjectSource, body: bodySource },
    contextValues,
  );

  return {
    applicationId: app.id,
    templateId: resolvedTemplateId,
    templateName,
    context: {
      hasScheduledInterview: Boolean(interviewTime),
      interviewTime,
    },
    rendered,
  };
}
