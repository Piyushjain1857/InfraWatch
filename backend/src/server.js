import fs from 'node:fs/promises';
import http from 'node:http';
import { createApp } from './app.js';
import { env } from './utils/env.js';
import { disconnectPrisma, prisma } from './utils/prisma.js';
import { logger } from './utils/logger.js';
import { initRedis, disconnectRedis } from './services/redisService.js';
import { initSocketServer } from './services/socketService.js';
import { startBackgroundWorkers, stopBackgroundWorkers } from './services/slaService.js';
import { isPostgisAvailable } from './services/geoService.js';

async function startServer() {
  if (env.STORAGE_PROVIDER === 'local') {
    await fs.mkdir(env.RESOLVED_UPLOAD_DIR, { recursive: true, mode: 0o750 });
  }

  await prisma.$connect();
  const postgisReady = await isPostgisAvailable();
  logger.info('Connected to PostgreSQL database', { postgisEnabled: postgisReady });

  await initRedis();

  const app = createApp();
  const server = http.createServer(app);
  const io = initSocketServer(server);

  await startBackgroundWorkers();

  server.listen(env.PORT, () => {
    logger.info(`InfraWatch AI API listening on port ${env.PORT}`, {
      environment: env.NODE_ENV,
      postgisEnabled: postgisReady,
      docsUrl: env.NODE_ENV !== 'production' ? `http://localhost:${env.PORT}/api-docs` : undefined,
    });
  });

  server.on('error', async (err) => {
    if (err?.code === 'EADDRINUSE') {
      logger.error(
        `Port ${env.PORT} is already in use. On macOS, AirPlay Receiver often occupies port 5000. Update PORT in backend/.env (e.g. PORT=5001).`,
        { port: env.PORT, code: err.code }
      );
    } else {
      logger.error('HTTP server failed to start', { error: err });
    }
    await stopBackgroundWorkers();
    await disconnectRedis();
    await disconnectPrisma();
    process.exit(1);
  });

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`Received ${signal}; shutting down gracefully`);
    await stopBackgroundWorkers();
    io?.close();
    server.close(async () => {
      await disconnectRedis();
      await disconnectPrisma();
      process.exit(0);
    });
    setTimeout(() => {
      logger.error('Forced shutdown after timeout');
      process.exit(1);
    }, 10000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch(async (err) => {
  logger.error('Failed to start InfraWatch AI server', { error: err });
  await stopBackgroundWorkers().catch(() => {});
  await disconnectRedis().catch(() => {});
  await disconnectPrisma().catch(() => {});
  process.exit(1);
});
