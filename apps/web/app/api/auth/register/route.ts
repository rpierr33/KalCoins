import { NextRequest } from 'next/server';
import { registerSchema, registerAgentSchema } from '@kalcoins/shared';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import prisma from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';
import logger from '@/lib/logger';
import {
  successResponse,
  validationError,
  errorResponse,
  conflictResponse,
} from '@/lib/response';

export async function POST(req: NextRequest) {
  const rateLimited = await rateLimit(req, 'auth');
  if (rateLimited) return rateLimited;

  try {
    const body = await req.json();

    // Determine if this is an agent registration
    const isAgentRegistration = body.role === 'AGENT';

    // Validate with appropriate schema
    const parsed = isAgentRegistration
      ? registerAgentSchema.safeParse(body)
      : registerSchema.safeParse(body);

    if (!parsed.success) {
      return validationError(parsed.error);
    }

    const { email, password, displayName, username, countryCode, preferredCurrency } = parsed.data;
    const normalizedEmail = email.toLowerCase().trim();

    // Check if email already exists
    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existingUser) {
      return conflictResponse('An account with this email already exists');
    }

    // Check if username already exists
    const existingUsername = await prisma.user.findUnique({
      where: { username },
    });

    if (existingUsername) {
      return conflictResponse('This username is already taken');
    }

    // Verify country exists
    const country = await prisma.country.findUnique({
      where: { code: countryCode.toUpperCase() },
    });

    if (!country) {
      return errorResponse('Unsupported country code', 400, 'INVALID_COUNTRY');
    }

    // Hash password with bcrypt
    const passwordHash = await bcrypt.hash(password, 12);

    // Generate email verification token
    const verificationToken = crypto.randomBytes(32).toString('hex');
    const verificationExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

    // Create user + wallet (+ agent profile if AGENT) in a transaction
    const user = await prisma.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: {
          email: normalizedEmail,
          username,
          passwordHash,
          displayName,
          countryCode: countryCode.toUpperCase(),
          currencyCode: preferredCurrency || country.currencyCode,
          status: 'ACTIVE', // Will be set to pending once email verification is enforced
          role: isAgentRegistration ? 'AGENT' : 'USER',
        },
      });

      // Create the user's wallet with zero balance
      await tx.wallet.create({
        data: {
          userId: newUser.id,
          balance: 0,
          frozen: 0,
        },
      });

      // If agent registration, create AgentProfile
      if (isAgentRegistration) {
        const agentData = parsed.data as unknown as {
          businessName: string;
          businessAddress?: string;
          businessPhone?: string;
          licenseNumber?: string;
        };

        await tx.agentProfile.create({
          data: {
            userId: newUser.id,
            businessName: agentData.businessName,
            businessAddress: agentData.businessAddress ?? null,
            businessPhone: agentData.businessPhone ?? null,
            licenseNumber: agentData.licenseNumber ?? null,
          },
        });
      }

      return newUser;
    });

    // Log verification link to console (TODO: send email)
    const verificationLink = `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/verify-email?token=${verificationToken}`;
    logger.info(
      { userId: user.id, email: normalizedEmail, verificationLink },
      'Email verification link generated (TODO: send via email service)',
    );

    // Store verification token in Redis with expiry
    const { default: redis } = await import('@/lib/redis');
    await redis.setex(
      `email-verify:${verificationToken}`,
      Math.floor((verificationExpiry.getTime() - Date.now()) / 1000),
      JSON.stringify({ userId: user.id, email: normalizedEmail }),
    );

    return successResponse(
      {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        username: user.username,
        countryCode: user.countryCode,
        preferredCurrency: user.currencyCode,
        role: user.role,
        status: user.status,
        createdAt: user.createdAt.toISOString(),
      },
      undefined,
      201,
    );
  } catch (err) {
    logger.error({ err }, 'Registration failed');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
