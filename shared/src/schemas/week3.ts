import { z } from 'zod';
import {
  InterviewTypeSchema,
  OnboardingOwnerTypeSchema,
  OnboardingTaskStatusSchema,
  RecommendationSchema,
} from '../enums.js';

export const ALLOWED_OFFER_PLACEHOLDERS = [
  'candidate_name',
  'job_title',
  'company_name',
  'salary',
  'currency',
  'start_date',
  'offer_date',
] as const;

export function findUnknownOfferPlaceholders(body: string): string[] {
  const matches = body.matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g);
  const unknown = new Set<string>();
  const allowed = new Set<string>(ALLOWED_OFFER_PLACEHOLDERS);
  for (const m of matches) {
    const key = m[1];
    if (key && !allowed.has(key)) {
      unknown.add(key);
    }
  }
  return Array.from(unknown);
}

export function hasMalformedMustacheBraces(body: string): boolean {
  // Reject code execution / arbitrary template expressions like ${...} or <%...%> or {{{...}}}
  return /\$\{|<%|\{\{\{/.test(body);
}

export const createInterviewSchema = z
  .object({
    applicationId: z.string().uuid(),
    title: z.string().trim().min(2, 'Enter an interview title').max(160),
    type: InterviewTypeSchema,
    startsAt: z.string().datetime('Enter a valid start time'),
    endsAt: z.string().datetime('Enter a valid end time'),
    timeZone: z.string().trim().min(2).max(64),
    locationOrLink: z.string().trim().min(2, 'Enter a meeting link or location').max(500),
    participantIds: z.array(z.string().uuid()).min(1, 'Select at least one participant'),
  })
  .strict();

export const rescheduleInterviewSchema = z
  .object({
    title: z.string().trim().min(2).max(160).optional(),
    type: InterviewTypeSchema.optional(),
    startsAt: z.string().datetime().optional(),
    endsAt: z.string().datetime().optional(),
    timeZone: z.string().trim().min(2).max(64).optional(),
    locationOrLink: z.string().trim().min(2).max(500).optional(),
    participantIds: z.array(z.string().uuid()).min(1).optional(),
  })
  .strict();

export const cancelInterviewSchema = z
  .object({
    reason: z.string().trim().min(3, 'Enter a cancellation reason').max(1000),
  })
  .strict();

export const interviewFeedbackSchema = z
  .object({
    rating: z.coerce.number().int().min(1).max(5),
    recommendation: RecommendationSchema,
    notes: z.string().trim().min(5, 'Enter feedback notes').max(5000),
  })
  .strict();

export const offerTemplateSchema = z
  .object({
    name: z.string().trim().min(2, 'Enter a template name').max(160),
    body: z.string().trim().min(20, 'Enter the offer letter body').max(20000),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (hasMalformedMustacheBraces(data.body)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['body'],
        message: 'Only simple {{placeholder}} tokens are allowed',
      });
    }
    const unknown = findUnknownOfferPlaceholders(data.body);
    if (unknown.length > 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['body'],
        message: `Unknown placeholders: ${unknown.map((k) => `{{${k}}}`).join(', ')}`,
      });
    }
  });

export const updateOfferTemplateSchema = z
  .object({
    name: z.string().trim().min(2, 'Enter a template name').max(160).optional(),
    body: z.string().trim().min(20, 'Enter the offer letter body').max(20000).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.body === undefined) return;
    if (hasMalformedMustacheBraces(data.body)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['body'],
        message: 'Only simple {{placeholder}} tokens are allowed',
      });
    }
    const unknown = findUnknownOfferPlaceholders(data.body);
    if (unknown.length > 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['body'],
        message: `Unknown placeholders: ${unknown.map((k) => `{{${k}}}`).join(', ')}`,
      });
    }
  });

export const createOfferSchema = z
  .object({
    templateId: z.string().uuid('Select an approved template'),
    salary: z.coerce.number().int().positive('Salary must be positive'),
    currency: z.string().trim().min(3).max(8),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
  })
  .strict();

export const updateOfferSchema = createOfferSchema.partial().strict();

export const declineOfferSchema = z
  .object({
    reason: z.string().trim().max(1000).optional(),
  })
  .strict();

export const createOnboardingTaskSchema = z
  .object({
    title: z.string().trim().min(2, 'Enter a task title').max(180),
    description: z.string().trim().max(2000).optional(),
    ownerType: OnboardingOwnerTypeSchema,
    dueDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable()
      .optional(),
  })
  .strict();

export const updateOnboardingTaskSchema = z
  .object({
    title: z.string().trim().min(2).max(180).optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    ownerType: OnboardingOwnerTypeSchema.optional(),
    dueDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable()
      .optional(),
    status: OnboardingTaskStatusSchema.optional(),
  })
  .strict();

export const createStaffUserSchema = z
  .object({
    email: z.string().trim().email('Enter a valid email address').max(255),
    fullName: z.string().trim().min(2, 'Enter full name').max(120),
    roleCode: z.enum(['ADMIN', 'HR']),
  })
  .strict();

