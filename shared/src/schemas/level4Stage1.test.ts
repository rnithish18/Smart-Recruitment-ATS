import { describe, expect, it } from 'vitest';
import {
  createApiKeySchema,
  createReferralSchema,
  csvJobImportCommitSchema,
  csvJobImportPreviewSchema,
  updateLanguageSchema,
} from './level4Stage1';

describe('level 4 stage 1 shared schemas', () => {
  it('validates language preference codes', () => {
    expect(updateLanguageSchema.safeParse({ language: 'en' }).success).toBe(true);
    expect(updateLanguageSchema.safeParse({ language: 'hi' }).success).toBe(true);
    expect(updateLanguageSchema.safeParse({ language: 'fr' }).success).toBe(false);
  });

  it('requires explicit consent when submitting a candidate referral', () => {
    const valid = createReferralSchema.safeParse({
      jobId: '11111111-1111-4111-8111-111111111111',
      referredName: 'Kiran Nair',
      referredEmail: 'kiran@example.org',
      relationship: 'Former colleague',
      note: 'Worked together on distributed payment services.',
      consentConfirmed: true,
    });
    expect(valid.success).toBe(true);

    const missingConsent = createReferralSchema.safeParse({
      jobId: '11111111-1111-4111-8111-111111111111',
      referredName: 'Kiran Nair',
      referredEmail: 'kiran@example.org',
      relationship: 'Former colleague',
      consentConfirmed: false,
    });
    expect(missingConsent.success).toBe(false);
  });

  it('validates read-only API key scopes and rate limits', () => {
    const valid = createApiKeySchema.safeParse({
      name: 'Career Site Sync',
      scopes: ['jobs:read', 'feed:read'],
      rateLimitPerMin: 60,
    });
    expect(valid.success).toBe(true);

    const emptyScopes = createApiKeySchema.safeParse({
      name: 'Career Site Sync',
      scopes: [],
      rateLimitPerMin: 60,
    });
    expect(emptyScopes.success).toBe(false);

    const badLimit = createApiKeySchema.safeParse({
      name: 'Career Site Sync',
      scopes: ['jobs:read'],
      rateLimitPerMin: 900,
    });
    expect(badLimit.success).toBe(false);
  });

  it('validates CSV job import preview and commit payloads', () => {
    expect(csvJobImportPreviewSchema.safeParse({ csvText: 'title,department\nEng,Core' }).success).toBe(true);
    expect(csvJobImportPreviewSchema.safeParse({ csvText: '' }).success).toBe(false);
    expect(
      csvJobImportCommitSchema.safeParse({
        csvText: 'title,department\nEng,Core',
        skipInvalid: true,
      }).success,
    ).toBe(true);
  });
});
