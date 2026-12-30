import type { RequestHandler } from 'express';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from '@ats/shared';
import { generateToken } from '../middleware/csrf.js';
import {
  authenticateUser,
  changeUserPassword,
  registerCandidate,
  requestEmailVerification,
  requestPasswordReset,
  resetPasswordWithToken,
  verifyEmailToken,
} from '../services/authService.js';
import {
  buildGoogleAuthRequest,
  constantTimeEqual,
  exchangeGoogleCodeForProfile,
  GoogleOAuthError,
  isGoogleAuthConfigured,
  linkOrCreateGoogleUser,
  sanitizeReturnToPath,
  type GoogleOAuthErrorCode,
} from '../services/googleAuthService.js';

export const getCsrf: RequestHandler = (req, res, next) => {
  const token = generateToken(req);
  req.session.save((err) => {
    if (err) return next(err);
    res.json({ csrfToken: token });
  });
};

export const getMe: RequestHandler = (req, res) => {
  res.json({ user: req.currentUser });
};

export const register: RequestHandler = async (req, res, next) => {
  try {
    const input = registerSchema.parse(req.body);
    const user = await registerCandidate(input);

    req.session.regenerate((err) => {
      if (err) return next(err);
      const now = Date.now();
      req.session.userId = user.id;
      req.session.loginAt = now;
      req.session.lastActivityAt = now;
      const csrfToken = generateToken(req, true);
      req.session.save((saveErr) => {
        if (saveErr) return next(saveErr);
        res.status(201).json({ user, csrfToken });
      });
    });
  } catch (err) {
    next(err);
  }
};

export const login: RequestHandler = async (req, res, next) => {
  try {
    const input = loginSchema.parse(req.body);
    const user = await authenticateUser(input);

    req.session.regenerate((err) => {
      if (err) return next(err);
      const now = Date.now();
      req.session.userId = user.id;
      req.session.loginAt = now;
      req.session.lastActivityAt = now;
      const csrfToken = generateToken(req, true);
      req.session.save((saveErr) => {
        if (saveErr) return next(saveErr);
        res.json({ user, csrfToken });
      });
    });
  } catch (err) {
    next(err);
  }
};

export const logout: RequestHandler = (req, res, next) => {
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie('ats.sid');
    res.status(204).send();
  });
};

export const changePassword: RequestHandler = async (req, res, next) => {
  try {
    const input = changePasswordSchema.parse(req.body);
    const user = await changeUserPassword(req.currentUser!.id, input);
    res.json({ user });
  } catch (err) {
    next(err);
  }
};

export const requestVerification: RequestHandler = async (req, res, next) => {
  try {
    const result = await requestEmailVerification(req.currentUser!.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const verifyEmail: RequestHandler = async (req, res, next) => {
  try {
    const input = verifyEmailSchema.parse(req.body);
    const user = await verifyEmailToken(input.token);
    res.json({ user });
  } catch (err) {
    next(err);
  }
};

export const forgotPassword: RequestHandler = async (req, res, next) => {
  try {
    const input = forgotPasswordSchema.parse(req.body);
    const result = await requestPasswordReset(input.email);
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const resetPassword: RequestHandler = async (req, res, next) => {
  try {
    const input = resetPasswordSchema.parse(req.body);
    await resetPasswordWithToken(input.token, input.newPassword);
    res.json({ reset: true });
  } catch (err) {
    next(err);
  }
};

export const googleRedirect: RequestHandler = (req, res, next) => {
  if (!isGoogleAuthConfigured()) {
    res.status(404).json({
      error: { code: 'NOT_FOUND', message: 'Google sign-in is not configured' },
    });
    return;
  }
  try {
    const requestedReturnTo =
      typeof req.query.returnTo === 'string' ? req.query.returnTo : undefined;
    const { authorizeUrl, state, codeVerifier, nonce, returnTo } =
      buildGoogleAuthRequest(requestedReturnTo);
    req.session.googleOAuth = {
      state,
      codeVerifier,
      nonce,
      ...(returnTo ? { returnTo } : {}),
      createdAt: Date.now(),
    };
    req.session.save((err) => {
      if (err) return next(err);
      res.redirect(302, authorizeUrl);
    });
  } catch (err) {
    next(err);
  }
};

function mapOAuthCatchCode(err: unknown): GoogleOAuthErrorCode {
  if (err instanceof GoogleOAuthError) {
    return err.oauthCode;
  }
  if (err instanceof Error && /verified/i.test(err.message)) {
    return 'google_email_unverified';
  }
  return 'google_provider_error';
}

export function createGoogleCallbackHandler(
  exchangeFn = exchangeGoogleCodeForProfile,
): RequestHandler {
  return async (req, res) => {
    if (!isGoogleAuthConfigured()) {
      res.status(404).json({
        error: { code: 'NOT_FOUND', message: 'Google sign-in is not configured' },
      });
      return;
    }

    const oauthSession = req.session.googleOAuth;
    delete req.session.googleOAuth;

    const redirectWithError = (oauthCode: GoogleOAuthErrorCode) => {
      req.session.save(() => {
        res.redirect(302, `/login?oauth_error=${oauthCode}`);
      });
    };

    const queryError = typeof req.query.error === 'string' ? req.query.error : '';
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';

    if (queryError) {
      redirectWithError(
        queryError === 'access_denied' ? 'google_access_denied' : 'google_provider_error',
      );
      return;
    }

    if (!code || !state || !oauthSession || !oauthSession.nonce) {
      redirectWithError('google_state_invalid');
      return;
    }

    if (Date.now() - oauthSession.createdAt > 10 * 60 * 1000) {
      redirectWithError('google_state_expired');
      return;
    }

    if (!constantTimeEqual(oauthSession.state, state)) {
      redirectWithError('google_state_invalid');
      return;
    }

    try {
      const profile = await exchangeFn(code, oauthSession.codeVerifier, oauthSession.nonce);
      const user = await linkOrCreateGoogleUser(profile);
      req.session.regenerate((regenErr) => {
        if (regenErr) {
          res.redirect(302, '/login?oauth_error=google_session_failed');
          return;
        }
        const now = Date.now();
        req.session.userId = user.id;
        req.session.loginAt = now;
        req.session.lastActivityAt = now;
        generateToken(req, true);
        req.session.save((saveErr) => {
          if (saveErr) {
            res.redirect(302, '/login?oauth_error=google_session_failed');
            return;
          }
          const target =
            sanitizeReturnToPath(oauthSession.returnTo, user.role, user.mustChangePassword) ??
            '/candidate';
          res.redirect(302, target);
        });
      });
    } catch (err) {
      redirectWithError(mapOAuthCatchCode(err));
    }
  };
}

export const googleCallback = createGoogleCallbackHandler();
