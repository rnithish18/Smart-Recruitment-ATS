import { Router } from 'express';
import {
  cancelInterviewSchema,
  chooseInterviewSlotSchema,
  createInterviewSchema,
  createInterviewSlotBatchSchema,
  interviewFeedbackSchema,
  requestNewInterviewSlotsSchema,
  rescheduleInterviewSchema,
  shareInterviewSummarySchema,
  updateInterviewChecklistSchema,
  upsertInterviewScorecardSchema,
} from '@ats/shared';
import * as interviewController from '../controllers/interviewController.js';
import * as interviewSlotController from '../controllers/interviewSlotController.js';
import * as scorecardController from '../controllers/scorecardController.js';
import { requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

export const interviewRouter = Router();

interviewRouter.get('/staff', requireRole('HR', 'ADMIN'), interviewController.listStaff);
interviewRouter.get(
  '/me/interview-slots',
  requireRole('CANDIDATE'),
  interviewSlotController.listCandidateSlotBatches,
);
interviewRouter.post(
  '/me/interview-slots/:batchId/choose',
  requireRole('CANDIDATE'),
  validateBody(chooseInterviewSlotSchema),
  interviewSlotController.chooseCandidateInterviewSlot,
);
interviewRouter.post(
  '/me/interview-slots/:batchId/request-new-times',
  requireRole('CANDIDATE'),
  validateBody(requestNewInterviewSlotsSchema),
  interviewSlotController.requestNewCandidateInterviewSlots,
);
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

interviewRouter.get(
  '/interview-slots',
  requireRole('HR', 'ADMIN'),
  interviewSlotController.listCompanySlotBatches,
);
interviewRouter.post(
  '/interview-slots',
  requireRole('HR', 'ADMIN'),
  validateBody(createInterviewSlotBatchSchema),
  interviewSlotController.proposeInterviewSlots,
);
interviewRouter.post(
  '/interview-slots/:batchId/cancel',
  requireRole('HR', 'ADMIN'),
  interviewSlotController.cancelInterviewSlotBatch,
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
interviewRouter.get(
  '/applications/:id/scorecards',
  requireRole('HR', 'ADMIN'),
  scorecardController.listApplicationScorecards,
);
interviewRouter.get(
  '/applications/:id/scorecards/export.csv',
  requireRole('HR', 'ADMIN'),
  scorecardController.exportApplicationScorecardsCsv,
);
interviewRouter.get(
  '/interviews/:id/scorecards',
  requireRole('HR', 'ADMIN'),
  scorecardController.listInterviewScorecards,
);
interviewRouter.put(
  '/interviews/:id/scorecard',
  requireRole('HR', 'ADMIN'),
  validateBody(upsertInterviewScorecardSchema),
  scorecardController.upsertInterviewScorecard,
);
interviewRouter.put(
  '/scorecards/:feedbackId',
  requireRole('HR', 'ADMIN'),
  validateBody(upsertInterviewScorecardSchema),
  scorecardController.updateScorecardById,
);
interviewRouter.patch(
  '/interviews/:id/shared-summary',
  requireRole('HR', 'ADMIN'),
  validateBody(shareInterviewSummarySchema),
  interviewController.updateSharedSummary,
);
