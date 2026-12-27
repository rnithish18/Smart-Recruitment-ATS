import { z } from 'zod';

export const MAX_MESSAGE_TEMPLATES_PER_COMPANY = 25;
export const MAX_MESSAGE_TEMPLATE_NAME_LENGTH = 80;
export const MAX_MESSAGE_TEMPLATE_SUBJECT_LENGTH = 100;
export const MAX_MESSAGE_TEMPLATE_BODY_LENGTH = 750;

export const MESSAGE_TEMPLATE_CATEGORIES = [
  'INTERVIEW_INVITATION',
  'DOCUMENT_REQUEST',
  'POLITE_REJECTION',
  'OFFER_FOLLOWUP',
  'GENERAL',
] as const;

export const MessageTemplateCategorySchema = z.enum(MESSAGE_TEMPLATE_CATEGORIES);
export type MessageTemplateCategory = z.infer<typeof MessageTemplateCategorySchema>;

export const SUPPORTED_MESSAGE_PLACEHOLDERS = [
  'candidate_name',
  'job_title',
  'company_name',
  'department',
  'interview_time',
] as const;

export type SupportedMessagePlaceholder = (typeof SUPPORTED_MESSAGE_PLACEHOLDERS)[number];

export interface StarterMessageTemplateDefinition {
  category: MessageTemplateCategory;
  name: string;
  subject: string;
  body: string;
}

export const STARTER_MESSAGE_TEMPLATES: readonly StarterMessageTemplateDefinition[] = [
  {
    category: 'INTERVIEW_INVITATION',
    name: 'Interview invitation',
    subject: 'Interview schedule for {job_title} at {company_name}',
    body: 'Hello {candidate_name}, we would like to invite you to an interview for {job_title} at {company_name}. Scheduled time: {interview_time}. Please let us know in this thread if you have any scheduling questions.',
  },
  {
    category: 'DOCUMENT_REQUEST',
    name: 'Request for documents',
    subject: 'Document checklist for {job_title} at {company_name}',
    body: 'Hello {candidate_name}, as part of the next steps for {job_title} at {company_name}, please share any pending verification documents through your portal when convenient.',
  },
  {
    category: 'POLITE_REJECTION',
    name: 'Polite rejection',
    subject: 'Update on your {job_title} application at {company_name}',
    body: 'Hello {candidate_name}, thank you for taking the time to apply for {job_title} at {company_name}. After careful review, we will not be moving forward with this application at this stage. We appreciate your interest and wish you well in your search.',
  },
  {
    category: 'OFFER_FOLLOWUP',
    name: 'Offer follow-up',
    subject: 'Offer details follow-up for {job_title} at {company_name}',
    body: 'Hello {candidate_name}, following up on the offer shared for {job_title} at {company_name}. Please review the offer details in your portal and reach out here with any questions.',
  },
] as const;

