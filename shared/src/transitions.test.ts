import { describe, expect, it } from 'vitest';
import type { ApplicationStatus } from './enums.js';
import { canTransitionStatus, getAllowedTransitions } from './transitions.js';

describe('Application status transitions', () => {
  it('allows forward staff transitions and rejection from active stages', () => {
    expect(canTransitionStatus('APPLIED', 'SCREENING', 'HR')).toBe(true);
    expect(canTransitionStatus('SCREENING', 'INTERVIEW', 'ADMIN')).toBe(true);
    expect(canTransitionStatus('INTERVIEW', 'SELECTED', 'HR')).toBe(true);
    expect(canTransitionStatus('APPLIED', 'REJECTED', 'HR')).toBe(true);
    expect(canTransitionStatus('SCREENING', 'REJECTED', 'HR')).toBe(true);
    expect(canTransitionStatus('INTERVIEW', 'REJECTED', 'HR')).toBe(true);
    expect(canTransitionStatus('SELECTED', 'REJECTED', 'HR')).toBe(true);
  });

  it('refuses skipping, backward moves, and manual OFFERED/HIRED moves', () => {
    expect(canTransitionStatus('APPLIED', 'INTERVIEW', 'HR')).toBe(false);
    expect(canTransitionStatus('INTERVIEW', 'SCREENING', 'HR')).toBe(false);
    expect(canTransitionStatus('SELECTED', 'OFFERED', 'HR')).toBe(false);
    expect(canTransitionStatus('OFFERED', 'HIRED', 'ADMIN')).toBe(false);
    expect(canTransitionStatus('OFFERED', 'REJECTED', 'ADMIN')).toBe(false);
  });

  it('refuses any move out of final statuses', () => {
    const finals: ApplicationStatus[] = ['HIRED', 'REJECTED', 'WITHDRAWN'];
    for (const status of finals) {
      expect(getAllowedTransitions(status, 'ADMIN')).toEqual([]);
      expect(getAllowedTransitions(status, 'CANDIDATE')).toEqual([]);
    }
  });

  it('allows candidate to withdraw only from APPLIED..SELECTED', () => {
    expect(canTransitionStatus('APPLIED', 'WITHDRAWN', 'CANDIDATE')).toBe(true);
    expect(canTransitionStatus('SELECTED', 'WITHDRAWN', 'CANDIDATE')).toBe(true);
    expect(canTransitionStatus('OFFERED', 'WITHDRAWN', 'CANDIDATE')).toBe(false);
    expect(canTransitionStatus('APPLIED', 'SCREENING', 'CANDIDATE')).toBe(false);
  });
});
