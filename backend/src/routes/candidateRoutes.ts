import { Router } from 'express';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { candidateProfileSchema, submitApplicationSchema } from '@ats/shared';
import { env } from '../config/env.js';
import * as candidateController from '../controllers/candidateController.js';
import { requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.MAX_UPLOAD_MB * 1024 * 1024,
    files: 1,
  },
});

const uploadRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 200 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many upload requests. Try again later.',
    },
  },
});

export const candidateRouter = Router();

candidateRouter.get('/me/profile', requireRole('CANDIDATE'), candidateController.getProfile);
candidateRouter.put(
  '/me/profile',
  requireRole('CANDIDATE'),
  validateBody(candidateProfileSchema),
  candidateController.updateProfile,
);

candidateRouter.get('/me/resumes', requireRole('CANDIDATE'), candidateController.listResumes);
candidateRouter.post(
  '/me/resumes',
  requireRole('CANDIDATE'),
  uploadRateLimiter,
  upload.single('file'),
  candidateController.uploadResume,
);
candidateRouter.get(
  '/me/resumes/:id/file',
  requireRole('CANDIDATE'),
  candidateController.downloadMyResume,
);
candidateRouter.delete(
  '/me/resumes/:id',
  requireRole('CANDIDATE'),
  candidateController.deleteResume,
);

candidateRouter.post(
  '/me/jobs/:jobId/application-start',
  requireRole('CANDIDATE'),
  candidateController.startApplication,
);
candidateRouter.post(
  '/me/jobs/:jobId/applications',
  requireRole('CANDIDATE'),
  validateBody(submitApplicationSchema),
  candidateController.submitApplication,
);

candidateRouter.get(
  '/me/applications',
  requireRole('CANDIDATE'),
  candidateController.listMyApplications,
);
candidateRouter.get(
  '/me/applications/:id',
  requireRole('CANDIDATE'),
  candidateController.getMyApplication,
);
candidateRouter.post(
  '/me/applications/:id/withdraw',
  requireRole('CANDIDATE'),
  candidateController.withdrawMyApplication,
);
