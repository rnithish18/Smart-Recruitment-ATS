import { z } from 'zod';
import { ApplicationStatusSchema } from '../enums.js';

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
  })
  .strict();

export const submitApplicationSchema = z
  .object({
    resumeId: z.string().uuid('Select a resume'),
    coverNote: z.string().trim().max(2000, 'Cover note must be at most 2000 characters').optional(),
  })
  .strict();

export const transitionApplicationSchema = z
  .object({
    toStatus: ApplicationStatusSchema,
    version: z.number().int().positive(),
    reason: z.string().trim().max(1000).optional(),
  })
  .strict()
  .refine(
    (data) => {
      if (data.toStatus === 'REJECTED') {
        return Boolean(data.reason && data.reason.trim().length >= 3);
      }
      return true;
    },
    {
      message: 'A reason is required when rejecting an application',
      path: ['reason'],
    },
  );

export const analyzeResumeSchema = z
  .object({
    jobId: z.string().uuid('Select a valid job').optional(),
  })
  .strict();

export type CandidateProfileInput = z.infer<typeof candidateProfileSchema>;
export type SubmitApplicationInput = z.infer<typeof submitApplicationSchema>;
export type TransitionApplicationInput = z.infer<typeof transitionApplicationSchema>;
export type AnalyzeResumeInput = z.infer<typeof analyzeResumeSchema>;
