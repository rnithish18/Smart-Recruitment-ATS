import { z } from 'zod';
import {
  ApplicationStatusSchema,
  EmploymentTypeSchema,
  NotificationEventTypeSchema,
  RejectionReasonCodeSchema,
  WorkModeSchema,
  type ApplicationStatus,
} from '../enums.js';

export function validateProfileUrl(
  raw: string,
  allowedDomain?: string,
): { ok: true; value: string } | { ok: false; message: string } {
  const trimmed = raw.trim();
  if (trimmed.length > 200) {
    return { ok: false, message: 'URL must be at most 200 characters' };
  }
  if (/\s/.test(trimmed)) {
    return { ok: false, message: 'URL cannot contain spaces' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, message: 'Enter a valid HTTPS URL' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, message: 'Only https:// links are allowed' };
  }
  if (parsed.username !== '' || parsed.password !== '') {
    return { ok: false, message: 'URL must not include credentials' };
  }

  const host = parsed.hostname.toLowerCase();
  if (!host || !host.includes('.')) {
    return { ok: false, message: 'Enter a valid web hostname' };
  }

  if (allowedDomain) {
    const domain = allowedDomain.toLowerCase();
    if (host !== domain && !host.endsWith(`.${domain}`)) {
      return { ok: false, message: `URL must belong to ${domain}` };
    }
  }

  return { ok: true, value: trimmed };
}

function optionalHttpsLink(allowedDomain?: string) {
  return z
    .preprocess((val) => {
      if (val === undefined) return undefined;
      if (val === null) return null;
      if (typeof val === 'string' && val.trim() === '') return null;
      return val;
    }, z.string().nullable().optional())
    .superRefine((val, ctx) => {
      if (val === undefined || val === null) return;
      const checked = validateProfileUrl(val, allowedDomain);
      if (!checked.ok) {
        ctx.addIssue({
          code: 'custom',
          message: checked.message,
        });
      }
    });
}

export const candidateProfileSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Enter your full name').max(120),
    phone: z.string().trim().max(32).nullable().optional(),
    city: z.string().trim().min(2, 'Enter your city').max(100),
    headline: z.string().trim().min(3, 'Enter a short headline').max(180),
    yearsExperience: z.coerce.number().int().min(0).max(60),
    skills: z
      .array(z.string().trim().min(1).max(50))
      .min(1, 'Add at least one skill')
      .max(30),
    showPhotoToRecruiters: z.boolean().optional(),
    linkedinUrl: optionalHttpsLink('linkedin.com'),
    githubUrl: optionalHttpsLink('github.com'),
    leetcodeUrl: optionalHttpsLink('leetcode.com'),
    hackerrankUrl: optionalHttpsLink('hackerrank.com'),
    kaggleUrl: optionalHttpsLink('kaggle.com'),
    portfolioUrl: optionalHttpsLink(),
    otherLinkLabel: z
      .preprocess(
        (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
        z.string().trim().max(60, 'Label must be at most 60 characters').nullable().optional(),
      ),
    otherLinkUrl: optionalHttpsLink(),
  })
  .strict();

export const photoVisibilitySchema = z
  .object({
    showPhotoToRecruiters: z.boolean(),
  })
  .strict();

export const submitApplicationSchema = z
  .object({
    resumeId: z.string().uuid('Select a resume'),
    coverNote: z.string().trim().max(2000, 'Cover note must be at most 2000 characters').optional(),
  })
  .strict();

export const withdrawApplicationSchema = z
  .object({
    version: z.number().int().positive('Application version is required'),
    reason: z.string().trim().max(500, 'Reason must be at most 500 characters').optional(),
  })
  .strict();

export const transitionApplicationSchema = z
  .object({
    toStatus: ApplicationStatusSchema,
    version: z.number().int().positive(),
    reason: z.string().trim().max(1000).optional(),
    rejectionReasonCode: RejectionReasonCodeSchema.optional(),
  })
  .strict()
  .refine(
    (data) => {
      if (data.toStatus === 'REJECTED') {
        return Boolean(data.rejectionReasonCode || (data.reason && data.reason.trim().length >= 3));
      }
      return true;
    },
    {
      message: 'A rejection reason is required when rejecting an application',
      path: ['reason'],
    },
  );

export const updateResumeSchema = z
  .object({
    label: z
      .preprocess(
        (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
        z.string().trim().min(1).max(80).nullable().optional(),
      ),
    isDefault: z.boolean().optional(),
  })
  .strict();

export const updateNotificationPreferencesSchema = z
  .object({
    preferences: z
      .array(
        z
          .object({
            eventType: NotificationEventTypeSchema,
            enabled: z.boolean(),
          })
          .strict(),
      )
      .min(1)
      .max(20),
  })
  .strict();

const optionalShortText = (maxLen: number) =>
  z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
    z.string().trim().max(maxLen).nullable().optional(),
  );

