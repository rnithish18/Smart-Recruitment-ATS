import { Router } from 'express';
import {
  cancelInterviewSchema,
  createInterviewSchema,
  interviewFeedbackSchema,
  rescheduleInterviewSchema,
  shareInterviewSummarySchema,
  updateInterviewChecklistSchema,
} from '@ats/shared';
import * as interviewController from '../controllers/interviewController.js';
import { requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

export const interviewRouter = Router();

interviewRouter.get('/staff', requireRole('HR', 'ADMIN'), interviewController.listStaff);
interviewRouter.get('/me/interviews', requireRole('CANDIDATE'), interviewController.listMyInterviews);
interviewRouter.put(
  '/me/interviews/:id/checklist',
  requireRole('CANDIDATE'),
  validateBody(updateInterviewChecklistSchema),
  interviewController.updateMyChecklist,
);
interviewRouter.get(
  '/me/interviews/:id/ics',
  requireRole('CANDIDATE'),
  interviewController.downloadMyInterviewIcs,
);

interviewRouter.get('/interviews', requireRole('HR', 'ADMIN'), interviewController.listInterviews);
interviewRouter.post(
  '/interviews',
  requireRole('HR', 'ADMIN'),
  validateBody(createInterviewSchema),
  interviewController.createInterview,
);
interviewRouter.get('/interviews/:id', requireRole('HR', 'ADMIN'), interviewController.getInterview);
interviewRouter.get(
  '/interviews/:id/ics',
  requireRole('HR', 'ADMIN'),
  interviewController.downloadStaffInterviewIcs,
);
interviewRouter.patch(
  '/interviews/:id',
  requireRole('HR', 'ADMIN'),
  validateBody(rescheduleInterviewSchema),
  interviewController.updateInterview,
);
interviewRouter.post(
  '/interviews/:id/cancel',
  requireRole('HR', 'ADMIN'),
  validateBody(cancelInterviewSchema),
  interviewController.cancelInterview,
);
interviewRouter.post(
  '/interviews/:id/complete',
  requireRole('HR', 'ADMIN'),
  interviewController.completeInterview,
);
interviewRouter.post(
  '/interviews/:id/feedback',
  requireRole('HR', 'ADMIN'),
  validateBody(interviewFeedbackSchema),
  interviewController.submitFeedback,
);
interviewRouter.patch(
  '/interviews/:id/shared-summary',
  requireRole('HR', 'ADMIN'),
  validateBody(shareInterviewSummarySchema),
  interviewController.updateSharedSummary,
);
