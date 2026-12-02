import { describe, expect, it } from 'vitest';
import { analyzeResumeText, RESUME_CHECK_DISCLAIMER } from './resumeCheck.js';

describe('analyzeResumeText', () => {
  it('passes core checklist items when resume text contains contact details, sections, bullets, and target length', () => {
    const filler = Array.from({ length: 130 }, (_, i) => `project${i}`).join(' ');
    const text = `
      Asha Nair
      asha.nair@example.com | +91-9800000010

      EXPERIENCE
      - Built REST APIs with Node.js and TypeScript backed by PostgreSQL.
      - Maintained reliable testing pipelines.
      ${filler}

      EDUCATION
      Bachelor of Engineering in Computer Science

      SKILLS
      Node.js, TypeScript, PostgreSQL
    `;

    const result = analyzeResumeText(text, {
      profileSkills: ['Node.js', 'Docker'],
      jobTitle: 'Senior Backend Engineer',
      jobSkills: ['TypeScript', 'Redis'],
    });

    expect(result.disclaimer).toBe(RESUME_CHECK_DISCLAIMER);
    expect(result.disclaimer).toBe('Automated checklist, not a hiring decision');
    expect(result.checks.every((c) => c.passed)).toBe(true);
    expect(result.matchedProfileSkills).toEqual(['Node.js']);
    expect(result.missingProfileSkills).toEqual(['Docker']);
    expect(result.matchedJobSkills).toEqual(['TypeScript']);
    expect(result.missingJobSkills).toEqual(['Redis']);
    expect(result.jobTitle).toBe('Senior Backend Engineer');
  });

  it('flags missing contact info, sections, and short text cleanly', () => {
    const result = analyzeResumeText('Minimal text only');

    expect(result.checks.find((c) => c.id === 'readable-text')?.passed).toBe(false);
    expect(result.checks.find((c) => c.id === 'contact-email')?.passed).toBe(false);
    expect(result.checks.find((c) => c.id === 'contact-phone')?.passed).toBe(false);
    expect(result.checks.find((c) => c.id === 'length-range')?.passed).toBe(false);
  });
});
