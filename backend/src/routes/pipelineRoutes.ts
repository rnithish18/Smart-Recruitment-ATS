import { Router } from 'express';
import {
  bulkApplicationsSchema,
  createApplicationMessageSchema,
  reportApplicationMessageSchema,
  transitionApplicationSchema,
} from '@ats/shared';
import * as pipelineController from '../controllers/pipelineController.js';
import { messageRateLimiter, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

export const pipelineRouter = Router();

pipelineRouter.get(
  '/applications',
  requireRole('HR', 'ADMIN'),
  pipelineController.listApplications,
);
pipelineRouter.get(
  '/applications/export.csv',
  requireRole('HR', 'ADMIN'),
  pipelineController.exportApplicationsCsv,
);
pipelineRouter.get(
  '/applications/compare',
  requireRole('HR', 'ADMIN'),
  pipelineController.compareApplications,
);
pipelineRouter.post(
  '/applications/bulk',
  requireRole('HR', 'ADMIN'),
  validateBody(bulkApplicationsSchema),
  pipelineController.bulkOperateApplications,
);
pipelineRouter.get(
  '/applications/:id',
  requireRole('HR', 'ADMIN'),
  pipelineController.getApplication,
);
pipelineRouter.get(
  '/applications/:id/history',
  requireRole('HR', 'ADMIN'),
  pipelineController.getApplicationHistory,
);
pipelineRouter.get(
  '/applications/:id/resume',
  requireRole('HR', 'ADMIN'),
  pipelineController.downloadApplicationResume,
);
pipelineRouter.post(
  '/applications/:id/transitions',
  requireRole('HR', 'ADMIN'),
  validateBody(transitionApplicationSchema),
  pipelineController.transitionApplication,
);
pipelineRouter.get(
  '/applications/:id/messages',
  requireRole('HR', 'ADMIN'),
  pipelineController.listApplicationMessages,
);
pipelineRouter.post(
  '/applications/:id/messages',
  requireRole('HR', 'ADMIN'),
  messageRateLimiter,
  validateBody(createApplicationMessageSchema),
  pipelineController.postApplicationMessage,
);
pipelineRouter.post(
  '/applications/:id/messages/:messageId/report',
  requireRole('HR', 'ADMIN'),
  validateBody(reportApplicationMessageSchema),
  pipelineController.reportApplicationMessage,
);
pipelineRouter.get(
  '/candidates',
  requireRole('HR', 'ADMIN'),
  pipelineController.listCandidates,
);
pipelineRouter.get(
  '/candidates/export.csv',
  requireRole('HR', 'ADMIN'),
  pipelineController.exportCandidatesCsv,
);
pipelineRouter.get(
  '/candidates/:id/photo',
  requireRole('HR', 'ADMIN'),
  pipelineController.getCandidatePhoto,
);
pipelineRouter.get(
  '/referrals',
  requireRole('HR', 'ADMIN'),
  pipelineController.listCompanyReferrals,
);
