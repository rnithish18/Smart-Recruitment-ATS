import '../zodCompat.js';
import { z } from 'zod';
import { InterviewTypeSchema } from '../enums.js';

export const interviewSlotOptionInputSchema = z
  .object({
    startsAt: z.string().datetime('Enter a valid slot start time'),
    endsAt: z.string().datetime('Enter a valid slot end time'),
  })
  .strict()
  .superRefine((slot, ctx) => {
    const startMs = new Date(slot.startsAt).getTime();
    const endMs = new Date(slot.endsAt).getTime();
    if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs <= startMs) {
      ctx.addIssue({
        code: 'custom',
        path: ['endsAt'],
        message: 'Slot end time must be after start time',
      });
    }
  });

export const createInterviewSlotBatchSchema = z
  .object({
    applicationId: z.string().uuid('Select a valid application'),
    title: z.string().trim().min(2, 'Enter an interview title').max(160),
    type: InterviewTypeSchema,
    timeZone: z.string().trim().min(2, 'Select a valid time zone').max(64),
    locationOrLink: z.string().trim().min(2, 'Enter a meeting link or location').max(500),
    participantIds: z.array(z.string().uuid()).min(1, 'Select at least one interviewer'),
    expiresAt: z.string().datetime('Enter a valid expiry time'),
    slots: z
      .array(interviewSlotOptionInputSchema)
      .min(2, 'Propose at least 2 time slots')
      .max(5, 'Propose at most 5 time slots'),
  })
  .strict()
  .superRefine((data, ctx) => {
    const parsed = data.slots
      .map((s, index) => ({
        index,
        start: new Date(s.startsAt).getTime(),
        end: new Date(s.endsAt).getTime(),
      }))
      .sort((a, b) => a.start - b.start);

    for (let i = 1; i < parsed.length; i += 1) {
      const prev = parsed[i - 1]!;
      const curr = parsed[i]!;
      if (curr.start < prev.end) {
        ctx.addIssue({
          code: 'custom',
          path: ['slots', curr.index, 'startsAt'],
          message: 'Proposed time slots cannot overlap each other',
        });
        break;
      }
    }
  });

export const chooseInterviewSlotSchema = z
  .object({
    slotId: z.string().uuid('Select a valid time slot'),
  })
  .strict();

export const requestNewInterviewSlotsSchema = z
  .object({
    note: z
      .string()
      .trim()
      .min(5, 'Share preferred days or times (at least 5 characters)')
      .max(500, 'Availability note must be at most 500 characters'),
  })
  .strict();

export type InterviewSlotOptionInput = z.infer<typeof interviewSlotOptionInputSchema>;
export type CreateInterviewSlotBatchInput = z.infer<typeof createInterviewSlotBatchSchema>;
export type ChooseInterviewSlotInput = z.infer<typeof chooseInterviewSlotSchema>;
export type RequestNewInterviewSlotsInput = z.infer<typeof requestNewInterviewSlotsSchema>;
