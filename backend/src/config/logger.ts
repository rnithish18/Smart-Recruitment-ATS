import pino from 'pino';
import { env } from './env.js';

export const logger = pino({
  level: env.NODE_ENV === 'test' ? 'silent' : 'info',
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'req.headers["x-csrf-token"]',
      'req.headers["x-forwarded-for"]',
      'req.headers["x-real-ip"]',
      'req.headers.forwarded',
      'res.headers["set-cookie"]',
      'req.body.password',
      'req.body.currentPassword',
      'req.body.newPassword',
      'req.body.temporaryPassword',
      'req.body.email',
      'req.body.phone',
      'req.body.fullName',
      'req.body.coverNote',
      'req.body.token',
      'password',
      'passwordHash',
      'token',
      'rawToken',
      'csrfToken',
      'resetToken',
      'email',
      'phone',
      'fullName',
      'resumeText',
    ],
    censor: '[REDACTED]',
  },
});
