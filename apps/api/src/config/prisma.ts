import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

const globalForPrisma = globalThis as typeof globalThis & {
  __perpusPrisma?: PrismaClient;
};

function createPrismaClient(): PrismaClient {
  const connectionString = process.env['DATABASE_URL'];
  if (!connectionString) {
    throw new Error('DATABASE_URL tidak ditemukan di environment.');
  }

  const adapter = new PrismaPg({ connectionString });
  const logLevels: Array<'query' | 'warn' | 'error'> =
    process.env['DEBUG_SQL'] === 'true' ? ['query', 'warn', 'error'] : ['warn', 'error'];

  return new PrismaClient({
    adapter,
    log: logLevels,
  });
}

export const prisma: PrismaClient = globalForPrisma.__perpusPrisma ?? createPrismaClient();

if (process.env['NODE_ENV'] !== 'production') {
  globalForPrisma.__perpusPrisma = prisma;
}
