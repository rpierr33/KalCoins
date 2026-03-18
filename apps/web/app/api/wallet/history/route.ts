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
  errorResponse,
} from '@/lib/response';

export async function GET(req: NextRequest) {
  if (MOCK_MODE) {
    const { searchParams } = new URL(req.url);
    const page = parseInt(searchParams.get('page') ?? '1', 10);
    const limit = parseInt(searchParams.get('limit') ?? '20', 10);
    const start = (page - 1) * limit;
    const entries = MOCK_LEDGER_ENTRIES.slice(start, start + limit).map((entry) => ({
      id: entry.id,
      entryType: entry.type as 'DEBIT' | 'CREDIT',
      amount: entry.amount,
      balanceAfter: entry.balanceAfter,
      description: entry.description,
      createdAt: entry.createdAt,
      transactionDescription: entry.transactionDescription,
    }));
    return successResponse(entries, { total: MOCK_LEDGER_ENTRIES.length, page, limit });
  }

  const rateLimited = await rateLimit(req, 'general');
  if (rateLimited) return rateLimited;

  try {
    const session = await auth();
    if (!session?.user) return unauthorizedResponse();

    const userId = session.user.id!;
    const userStatus = (session.user as any).status;

    if (userStatus === 'SUSPENDED' || userStatus === 'CLOSED') {
      return errorResponse('Account is not active', 403, 'ACCOUNT_INACTIVE');
    }

    // Parse pagination from query params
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
        where: { userId },
        orderBy: { createdAt: sortOrder },
        skip,
        take: limit,
        include: {
          transaction: {
            select: {
              id: true,
              type: true,
              description: true,
              status: true,
            },
          },
        },
      }),
      prisma.ledgerEntry.count({ where: { userId } }),
    ]);

    const data = entries.map((entry) => ({
      id: entry.id,
      entryType: entry.type as 'DEBIT' | 'CREDIT',
      amount: entry.amount.toString(),
      balanceAfter: entry.balanceAfter.toString(),
      description: entry.description,
      createdAt: entry.createdAt.toISOString(),
      transactionDescription: entry.transaction.description ?? undefined,
    }));

    return successResponse(data, { total, page, limit });
  } catch (err) {
    logger.error({ err }, 'Failed to fetch wallet history');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
