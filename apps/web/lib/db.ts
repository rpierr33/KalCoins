import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient | null };

function createPrismaClient(): PrismaClient {
  if (process.env.MOCK_MODE === 'true') {
    // Return a proxy that throws helpful errors if accidentally used in mock mode
    return new Proxy({} as PrismaClient, {
      get(_, prop) {
        if (prop === 'then') return undefined; // Prevent Promise detection
        if (prop === '$connect' || prop === '$disconnect') return () => Promise.resolve();
        throw new Error(`Database accessed in MOCK_MODE. Called prisma.${String(prop)} — use mock data instead.`);
      },
    });
  }

  return new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });
}

export const prisma = globalForPrisma.prisma || createPrismaClient();

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

export default prisma;
