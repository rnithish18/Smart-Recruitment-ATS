import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  aiCoverLetterDraftSchema,
  aiJobDescriptionDraftSchema,
  aiMockInterviewSchema,
  aiResumeSuggestionsSchema,
} from '@ats/shared';
import { env } from '../config/env.js';
import * as aiController from '../controllers/aiController.js';
import { requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

export const aiAssistRateLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 60 : 12,
  keyGenerator: (req) => req.currentUser?.id ?? 'anon',
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'AI assistance rate limit reached. Wait a few minutes before trying again.',
    },
  },
});

export const aiRouter = Router();

aiRouter.post(
  '/me/ai/resume-suggestions',
  requireRole('CANDIDATE'),
  aiAssistRateLimiter,
  validateBody(aiResumeSuggestionsSchema),
  aiController.resumeSuggestions,
);

aiRouter.post(
  '/me/ai/cover-letter-draft',
  requireRole('CANDIDATE'),
  aiAssistRateLimiter,
  validateBody(aiCoverLetterDraftSchema),
  aiController.coverLetterDraft,
);

aiRouter.post(
  '/me/ai/mock-interview-questions',
  requireRole('CANDIDATE'),
  aiAssistRateLimiter,
  validateBody(aiMockInterviewSchema),
  aiController.mockInterviewQuestions,
);

aiRouter.post(
  '/jobs/ai-draft',
  requireRole('HR', 'ADMIN'),
  aiAssistRateLimiter,
  validateBody(aiJobDescriptionDraftSchema),
  aiController.hrJobDescriptionDraft,
);