function hasUnsafeTemplateCodeSyntax(text: string): boolean {
  return /\$\{|<%|\{\{\{|\{\{/.test(text);
}

export const createMessageTemplateSchema = z
  .object({
    category: MessageTemplateCategorySchema.default('GENERAL'),
    name: z
      .string()
      .trim()
      .min(2, 'Enter a template name (at least 2 characters)')
      .max(
        MAX_MESSAGE_TEMPLATE_NAME_LENGTH,
        `Template name cannot exceed ${MAX_MESSAGE_TEMPLATE_NAME_LENGTH} characters`,
      ),
    subject: z
      .string()
      .trim()
      .min(2, 'Enter a subject line (at least 2 characters)')
      .max(
        MAX_MESSAGE_TEMPLATE_SUBJECT_LENGTH,
        `Subject line cannot exceed ${MAX_MESSAGE_TEMPLATE_SUBJECT_LENGTH} characters`,
      )
      .refine((v) => !/[\r\n]/.test(v), 'Subject line must be on a single line'),
    body: z
      .string()
      .trim()
      .min(5, 'Enter template body text (at least 5 characters)')
      .max(
        MAX_MESSAGE_TEMPLATE_BODY_LENGTH,
        `Template body cannot exceed ${MAX_MESSAGE_TEMPLATE_BODY_LENGTH} characters`,
      ),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (hasUnsafeTemplateCodeSyntax(data.subject)) {
      ctx.addIssue({
        code: 'custom',
        path: ['subject'],
        message: 'Only single-brace {placeholder} tokens are allowed',
      });
    }
    if (hasUnsafeTemplateCodeSyntax(data.body)) {
      ctx.addIssue({
        code: 'custom',
        path: ['body'],
        message: 'Only single-brace {placeholder} tokens are allowed',
      });
    }
  });

export const updateMessageTemplateSchema = z
  .object({
    category: MessageTemplateCategorySchema.optional(),
    name: z
      .string()
      .trim()
      .min(2, 'Enter a template name (at least 2 characters)')
      .max(
        MAX_MESSAGE_TEMPLATE_NAME_LENGTH,
        `Template name cannot exceed ${MAX_MESSAGE_TEMPLATE_NAME_LENGTH} characters`,
      )
      .optional(),
    subject: z
      .string()
      .trim()
      .min(2, 'Enter a subject line (at least 2 characters)')
      .max(
        MAX_MESSAGE_TEMPLATE_SUBJECT_LENGTH,
        `Subject line cannot exceed ${MAX_MESSAGE_TEMPLATE_SUBJECT_LENGTH} characters`,
      )
      .refine((v) => !/[\r\n]/.test(v), 'Subject line must be on a single line')
      .optional(),
    body: z
      .string()
      .trim()
      .min(5, 'Enter template body text (at least 5 characters)')
      .max(
        MAX_MESSAGE_TEMPLATE_BODY_LENGTH,
        `Template body cannot exceed ${MAX_MESSAGE_TEMPLATE_BODY_LENGTH} characters`,
      )
      .optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (Object.keys(data).length === 0) {
      ctx.addIssue({
        code: 'custom',
        message: 'Provide at least one field to update',
      });
    }
    if (data.subject !== undefined && hasUnsafeTemplateCodeSyntax(data.subject)) {
      ctx.addIssue({
        code: 'custom',
        path: ['subject'],
        message: 'Only single-brace {placeholder} tokens are allowed',
      });
    }
    if (data.body !== undefined && hasUnsafeTemplateCodeSyntax(data.body)) {
      ctx.addIssue({
        code: 'custom',
        path: ['body'],
        message: 'Only single-brace {placeholder} tokens are allowed',
      });
    }
  });

export const previewApplicationMessageTemplateSchema = z
  .object({
    templateId: z.string().uuid('Select a valid message template').optional(),
    subject: z.string().trim().max(MAX_MESSAGE_TEMPLATE_SUBJECT_LENGTH).optional(),
    body: z.string().trim().max(MAX_MESSAGE_TEMPLATE_BODY_LENGTH).optional(),
  })
  .strict()
  .refine(
    (data) => Boolean(data.templateId) || (data.subject !== undefined && data.body !== undefined),
    {
      message: 'Select a template or provide subject and body to preview',
    },
  );

export type CreateMessageTemplateInput = z.infer<typeof createMessageTemplateSchema>;
export type UpdateMessageTemplateInput = z.infer<typeof updateMessageTemplateSchema>;
export type PreviewApplicationMessageTemplateInput = z.infer<
  typeof previewApplicationMessageTemplateSchema
>;

export type MessageTemplateContextValues = Partial<Record<SupportedMessagePlaceholder, string | null>>;

export interface MessageTemplateWarning {
  code: 'UNKNOWN_PLACEHOLDER' | 'MISSING_VALUE' | 'MALFORMED_BRACES';
  placeholder?: string;
  message: string;
}

export interface RenderedMessageTemplate {
  renderedSubject: string;
  renderedBody: string;
  chatDraft: string;
  stageNoteDraft: string;
  unknownPlaceholders: string[];
  missingPlaceholders: string[];
  hasUnmatchedBraces: boolean;
  warnings: MessageTemplateWarning[];
}

export function escapeTemplateValue(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/\{/g, '&#123;')
    .replace(/\}/g, '&#125;');
}

const TOKEN_PATTERN = /\{([^{}]+)\}/g;
const ALLOWED_SET = new Set<string>(SUPPORTED_MESSAGE_PLACEHOLDERS);

function renderSegment(
  segment: string,
  values: MessageTemplateContextValues,
  unknownSet: Set<string>,
  missingSet: Set<string>,
  flags: { hasUnmatchedBraces: boolean },
): string {
  const replaced = segment.replace(TOKEN_PATTERN, (_match, rawKey: string) => {
    const key = rawKey.trim();
    if (!key || !/^[a-zA-Z0-9_]+$/.test(key) || !ALLOWED_SET.has(key)) {
      unknownSet.add(key || rawKey);
      return '';
    }
    const rawVal = values[key as SupportedMessagePlaceholder];
    if (typeof rawVal !== 'string' || rawVal.trim().length === 0) {
      missingSet.add(key);
      return '';
    }
    return escapeTemplateValue(rawVal.trim());
  });

  if (/[{}]/.test(replaced)) {
    flags.hasUnmatchedBraces = true;
  }

  return replaced
    .replace(/[{}]/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function analyzeTemplatePlaceholders(subject: string, body: string): {
  unknownPlaceholders: string[];
  hasUnmatchedBraces: boolean;
} {
  const unknownSet = new Set<string>();
  const flags = { hasUnmatchedBraces: false };
  for (const seg of [subject, body]) {
    const stripped = seg.replace(TOKEN_PATTERN, (_match, rawKey: string) => {
      const key = rawKey.trim();
      if (!key || !/^[a-zA-Z0-9_]+$/.test(key) || !ALLOWED_SET.has(key)) {
        unknownSet.add(key || rawKey);
      }
      return '';
    });
    if (/[{}]/.test(stripped)) {
      flags.hasUnmatchedBraces = true;
    }
  }
  return {
    unknownPlaceholders: Array.from(unknownSet),
    hasUnmatchedBraces: flags.hasUnmatchedBraces,
  };
}

export function renderMessageTemplate(
  template: { subject: string; body: string },
  values: MessageTemplateContextValues,
): RenderedMessageTemplate {
  const unknownSet = new Set<string>();
  const missingSet = new Set<string>();
  const flags = { hasUnmatchedBraces: false };

  const renderedSubject = renderSegment(template.subject, values, unknownSet, missingSet, flags);
  const renderedBody = renderSegment(template.body, values, unknownSet, missingSet, flags);

  const unknownPlaceholders = Array.from(unknownSet);
  const missingPlaceholders = Array.from(missingSet);
  const warnings: MessageTemplateWarning[] = [
    ...unknownPlaceholders.map((p) => ({
      code: 'UNKNOWN_PLACEHOLDER' as const,
      placeholder: p,
      message: `Unknown placeholder {${p}} was omitted before inserting.`,
    })),
    ...missingPlaceholders.map((p) => ({
      code: 'MISSING_VALUE' as const,
      placeholder: p,
      message: `No value available for {${p}} on this application; that field was omitted.`,
    })),
    ...(flags.hasUnmatchedBraces
      ? [
          {
            code: 'MALFORMED_BRACES' as const,
            message: 'Unmatched brace characters were removed from the draft.',
          },
        ]
      : []),
  ];

  const chatDraft =
    renderedSubject && renderedBody
      ? `${renderedSubject}\n\n${renderedBody}`
      : renderedBody || renderedSubject;
  const stageNoteDraft =
    renderedSubject && renderedBody
      ? `${renderedSubject} — ${renderedBody}`.slice(0, 1000)
      : (renderedBody || renderedSubject).slice(0, 1000);

  return {
    renderedSubject,
    renderedBody,
    chatDraft,
    stageNoteDraft,
    unknownPlaceholders,
    missingPlaceholders,
    hasUnmatchedBraces: flags.hasUnmatchedBraces,
    warnings,
  };
}
