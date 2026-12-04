import { describe, expect, it } from 'vitest';
import { createJobSchema, formatClosingCountdown, withdrawApplicationSchema } from '../index.js';

describe('Job deadlines & application withdraw schemas', () => {
  it('accepts YYYY-MM-DD closingAt dates and formats Closes in N days labels', () => {
    const parsed = createJobSchema.parse({
      title: 'Backend Engineer',
      department: 'Engineering',
      location: 'Bengaluru',
      workMode: 'HYBRID',
      employmentType: 'FULL_TIME',
      description: 'Design and build reliable API services and PostgreSQL schemas.',
      requirements: 'TypeScript, Node.js, PostgreSQL experience required.',
      closingAt: '2026-12-20',
    });
    expect(parsed.closingAt).toBe('2026-12-20T23:59:59.000Z');

    const now = new Date('2026-12-01T10:00:00.000Z');
    const inThreeDays = formatClosingCountdown('2026-12-04T10:00:00.000Z', now);
    expect(inThreeDays).toEqual({
      label: 'Closes in 3 days',
      daysRemaining: 3,
      isClosingSoon: true,
      isExpired: false,
    });

    const past = formatClosingCountdown('2026-11-29T10:00:00.000Z', now);
    expect(past?.isExpired).toBe(true);
    expect(formatClosingCountdown(null, now)).toBeNull();
  });

  it('validates withdraw payload strictly and rejects unknown keys', () => {
    expect(withdrawApplicationSchema.safeParse({ version: 2, reason: 'Accepted another role' }).success).toBe(
      true,
    );
    expect(
      withdrawApplicationSchema.safeParse({ version: 2, extraField: 'nope' }).success,
    ).toBe(false);
    expect(withdrawApplicationSchema.safeParse({ version: 0 }).success).toBe(false);
  });
});
