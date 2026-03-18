import { RateLimiterRedis } from 'rate-limiter-flexible';
import redis from './redis';
import { NextRequest } from 'next/server';
import { rateLimitResponse } from './response';

const authLimiter = new RateLimiterRedis({
  storeClient: redis,
  keyPrefix: 'rl:auth',
  points: 5,
  duration: 60, // 5 requests per minute
});

const financialLimiter = new RateLimiterRedis({
  storeClient: redis,
  keyPrefix: 'rl:financial',
  points: 20,
  duration: 60, // 20 requests per minute
});

const generalLimiter = new RateLimiterRedis({
  storeClient: redis,
  keyPrefix: 'rl:general',
  points: 100,
  duration: 60, // 100 requests per minute
});

export type RateLimitType = 'auth' | 'financial' | 'general';

function getLimiter(type: RateLimitType) {
  switch (type) {
    case 'auth': return authLimiter;
    case 'financial': return financialLimiter;
    case 'general': return generalLimiter;
  }
}

export async function rateLimit(req: NextRequest, type: RateLimitType = 'general', userId?: string) {
  const limiter = getLimiter(type);
  const key = userId || req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || 'anonymous';

  try {
    await limiter.consume(key);
    return null; // allowed
  } catch (error: unknown) {
    // If Redis is down, allow the request (fail open in dev)
    if (error && typeof error === 'object' && 'msBeforeNext' in error) {
      return rateLimitResponse();
    }
    // Redis connection error — allow request through
    return null;
  }
}
