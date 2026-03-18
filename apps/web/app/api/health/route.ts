import { NextRequest } from 'next/server';
import prisma from '@/lib/db';
import redis from '@/lib/redis';
import logger from '@/lib/logger';
import { NextResponse } from 'next/server';
import { MOCK_MODE } from '@/lib/mock-data';

interface HealthCheck {
  status: 'healthy' | 'degraded' | 'unhealthy';
  timestamp: string;
  uptime: number;
  checks: {
    database: { status: 'up' | 'down'; latencyMs?: number; error?: string };
    redis: { status: 'up' | 'down'; latencyMs?: number; error?: string };
  };
}

export async function GET(_req: NextRequest) {
  if (MOCK_MODE) {
    return NextResponse.json({
      success: true,
      data: {
        status: 'healthy',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        checks: {
          database: { status: 'up', latencyMs: 0 },
          redis: { status: 'up', latencyMs: 0 },
        },
        mockMode: true,
      },
    });
  }

  const startTime = Date.now();
  const health: HealthCheck = {
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    checks: {
      database: { status: 'down' },
      redis: { status: 'down' },
    },
  };

  // Check database connectivity
  try {
    const dbStart = Date.now();
    await prisma.$queryRaw`SELECT 1`;
    health.checks.database = {
      status: 'up',
      latencyMs: Date.now() - dbStart,
    };
  } catch (err: any) {
    health.checks.database = {
      status: 'down',
      error: err.message || 'Database unreachable',
    };
    health.status = 'unhealthy';
    logger.error({ err }, 'Health check: database is down');
  }

  // Check Redis connectivity
  try {
    const redisStart = Date.now();
    const pong = await redis.ping();
    if (pong !== 'PONG') throw new Error(`Unexpected ping response: ${pong}`);
    health.checks.redis = {
      status: 'up',
      latencyMs: Date.now() - redisStart,
    };
  } catch (err: any) {
    health.checks.redis = {
      status: 'down',
      error: err.message || 'Redis unreachable',
    };
    health.status = health.status === 'unhealthy' ? 'unhealthy' : 'degraded';
    logger.error({ err }, 'Health check: Redis is down');
  }

  const httpStatus = health.status === 'healthy' ? 200 : health.status === 'degraded' ? 200 : 503;

  return NextResponse.json(
    {
      success: health.status !== 'unhealthy',
      data: health,
    },
    { status: httpStatus },
  );
}
