import fs from 'node:fs/promises';
import { createApp } from './app.js';
import { env } from './utils/env.js';
import { disconnectPrisma, prisma } from './utils/prisma.js';
import { logger } from './utils/logger.js';

async function startServer() {
  if (env.STORAGE_PROVIDER === 'local') {
    await fs.mkdir(env.RESOLVED_UPLOAD_DIR, { recursive: true, mode: 0o750 });
  }

  await prisma.$connect();
  logger.info('Connected to PostgreSQL database');

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info(`InfraWatch API listening on port ${env.PORT}`, {
      environment: env.NODE_ENV,
      docsUrl: env.NODE_ENV !== 'production' ? `http://localhost:${env.PORT}/api-docs` : undefined,
    });
  });

  server.on('error', async (err) => {
    if (err?.code === 'EADDRINUSE') {
      logger.error(
        `Port ${env.PORT} is already in use. On macOS, AirPlay Receiver (ControlCenter) often occupies port 5000. Update PORT in backend/.env (e.g. PORT=5001) or disable AirPlay Receiver.`,
        { port: env.PORT, code: err.code }
      );
    } else {
      logger.error('HTTP server failed to start', { error: err });
    }
    await disconnectPrisma();
    process.exit(1);
  });

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`Received ${signal}; shutting down gracefully`);
    server.close(async () => {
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
  logger.error('Failed to start InfraWatch server', { error: err });
  await disconnectPrisma();
  process.exit(1);
});
