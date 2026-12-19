import '../zodCompat.js';
import { z } from 'zod';

export const CompanyVerificationStatusSchema = z.enum([
  'UNVERIFIED',
  'PENDING',
  'VERIFIED',
  'ACTION_REQUIRED',
]);
export type CompanyVerificationStatus = z.infer<typeof CompanyVerificationStatusSchema>;

export const COMPANY_VERIFICATION_LABELS: Record<CompanyVerificationStatus, string> = {
  UNVERIFIED: 'Unverified',
  PENDING: 'Pending review',
  VERIFIED: 'Verified',
  ACTION_REQUIRED: 'Action required',
};

export const JobApprovalStatusSchema = z.enum([
  'APPROVED',
  'PENDING_REVIEW',
  'CHANGES_REQUESTED',
]);
export type JobApprovalStatus = z.infer<typeof JobApprovalStatusSchema>;

export const JOB_APPROVAL_LABELS: Record<JobApprovalStatus, string> = {
  APPROVED: 'Approved',
  PENDING_REVIEW: 'Pending admin review',
  CHANGES_REQUESTED: 'Changes requested',
};

export const coverLetterSchema = z
  .object({
    title: z.string().trim().min(2, 'Enter a cover letter title').max(140),
    jobId: z.string().uuid().nullable().optional(),
    content: z.string().trim().min(20, 'Cover letter must be at least 20 characters').max(4000),
  })
  .strict();

export const resumeBuilderExperienceSchema = z
  .object({
    role: z.string().trim().min(2).max(120),
    company: z.string().trim().min(2).max(120),
    duration: z.string().trim().min(2).max(80),
    highlights: z.string().trim().min(5).max(800),
  })
  .strict();

export const resumeBuilderEducationSchema = z
  .object({
    degree: z.string().trim().min(2).max(140),
    institution: z.string().trim().min(2).max(140),
    year: z.string().trim().min(2).max(40),
  })
  .strict();

export const resumeBuilderLinkSchema = z
  .object({
    label: z.string().trim().min(1).max(40),
    url: z.string().trim().url().max(200),
  })
  .strict();

export const resumeBuilderSchema = z
  .object({
    template: z.enum(['classic', 'compact']),
    fullName: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(255),
    phone: z.string().trim().max(32).nullable().optional(),
    city: z.string().trim().min(2).max(100),
    headline: z.string().trim().min(3).max(180),
    summary: z.string().trim().min(10, 'Write a short 1-3 line summary').max(1000),
    skills: z.array(z.string().trim().min(1).max(50)).min(1).max(25),
    experience: z.array(resumeBuilderExperienceSchema).max(8).default([]),
    education: z.array(resumeBuilderEducationSchema).max(6).default([]),
    links: z.array(resumeBuilderLinkSchema).max(6).default([]),
  })
  .strict();

export const companyVerificationSchema = z
  .object({
    status: CompanyVerificationStatusSchema,
    note: z.string().trim().min(3, 'Provide a verification note').max(500),
  })
  .strict();

export const jobApprovalDecisionSchema = z
  .object({
    status: z.enum(['APPROVED', 'CHANGES_REQUESTED']),
    note: z.string().trim().min(3, 'Provide an approval decision note').max(500),
  })
  .strict();

export const createApplicationMessageSchema = z
  .object({
    body: z.string().trim().min(1, 'Enter a message').max(2000, 'Message cannot exceed 2000 characters'),
  })
  .strict();

export const reportApplicationMessageSchema = z
  .object({
    reason: z.string().trim().min(3, 'Explain why you are reporting this message').max(500),
  })
  .strict();

export type CoverLetterInput = z.infer<typeof coverLetterSchema>;
export type ResumeBuilderInput = z.infer<typeof resumeBuilderSchema>;
export type CompanyVerificationInput = z.infer<typeof companyVerificationSchema>;
export type JobApprovalDecisionInput = z.infer<typeof jobApprovalDecisionSchema>;
export type CreateApplicationMessageInput = z.infer<typeof createApplicationMessageSchema>;
export type ReportApplicationMessageInput = z.infer<typeof reportApplicationMessageSchema>;
