import { describe, expect, it } from 'vitest';
import { buildPracticeQuestions, computeSmartMatch, getSkillSuggestion } from './matching.js';

describe('computeSmartMatch', () => {
  it('computes 80% skill match + 20% experience fit case-insensitively', () => {
    const res = computeSmartMatch(
      {
        skills: ['Node.js', 'TypeScript', 'PostgreSQL', 'Docker'],
        minExperienceYears: 4,
      },
      {
        skills: ['node.js', 'TYPESCRIPT', 'postgresql'],
        yearsExperience: 4,
      },
    );

    // 3/4 skills * 80 = 60, experience meets 4+ = 20 -> total 80
    expect(res.score).toBe(80);
    expect(res.matchedSkills).toEqual(['Node.js', 'TypeScript', 'PostgreSQL']);
    expect(res.missingSkills).toEqual(['Docker']);
    expect(res.matchedCount).toBe(3);
    expect(res.totalRequiredSkills).toBe(4);
    expect(res.summaryText).toBe('Matches 3 of 4 skills');
    expect(res.skillSuggestions).toHaveLength(1);
    expect(res.skillSuggestions[0]?.skill).toBe('Docker');
    expect(res.skillSuggestions[0]?.suggestion).toMatch(/^Practise:/);
  });

  it('prorates experience component when candidate has fewer years than required', () => {
    const res = computeSmartMatch(
      {
        skills: ['SQL', 'Python'],
        minExperienceYears: 4,
      },
      {
        skills: ['SQL', 'Python'],
        yearsExperience: 2,
      },
    );

    // 2/2 skills = 80, 2/4 years * 20 = 10 -> total 90
    expect(res.score).toBe(90);
    expect(res.experienceFit).toBe(50);
  });

  it('handles jobs without required skills cleanly', () => {
    const res = computeSmartMatch(
      { skills: [], minExperienceYears: null },
      { skills: ['SQL'], yearsExperience: 3 },
    );

    expect(res.score).toBe(100);
    expect(res.summaryText).toBe('Matches experience criteria');
  });

  it('falls back to a generic rule-based practice suggestion for unknown skills', () => {
    expect(getSkillSuggestion('Kubernetes')).toContain('Kubernetes');
    expect(getSkillSuggestion('Kubernetes')).not.toMatch(/\bAI\b/);
  });
});

describe('buildPracticeQuestions', () => {
  it('includes behavioural, role-based, and skill-based questions without AI wording', () => {
    const questions = buildPracticeQuestions({
      title: 'Senior Backend Engineer',
      department: 'Engineering',
      skills: ['Node.js', 'PostgreSQL'],
    });

    expect(questions.some((q) => q.category === 'behavioural')).toBe(true);
    expect(questions.some((q) => q.category === 'role')).toBe(true);
    expect(questions.some((q) => q.category === 'skill' && q.prompt.includes('Node.js'))).toBe(
      true,
    );
    for (const q of questions) {
      expect(q.prompt).not.toMatch(/\bAI\b/);
      expect(q.starTip).not.toMatch(/\bAI\b/);
    }
  });
});
