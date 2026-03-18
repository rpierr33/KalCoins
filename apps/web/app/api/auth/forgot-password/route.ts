import { NextRequest } from 'next/server';
import { forgotPasswordSchema } from '@kalcoins/shared';
import crypto from 'crypto';
import prisma from '@/lib/db';
import redis from '@/lib/redis';
import { rateLimit } from '@/lib/rate-limit';
import logger from '@/lib/logger';
import { successResponse, validationError, errorResponse } from '@/lib/response';

const RESET_TOKEN_TTL = 60 * 60; // 1 hour in seconds

export async function POST(req: NextRequest) {
  const rateLimited = await rateLimit(req, 'auth');
  if (rateLimited) return rateLimited;

  try {
    const body = await req.json();
    const parsed = forgotPasswordSchema.safeParse(body);

    if (!parsed.success) {
      return validationError(parsed.error);
    }

    const { email } = parsed.data;
    const normalizedEmail = email.toLowerCase().trim();

    // Always return success to prevent email enumeration
    const genericMessage = 'If an account with that email exists, a password reset link has been sent.';

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user) {
      // Return success even if user doesn't exist to prevent enumeration
      return successResponse({ message: genericMessage });
    }

    if (user.status === 'SUSPENDED' || user.status === 'CLOSED') {
      // Don't reveal account status; return same generic message
      return successResponse({ message: genericMessage });
    }

    // Generate reset token
    const resetToken = crypto.randomBytes(32).toString('hex');

    // Store in Redis with 1-hour TTL
    await redis.setex(
      `password-reset:${resetToken}`,
      RESET_TOKEN_TTL,
      JSON.stringify({ userId: user.id, email: normalizedEmail }),
    );

    // Log reset link to console (TODO: send email)
    const resetLink = `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/reset-password?token=${resetToken}`;
    logger.info(
      { userId: user.id, email: normalizedEmail, resetLink },
      'Password reset link generated (TODO: send via email service)',
    );

    return successResponse({ message: genericMessage });
  } catch (err) {
    logger.error({ err }, 'Forgot password request failed');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
