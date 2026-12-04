import { describe, expect, it } from 'vitest';
import {
  buildCareerDnaAnalysis,
  buildCareerPathRecommendation,
  buildCoverLetterDraft,
  companyVerificationSchema,
  coverLetterSchema,
  createApplicationMessageSchema,
  jobApprovalDecisionSchema,
  reportApplicationMessageSchema,
  resumeBuilderSchema,
} from '../index.js';

describe('Level 3 static career helpers and schemas', () => {
  it('builds deterministic cover letter draft from profile and optional job (#18)', () => {
    const draft = buildCoverLetterDraft({
      fullName: 'Asha Nair',
      city: 'Bengaluru',
      headline: 'Backend Engineer',
      yearsExperience: 4,
      skills: ['TypeScript', 'PostgreSQL', 'Node.js'],
      job: {
        title: 'Platform Engineer',
        companyName: 'Tidewell Technologies',
        skills: ['TypeScript', 'PostgreSQL'],
      },
    });
    expect(draft.title).toContain('Platform Engineer');
    expect(draft.content).toContain('Asha Nair');
    expect(draft.content).toContain('Tidewell Technologies');
    expect(draft.content).toContain('TypeScript, PostgreSQL');

    expect(
      coverLetterSchema.safeParse({ title: draft.title, content: draft.content, jobId: null }).success,
    ).toBe(true);
  });

  it('computes Career DNA radar dimensions and role alignment from skills (#19)', () => {
    const emptyDna = buildCareerDnaAnalysis({ skills: [] });
    expect(emptyDna.hasSkills).toBe(false);

    const dna = buildCareerDnaAnalysis({
      skills: ['React', 'TypeScript', 'Playwright', 'PostgreSQL', 'Node.js'],
      yearsExperience: 3,
    });
    expect(dna.hasSkills).toBe(true);
    expect(dna.dimensions).toHaveLength(6);
    expect(dna.bestFitRoles).toHaveLength(3);
    expect(dna.bestFitRoles[0]!.alignmentPercent).toBeGreaterThan(0);
  });

  it('recommends static Career Path ladders with covered vs missing skills (#20)', () => {
    const pathResult = buildCareerPathRecommendation({
      headline: 'QA Analyst',
      skills: ['Testing', 'Playwright', 'TypeScript'],
      yearsExperience: 2,
    });
    expect(pathResult.recommendedTrackId).toBe('quality-reliability');
    const qaTrack = pathResult.tracks.find((t) => t.id === 'quality-reliability')!;
    expect(qaTrack.nextStep).not.toBeNull();
    expect(qaTrack.nextStep!.missingSkills.length).toBeGreaterThan(0);
  });

  it('validates strict schemas for Resume Builder, Approvals, and Messaging (#21, #23, #24)', () => {
    expect(
      resumeBuilderSchema.safeParse({
        template: 'classic',
        fullName: 'Asha Nair',
        email: 'asha@example.com',
        city: 'Bengaluru',
        headline: 'Full-Stack Developer',
        summary: 'Backend and TypeScript developer building reliable web systems.',
        skills: ['TypeScript', 'PostgreSQL'],
        experience: [
          { role: 'Engineer', company: 'Tidewell', duration: '2022–2025', highlights: 'Built REST APIs' },
        ],
        education: [{ degree: 'B.Tech CS', institution: 'NIT', year: '2022' }],
        links: [{ label: 'GitHub', url: 'https://github.com/asha' }],
      }).success,
    ).toBe(true);

    expect(
      companyVerificationSchema.safeParse({ status: 'VERIFIED', note: 'Verified legal registration' }).success,
    ).toBe(true);
    expect(
      jobApprovalDecisionSchema.safeParse({ status: 'CHANGES_REQUESTED', note: 'Clarify location details' }).success,
    ).toBe(true);
    expect(
      createApplicationMessageSchema.safeParse({ body: 'Hi, when works for an intro call?' }).success,
    ).toBe(true);
    expect(
      reportApplicationMessageSchema.safeParse({ reason: 'Inappropriate message' }).success,
    ).toBe(true);
    expect(createApplicationMessageSchema.safeParse({ body: 'ok', extraField: 1 }).success).toBe(false);
  });
});
