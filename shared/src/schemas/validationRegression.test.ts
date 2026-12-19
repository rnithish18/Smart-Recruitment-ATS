import { describe, expect, it } from 'vitest';
import {
  acceptOfferSignatureSchema,
  assistantPromptSchema,
  candidateProfileSchema,
  createApiKeySchema,
  createAssessmentSchema,
  createInterviewSchema,
  createJobSchema,
  createOnboardingTaskSchema,
  createReferenceRequestSchema,
  createReferralSchema,
  csvJobImportPreviewSchema,
  loginSchema,
  registerSchema,
  rescheduleInterviewSchema,
  resumeBuilderSchema,
  submitApplicationSchema,
  submitAssessmentSchema,
  submitReferenceResponseSchema,
  updateCompanySchema,
  updateJobSchema,
  updateLanguageSchema,
  updateNotificationPreferencesSchema,
} from '../index.js';

const VALID_V4_UUID = '550e8400-e29b-41d4-a716-446655440000';
const NIL_UUID = '00000000-0000-0000-0000-000000000000';
const NON_RFC_HEX_UUID = '00000000-0000-0000-0000-000000000001';

describe('Zod 4 validation regression guardrails', () => {
  it('restores Zod 3 default Required messages across missing fields and enums', () => {
    const loginEmpty = loginSchema.safeParse({});
    expect(loginEmpty.success).toBe(false);
    if (!loginEmpty.success) {
      expect(loginEmpty.error.issues.map((i) => [i.path.join('.'), i.message])).toEqual([
        ['email', 'Required'],
        ['password', 'Required'],
      ]);
    }

    const langEmpty = updateLanguageSchema.safeParse({});
    expect(langEmpty.success).toBe(false);
    if (!langEmpty.success) {
      expect(langEmpty.error.issues[0]?.message).toBe('Required');
    }

    const jobEmpty = createJobSchema.safeParse({});
    expect(jobEmpty.success).toBe(false);
    if (!jobEmpty.success) {
      const workModeIssue = jobEmpty.error.issues.find((i) => i.path[0] === 'workMode');
      expect(workModeIssue?.message).toBe('Required');
    }
  });

  it('restores Zod 3 enum, strict unrecognized_keys, too_small, too_big, and type messages', () => {
    const badLang = updateLanguageSchema.safeParse({ language: 'fr' });
    expect(badLang.success).toBe(false);
    if (!badLang.success) {
      expect(badLang.error.issues[0]?.message).toBe(
        "Invalid enum value. Expected 'en' | 'hi', received 'fr'",
      );
    }

    const extraField = registerSchema.safeParse({
      email: 'asha@example.com',
      password: 'Password123!',
      fullName: 'Asha Rao',
      privacyAccepted: true,
      roleCode: 'ADMIN',
    });
    expect(extraField.success).toBe(false);
    if (!extraField.success) {
      expect(extraField.error.issues[0]?.message).toBe(
        "Unrecognized key(s) in object: 'roleCode'",
      );
    }

    const apiKeyBad = createApiKeySchema.safeParse({
      name: 'CI',
      scopes: [],
      rateLimitPerMin: 5,
      expiresInDays: 10.5,
    });
    expect(apiKeyBad.success).toBe(false);
    if (!apiKeyBad.success) {
      expect(apiKeyBad.error.issues.map((i) => [i.path.join('.'), i.message])).toEqual([
        ['scopes', 'Select at least one scope'],
        ['rateLimitPerMin', 'Number must be greater than or equal to 10'],
        ['expiresInDays', 'Expected integer, received float'],
      ]);
    }

    const emptyPrefs = updateNotificationPreferencesSchema.safeParse({ preferences: [] });
    expect(emptyPrefs.success).toBe(false);
    if (!emptyPrefs.success) {
      expect(emptyPrefs.error.issues[0]?.message).toBe('Array must contain at least 1 element(s)');
    }

    const companyBad = updateCompanySchema.safeParse({
      name: 'A',
      timeZone: 'U',
      currency: 'U',
    });
    expect(companyBad.success).toBe(false);
    if (!companyBad.success) {
      expect(companyBad.error.issues.map((i) => i.message)).toEqual([
        'String must contain at least 2 character(s)',
        'String must contain at least 2 character(s)',
        'String must contain at least 3 character(s)',
      ]);
    }
  });

  it('prevents regex syntax leaks on pattern mismatches and keeps Zod 3 format labels', () => {
    const onboarding = createOnboardingTaskSchema.safeParse({
      title: 'Upload ID',
      ownerType: 'CANDIDATE',
      dueDate: '31-12-2026',
    });
    expect(onboarding.success).toBe(false);
    if (!onboarding.success) {
      expect(onboarding.error.issues[0]?.message).toBe('Invalid');
      expect(onboarding.error.issues[0]?.message).not.toContain('^\\d');
    }

    const builder = resumeBuilderSchema.safeParse({
      template: 'classic',
      fullName: 'Asha Rao',
      email: 'bad-email',
      city: 'Bengaluru',
      headline: 'Engineer',
      summary: 'Experienced backend systems engineer.',
      skills: ['TypeScript'],
      links: [{ label: 'Site', url: 'not-url' }],
    });
    expect(builder.success).toBe(false);
    if (!builder.success) {
      expect(builder.error.issues.map((i) => [i.path.join('.'), i.message])).toEqual([
        ['email', 'Invalid email'],
        ['links.0.url', 'Invalid url'],
      ]);
    }

    const interviewBadDt = createInterviewSchema.safeParse({
      applicationId: 'not-uuid',
      title: 'Screen',
      type: 'VIDEO',
      startsAt: '2027-01-10T10:00:00Z',
      endsAt: 'bad-date',
      timeZone: 'UTC',
      locationOrLink: 'Room 1',
      participantIds: [VALID_V4_UUID],
    });
    expect(interviewBadDt.success).toBe(false);
    if (!interviewBadDt.success) {
      expect(interviewBadDt.error.issues.map((i) => [i.path.join('.'), i.message])).toEqual([
        ['applicationId', 'Invalid uuid'],
        ['endsAt', 'Enter a valid end time'],
      ]);
    }

    const rescheduleBadDt = rescheduleInterviewSchema.safeParse({ startsAt: 'bad-date' });
    expect(rescheduleBadDt.success).toBe(false);
    if (!rescheduleBadDt.success) {
      expect(rescheduleBadDt.error.issues[0]?.message).toBe('Invalid datetime');
    }
  });

  it('never reflects oversized strings in invalid enum error messages', () => {
    const oversizedSecret = `SECRET_ENUM_${'x'.repeat(200)}`;
    const bad = createJobSchema.safeParse({
      title: 'Backend Engineer',
      department: 'Engineering',
      location: 'Bengaluru',
      workMode: oversizedSecret,
      employmentType: 'FULL_TIME',
      description: 'At least twenty chars for job description.',
      requirements: 'At least ten chars.',
    });
    expect(bad.success).toBe(false);
    if (!bad.success) {
      expect(bad.error.issues[0]?.message).not.toContain('SECRET_ENUM_');
      expect(bad.error.issues[0]?.message).toContain('<oversized>');
    }
  });

  it('preserves custom z.literal, coerce, nested array paths, and refine/superRefine messages', () => {
    const regFalse = registerSchema.safeParse({
      email: 'asha@example.com',
      password: 'Password123!',
      fullName: 'Asha Rao',
      privacyAccepted: false,
    });
    expect(regFalse.success).toBe(false);
    if (!regFalse.success) {
      expect(regFalse.error.issues[0]?.message).toBe(
        'Accept the privacy notice to create an account',
      );
    }

    const offerBad = acceptOfferSignatureSchema.safeParse({
      typedName: 'Asha Rao',
      acknowledged: false,
    });
    expect(offerBad.success).toBe(false);
    if (!offerBad.success) {
      expect(offerBad.error.issues[0]?.message).toBe(
        'Confirm your typed electronic signature before accepting the offer',
      );
    }

    const refBad = createReferralSchema.safeParse({
      jobId: VALID_V4_UUID,
      referredName: 'Karan Mehta',
      referredEmail: 'karan@example.com',
      relationship: 'Former colleague',
      consentConfirmed: false,
    });
    expect(refBad.success).toBe(false);
    if (!refBad.success) {
      expect(refBad.error.issues[0]?.message).toBe(
        'Confirm that your contact agreed to be referred',
      );
    }

    const refRespBad = submitReferenceResponseSchema.safeParse({
      feedbackText: 'Reliable engineer with clean delivery record.',
      consentConfirmed: false,
    });
    expect(refRespBad.success).toBe(false);
    if (!refRespBad.success) {
      expect(refRespBad.error.issues[0]?.message).toBe(
        'Confirm consent to share your feedback with the hiring company',
      );
    }

    const prefBad = updateNotificationPreferencesSchema.safeParse({
      preferences: [{ eventType: 'UNKNOWN', enabled: true }],
    });
    expect(prefBad.success).toBe(false);
    if (!prefBad.success) {
      expect(prefBad.error.issues[0]?.path.join('.')).toBe('preferences.0.eventType');
    }

    const assessmentBad = createAssessmentSchema.safeParse({
      title: 'Quiz',
      questions: [{ prompt: 'Select right answer', options: ['A', 'B'], correctOptionIndex: 4 }],
    });
    expect(assessmentBad.success).toBe(false);
    if (!assessmentBad.success) {
      expect(assessmentBad.error.issues[0]?.path.join('.')).toBe('questions.0.correctOptionIndex');
      expect(assessmentBad.error.issues[0]?.message).toBe(
        'Correct option index must match one of the answer choices',
      );
    }

    const profileBadCoerce = candidateProfileSchema.safeParse({
      fullName: 'Asha Rao',
      city: 'Bengaluru',
      headline: 'Backend Engineer',
      yearsExperience: 'abc',
      skills: ['TypeScript'],
    });
    expect(profileBadCoerce.success).toBe(false);
    if (!profileBadCoerce.success) {
      expect(profileBadCoerce.error.issues[0]?.message).toBe('Expected number, received nan');
    }
  });

  it('keeps intentional Zod 4 improvements: partial updateJobSchema preserves omitted keys and uuid() enforces RFC 4122', () => {
    const partial = updateJobSchema.parse({ title: 'Updated Role Title' });
    expect(partial).toEqual({ title: 'Updated Role Title' });
    expect('salaryMin' in partial).toBe(false);
    expect('closingAt' in partial).toBe(false);

    const cleared = updateJobSchema.parse({ salaryMin: '', closingAt: '' });
    expect(cleared).toEqual({ salaryMin: null, closingAt: null });

    expect(submitApplicationSchema.safeParse({ resumeId: VALID_V4_UUID }).success).toBe(true);
    expect(submitApplicationSchema.safeParse({ resumeId: NIL_UUID }).success).toBe(true);
    expect(submitApplicationSchema.safeParse({ resumeId: NON_RFC_HEX_UUID }).success).toBe(false);
    expect(submitAssessmentSchema.safeParse({ answers: [0] }).success).toBe(true);
    expect(createReferenceRequestSchema.safeParse({
      refereeName: 'Ananya',
      refereeEmail: 'ananya@example.com',
      relationship: 'Tech Lead',
    }).success).toBe(true);
    expect(csvJobImportPreviewSchema.safeParse({ csvText: 'h1\nv1' }).success).toBe(true);
    expect(assistantPromptSchema.safeParse({ content: 'Status?', jobId: VALID_V4_UUID }).success).toBe(true);
  });
});
