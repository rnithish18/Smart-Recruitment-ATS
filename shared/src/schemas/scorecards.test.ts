import { describe, expect, it } from 'vitest';
import {
  putJobRubricSchema,
  upsertInterviewScorecardSchema,
} from './scorecards.js';

const CRITERION_1 = '11111111-1111-4111-8111-111111111111';
const CRITERION_2 = '22222222-2222-4222-8222-222222222222';

describe('Interview scorecard and job rubric schemas', () => {
  it('accepts up to 6 unique single-line rubric criteria and allows clearing to 0', () => {
    const emptyRes = putJobRubricSchema.safeParse({ criteria: [] });
    expect(emptyRes.success).toBe(true);

    const sixItems = Array.from({ length: 6 }, (_, i) => ({
      name: `Criterion ${i + 1}`,
      description: `Clear observable evidence check ${i + 1}`,
    }));
    const fullRes = putJobRubricSchema.safeParse({ criteria: sixItems });
    expect(fullRes.success).toBe(true);
  });

  it('rejects more than 6 rubric criteria, duplicate names, multi-line descriptions, and extra keys', () => {
    const sevenItems = Array.from({ length: 7 }, (_, i) => ({
      name: `Criterion ${i + 1}`,
      description: `Description ${i + 1}`,
    }));
    expect(putJobRubricSchema.safeParse({ criteria: sevenItems }).success).toBe(false);

    expect(
      putJobRubricSchema.safeParse({
        criteria: [
          { name: 'System design', description: 'Explains tradeoffs cleanly' },
          { name: 'system design', description: 'Another description' },
        ],
      }).success,
    ).toBe(false);

    expect(
      putJobRubricSchema.safeParse({
        criteria: [
          { name: 'API Clarity', description: 'Line one\nLine two' },
        ],
      }).success,
    ).toBe(false);

    expect(
      putJobRubricSchema.safeParse({
        criteria: [
          { name: 'SQL', description: 'Writes clear queries', weight: 50 },
        ],
      }).success,
    ).toBe(false);
  });

  it('validates per-criterion 1..5 integer ratings, non-empty notes, and rejects duplicate/extra fields', () => {
    const valid = upsertInterviewScorecardSchema.safeParse({
      ratings: [
        { criterionId: CRITERION_1, score: 4 },
        { criterionId: CRITERION_2, score: 5 },
      ],
      notes: 'Clear decomposition of error cases and schema constraints.',
    });
    expect(valid.success).toBe(true);

    for (const badScore of [0, 6, 3.5]) {
      expect(
        upsertInterviewScorecardSchema.safeParse({
          ratings: [{ criterionId: CRITERION_1, score: badScore }],
          notes: 'Valid short note',
        }).success,
      ).toBe(false);
    }

    expect(
      upsertInterviewScorecardSchema.safeParse({
        ratings: [
          { criterionId: CRITERION_1, score: 4 },
          { criterionId: CRITERION_1, score: 5 },
        ],
        notes: 'Duplicate criterion should fail',
      }).success,
    ).toBe(false);

    expect(
      upsertInterviewScorecardSchema.safeParse({
        ratings: [{ criterionId: CRITERION_1, score: 4 }],
        notes: 'No',
      }).success,
    ).toBe(false);

    expect(
      upsertInterviewScorecardSchema.safeParse({
        ratings: [{ criterionId: CRITERION_1, score: 4 }],
        notes: 'Valid short note here',
        recommendation: 'YES',
      }).success,
    ).toBe(false);
  });
});
