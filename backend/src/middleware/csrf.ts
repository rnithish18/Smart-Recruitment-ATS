import { csrfSync } from 'csrf-sync';
import type { RequestHandler } from 'express';
import { env } from '../config/env.js';
import { forbidden } from '../utils/errors.js';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export const { generateToken, csrfSynchronisedProtection } = csrfSync({
  getTokenFromRequest: (req) => {
    const header = req.headers['x-csrf-token'];
    return typeof header === 'string' ? header : undefined;
  },
});

export function extractRequestOrigin(req: Parameters<RequestHandler>[0]): string | null {
  const originHeader = req.headers.origin;
  if (typeof originHeader === 'string' && originHeader.trim().length > 0) {
    try {
      return new URL(originHeader.trim()).origin;
    } catch {
      return 'INVALID_ORIGIN';
    }
  }

  const refererHeader = req.headers.referer;
  if (typeof refererHeader === 'string' && refererHeader.trim().length > 0) {
    try {
      return new URL(refererHeader.trim()).origin;
    } catch {
      return 'INVALID_ORIGIN';
    }
  }

  return null;
}

export const csrfOriginCheck: RequestHandler = (req, _res, next) => {
  if (!STATE_CHANGING_METHODS.has(req.method.toUpperCase())) {
    return next();
  }

  const requestOrigin = extractRequestOrigin(req);
  if (!requestOrigin) {
    return next();
  }
  if (requestOrigin === 'INVALID_ORIGIN') {
    return next(forbidden('Invalid request origin'));
  }

  if (env.ALLOWED_ORIGINS.includes(requestOrigin)) {
    return next();
  }

  if (env.NODE_ENV !== 'production') {
    const hostHeader = req.get('host');
    if (hostHeader) {
      const sameHostHttp = `http://${hostHeader}`;
      const sameHostHttps = `https://${hostHeader}`;
      if (requestOrigin === sameHostHttp || requestOrigin === sameHostHttps) {
        return next();
      }
    }
  }

  return next(forbidden('Cross-origin write request blocked'));
};
