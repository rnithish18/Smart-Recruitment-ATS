import { describe, expect, it } from 'vitest';
import {
  BULK_APPLICATION_STAGE_TARGETS,
  MAX_BULK_APPLICATION_ITEMS,
  bulkApplicationsSchema,
} from './applications.js';

const APP_ID_1 = '11111111-1111-4111-8111-111111111111';
const APP_ID_2 = '22222222-2222-4222-8222-222222222222';

describe('bulkApplicationsSchema', () => {
  it('accepts safe stage transitions and trims optional notes', () => {
    for (const stage of BULK_APPLICATION_STAGE_TARGETS) {
      const parsed = bulkApplicationsSchema.parse({
        action: 'MOVE_STAGE',
        toStatus: stage,
        note: '  Cohort review completed  ',
        items: [
          { applicationId: APP_ID_1, version: 1 },
          { applicationId: APP_ID_2, version: 2 },
        ],
      });
      expect(parsed.action).toBe('MOVE_STAGE');
      if (parsed.action === 'MOVE_STAGE') {
        expect(parsed.toStatus).toBe(stage);
        expect(parsed.note).toBe('Cohort review completed');
      }
    }
  });

  it('strictly forbids REJECTED, WITHDRAWN, OFFERED, HIRED, and APPLIED in bulk stage moves', () => {
    for (const blocked of ['REJECTED', 'WITHDRAWN', 'OFFERED', 'HIRED', 'APPLIED']) {
      const result = bulkApplicationsSchema.safeParse({
        action: 'MOVE_STAGE',
        toStatus: blocked,
        items: [{ applicationId: APP_ID_1, version: 1 }],
      });
      expect(result.success).toBe(false);
    }
  });

  it('rejects duplicate application IDs, empty lists, oversized batches, and extra keys', () => {
    expect(
      bulkApplicationsSchema.safeParse({
        action: 'MOVE_STAGE',
        toStatus: 'SCREENING',
        items: [],
      }).success,
    ).toBe(false);

    expect(
      bulkApplicationsSchema.safeParse({
        action: 'MOVE_STAGE',
        toStatus: 'SCREENING',
        items: [
          { applicationId: APP_ID_1, version: 1 },
          { applicationId: APP_ID_1, version: 1 },
        ],
      }).success,
    ).toBe(false);

    const tooMany = Array.from({ length: MAX_BULK_APPLICATION_ITEMS + 1 }, (_, idx) => ({
      applicationId: `00000000-0000-4000-8000-${String(idx + 1).padStart(12, '0')}`,
      version: 1,
    }));
    expect(
      bulkApplicationsSchema.safeParse({
        action: 'MOVE_STAGE',
        toStatus: 'SCREENING',
        items: tooMany,
      }).success,
    ).toBe(false);

    expect(
      bulkApplicationsSchema.safeParse({
        action: 'ADD_TAG',
        tag: 'Backend team',
        items: [{ applicationId: APP_ID_1 }],
        autoReject: true,
      }).success,
    ).toBe(false);
  });

  it('validates ADD_TAG length, commas, and line breaks', () => {
    const ok = bulkApplicationsSchema.parse({
      action: 'ADD_TAG',
      tag: '  Portfolio reviewed  ',
      items: [{ applicationId: APP_ID_1 }],
    });
    expect(ok.action).toBe('ADD_TAG');
    if (ok.action === 'ADD_TAG') {
      expect(ok.tag).toBe('Portfolio reviewed');
    }

    expect(
      bulkApplicationsSchema.safeParse({
        action: 'ADD_TAG',
        tag: 'a,b',
        items: [{ applicationId: APP_ID_1 }],
      }).success,
    ).toBe(false);

    expect(
      bulkApplicationsSchema.safeParse({
        action: 'ADD_TAG',
        tag: 'x'.repeat(33),
        items: [{ applicationId: APP_ID_1 }],
      }).success,
    ).toBe(false);
  });
});