export const updateStaffUserSchema = z
  .object({
    roleCode: z.enum(['ADMIN', 'HR']).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const updateCompanySchema = z
  .object({
    name: z.string().trim().min(2).max(160),
    timeZone: z.string().trim().min(2).max(64),
    currency: z.string().trim().min(3).max(8),
    dataRetentionDays: z
      .number()
      .int()
      .min(30, 'Retention period must be at least 30 days')
      .max(3650, 'Retention period cannot exceed 3650 days')
      .nullable()
      .optional(),
  })
  .strict();

export const runRetentionCleanupSchema = z
  .object({
    dryRun: z.boolean().default(true),
  })
  .strict();

export type RunRetentionCleanupInput = z.infer<typeof runRetentionCleanupSchema>;

export const updateSidebarSchema = z
  .object({
    collapsed: z.boolean(),
  })
  .strict();

export const updateInterviewChecklistSchema = z
  .object({
    reviewJobDescription: z.boolean().optional(),
    practisedQuestions: z.boolean().optional(),
    testedLinkCamera: z.boolean().optional(),
    preparedQuestionsToAsk: z.boolean().optional(),
  })
  .strict();

export const shareInterviewSummarySchema = z
  .object({
    shareWithCandidate: z.boolean(),
    summary: z.string().trim().max(1500).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.shareWithCandidate && (!data.summary || data.summary.trim().length < 5)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['summary'],
        message: 'Write a short candidate-safe summary (at least 5 characters) before sharing',
      });
    }
  });

export const OnboardingDocumentTypeSchema = z.enum(['ID_PROOF', 'EDUCATION_CERTIFICATE']);
export type OnboardingDocumentType = z.infer<typeof OnboardingDocumentTypeSchema>;

export const reviewOnboardingDocumentSchema = z
  .object({
    action: z.enum(['VERIFY', 'REQUEST_REUPLOAD']),
    note: z.string().trim().max(1000).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.action === 'REQUEST_REUPLOAD' && (!data.note || data.note.trim().length < 5)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['note'],
        message: 'Enter a clear reason before requesting re-upload',
      });
    }
  });

export const submitOnboardingFormSchema = z
  .object({
    fullLegalName: z.string().trim().min(2, 'Enter your full legal name').max(140),
    phone: z.string().trim().min(6, 'Enter a contact phone number').max(32),
    address: z.string().trim().min(5, 'Enter your current address').max(300),
    city: z.string().trim().min(2, 'Enter your city').max(100),
    emergencyContactName: z.string().trim().min(2, 'Enter emergency contact name').max(120),
    emergencyContactRelation: z.string().trim().min(2, 'Enter relationship').max(60),
    emergencyContactPhone: z.string().trim().min(6, 'Enter emergency contact phone').max(32),
  })
  .strict();

export const reviewOnboardingFormSchema = z
  .object({
    action: z.enum(['APPROVE', 'REQUEST_CHANGES']),
    note: z.string().trim().max(1000).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.action === 'REQUEST_CHANGES' && (!data.note || data.note.trim().length < 5)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['note'],
        message: 'Enter a clear reason before requesting changes',
      });
    }
  });

export const candidateEducationSchema = z
  .object({
    institution: z.string().trim().min(2, 'Enter school or institution name').max(160),
    degree: z.string().trim().min(2, 'Enter degree or program').max(120),
    fieldOfStudy: z.string().trim().max(120).nullable().optional(),
    startYear: z.coerce.number().int().min(1950).max(2040),
    endYear: z.coerce.number().int().min(1950).max(2045).nullable().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.endYear != null && data.endYear < data.startYear) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endYear'],
        message: 'End year cannot be earlier than start year',
      });
    }
  });

export const candidateExperienceSchema = z
  .object({
    company: z.string().trim().min(2, 'Enter company name').max(140),
    roleTitle: z.string().trim().min(2, 'Enter role title').max(140),
    location: z.string().trim().max(120).nullable().optional(),
    startDate: z.string().trim().regex(/^\d{4}-\d{2}$/, 'Use YYYY-MM format (e.g. 2023-06)'),
    endDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}$/, 'Use YYYY-MM format (e.g. 2025-02)')
      .nullable()
      .optional(),
    isCurrent: z.boolean().default(false),
    description: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();

export const candidateProjectSchema = z
  .object({
    title: z.string().trim().min(2, 'Enter project title').max(140),
    url: z
      .string()
      .trim()
      .max(255)
      .nullable()
      .optional()
      .refine(
        (v) => {
          if (!v) return true;
          try {
            return new URL(v).protocol === 'https:';
          } catch {
            return false;
          }
        },
        { message: 'Project link must start with https://' },
      ),
    highlights: z.string().trim().min(5, 'Describe key work and impact').max(2000),
    skills: z.array(z.string().trim().min(1).max(50)).max(15).default([]),
  })
  .strict();

export const candidateCertificationSchema = z
  .object({
    name: z.string().trim().min(2, 'Enter certification name').max(160),
    issuer: z.string().trim().min(2, 'Enter issuing organisation').max(140),
    issuedYear: z.coerce.number().int().min(1950).max(2040),
    credentialId: z.string().trim().max(100).nullable().optional(),
  })
  .strict();
