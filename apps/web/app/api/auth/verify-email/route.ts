import { NextRequest } from 'next/server';
import { verifyEmailSchema } from '@kalcoins/shared';
import prisma from '@/lib/db';
import redis from '@/lib/redis';
import { rateLimit } from '@/lib/rate-limit';
import logger from '@/lib/logger';
import {
  successResponse,
  validationError,
  errorResponse,
} from '@/lib/response';

export async function POST(req: NextRequest) {
  const rateLimited = await rateLimit(req, 'auth');
  if (rateLimited) return rateLimited;

  try {
    const body = await req.json();
    const parsed = verifyEmailSchema.safeParse(body);

    if (!parsed.success) {
      return validationError(parsed.error);
    }

    const { token } = parsed.data;
    const redisKey = `email-verify:${token}`;

    // Look up the verification token in Redis
    const stored = await redis.get(redisKey);

    if (!stored) {
      return errorResponse(
        'Verification token is invalid or has expired',
        400,
        'INVALID_TOKEN',
      );
    }

    const { userId, email } = JSON.parse(stored) as {
      userId: string;
      email: string;
    };

    // Verify the user exists and is in a verifiable state
    const user = await prisma.user.findUnique({ where: { id: userId } });

    if (!user) {
      return errorResponse('User not found', 404, 'NOT_FOUND');
    }

    if (user.status === 'ACTIVE') {
      // Already verified — delete token and return success idempotently
      await redis.del(redisKey);
      return successResponse({ message: 'Email already verified' });
    }

    // Update user status to ACTIVE
    await prisma.user.update({
      where: { id: userId },
      data: { status: 'ACTIVE' },
    });

    // Delete the used token
    await redis.del(redisKey);

    logger.info({ userId, email }, 'Email verified successfully');

    return successResponse({ message: 'Email verified successfully' });
  } catch (err) {
    logger.error({ err }, 'Email verification failed');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
