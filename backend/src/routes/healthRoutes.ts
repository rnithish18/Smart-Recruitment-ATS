import fs from 'node:fs';
import { Router, type RequestHandler } from 'express';
import { getActiveAiState } from '../assistant/aiAdapter.js';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { getUploadDriver, getUploadsRoot } from '../services/fileStorageService.js';

export const healthRouter = Router();

const handleHealthz: RequestHandler = async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ status: 'ok', database: 'connected' });
  } catch {
    res.setHeader('Cache-Control', 'no-store');
    res.status(503).json({ status: 'error', database: 'disconnected' });
  }
};

const handleReadyz: RequestHandler = async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    const driver = getUploadDriver();
    if (driver === 'database') {
      await prisma.storedFile.findFirst({ select: { storageKey: true } });
    } else {
      const root = getUploadsRoot();
      fs.accessSync(root, fs.constants.R_OK | fs.constants.W_OK);
    }
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ status: 'ready', database: 'connected', uploadDriver: driver });
  } catch {
    res.setHeader('Cache-Control', 'no-store');
    res.status(503).json({ status: 'not_ready' });
  }
};

healthRouter.get('/health', handleHealthz);
healthRouter.get('/healthz', handleHealthz);
healthRouter.get('/readyz', handleReadyz);

export const publicConfigHandler: RequestHandler = (_req, res) => {
  const aiState = getActiveAiState();
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    maxUploadMb: env.MAX_UPLOAD_MB,
    demoMode: env.DEMO_MODE,
    aiProvider: aiState.provider,
    aiEnabled: aiState.enabled,
    mailMode: env.MAIL_MODE,
    dataRetentionDays: env.DATA_RETENTION_DAYS,
    privacyContactEmail: env.PRIVACY_CONTACT_EMAIL,
    googleAuthEnabled: env.GOOGLE_AUTH_ENABLED,
    socketUrl: env.SOCKET_PUBLIC_URL,
  });
};
