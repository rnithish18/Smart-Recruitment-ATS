import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { pgPool, prisma } from './db/prisma.js';
import { startNotificationWorker } from './services/notificationWorker.js';
import { attachSocketServer, closeSocketServer } from './services/socketService.js';

const app = createApp();
const stopWorker = startNotificationWorker(10_000);

const server = app.listen(env.PORT, () => {
  logger.info(
    {
      port: env.PORT,
      mailMode: env.MAIL_MODE,
      uploadDriver: env.UPLOAD_DRIVER,
      trustProxy: env.TRUST_PROXY,
      maxUploadMb: env.MAX_UPLOAD_MB,
      demoMode: env.DEMO_MODE,
    },
    'ATS API listening',
  );
});

attachSocketServer(server);

let shuttingDown = false;

async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, 'Graceful shutdown initiated');

  const forceExitTimer = setTimeout(() => {
    logger.warn({ signal }, 'Forced exit after shutdown grace timeout');
    process.exit(1);
  }, 10_000);
  forceExitTimer.unref();

  stopWorker();
  await closeSocketServer();
  server.closeIdleConnections?.();
  server.close(async () => {
    try {
      await prisma.$disconnect();
      await pgPool.end();
    } finally {
      clearTimeout(forceExitTimer);
      process.exit(0);
    }
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
