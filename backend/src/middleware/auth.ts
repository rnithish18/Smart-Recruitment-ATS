import type { RequestHandler } from 'express';
import rateLimit from 'express-rate-limit';
import { normalizeTextScale, type AuthUser, type RoleCode, type ThemePreference } from '@ats/shared';
import { prisma } from '../db/prisma.js';
import { env } from '../config/env.js';
import { forbidden, unauthorized } from '../utils/errors.js';

const IDLE_TIMEOUT_MS = 8 * 60 * 60 * 1000;
const ABSOLUTE_TIMEOUT_MS = 24 * 60 * 60 * 1000;

declare module 'express-session' {
  interface SessionData {
    userId?: string;
    loginAt?: number;
    lastActivityAt?: number;
    googleOAuth?: {
      state: string;
      codeVerifier: string;
      nonce: string;
      returnTo?: string;
      createdAt: number;
    };
  }
}

declare module 'express-serve-static-core' {
  interface Request {
    currentUser?: AuthUser;
  }
}

export const loadSessionUser: RequestHandler = async (req, res, next) => {
  try {
    const userId = req.session?.userId;
    if (!userId) {
      return next();
    }

    const now = Date.now();
    const loginAt = req.session.loginAt ?? now;
    const lastActivityAt = req.session.lastActivityAt ?? now;

    if (now - loginAt > ABSOLUTE_TIMEOUT_MS || now - lastActivityAt > IDLE_TIMEOUT_MS) {
      req.session.destroy(() => {
        res.clearCookie('ats.sid');
        next();
      });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { company: { select: { name: true } } },
    });

    if (!user || !user.isActive) {
      req.session.destroy(() => {
        res.clearCookie('ats.sid');
        next();
      });
      return;
    }

    if (now - lastActivityAt > 60_000) {
      req.session.lastActivityAt = now;
    }
    req.currentUser = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.roleCode as RoleCode,
      companyId: user.companyId,
      companyName: user.company?.name ?? null,
      mustChangePassword: user.mustChangePassword,
      emailVerified: Boolean(user.emailVerifiedAt),
      themePreference: user.themePreference as ThemePreference,
      sidebarCollapsed: user.sidebarCollapsed,
      preferredLanguage: user.preferredLanguage === 'hi' ? 'hi' : 'en',
      accessibility: {
        textScale: normalizeTextScale(user.textScale),
        reducedMotion: Boolean(user.reducedMotion),
        highContrast: Boolean(user.highContrast),
      },
    };
    next();
  } catch (err) {
    next(err);
  }
};

export const requireAuth: RequestHandler = (req, _res, next) => {
  if (!req.currentUser) {
    return next(unauthorized());
  }
  next();
};

export const requirePasswordChanged: RequestHandler = (req, _res, next) => {
  if (!req.currentUser) {
    return next(unauthorized());
  }
  if (req.currentUser.mustChangePassword) {
    return next(forbidden('You must change your temporary password before continuing'));
  }
  next();
};

export function requireRole(...roles: RoleCode[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.currentUser) {
      return next(unauthorized());
    }
    if (req.currentUser.mustChangePassword) {
      return next(forbidden('You must change your temporary password before continuing'));
    }
    if (!roles.includes(req.currentUser.role)) {
      return next(forbidden());
    }
    next();
  };
}

export const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 200 : 5,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    return `${req.ip}:${email}`;
  },
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many failed sign-in attempts. Wait 15 minutes and try again.',
    },
  },
});

export const registerRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 200 : env.NODE_ENV === 'production' ? 5 : 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many registration requests. Try again later.',
    },
  },
});

export const uploadRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 200 : env.NODE_ENV === 'production' ? 10 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many upload requests. Try again later.',
    },
  },
});

export const authTokenRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 200 : 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many verification or password reset requests. Try again later.',
    },
  },
});

export const googleOAuthRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 200 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many Google sign-in attempts. Wait 15 minutes and try again.',
    },
  },
});

export const messageRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 15,
  keyGenerator: (req) => req.currentUser?.id ?? req.ip ?? 'anon',
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Message rate limit reached. Wait a moment before sending another message.',
    },
  },
});
