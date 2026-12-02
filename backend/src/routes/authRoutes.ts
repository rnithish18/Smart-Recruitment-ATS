import { Router } from 'express';
import { changePasswordSchema, loginSchema, registerSchema } from '@ats/shared';
import * as authController from '../controllers/authController.js';
import {
  loginRateLimiter,
  registerRateLimiter,
  requireAuth,
} from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

export const authRouter = Router();

authRouter.get('/csrf', authController.getCsrf);
authRouter.get('/me', requireAuth, authController.getMe);
authRouter.post(
  '/register',
  registerRateLimiter,
  validateBody(registerSchema),
  authController.register,
);
authRouter.post('/login', loginRateLimiter, validateBody(loginSchema), authController.login);
authRouter.post('/logout', authController.logout);
authRouter.post(
  '/change-password',
  requireAuth,
  validateBody(changePasswordSchema),
  authController.changePassword,
);
