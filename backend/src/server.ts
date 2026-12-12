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

async function shutdown() {
  stopWorker();
  await closeSocketServer();
  server.close(async () => {
    await prisma.$disconnect();
    await pgPool.end();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
