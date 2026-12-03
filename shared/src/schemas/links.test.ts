import { describe, expect, it } from 'vitest';
import { candidateProfileSchema } from './applications.js';

const BASE_PROFILE = {
  fullName: 'Asha Nair',
  city: 'Bengaluru',
  headline: 'Backend Engineer',
  yearsExperience: 4,
  skills: ['TypeScript', 'PostgreSQL'],
};

describe('Profile links schema validation', () => {
  it('accepts valid platform links, portfolio, other link, and empty strings', () => {
    const parsed = candidateProfileSchema.safeParse({
      ...BASE_PROFILE,
      linkedinUrl: 'https://www.linkedin.com/in/asha-nair',
      githubUrl: 'https://github.com/asha-nair',
      leetcodeUrl: 'https://leetcode.com/u/asha-nair/',
      hackerrankUrl: 'https://www.hackerrank.com/profile/asha_nair',
      kaggleUrl: 'https://www.kaggle.com/ashanair',
      portfolioUrl: 'https://asha-nair.dev/projects',
      otherLinkLabel: 'Tech Blog',
      otherLinkUrl: 'https://notes.example.org/asha',
    });
    expect(parsed.success).toBe(true);

    const cleared = candidateProfileSchema.safeParse({
      ...BASE_PROFILE,
      linkedinUrl: '',
      githubUrl: null,
      otherLinkLabel: '',
      otherLinkUrl: '',
    });
    expect(cleared.success).toBe(true);
    if (cleared.success) {
      expect(cleared.data.linkedinUrl).toBeNull();
      expect(cleared.data.githubUrl).toBeNull();
      expect(cleared.data.otherLinkLabel).toBeNull();
    }
  });

  it('rejects javascript:, data:, http://, credentials, overly long URLs, wrong hosts, and unknown fields', () => {
    const badCases: Array<[string, Record<string, unknown>]> = [
      ['javascript scheme', { portfolioUrl: 'javascript:alert(1)' }],
      ['data scheme', { otherLinkUrl: 'data:text/html,<script>alert(1)</script>' }],
      ['http instead of https', { githubUrl: 'http://github.com/asha' }],
      ['credentials in URL', { portfolioUrl: 'https://user:pass@example.com/profile' }],
      ['username only in URL', { githubUrl: 'https://token@github.com/asha' }],
      ['over 200 chars', { portfolioUrl: `https://example.com/${'a'.repeat(185)}` }],
      ['wrong host for LinkedIn', { linkedinUrl: 'https://evil-linkedin.com/in/asha' }],
      ['suffix attack for GitHub', { githubUrl: 'https://github.com.attacker.test/asha' }],
      ['wrong host for LeetCode', { leetcodeUrl: 'https://example.com/leetcode' }],
      ['wrong host for HackerRank', { hackerrankUrl: 'https://hackerrank.evil.org/u/a' }],
      ['wrong host for Kaggle', { kaggleUrl: 'https://example.net/kaggle' }],
      ['unknown field injection', { unknownSecretField: 'injected' }],
    ];

    for (const [label, patch] of badCases) {
      const res = candidateProfileSchema.safeParse({ ...BASE_PROFILE, ...patch });
      expect(res.success, `${label} should fail`).toBe(false);
    }
  });
});
