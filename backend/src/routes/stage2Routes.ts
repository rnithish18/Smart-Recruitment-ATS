import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  createAssessmentSchema,
  createReferenceRequestSchema,
  saveTalentPoolEntrySchema,
  submitAssessmentSchema,
  submitReferenceResponseSchema,
  talentPoolOptInSchema,
} from '@ats/shared';
import { env } from '../config/env.js';
import * as stage2Controller from '../controllers/stage2Controller.js';
import { requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

const publicReferenceLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 60 : 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many reference requests. Try again later.',
    },
  },
});

export const stage2Router = Router();

// Talent pool opt-in & HR management
stage2Router.patch(
  '/me/talent-pool-opt-in',
  requireRole('CANDIDATE'),
  validateBody(talentPoolOptInSchema),
  stage2Controller.updateMyTalentPoolOptIn,
);
stage2Router.get('/talent-pool', requireRole('HR', 'ADMIN'), stage2Controller.listCompanyTalentPool);
stage2Router.get(
  '/talent-pool/candidates',
  requireRole('HR', 'ADMIN'),
  stage2Controller.discoverOptedInTalentPool,
);
stage2Router.post(
  '/talent-pool',
  requireRole('HR', 'ADMIN'),
  validateBody(saveTalentPoolEntrySchema),
  stage2Controller.saveToTalentPool,
);
stage2Router.delete(
  '/talent-pool/:id',
  requireRole('HR', 'ADMIN'),
  stage2Controller.removeFromTalentPool,
);

// MCQ assessments
stage2Router.get('/assessments', requireRole('HR', 'ADMIN'), stage2Controller.listCompanyAssessments);
stage2Router.post(
  '/assessments',
  requireRole('HR', 'ADMIN'),
  validateBody(createAssessmentSchema),
  stage2Controller.createAssessment,
);
stage2Router.patch(
  '/assessments/:id/publish',
  requireRole('HR', 'ADMIN'),
  stage2Controller.toggleAssessmentPublish,
);
stage2Router.get('/me/assessments', requireRole('CANDIDATE'), stage2Controller.listMyAssessments);
stage2Router.post(
  '/me/assessments/:id/submit',
  requireRole('CANDIDATE'),
  validateBody(submitAssessmentSchema),
  stage2Controller.submitMyAssessment,
);

// Reference requests (staff management + public expiring link workflow)
stage2Router.get(
  '/applications/:id/reference-requests',
  requireRole('HR', 'ADMIN'),
  stage2Controller.listApplicationReferenceRequests,
);
stage2Router.post(
  '/applications/:id/reference-requests',
  requireRole('HR', 'ADMIN'),
  validateBody(createReferenceRequestSchema),
  stage2Controller.createApplicationReferenceRequest,
);
stage2Router.post(
  '/reference-requests/:id/cancel',
  requireRole('HR', 'ADMIN'),
  stage2Controller.cancelReferenceRequest,
);
stage2Router.get('/public/references/:token', stage2Controller.getPublicReferencePrompt);
stage2Router.post(
  '/public/references/:token',
  publicReferenceLimiter,
  validateBody(submitReferenceResponseSchema),
  stage2Controller.submitPublicReferenceResponse,
);
