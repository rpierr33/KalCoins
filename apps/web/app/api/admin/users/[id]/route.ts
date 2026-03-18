import { NextRequest } from 'next/server';
import { auth } from '@/lib/auth';
import prisma from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';
import logger from '@/lib/logger';
import {
  successResponse,
  unauthorizedResponse,
  forbiddenResponse,
  notFoundResponse,
  errorResponse,
} from '@/lib/response';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const rateLimited = await rateLimit(req, 'general');
  if (rateLimited) return rateLimited;

  try {
    const session = await auth();
    if (!session?.user) return unauthorizedResponse();

    const role = (session.user as any).role;
    if (role !== 'ADMIN' && role !== 'SUPER_ADMIN') {
      return forbiddenResponse('Admin access required');
    }

    const { id } = await params;

    const user = await prisma.user.findUnique({
      where: { id },
      include: {
        wallet: true,
        country: true,
        _count: {
          select: {
            tradesSent: true,
            tradesReceived: true,
            cashouts: true,
            notifications: true,
          },
        },
      },
    });

    if (!user) {
      return notFoundResponse('User not found');
    }

    return successResponse({
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      countryCode: user.countryCode,
      preferredCurrency: user.preferredCurrency,
      role: user.role,
      status: user.status,
      avatarUrl: user.avatarUrl,
      createdAt: user.createdAt.toISOString(),
      lastActiveAt: user.lastActiveAt?.toISOString() ?? null,
      country: {
        code: user.country.code,
        name: user.country.name,
        currencyCode: user.country.currencyCode,
      },
      wallet: user.wallet
        ? {
            id: user.wallet.id,
            balance: user.wallet.balance.toString(),
            frozen: user.wallet.frozen.toString(),
            updatedAt: user.wallet.updatedAt.toISOString(),
          }
        : null,
      stats: {
        tradesSent: user._count.tradesSent,
        tradesReceived: user._count.tradesReceived,
        cashouts: user._count.cashouts,
        notifications: user._count.notifications,
      },
    });
  } catch (err) {
    logger.error({ err }, 'Failed to fetch user details');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
