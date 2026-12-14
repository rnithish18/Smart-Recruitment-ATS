import { z } from 'zod';

export const AI_PROVIDER_VALUES = ['none', 'openai', 'gemini'] as const;
export type AiProviderName = (typeof AI_PROVIDER_VALUES)[number];

export const AI_GENERATED_NOTICE = 'AI-generated. Check before using.';

const aiConsentSchema = z
  .boolean()
  .refine((val) => val === true, {
    message: 'Explicit user consent is required before using AI',
  });

export const aiResumeSuggestionsSchema = z
  .object({
    targetRole: z.string().trim().min(2, 'Enter a target role').max(120),
    targetJobId: z.string().uuid('Invalid job identifier').optional(),
    focusNotes: z.string().trim().max(500).optional(),
    resumeHighlights: z.string().trim().max(1500).optional(),
    aiConsent: aiConsentSchema,
  })
  .strict();

export type AiResumeSuggestionsInput = z.infer<typeof aiResumeSuggestionsSchema>;

export const aiCoverLetterDraftSchema = z
  .object({
    jobId: z.string().uuid('Invalid job identifier').optional(),
    targetTitle: z.string().trim().min(2, 'Enter a role title').max(120).optional(),
    companyName: z.string().trim().min(2).max(120).optional(),
    tone: z.enum(['professional', 'concise', 'enthusiastic']).default('professional'),
    keyPoints: z.string().trim().max(600).optional(),
    aiConsent: aiConsentSchema,
  })
  .strict()
  .superRefine((val, ctx) => {
    if (!val.jobId && !val.targetTitle) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['targetTitle'],
        message: 'Select a job or enter a target role title',
      });
    }
  });

export type AiCoverLetterDraftInput = z.infer<typeof aiCoverLetterDraftSchema>;

export const aiMockInterviewSchema = z
  .object({
    jobId: z.string().uuid('Invalid job identifier').optional(),
    targetRole: z.string().trim().min(2, 'Enter a role or select an open job').max(120).optional(),
    focusArea: z.string().trim().max(160).optional(),
    count: z.coerce.number().int().min(2).max(6).default(4),
    aiConsent: aiConsentSchema,
  })
  .strict()
  .superRefine((val, ctx) => {
    if (!val.jobId && !val.targetRole) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['targetRole'],
        message: 'Select a job or enter a target role',
      });
    }
  });

export type AiMockInterviewInput = z.infer<typeof aiMockInterviewSchema>;

export const aiJobDescriptionDraftSchema = z
  .object({
    title: z.string().trim().min(2, 'Enter a job title').max(160),
    department: z.string().trim().min(2, 'Enter a department').max(100),
    location: z.string().trim().min(2, 'Enter a location').max(100),
    workMode: z.enum(['ONSITE', 'HYBRID', 'REMOTE']).default('HYBRID'),
    employmentType: z
      .enum(['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERNSHIP'])
      .default('FULL_TIME'),
    skills: z.array(z.string().trim().min(1).max(40)).max(15).default([]),
    minExperienceYears: z.coerce.number().int().min(0).max(50).optional(),
    notes: z.string().trim().max(600).optional(),
    aiConsent: aiConsentSchema,
  })
  .strict();

export type AiJobDescriptionDraftInput = z.infer<typeof aiJobDescriptionDraftSchema>;

export interface AiResumeSuggestionsResponse {
  summary: string;
  suggestions: string[];
  isAiGenerated: true;
  label: 'AI';
  provider: 'openai' | 'gemini';
  disclaimer: string;
}

export interface AiCoverLetterDraftResponse {
  draft: string;
  isAiGenerated: true;
  label: 'AI';
  provider: 'openai' | 'gemini';
  disclaimer: string;
}

export interface AiMockInterviewResponse {
  questions: Array<{ question: string; focus: string }>;
  isAiGenerated: true;
  label: 'AI';
  provider: 'openai' | 'gemini';
  disclaimer: string;
}

export interface AiJobDescriptionDraftResponse {
  descriptionDraft: string;
  requirementsDraft: string;
  suggestedSkills: string[];
  isAiGenerated: true;
  label: 'AI';
  provider: 'openai' | 'gemini';
  disclaimer: string;
}
