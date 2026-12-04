import { Router } from 'express';
import { createJobSchema, updateJobSchema } from '@ats/shared';
import * as jobController from '../controllers/jobController.js';
import { requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

export const jobRouter = Router();

jobRouter.get('/public/jobs', jobController.listPublicJobs);
jobRouter.get('/public/jobs/:slug', jobController.getPublicJob);

jobRouter.get('/jobs', requireRole('HR', 'ADMIN'), jobController.listJobs);
jobRouter.post(
  '/jobs',
  requireRole('HR', 'ADMIN'),
  validateBody(createJobSchema),
  jobController.createJob,
);
jobRouter.get('/jobs/:id', requireRole('HR', 'ADMIN'), jobController.getJob);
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
