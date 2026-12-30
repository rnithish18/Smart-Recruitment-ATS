import { Router } from 'express';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from '@ats/shared';
import * as authController from '../controllers/authController.js';
import {
  authTokenRateLimiter,
  googleOAuthRateLimiter,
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
authRouter.post(
  '/verify-email/request',
  requireAuth,
  authTokenRateLimiter,
  authController.requestVerification,
);
authRouter.post(
  '/verify-email',
  authTokenRateLimiter,
  validateBody(verifyEmailSchema),
  authController.verifyEmail,
);
authRouter.post(
  '/forgot-password',
  authTokenRateLimiter,
  validateBody(forgotPasswordSchema),
  authController.forgotPassword,
);
authRouter.post(
  '/reset-password',
  authTokenRateLimiter,
  validateBody(resetPasswordSchema),
  authController.resetPassword,
);
authRouter.get('/google', googleOAuthRateLimiter, authController.googleRedirect);
authRouter.get('/google/callback', googleOAuthRateLimiter, authController.googleCallback);
