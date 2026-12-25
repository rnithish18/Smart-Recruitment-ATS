import { Router } from 'express';
import {
  createJobSchema,
  csvJobImportCommitSchema,
  csvJobImportPreviewSchema,
  putJobRubricSchema,
  updateJobSchema,
} from '@ats/shared';
import * as jobController from '../controllers/jobController.js';
import * as scorecardController from '../controllers/scorecardController.js';
import { requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

export const jobRouter = Router();

jobRouter.get('/public/jobs', jobController.listPublicJobs);
jobRouter.get('/public/jobs/:slug', jobController.getPublicJob);
jobRouter.get('/public/feed.json', jobController.getPublicJobFeedJson);
jobRouter.get('/public/feed.xml', jobController.getPublicJobFeedXml);

jobRouter.get('/jobs', requireRole('HR', 'ADMIN'), jobController.listJobs);
jobRouter.post(
  '/jobs/import/preview',
  requireRole('HR', 'ADMIN'),
  validateBody(csvJobImportPreviewSchema),
  jobController.previewJobCsvImport,
);
jobRouter.post(
  '/jobs/import/commit',
  requireRole('HR', 'ADMIN'),
  validateBody(csvJobImportCommitSchema),
  jobController.commitJobCsvImport,
);
jobRouter.post(
  '/jobs',
  requireRole('HR', 'ADMIN'),
  validateBody(createJobSchema),
  jobController.createJob,
);
jobRouter.get('/jobs/:id', requireRole('HR', 'ADMIN'), jobController.getJob);
jobRouter.get('/jobs/:id/rubric', requireRole('HR', 'ADMIN'), scorecardController.getJobRubric);
jobRouter.put(
  '/jobs/:id/rubric',
  requireRole('HR', 'ADMIN'),
  validateBody(putJobRubricSchema),
  scorecardController.putJobRubric,
);
jobRouter.patch(
  '/jobs/:id',
  requireRole('HR', 'ADMIN'),
  validateBody(updateJobSchema),
  jobController.updateJob,
);
jobRouter.post('/jobs/:id/publish', requireRole('HR', 'ADMIN'), jobController.publishJob);
jobRouter.post('/jobs/:id/submit-approval', requireRole('HR', 'ADMIN'), jobController.submitApproval);
jobRouter.post('/jobs/:id/close', requireRole('HR', 'ADMIN'), jobController.closeJob);
jobRouter.post('/jobs/:id/archive', requireRole('HR', 'ADMIN'), jobController.archiveJob);
