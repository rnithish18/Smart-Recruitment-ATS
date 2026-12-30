import './zodCompat.js';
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

export const InterviewSlotBatchStatusSchema = z.enum([
  'OPEN',
  'CONFIRMED',
  'NEW_TIMES_REQUESTED',
  'EXPIRED',
  'CANCELLED',
]);
export type InterviewSlotBatchStatus = z.infer<typeof InterviewSlotBatchStatusSchema>;

export const InterviewSlotOptionStatusSchema = z.enum([
  'AVAILABLE',
  'SELECTED',
  'EXPIRED',
  'CANCELLED',
]);
export type InterviewSlotOptionStatus = z.infer<typeof InterviewSlotOptionStatusSchema>;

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

export const ThemePreferenceSchema = z.enum(['light', 'dark']);
export type ThemePreference = z.infer<typeof ThemePreferenceSchema>;

export const TextScaleSchema = z.enum(['standard', 'large', 'larger']);
export type TextScale = z.infer<typeof TextScaleSchema>;

export const NotificationEventTypeSchema = z.enum([
  'APPLICATION_RECEIVED',
  'APPLICATION_REJECTED',
  'INTERVIEW_SCHEDULED',
  'INTERVIEW_RESCHEDULED',
  'INTERVIEW_CANCELLED',
  'OFFER_ISSUED',
]);
export type NotificationEventType = z.infer<typeof NotificationEventTypeSchema>;

export const NOTIFICATION_EVENT_LABELS: Record<NotificationEventType, { label: string; description: string }> = {
  APPLICATION_RECEIVED: {
    label: 'Application confirmation',
    description: 'Email confirmation when you submit an application.',
  },
  APPLICATION_REJECTED: {
    label: 'Application outcome updates',
    description: 'Neutral update when a hiring team closes your application.',
  },
  INTERVIEW_SCHEDULED: {
    label: 'Interview scheduled',
    description: 'Calendar time and location when a new interview is booked.',
  },
  INTERVIEW_RESCHEDULED: {
    label: 'Interview rescheduled',
    description: 'Updates whenever an interview time or link changes.',
  },
  INTERVIEW_CANCELLED: {
    label: 'Interview cancelled',
    description: 'Notice when an upcoming interview is cancelled.',
  },
  OFFER_ISSUED: {
    label: 'Offer letter issued',
    description: 'Notification when an offer is ready for review.',
  },
};

export const InAppNotificationKindSchema = z.enum([
  'APPLICATION',
  'INTERVIEW',
  'OFFER',
  'JOB_ALERT',
  'CLOSING_SOON',
  'SYSTEM',
]);
export type InAppNotificationKind = z.infer<typeof InAppNotificationKindSchema>;

export const RejectionReasonCodeSchema = z.enum([
  'SKILLS_MISMATCH',
  'EXPERIENCE_GAP',
  'ROLE_FILLED',
  'COMPENSATION_ALIGNMENT',
  'WITHDREW_IN_PROCESS',
  'ASSESSMENT_NOT_CLEARED',
  'OTHER_INTERNAL',
]);
export type RejectionReasonCode = z.infer<typeof RejectionReasonCodeSchema>;

export const REJECTION_REASON_LABELS: Record<RejectionReasonCode, string> = {
  SKILLS_MISMATCH: 'Core technical or role skills did not align',
  EXPERIENCE_GAP: 'Experience level did not meet role criteria',
  ROLE_FILLED: 'Position filled or headcount closed',
  COMPENSATION_ALIGNMENT: 'Compensation expectations out of band',
  WITHDREW_IN_PROCESS: 'Candidate unavailable or unresponsive in process',
  ASSESSMENT_NOT_CLEARED: 'Interview or practical evaluation benchmark not met',
  OTHER_INTERNAL: 'Other internal hiring decision',
};
