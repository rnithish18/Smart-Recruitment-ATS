import { z } from 'zod';
import { EmploymentTypeSchema, WorkModeSchema } from '../enums.js';

const optionalPositiveInt = z.preprocess(
  (val) => (val === '' || val === null || val === undefined ? null : val),
  z.coerce.number().int().positive('Number must be greater than 0').nullable().optional(),
);

const optionalCurrency = z.preprocess(
  (val) => (val === '' || val === null || val === undefined ? null : val),
  z.string().trim().min(3).max(8).nullable().optional(),
);

const optionalNonNegativeYears = z.preprocess(
  (val) => (val === '' || val === null || val === undefined ? null : val),
  z.coerce.number().int().min(0).max(50).nullable().optional(),
);

const jobSkillsArray = z.array(z.string().trim().min(1).max(50)).max(30);

const optionalClosingDate = z.preprocess(
  (val) => {
    if (val === '' || val === null || val === undefined) return null;
    if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim())) {
      return `${val.trim()}T23:59:59.000Z`;
    }
    return val;
  },
  z.string().datetime({ offset: true }).nullable().optional(),
);

export interface ClosingCountdown {
  label: string;
  daysRemaining: number;
  isClosingSoon: boolean;
  isExpired: boolean;
}

export function formatClosingCountdown(
  closingAt: string | Date | null | undefined,
  now: Date = new Date(),
): ClosingCountdown | null {
  if (!closingAt) return null;
  const target = closingAt instanceof Date ? closingAt : new Date(closingAt);
  if (Number.isNaN(target.getTime())) return null;

  const diffMs = target.getTime() - now.getTime();
  if (diffMs < 0) {
    return {
      label: 'Closing date passed',
      daysRemaining: -1,
      isClosingSoon: false,
      isExpired: true,
    };
  }

  const daysRemaining = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
  const label =
    daysRemaining === 1 ? 'Closes in 1 day' : `Closes in ${daysRemaining} days`;
  return {
    label,
    daysRemaining,
    isClosingSoon: daysRemaining <= 7,
    isExpired: false,
  };
}

export const createJobSchema = z
  .object({
    title: z.string().trim().min(2, 'Enter a job title').max(160),
    department: z.string().trim().min(2, 'Enter a department').max(100),
    location: z.string().trim().min(2, 'Enter a location').max(120),
    workMode: WorkModeSchema,
    employmentType: EmploymentTypeSchema,
    description: z.string().trim().min(20, 'Enter at least 20 characters').max(10000),
    requirements: z.string().trim().min(10, 'Enter at least 10 characters').max(10000),
    skills: jobSkillsArray.default([]),
    minExperienceYears: optionalNonNegativeYears,
    salaryMin: optionalPositiveInt,
    salaryMax: optionalPositiveInt,
    salaryCurrency: optionalCurrency,
    openingsCount: z.coerce.number().int().min(1).max(500).default(1),
    closingAt: optionalClosingDate,
  })
  .strict()
  .refine(
    (data) => {
      if (data.salaryMin != null && data.salaryMax != null) {
        return data.salaryMax >= data.salaryMin;
      }
      return true;
    },
    {
      message: 'Maximum salary must be greater than or equal to minimum salary',
      path: ['salaryMax'],
    },
  );

export const updateJobSchema = z
  .object({
    title: z.string().trim().min(2).max(160).optional(),
    department: z.string().trim().min(2).max(100).optional(),
    location: z.string().trim().min(2).max(120).optional(),
    workMode: WorkModeSchema.optional(),
    employmentType: EmploymentTypeSchema.optional(),
    description: z.string().trim().min(20).max(10000).optional(),
    requirements: z.string().trim().min(10).max(10000).optional(),
    skills: jobSkillsArray.optional(),
    minExperienceYears: optionalNonNegativeYears,
    salaryMin: optionalPositiveInt,
    salaryMax: optionalPositiveInt,
    salaryCurrency: optionalCurrency,
    openingsCount: z.coerce.number().int().min(1).max(500).optional(),
    closingAt: optionalClosingDate,
  })
  .strict();

export type CreateJobInput = z.infer<typeof createJobSchema>;
export type UpdateJobInput = z.infer<typeof updateJobSchema>;
