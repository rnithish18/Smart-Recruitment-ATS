import crypto from 'node:crypto';
import type { ErrorRequestHandler } from 'express';
import multer from 'multer';
import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { AppError } from '../utils/errors.js';
import { flattenZodError } from './validate.js';

function isMalformedJsonError(err: unknown): boolean {
  if (!(err instanceof SyntaxError) || typeof err !== 'object' || err === null) {
    return false;
  }
  const typed = err as { type?: unknown; status?: unknown; statusCode?: unknown };
  if (typed.type === 'entity.parse.failed') {
    return true;
  }
  return (typed.status === 400 || typed.statusCode === 400) && 'body' in err;
}

function isPayloadTooLargeError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const typed = err as { type?: unknown; status?: unknown; statusCode?: unknown };
  return typed.type === 'entity.too.large' || typed.status === 413 || typed.statusCode === 413;
}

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

  if (isMalformedJsonError(err)) {
    // Do not echo or log body-parser's raw err.body or message (may include secret fragments)
    res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Request body must be valid JSON',
        requestId,
      },
    });
    return;
  }

  if (isPayloadTooLargeError(err)) {
    res.status(413).json({
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Request payload exceeds maximum allowed size',
        requestId,
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: 'BAD_REQUEST',
        message: 'Invalid input',
        requestId,
        fields: flattenZodError(err),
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
