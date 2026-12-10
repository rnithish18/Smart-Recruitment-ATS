import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { assistantPromptSchema } from '@ats/shared';
import * as assistantController from '../controllers/assistantController.js';
import { requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

export const assistantRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  keyGenerator: (req) => req.currentUser?.id ?? 'anon',
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Career assistant rate limit reached. Wait a moment before sending another question.',
    },
  },
});

export const assistantRouter = Router();

assistantRouter.get(
  '/me/assistant/messages',
  requireRole('CANDIDATE'),
  assistantController.listMessages,
);

assistantRouter.post(
  '/me/assistant/messages',
  requireRole('CANDIDATE'),
  assistantRateLimiter,
  validateBody(assistantPromptSchema),
  assistantController.postMessage,
);

assistantRouter.delete(
  '/me/assistant/messages',
  requireRole('CANDIDATE'),
  assistantController.deleteMessages,
);