export const MAX_JOB_ALERTS_PER_CANDIDATE = 10;

export const jobAlertSchema = z
  .object({
    label: z.string().trim().min(2, 'Enter an alert name').max(100),
    q: optionalShortText(120),
    department: optionalShortText(100),
    location: optionalShortText(120),
    workMode: WorkModeSchema.nullable().optional(),
    employmentType: EmploymentTypeSchema.nullable().optional(),
    skills: z.array(z.string().trim().min(1).max(50)).max(20).default([]),
  })
  .strict()
  .refine(
    (data) =>
      Boolean(
        data.q ||
          data.department ||
          data.location ||
          data.workMode ||
          data.employmentType ||
          data.skills.length > 0,
      ),
    {
      message: 'Enter at least one search filter',
      path: ['q'],
    },
  );

export const updateJobAlertSchema = z
  .object({
    label: z.string().trim().min(2, 'Enter an alert name').max(100).optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((data) => data.label !== undefined || data.isActive !== undefined, {
    message: 'Provide at least one field to update',
  });

export const analyzeResumeSchema = z
  .object({
    jobId: z.string().uuid('Select a valid job').optional(),
  })
  .strict();

export const MAX_BULK_APPLICATION_ITEMS = 25;
export const MAX_APPLICATION_TAGS = 10;
export const BULK_APPLICATION_STAGE_TARGETS = ['SCREENING', 'INTERVIEW', 'SELECTED'] as const;
export const BulkApplicationStageTargetSchema = z.enum(BULK_APPLICATION_STAGE_TARGETS);
export type BulkApplicationStageTarget = z.infer<typeof BulkApplicationStageTargetSchema>;

export const bulkApplicationsSchema = z.discriminatedUnion('action', [
  z
    .object({
      action: z.literal('MOVE_STAGE'),
      toStatus: BulkApplicationStageTargetSchema,
      note: optionalShortText(500),
      items: z
        .array(
          z
            .object({
              applicationId: z.string().uuid('Invalid application ID'),
              version: z.number().int().positive('Application version is required'),
            })
            .strict(),
        )
        .min(1, 'Select at least one application')
        .max(
          MAX_BULK_APPLICATION_ITEMS,
          `Select at most ${MAX_BULK_APPLICATION_ITEMS} applications per bulk action`,
        )
        .refine(
          (items) => new Set(items.map((item) => item.applicationId)).size === items.length,
          'Duplicate application selection is not allowed',
        ),
    })
    .strict(),
  z
    .object({
      action: z.literal('ADD_TAG'),
      tag: z
        .string()
        .trim()
        .min(1, 'Enter a tag')
        .max(32, 'Tag must be at most 32 characters')
        .refine((val) => !/[\r\n,]/.test(val), 'Tag cannot contain commas or line breaks'),
      items: z
        .array(
          z
            .object({
              applicationId: z.string().uuid('Invalid application ID'),
            })
            .strict(),
        )
        .min(1, 'Select at least one application')
        .max(
          MAX_BULK_APPLICATION_ITEMS,
          `Select at most ${MAX_BULK_APPLICATION_ITEMS} applications per bulk action`,
        )
        .refine(
          (items) => new Set(items.map((item) => item.applicationId)).size === items.length,
          'Duplicate application selection is not allowed',
        ),
    })
    .strict(),
]);

export type BulkApplicationsInput = z.infer<typeof bulkApplicationsSchema>;
export type BulkApplicationOutcome = 'succeeded' | 'skipped' | 'failed';

export interface BulkApplicationItemResult {
  applicationId: string;
  candidateName: string;
  jobTitle: string;
  fromStatus: ApplicationStatus;
  toStatus?: ApplicationStatus;
  tag?: string;
  outcome: BulkApplicationOutcome;
  reason: string;
}

export interface BulkApplicationResult {
  action: 'MOVE_STAGE' | 'ADD_TAG';
  summary: {
    requested: number;
    succeeded: number;
    skipped: number;
    failed: number;
  };
  results: BulkApplicationItemResult[];
}

export type CandidateProfileInput = z.infer<typeof candidateProfileSchema>;
export type PhotoVisibilityInput = z.infer<typeof photoVisibilitySchema>;
export type SubmitApplicationInput = z.infer<typeof submitApplicationSchema>;
export type WithdrawApplicationInput = z.infer<typeof withdrawApplicationSchema>;
export type TransitionApplicationInput = z.infer<typeof transitionApplicationSchema>;
export type AnalyzeResumeInput = z.infer<typeof analyzeResumeSchema>;
export type UpdateResumeInput = z.infer<typeof updateResumeSchema>;
export type UpdateNotificationPreferencesInput = z.infer<typeof updateNotificationPreferencesSchema>;
export type JobAlertInput = z.infer<typeof jobAlertSchema>;
export type UpdateJobAlertInput = z.infer<typeof updateJobAlertSchema>;
