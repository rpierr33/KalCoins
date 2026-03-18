import { NextRequest } from 'next/server';
import { auth } from '@/lib/auth';
import prisma from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';
import logger from '@/lib/logger';
import { MOCK_MODE, MOCK_COUNTRIES } from '@/lib/mock-data';
import {
  successResponse,
  unauthorizedResponse,
  forbiddenResponse,
  errorResponse,
} from '@/lib/response';

export async function GET(req: NextRequest) {
  if (MOCK_MODE) {
    return successResponse(MOCK_COUNTRIES);
  }

  const rateLimited = await rateLimit(req, 'general');
  if (rateLimited) return rateLimited;

  try {
    const session = await auth();
    if (!session?.user) return unauthorizedResponse();

    const role = (session.user as any).role;
    if (role !== 'ADMIN' && role !== 'SUPER_ADMIN') {
      return forbiddenResponse('Admin access required');
    }

    const countries = await prisma.country.findMany({
      orderBy: { name: 'asc' },
      include: {
        _count: {
          select: { users: true },
        },
      },
    });

    const data = countries.map((c) => ({
      code: c.code,
      name: c.name,
      currencyCode: c.currencyCode,
      currencySymbol: c.currencySymbol,
      purchaseEnabled: c.purchaseEnabled,
      cashoutEnabled: c.cashoutEnabled,
      tradingEnabled: c.tradeEnabled,
      minPurchaseTokens: c.minPurchaseTokens.toString(),
      maxPurchaseTokens: c.maxPurchaseTokens.toString(),
      minCashoutTokens: c.minCashoutTokens.toString(),
      maxCashoutTokens: c.maxCashoutTokens.toString(),
      userCount: c._count.users,
    }));

    return successResponse(data);
  } catch (err) {
    logger.error({ err }, 'Failed to list countries');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
