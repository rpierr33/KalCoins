import Redis from 'ioredis';

const globalForRedis = globalThis as unknown as { redis: Redis };

export const redis = globalForRedis.redis || new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
  maxRetriesPerRequest: 3,
  retryStrategy: (times) => {
    if (times > 5) return null; // Stop retrying after 5 attempts
    return Math.min(times * 50, 2000);
  },
  lazyConnect: true,
  enableOfflineQueue: false,
});

// Suppress connection errors in dev when Redis isn't running
redis.on('error', () => {});

if (process.env.NODE_ENV !== 'production') globalForRedis.redis = redis;

export default redis;
