import { NextRequest } from 'next/server';
import { paginationSchema } from '@kalcoins/shared';
import { auth } from '@/lib/auth';
import prisma from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';
import logger from '@/lib/logger';
import { MOCK_MODE, MOCK_LEDGER_ENTRIES } from '@/lib/mock-data';
import {
  successResponse,
  validationError,
  unauthorizedResponse,
  forbiddenResponse,
  errorResponse,
} from '@/lib/response';

export async function GET(req: NextRequest) {
  if (MOCK_MODE) {
    return successResponse(MOCK_LEDGER_ENTRIES, { total: MOCK_LEDGER_ENTRIES.length, page: 1, limit: 20 });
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
    const parsed = paginationSchema.safeParse({
      page: searchParams.get('page') ?? undefined,
      limit: searchParams.get('limit') ?? undefined,
      sortBy: searchParams.get('sortBy') ?? undefined,
      sortOrder: searchParams.get('sortOrder') ?? undefined,
    });

    if (!parsed.success) {
      return validationError(parsed.error);
    }

    const { page, limit, sortOrder } = parsed.data;
    const skip = (page - 1) * limit;

    const [entries, total] = await Promise.all([
      prisma.ledgerEntry.findMany({
        orderBy: { createdAt: sortOrder },
        skip,
        take: limit,
        include: {
          transaction: {
            select: {
              id: true,
              type: true,
              status: true,
              description: true,
              referenceId: true,
              referenceType: true,
              createdAt: true,
            },
          },
          user: {
            select: {
              id: true,
              email: true,
              displayName: true,
            },
          },
        },
      }),
      prisma.ledgerEntry.count(),
    ]);

    const data = entries.map((entry) => ({
      id: entry.id,
      entryType: entry.type,
      amount: entry.amount.toString(),
      balanceBefore: entry.balanceBefore.toString(),
      balanceAfter: entry.balanceAfter.toString(),
      walletId: entry.walletId,
      userId: entry.userId,
      systemAccountId: entry.systemAccountId,
      description: entry.description,
      createdAt: entry.createdAt.toISOString(),
      user: entry.user
        ? {
            id: entry.user.id,
            email: entry.user.email,
            displayName: entry.user.displayName,
          }
        : null,
      transaction: {
        id: entry.transaction.id,
        type: entry.transaction.type,
        status: entry.transaction.status,
        description: entry.transaction.description,
        referenceId: entry.transaction.referenceId,
        referenceType: entry.transaction.referenceType,
        createdAt: entry.transaction.createdAt.toISOString(),
      },
    }));

    return successResponse(data, { total, page, limit });
  } catch (err) {
    logger.error({ err }, 'Failed to fetch admin ledger');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
