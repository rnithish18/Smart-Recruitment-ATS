import crypto from 'node:crypto';
import express from 'express';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { pgPool } from './db/prisma.js';
import { csrfOriginCheck, csrfSynchronisedProtection } from './middleware/csrf.js';
import { loadSessionUser } from './middleware/auth.js';
import { errorHandler } from './middleware/errorHandler.js';
import { adminRouter } from './routes/adminRoutes.js';
import { analyticsRouter } from './routes/analyticsRoutes.js';
import { assistantRouter } from './routes/assistantRoutes.js';
import { authRouter } from './routes/authRoutes.js';
import { candidateRouter } from './routes/candidateRoutes.js';
import { dashboardRouter } from './routes/dashboardRoutes.js';
import { healthRouter, publicConfigHandler } from './routes/healthRoutes.js';
import { interviewRouter } from './routes/interviewRoutes.js';
import { jobRouter } from './routes/jobRoutes.js';
import { messageTemplateRouter } from './routes/messageTemplateRoutes.js';
import { offerRouter } from './routes/offerRoutes.js';
import { pipelineRouter } from './routes/pipelineRoutes.js';
import { publicApiRouter } from './routes/publicApiRoutes.js';
import { seoRouter } from './routes/seoRoutes.js';
import { stage2Router } from './routes/stage2Routes.js';
import { userRouter } from './routes/userRoutes.js';

const PgStore = connectPgSimple(session);

export function createApp() {
  const app = express();

  app.set('trust proxy', env.TRUST_PROXY);

  app.use((req, res, next) => {
    const incoming = req.header('x-request-id');
    const requestId =
      incoming && /^[a-zA-Z0-9._-]{8,64}$/.test(incoming) ? incoming : crypto.randomUUID();
    req.id = requestId;
    res.setHeader('X-Request-Id', requestId);
    next();
  });

  app.use(
    helmet({
      strictTransportSecurity: {
        maxAge: 63072000,
        includeSubDomains: true,
        preload: true,
      },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      frameguard: { action: 'deny' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'none'"],
          baseUri: ["'none'"],
          formAction: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
    }),
  );

  if (env.NODE_ENV !== 'test') {
    app.use(
      pinoHttp({
        logger,
        genReqId: (req) => req.id ?? crypto.randomUUID(),
        serializers: {
          req: (req) => ({
            id: req.id,
            method: req.method,
            url: typeof req.url === 'string' ? req.url.split('?')[0] : '',
          }),
          res: (res) => ({
            statusCode: res.statusCode,
          }),
        },
      }),
    );
  }

  app.use(express.json({ limit: '1mb' }));

  app.use(
    session({
      name: 'ats.sid',
      store: new PgStore({
        pool: pgPool,
        tableName: 'sessions',
        createTableIfMissing: false,
      }),
      secret: env.SESSION_SECRET,
      resave: false,
      saveUninitialized: false,
      proxy: env.TRUST_PROXY > 0,
      cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: env.NODE_ENV === 'production',
        maxAge: 24 * 60 * 60 * 1000,
      },
    }),
  );

  app.use(loadSessionUser);

  // Root health and public SEO endpoints (no auth/CSRF required)
  app.use('/', healthRouter);
  app.use('/', seoRouter);

  // Health and public runtime config before CSRF (GET only)
  app.use('/api', healthRouter);
  app.get('/api/public/config', publicConfigHandler);

  // Scoped read-only public API (header API key auth, strictly read-only)
  app.use('/api/v1', publicApiRouter);

  // Origin check and CSRF protection on all state-changing requests under /api
  app.use('/api', csrfOriginCheck);
  app.use('/api', csrfSynchronisedProtection);

  app.use('/api/auth', authRouter);
  app.use('/api', userRouter);
  app.use('/api', dashboardRouter);
  app.use('/api', jobRouter);
  app.use('/api', candidateRouter);
  app.use('/api', pipelineRouter);
  app.use('/api', messageTemplateRouter);
  app.use('/api', interviewRouter);
  app.use('/api', adminRouter);
  app.use('/api', offerRouter);
  app.use('/api', analyticsRouter);
  app.use('/api', assistantRouter);
  app.use('/api', stage2Router);

  app.use('/api', (_req, res) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'Endpoint not found',
      },
    });
  });

  app.use(errorHandler);

  return app;
}
