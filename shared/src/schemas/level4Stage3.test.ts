import { describe, expect, it } from 'vitest';
import {
  AI_GENERATED_NOTICE,
  aiCoverLetterDraftSchema,
  aiJobDescriptionDraftSchema,
  aiMockInterviewSchema,
  aiResumeSuggestionsSchema,
  assistantPromptSchema,
} from '../index.js';

describe('Level 4 Stage 3 AI schemas', () => {
  it('requires explicit aiConsent when useAi is requested in Career assistant prompt', () => {
    expect(
      assistantPromptSchema.safeParse({
        content: 'What skills am I missing?',
      }).success,
    ).toBe(true);

    expect(
      assistantPromptSchema.safeParse({
        content: 'Review my backend skills',
        useAi: true,
        aiConsent: false,
      }).success,
    ).toBe(false);

    expect(
      assistantPromptSchema.safeParse({
        content: 'Review my backend skills',
        useAi: true,
        aiConsent: true,
      }).success,
    ).toBe(true);
  });

  it('requires consent across candidate resume suggestions, cover letter, and mock questions', () => {
    expect(
      aiResumeSuggestionsSchema.safeParse({
        targetRole: 'Backend Engineer',
        aiConsent: false,
      }).success,
    ).toBe(false);

    expect(
      aiResumeSuggestionsSchema.safeParse({
        targetRole: 'Backend Engineer',
        aiConsent: true,
      }).success,
    ).toBe(true);

    expect(
      aiCoverLetterDraftSchema.safeParse({
        aiConsent: true,
      }).success,
    ).toBe(false);

    expect(
      aiCoverLetterDraftSchema.safeParse({
        targetTitle: 'Backend Engineer',
        tone: 'concise',
        aiConsent: true,
      }).success,
    ).toBe(true);

    expect(
      aiMockInterviewSchema.safeParse({
        targetRole: 'Backend Engineer',
        count: 4,
        aiConsent: true,
      }).success,
    ).toBe(true);
  });

  it('enforces strict role-only schema on HR job description drafts (rejecting candidate fields)', () => {
    const withCandidateField = aiJobDescriptionDraftSchema.safeParse({
      title: 'Backend Engineer',
      department: 'Platform',
      location: 'Bengaluru',
      candidateId: '00000000-0000-0000-0000-000000000001',
      aiConsent: true,
    });
    expect(withCandidateField.success).toBe(false);

    const valid = aiJobDescriptionDraftSchema.safeParse({
      title: 'Backend Engineer',
      department: 'Platform',
      location: 'Bengaluru',
      skills: ['TypeScript', 'PostgreSQL'],
      aiConsent: true,
    });
    expect(valid.success).toBe(true);
    expect(AI_GENERATED_NOTICE).toBe('AI-generated. Check before using.');
  });
});
