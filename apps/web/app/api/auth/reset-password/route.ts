import { NextRequest } from 'next/server';
import { resetPasswordSchema } from '@kalcoins/shared';
import bcrypt from 'bcryptjs';
import prisma from '@/lib/db';
import redis from '@/lib/redis';
import { rateLimit } from '@/lib/rate-limit';
import logger from '@/lib/logger';
import { successResponse, validationError, errorResponse } from '@/lib/response';

export async function POST(req: NextRequest) {
  const rateLimited = await rateLimit(req, 'auth');
  if (rateLimited) return rateLimited;

  try {
    const body = await req.json();
    const parsed = resetPasswordSchema.safeParse(body);

    if (!parsed.success) {
      return validationError(parsed.error);
    }

    const { token, password } = parsed.data;
    const redisKey = `password-reset:${token}`;

    // Look up the reset token
    const stored = await redis.get(redisKey);

    if (!stored) {
      return errorResponse(
        'Reset token is invalid or has expired',
        400,
        'INVALID_TOKEN',
      );
    }

    const { userId } = JSON.parse(stored) as { userId: string; email: string };

    // Verify user exists
    const user = await prisma.user.findUnique({ where: { id: userId } });

    if (!user) {
      return errorResponse('User not found', 404, 'NOT_FOUND');
    }

    if (user.status === 'SUSPENDED' || user.status === 'CLOSED') {
      return errorResponse('Account is not active', 403, 'ACCOUNT_INACTIVE');
    }

    // Hash the new password
    const passwordHash = await bcrypt.hash(password, 12);

    // Update user password
    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });

    // Delete the used token
    await redis.del(redisKey);

    // Invalidate all other reset tokens for this user (best-effort)
    // In production, consider scanning for keys or using a token family approach

    logger.info({ userId }, 'Password reset successfully');

    return successResponse({ message: 'Password has been reset successfully' });
  } catch (err) {
    logger.error({ err }, 'Password reset failed');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
