import { z } from 'zod';

export const RoleCodeSchema = z.enum(['ADMIN', 'HR', 'CANDIDATE']);
export type RoleCode = z.infer<typeof RoleCodeSchema>;

export const JobStatusSchema = z.enum(['DRAFT', 'PUBLISHED', 'CLOSED', 'ARCHIVED']);
export type JobStatus = z.infer<typeof JobStatusSchema>;

export const WorkModeSchema = z.enum(['ONSITE', 'HYBRID', 'REMOTE']);
export type WorkMode = z.infer<typeof WorkModeSchema>;

export const EmploymentTypeSchema = z.enum([
  'FULL_TIME',
  'PART_TIME',
  'CONTRACT',
  'INTERNSHIP',
]);
export type EmploymentType = z.infer<typeof EmploymentTypeSchema>;

export const ApplicationStatusSchema = z.enum([
  'APPLIED',
  'SCREENING',
  'INTERVIEW',
  'SELECTED',
  'OFFERED',
  'HIRED',
  'REJECTED',
  'WITHDRAWN',
]);
export type ApplicationStatus = z.infer<typeof ApplicationStatusSchema>;

export const InterviewTypeSchema = z.enum(['PHONE', 'VIDEO', 'ONSITE']);
export type InterviewType = z.infer<typeof InterviewTypeSchema>;

export const InterviewStatusSchema = z.enum(['SCHEDULED', 'COMPLETED', 'CANCELLED']);
export type InterviewStatus = z.infer<typeof InterviewStatusSchema>;

export const RecommendationSchema = z.enum(['STRONG_YES', 'YES', 'NO', 'STRONG_NO']);
export type Recommendation = z.infer<typeof RecommendationSchema>;

export const OfferTemplateStatusSchema = z.enum(['DRAFT', 'APPROVED']);
export type OfferTemplateStatus = z.infer<typeof OfferTemplateStatusSchema>;

export const OfferStatusSchema = z.enum(['DRAFT', 'ISSUED', 'ACCEPTED', 'DECLINED']);
export type OfferStatus = z.infer<typeof OfferStatusSchema>;

export const NotificationStatusSchema = z.enum(['PENDING', 'SENT', 'FAILED', 'SIMULATED']);
export type NotificationStatus = z.infer<typeof NotificationStatusSchema>;

export const OnboardingTaskStatusSchema = z.enum(['PENDING', 'DONE']);
export type OnboardingTaskStatus = z.infer<typeof OnboardingTaskStatusSchema>;

export const OnboardingOwnerTypeSchema = z.enum(['CANDIDATE', 'HR']);
export type OnboardingOwnerType = z.infer<typeof OnboardingOwnerTypeSchema>;
