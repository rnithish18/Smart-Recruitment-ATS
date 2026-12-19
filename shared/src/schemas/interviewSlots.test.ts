import { describe, expect, it } from 'vitest';
import {
  chooseInterviewSlotSchema,
  createInterviewSlotBatchSchema,
  requestNewInterviewSlotsSchema,
} from './interviewSlots.js';

const APP_ID = '11111111-1111-4111-8111-111111111111';
const USER_ID = '22222222-2222-4222-8222-222222222222';
const SLOT_ID = '33333333-3333-4333-8333-333333333333';

function makeSlot(dayOffset: number, startHour: number, endHour: number) {
  const base = new Date(Date.UTC(2027, 4, 10 + dayOffset, startHour, 0, 0));
  const end = new Date(Date.UTC(2027, 4, 10 + dayOffset, endHour, 0, 0));
  return {
    startsAt: base.toISOString(),
    endsAt: end.toISOString(),
  };
}

describe('Interview slot booking Zod schemas', () => {
  it('accepts valid batch with 2 to 5 non-overlapping slots', () => {
    const res = createInterviewSlotBatchSchema.safeParse({
      applicationId: APP_ID,
      title: 'Technical Round',
      type: 'VIDEO',
      timeZone: 'Asia/Kolkata',
      locationOrLink: 'https://meet.tidewell.example.com/room-1',
      participantIds: [USER_ID],
      expiresAt: new Date(Date.UTC(2027, 4, 9, 12, 0, 0)).toISOString(),
      slots: [makeSlot(1, 9, 10), makeSlot(2, 11, 12), makeSlot(3, 14, 15)],
    });
    expect(res.success).toBe(true);
  });

  it('rejects batches with fewer than 2 slots or more than 5 slots', () => {
    const tooFew = createInterviewSlotBatchSchema.safeParse({
      applicationId: APP_ID,
      title: 'Technical Round',
      type: 'VIDEO',
      timeZone: 'Asia/Kolkata',
      locationOrLink: 'Room 2A',
      participantIds: [USER_ID],
      expiresAt: new Date(Date.UTC(2027, 4, 9, 12, 0, 0)).toISOString(),
      slots: [makeSlot(1, 9, 10)],
    });
    expect(tooFew.success).toBe(false);

    const tooMany = createInterviewSlotBatchSchema.safeParse({
      applicationId: APP_ID,
      title: 'Technical Round',
      type: 'VIDEO',
      timeZone: 'Asia/Kolkata',
      locationOrLink: 'Room 2A',
      participantIds: [USER_ID],
      expiresAt: new Date(Date.UTC(2027, 4, 9, 12, 0, 0)).toISOString(),
      slots: [
        makeSlot(1, 9, 10),
        makeSlot(2, 9, 10),
        makeSlot(3, 9, 10),
        makeSlot(4, 9, 10),
        makeSlot(5, 9, 10),
        makeSlot(6, 9, 10),
      ],
    });
    expect(tooMany.success).toBe(false);
  });

  it('rejects a slot whose end time is not after its start time', () => {
    const res = createInterviewSlotBatchSchema.safeParse({
      applicationId: APP_ID,
      title: 'Panel Round',
      type: 'PHONE',
      timeZone: 'UTC',
      locationOrLink: '+91 80000 12345',
      participantIds: [USER_ID],
      expiresAt: new Date(Date.UTC(2027, 4, 9, 12, 0, 0)).toISOString(),
      slots: [makeSlot(1, 10, 10), makeSlot(2, 10, 11)],
    });
    expect(res.success).toBe(false);
  });

  it('rejects overlapping proposed slots inside the same batch', () => {
    const res = createInterviewSlotBatchSchema.safeParse({
      applicationId: APP_ID,
      title: 'Panel Round',
      type: 'ONSITE',
      timeZone: 'Asia/Kolkata',
      locationOrLink: 'Bengaluru HQ Room 4',
      participantIds: [USER_ID],
      expiresAt: new Date(Date.UTC(2027, 4, 9, 12, 0, 0)).toISOString(),
      slots: [makeSlot(1, 9, 11), makeSlot(1, 10, 12)],
    });
    expect(res.success).toBe(false);
  });

  it('validates slot choice and alternate-time note strictness', () => {
    expect(chooseInterviewSlotSchema.safeParse({ slotId: SLOT_ID }).success).toBe(true);
    expect(chooseInterviewSlotSchema.safeParse({ slotId: SLOT_ID, extra: 1 }).success).toBe(false);

    expect(
      requestNewInterviewSlotsSchema.safeParse({
        note: 'Available Tue and Thu afternoons IST',
      }).success,
    ).toBe(true);
    expect(requestNewInterviewSlotsSchema.safeParse({ note: 'No' }).success).toBe(false);
  });
});
