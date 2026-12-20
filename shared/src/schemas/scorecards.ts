import '../zodCompat.js';
import { z } from 'zod';

export const MAX_RUBRIC_CRITERIA = 6;
export const MIN_SCORE_RATING = 1;
export const MAX_SCORE_RATING = 5;

export const jobRubricCriterionInputSchema = z
  .object({
    id: z.string().uuid('Invalid rubric criterion ID').optional(),
    name: z
      .string()
      .trim()
      .min(2, 'Criterion name must be at least 2 characters')
      .max(80, 'Criterion name must be at most 80 characters'),
    description: z
      .string()
      .trim()
      .min(3, 'One-line description must be at least 3 characters')
      .max(240, 'One-line description must be at most 240 characters')
      .refine((v) => !/[\r\n]/.test(v), 'Description must be a single line'),
  })
  .strict();

export const putJobRubricSchema = z
  .object({
    criteria: z
      .array(jobRubricCriterionInputSchema)
      .max(MAX_RUBRIC_CRITERIA, 'Define at most 6 rubric criteria per job'),
  })
  .strict()
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    for (let i = 0; i < data.criteria.length; i += 1) {
      const normalized = data.criteria[i]!.name.trim().toLowerCase();
      if (seen.has(normalized)) {
        ctx.addIssue({
          code: 'custom',
          path: ['criteria', i, 'name'],
          message: 'Rubric criterion names must be unique',
        });
        break;
      }
      seen.add(normalized);
    }
  });

export const scorecardCriterionRatingInputSchema = z
  .object({
    criterionId: z.string().uuid('Select a valid rubric criterion'),
    score: z
      .number()
      .int('Rating must be a whole number from 1 to 5')
      .min(MIN_SCORE_RATING, 'Rating must be between 1 and 5')
      .max(MAX_SCORE_RATING, 'Rating must be between 1 and 5'),
  })
  .strict();

export const upsertInterviewScorecardSchema = z
  .object({
    ratings: z
      .array(scorecardCriterionRatingInputSchema)
      .min(1, 'Rate at least one rubric criterion')
      .max(MAX_RUBRIC_CRITERIA, 'Scorecard supports at most 6 criteria'),
    notes: z
      .string()
      .trim()
      .min(3, 'Enter a short note (at least 3 characters)')
      .max(2000, 'Scorecard note must be at most 2000 characters'),
  })
  .strict()
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    for (let i = 0; i < data.ratings.length; i += 1) {
      const id = data.ratings[i]!.criterionId;
      if (seen.has(id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['ratings', i, 'criterionId'],
          message: 'Duplicate rubric criterion rating',
        });
        break;
      }
      seen.add(id);
    }
  });

export type JobRubricCriterionInput = z.infer<typeof jobRubricCriterionInputSchema>;
export type PutJobRubricInput = z.infer<typeof putJobRubricSchema>;
export type ScorecardCriterionRatingInput = z.infer<typeof scorecardCriterionRatingInputSchema>;
export type UpsertInterviewScorecardInput = z.infer<typeof upsertInterviewScorecardSchema>;
