import { z } from 'zod';

export const OFFER_ESIGNATURE_NOTICE =
  'Typed electronic acknowledgment recorded for hiring workflow tracking. No claim of legal validity is made.';

export const talentPoolOptInSchema = z
  .object({
    talentPoolOptIn: z.boolean(),
  })
  .strict();

export const saveTalentPoolEntrySchema = z
  .object({
    candidateId: z.string().uuid('Select a valid candidate'),
    tags: z.array(z.string().trim().min(1).max(32)).max(10).default([]),
    notes: z.string().trim().max(1000).optional(),
  })
  .strict();

export type SaveTalentPoolEntryInput = z.infer<typeof saveTalentPoolEntrySchema>;

export const acceptOfferSignatureSchema = z
  .object({
    typedName: z.string().trim().min(2, 'Enter your full name to sign the offer').max(140),
    acknowledged: z.literal(true, {
      errorMap: () => ({
        message: 'Confirm your typed electronic signature before accepting the offer',
      }),
    }),
  })
  .strict();

export type AcceptOfferSignatureInput = z.infer<typeof acceptOfferSignatureSchema>;

export const assessmentQuestionInputSchema = z
  .object({
    prompt: z.string().trim().min(5, 'Enter question text (min 5 characters)').max(1000),
    options: z
      .array(z.string().trim().min(1, 'Option cannot be empty').max(300))
      .min(2, 'Provide at least 2 answer choices')
      .max(6, 'Provide at most 6 answer choices'),
    correctOptionIndex: z.number().int().min(0).max(5),
    points: z.number().int().min(1).max(10).default(1),
  })
  .strict()
  .refine((q) => q.correctOptionIndex >= 0 && q.correctOptionIndex < q.options.length, {
    message: 'Correct option index must match one of the answer choices',
    path: ['correctOptionIndex'],
  });

export const createAssessmentSchema = z
  .object({
    title: z.string().trim().min(3, 'Enter an assessment title').max(160),
    description: z.string().trim().max(1000).optional(),
    jobId: z.string().uuid().nullable().optional(),
    durationMinutes: z.number().int().min(5).max(180).nullable().optional(),
    isPublished: z.boolean().default(true),
    questions: z
      .array(assessmentQuestionInputSchema)
      .min(1, 'Add at least 1 MCQ question')
      .max(25, 'Assessments support up to 25 questions'),
  })
  .strict();

export type CreateAssessmentInput = z.infer<typeof createAssessmentSchema>;

export const submitAssessmentSchema = z
  .object({
    applicationId: z.string().uuid().nullable().optional(),
    answers: z.array(z.number().int().min(0).max(5)).min(1).max(25),
  })
  .strict();

export type SubmitAssessmentInput = z.infer<typeof submitAssessmentSchema>;

export const createReferenceRequestSchema = z
  .object({
    refereeName: z.string().trim().min(2, 'Enter referee name').max(120),
    refereeEmail: z.string().trim().email('Enter a valid referee email').max(255),
    relationship: z.string().trim().min(2, 'Enter working relationship').max(80),
    expiresInDays: z.number().int().min(1).max(30).default(7),
  })
  .strict();

export type CreateReferenceRequestInput = z.infer<typeof createReferenceRequestSchema>;

export const submitReferenceResponseSchema = z
  .object({
    feedbackText: z
      .string()
      .trim()
      .min(10, 'Provide at least 10 characters of reference feedback')
      .max(2000),
    consentConfirmed: z.literal(true, {
      errorMap: () => ({
        message: 'Confirm consent to share your feedback with the hiring company',
      }),
    }),
  })
  .strict();

export type SubmitReferenceResponseInput = z.infer<typeof submitReferenceResponseSchema>;
