import { PrismaClient } from '@prisma/client';
import { logger } from './logger.js';

const globalForPrisma = globalThis;

export const prisma =
  globalForPrisma.__infrawatchPrisma ||
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.__infrawatchPrisma = prisma;
}

export async function disconnectPrisma() {
  try {
    await prisma.$disconnect();
    logger.info('Prisma disconnected cleanly');
  } catch (err) {
    logger.error('Error disconnecting Prisma', { error: err });
  }
}
