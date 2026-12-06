import express from 'express';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { pgPool } from './db/prisma.js';
import { csrfSynchronisedProtection } from './middleware/csrf.js';
import { loadSessionUser } from './middleware/auth.js';
import { errorHandler } from './middleware/errorHandler.js';
import { adminRouter } from './routes/adminRoutes.js';
import { analyticsRouter } from './routes/analyticsRoutes.js';
import { assistantRouter } from './routes/assistantRoutes.js';
import { authRouter } from './routes/authRoutes.js';
import { candidateRouter } from './routes/candidateRoutes.js';
import { dashboardRouter } from './routes/dashboardRoutes.js';
import { healthRouter } from './routes/healthRoutes.js';
import { interviewRouter } from './routes/interviewRoutes.js';
import { jobRouter } from './routes/jobRoutes.js';
import { offerRouter } from './routes/offerRoutes.js';
import { pipelineRouter } from './routes/pipelineRoutes.js';
import { seoRouter } from './routes/seoRoutes.js';
import { userRouter } from './routes/userRoutes.js';

const PgStore = connectPgSimple(session);

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          fontSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
    }),
  );

  if (env.NODE_ENV !== 'test') {
    app.use(pinoHttp({ logger }));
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
      cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: env.NODE_ENV === 'production',
        maxAge: 24 * 60 * 60 * 1000,
      },
    }),
  );

  app.use(loadSessionUser);

  // Public SEO endpoints (no auth/CSRF required; only exposes open published job slugs)
  app.use('/', seoRouter);

  // Health check before CSRF (GET only anyway)
  app.use('/api', healthRouter);

  // CSRF protection on all state-changing requests under /api
  app.use('/api', csrfSynchronisedProtection);

  app.use('/api/auth', authRouter);
  app.use('/api', userRouter);
  app.use('/api', dashboardRouter);
  app.use('/api', jobRouter);
  app.use('/api', candidateRouter);
  app.use('/api', pipelineRouter);
  app.use('/api', interviewRouter);
  app.use('/api', adminRouter);
  app.use('/api', offerRouter);
  app.use('/api', analyticsRouter);
  app.use('/api', assistantRouter);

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
