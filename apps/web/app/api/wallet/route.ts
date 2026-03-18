import { NextRequest } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { auth } from '@/lib/auth';
import prisma from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';
import logger from '@/lib/logger';
import { MOCK_MODE, MOCK_WALLETS, MOCK_LEDGER_ENTRIES } from '@/lib/mock-data';
import {
  successResponse,
  unauthorizedResponse,
  errorResponse,
  notFoundResponse,
} from '@/lib/response';

export async function GET(req: NextRequest) {
  if (MOCK_MODE) {
    const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });
    const userId = token?.id as string;
    const wallet = MOCK_WALLETS[userId] || { balance: '0', frozen: '0' };
    const recentActivity = MOCK_LEDGER_ENTRIES.slice(0, 10).map((entry) => ({
      id: entry.id,
      entryType: entry.type as 'DEBIT' | 'CREDIT',
      amount: entry.amount,
      balanceAfter: entry.balanceAfter,
      description: entry.description,
      createdAt: entry.createdAt,
      transactionDescription: entry.transactionDescription,
    }));
    return successResponse({
      balance: {
        id: 'mock-wallet-id',
        cachedBalance: wallet.balance,
        currency: 'KLC',
        updatedAt: new Date().toISOString(),
      },
      recentActivity,
    });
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

    const wallet = await prisma.wallet.findUnique({
      where: { userId },
    });

    if (!wallet) {
      return notFoundResponse('Wallet not found');
    }

    // Fetch recent 10 ledger entries for this user
    const recentEntries = await prisma.ledgerEntry.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 10,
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
    });

    const recentActivity = recentEntries.map((entry) => ({
      id: entry.id,
      entryType: entry.type as 'DEBIT' | 'CREDIT',
      amount: entry.amount.toString(),
      balanceAfter: entry.balanceAfter.toString(),
      description: entry.description,
      createdAt: entry.createdAt.toISOString(),
      transactionDescription: entry.transaction.description ?? undefined,
    }));

    return successResponse({
      balance: {
        id: wallet.id,
        cachedBalance: wallet.balance.toString(),
        currency: 'KLC',
        updatedAt: wallet.updatedAt.toISOString(),
      },
      recentActivity,
    });
  } catch (err) {
    logger.error({ err }, 'Failed to fetch wallet overview');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
