import { describe, expect, it } from 'vitest';
import {
  acceptOfferSignatureSchema,
  createAssessmentSchema,
  createReferenceRequestSchema,
  saveTalentPoolEntrySchema,
  submitAssessmentSchema,
  submitReferenceResponseSchema,
  talentPoolOptInSchema,
} from './level4Stage2';

describe('level 4 stage 2 shared schemas', () => {
  it('validates talent pool opt-in and save entry payloads', () => {
    expect(talentPoolOptInSchema.safeParse({ talentPoolOptIn: true }).success).toBe(true);
    expect(
      saveTalentPoolEntrySchema.safeParse({
        candidateId: '11111111-1111-4111-8111-111111111111',
        tags: ['Backend', 'TypeScript'],
        notes: 'Strong system design experience.',
      }).success,
    ).toBe(true);
  });

  it('requires typed name and explicit acknowledgment on offer e-signature', () => {
    expect(
      acceptOfferSignatureSchema.safeParse({
        typedName: 'Asha Nair',
        acknowledged: true,
      }).success,
    ).toBe(true);
    expect(
      acceptOfferSignatureSchema.safeParse({
        typedName: 'A',
        acknowledged: true,
      }).success,
    ).toBe(false);
    expect(
      acceptOfferSignatureSchema.safeParse({
        typedName: 'Asha Nair',
        acknowledged: false,
      }).success,
    ).toBe(false);
  });

  it('validates MCQ assessments bounds and submission answers', () => {
    const valid = createAssessmentSchema.safeParse({
      title: 'Backend Fundamentals Check',
      questions: [
        {
          prompt: 'Which HTTP status code indicates an unauthenticated request?',
          options: ['401', '403', '404'],
          correctOptionIndex: 0,
          points: 2,
        },
      ],
    });
    expect(valid.success).toBe(true);

    const outOfBounds = createAssessmentSchema.safeParse({
      title: 'Invalid Key Assessment',
      questions: [
        {
          prompt: 'Which index is valid?',
          options: ['A', 'B'],
          correctOptionIndex: 3,
          points: 1,
        },
      ],
    });
    expect(outOfBounds.success).toBe(false);

    expect(submitAssessmentSchema.safeParse({ answers: [0, 1] }).success).toBe(true);
  });

  it('requires referee consent on reference submission', () => {
    expect(
      createReferenceRequestSchema.safeParse({
        refereeName: 'Suresh Menon',
        refereeEmail: 'suresh@example.org',
        relationship: 'Engineering Manager',
        expiresInDays: 7,
      }).success,
    ).toBe(true);

    expect(
      submitReferenceResponseSchema.safeParse({
        feedbackText: 'Reliable engineering partner on production APIs.',
        consentConfirmed: true,
      }).success,
    ).toBe(true);

    expect(
      submitReferenceResponseSchema.safeParse({
        feedbackText: 'Reliable engineering partner on production APIs.',
        consentConfirmed: false,
      }).success,
    ).toBe(false);
  });
});
