import express from 'express';
import pino from 'pino';
import { PassThrough } from 'node:stream';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/db/prisma.js';
import { errorHandler } from '../src/middleware/errorHandler.js';

describe('Observability, Redaction & DB Failure Recovery', () => {
  it('attaches X-Request-Id header and requestId in API error responses', async () => {
    const app = createApp();
    const res = await request(app)
      .get('/api/public/jobs/nonexistent-job-slug-99999')
      .set('x-request-id', 'req-test-trace-1234');

    expect(res.status).toBe(404);
    expect(res.headers['x-request-id']).toBe('req-test-trace-1234');
    expect(res.body.error.requestId).toBe('req-test-trace-1234');
  });

  it('redacts passwords, tokens, cookies, email body, and document content in Pino logs', () => {
    const stream = new PassThrough();
    let captured = '';
    stream.on('data', (chunk) => {
      captured += chunk.toString('utf8');
    });

    const testLogger = pino(
      {
        level: 'info',
        redact: {
          paths: [
            'req.headers.authorization',
            'req.headers.cookie',
            'res.headers["set-cookie"]',
            'password',
            'token',
            'cookie',
            'email',
            'body',
            'resumeText',
            'documentContent',
          ],
          censor: '[REDACTED]',
        },
      },
      stream,
    );

    testLogger.info(
      {
        req: { headers: { authorization: 'Bearer super-secret-jwt', cookie: 'ats.sid=secret-cookie' } },
        password: 'MySecretPassword!1',
        token: 'raw-reset-token-abc',
        cookie: 'session-cookie-xyz',
        email: 'private-user@example.org',
        body: 'Sensitive email body content',
        resumeText: 'Confidential candidate resume text',
        documentContent: 'Passport number 9999-8888',
      },
      'Audit redaction check',
    );

    expect(captured).not.toContain('super-secret-jwt');
    expect(captured).not.toContain('secret-cookie');
    expect(captured).not.toContain('MySecretPassword!1');
    expect(captured).not.toContain('raw-reset-token-abc');
    expect(captured).not.toContain('session-cookie-xyz');
    expect(captured).not.toContain('private-user@example.org');
    expect(captured).not.toContain('Sensitive email body content');
    expect(captured).not.toContain('Confidential candidate resume text');
    expect(captured).not.toContain('Passport number 9999-8888');
    expect(captured).toContain('[REDACTED]');
  });

  it('returns 503 DATABASE_UNAVAILABLE on DB connection error and recovers cleanly', async () => {
    const errApp = express();
    errApp.use((req, res, next) => {
      req.id = 'db-fail-req-01';
      res.setHeader('X-Request-Id', 'db-fail-req-01');
      next();
    });
    errApp.get('/test-db-fail', (_req, _res, next) => {
      const dbErr = Object.assign(new Error("Can't reach database server"), {
        name: 'PrismaClientInitializationError',
        code: 'P1001',
      });
      next(dbErr);
    });
    errApp.use(errorHandler);

    const failRes = await request(errApp).get('/test-db-fail');
    expect(failRes.status).toBe(503);
    expect(failRes.body.error.code).toBe('DATABASE_UNAVAILABLE');
    expect(failRes.body.error.requestId).toBe('db-fail-req-01');

    // Confirm /healthz reports 503 when DB query fails, then recovers to 200
    let failDb = true;
    const spy = vi
      .spyOn(prisma, '$queryRaw')
      .mockImplementation(
        (() => (failDb ? Promise.reject(new Error('P1001')) : Promise.resolve([{ '?column?': 1 }]))) as never,
      );
    try {
      const app = createApp();
      const downRes = await request(app).get('/healthz');
      expect(downRes.status).toBe(503);
      expect(downRes.body.database).toBe('disconnected');

      failDb = false;
      const okRes = await request(app).get('/healthz');
      expect(okRes.status).toBe(200);
      expect(okRes.body.status).toBe('ok');
      expect(okRes.body.database).toBe('connected');
    } finally {
      spy.mockRestore();
    }
  });
});
