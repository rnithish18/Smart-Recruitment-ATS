import { describe, expect, it } from 'vitest';
import { TRANSLATIONS, translate } from './translations';

describe('EN and HI translations parity', () => {
  it('has identical keys and non-empty strings in both locales', () => {
    const enKeys = Object.keys(TRANSLATIONS.en).sort();
    const hiKeys = Object.keys(TRANSLATIONS.hi).sort();
    expect(hiKeys).toEqual(enKeys);

    for (const key of enKeys) {
      const k = key as keyof typeof TRANSLATIONS.en;
      expect(TRANSLATIONS.en[k].trim().length).toBeGreaterThan(0);
      expect(TRANSLATIONS.hi[k].trim().length).toBeGreaterThan(0);
      expect(TRANSLATIONS.en[k]).not.toContain('!');
      expect(TRANSLATIONS.hi[k]).not.toContain('!');
      expect(TRANSLATIONS.en[k]).not.toMatch(/\bAI\b/);
    }

    expect(translate('en', 'nav.jobs')).toBe('Jobs');
    expect(translate('hi', 'nav.jobs')).toBe('नौकरियां');
  });
});
