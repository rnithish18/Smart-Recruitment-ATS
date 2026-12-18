import crypto from 'node:crypto';
import type { ErrorRequestHandler } from 'express';
import multer from 'multer';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { AppError } from '../utils/errors.js';

function isDatabaseConnectivityError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = 'name' in err ? String((err as { name?: unknown }).name) : '';
  const code = 'code' in err ? String((err as { code?: unknown }).code) : '';
  if (name === 'PrismaClientInitializationError') return true;
  return ['P1001', 'P1002', 'P1008', 'P1017', 'ECONNREFUSED', 'ETIMEDOUT'].includes(code);
}

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  const requestId =
    typeof req.id === 'string' && req.id ? req.id : crypto.randomUUID();
  if (!res.headersSent) {
    res.setHeader('X-Request-Id', requestId);
  }

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({
        error: {
          code: 'FILE_TOO_LARGE',
          message: `File exceeds maximum size of ${env.MAX_UPLOAD_MB} MB`,
          requestId,
        },
      });
      return;
    }
    res.status(400).json({
      error: {
        code: 'UPLOAD_ERROR',
        message: err.message,
        requestId,
      },
    });
    return;
  }

  if (err instanceof AppError) {
    res.status(err.status).json({
      error: {
        code: err.code,
        message: err.message,
        requestId,
        ...(err.fields ? { fields: err.fields } : {}),
      },
    });
    return;
  }

  // csrf-sync invalid token error
  if (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: string }).code === 'EBADCSRFTOKEN'
  ) {
    res.status(403).json({
      error: {
        code: 'INVALID_CSRF',
        message: 'Invalid or missing CSRF token',
        requestId,
      },
    });
    return;
  }

  if (isDatabaseConnectivityError(err)) {
    logger.error({ err, requestId }, 'Database connectivity error');
    res.status(503).json({
      error: {
        code: 'DATABASE_UNAVAILABLE',
        message: 'Database connection temporarily unavailable. Please retry in a moment.',
        requestId,
      },
    });
    return;
  }

  logger.error({ err, requestId }, 'Unhandled server error');
  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message:
        env.NODE_ENV === 'production'
          ? 'An unexpected error occurred'
          : err instanceof Error
            ? err.message
            : 'An unexpected error occurred',
      requestId,
    },
  });
};
