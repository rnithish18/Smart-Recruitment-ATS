import '../zodCompat.js';
import { z } from 'zod';

export const LanguageCodeSchema = z.enum(['en', 'hi']);
export type LanguageCode = z.infer<typeof LanguageCodeSchema>;

export const updateLanguageSchema = z
  .object({
    language: LanguageCodeSchema,
  })
  .strict();

export const REFERRAL_RELATIONSHIPS = [
  'Former colleague',
  'Classmate',
  'Project teammate',
  'Professional contact',
] as const;

export const ReferralRelationshipSchema = z.enum(REFERRAL_RELATIONSHIPS);
export type ReferralRelationship = z.infer<typeof ReferralRelationshipSchema>;

export const ReferralStatusSchema = z.enum(['SUBMITTED', 'APPLIED', 'HIRED', 'WITHDRAWN']);
export type ReferralStatus = z.infer<typeof ReferralStatusSchema>;

export const createReferralSchema = z
  .object({
    jobId: z.string().uuid('Select a valid open job'),
    referredName: z.string().trim().min(2, 'Enter the person name').max(120),
    referredEmail: z.string().trim().email('Enter a valid email address').max(255),
    relationship: ReferralRelationshipSchema,
    note: z.string().trim().max(500).optional(),
    consentConfirmed: z.literal(true, {
      error: 'Confirm that your contact agreed to be referred',
    }),
  })
  .strict();

export type CreateReferralInput = z.infer<typeof createReferralSchema>;

export const API_KEY_SCOPES = ['jobs:read', 'feed:read'] as const;
export const ApiKeyScopeSchema = z.enum(API_KEY_SCOPES);
export type ApiKeyScope = z.infer<typeof ApiKeyScopeSchema>;

export const createApiKeySchema = z
  .object({
    name: z.string().trim().min(2, 'Enter a key label').max(100),
    scopes: z.array(ApiKeyScopeSchema).min(1, 'Select at least one scope').max(2),
    rateLimitPerMin: z.number().int().min(10).max(600).default(60),
    expiresInDays: z.number().int().min(1).max(365).nullable().optional(),
  })
  .strict();

export type CreateApiKeyInput = z.infer<typeof createApiKeySchema>;

export const csvJobImportPreviewSchema = z
  .object({
    csvText: z
      .string()
      .trim()
      .min(1, 'Provide CSV rows to preview')
      .max(200_000, 'CSV input cannot exceed 200 KB'),
  })
  .strict();

export const csvJobImportCommitSchema = z
  .object({
    csvText: z
      .string()
      .trim()
      .min(1, 'Provide CSV rows to import')
      .max(200_000, 'CSV input cannot exceed 200 KB'),
    skipInvalid: z.boolean().default(false),
  })
  .strict();
