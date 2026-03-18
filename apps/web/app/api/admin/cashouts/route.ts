import { NextRequest } from 'next/server';
import { paginationSchema } from '@kalcoins/shared';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import prisma from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';
import logger from '@/lib/logger';
import { MOCK_MODE, MOCK_CASHOUTS } from '@/lib/mock-data';
import {
  successResponse,
  validationError,
  unauthorizedResponse,
  forbiddenResponse,
  errorResponse,
} from '@/lib/response';

const cashoutFilterSchema = paginationSchema.extend({
  status: z.enum(['PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED']).optional(),
});

export async function GET(req: NextRequest) {
  if (MOCK_MODE) {
    return successResponse(MOCK_CASHOUTS, { total: MOCK_CASHOUTS.length, page: 1, limit: 20 });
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

    const { searchParams } = new URL(req.url);
    const parsed = cashoutFilterSchema.safeParse({
      page: searchParams.get('page') ?? undefined,
      limit: searchParams.get('limit') ?? undefined,
      sortBy: searchParams.get('sortBy') ?? undefined,
      sortOrder: searchParams.get('sortOrder') ?? undefined,
      status: searchParams.get('status') ?? undefined,
    });

    if (!parsed.success) {
      return validationError(parsed.error);
    }

    const { page, limit, sortOrder, status } = parsed.data;
    const skip = (page - 1) * limit;

    const where: Record<string, any> = {};
    if (status) where.status = status;

    const [cashouts, total] = await Promise.all([
      prisma.cashoutRequest.findMany({
        where,
        orderBy: { createdAt: sortOrder },
        skip,
        take: limit,
        include: {
          user: {
            select: {
              id: true,
              email: true,
              displayName: true,
              countryCode: true,
            },
          },
        },
      }),
      prisma.cashoutRequest.count({ where }),
    ]);

    const data = cashouts.map((c) => ({
      id: c.id,
      userId: c.user.id,
      userEmail: c.user.email,
      userName: c.user.displayName,
      userCountry: c.user.countryCode,
      status: c.status,
      grossTokenAmount: c.tokenAmount.toString(),
      feeAmountTokens: c.feeAmount.toString(),
      netTokensRedeemed: c.netTokens.toString(),
      fxRateAtRequest: c.fxRateAtRequest.toString(),
      localCurrency: c.currencyCode,
      localCurrencyEstimate: c.localAmount.toString(),
      adminNote: c.adminNote,
      createdAt: c.createdAt.toISOString(),
      processedAt: c.processedAt?.toISOString() ?? null,
      completedAt: c.completedAt?.toISOString() ?? null,
    }));

    return successResponse(data, { total, page, limit });
  } catch (err) {
    logger.error({ err }, 'Failed to list cashout requests');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
