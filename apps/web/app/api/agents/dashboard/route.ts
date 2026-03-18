import { NextRequest } from 'next/server';
import { Decimal } from '@/lib/decimal';
import { auth } from '@/lib/auth';
import prisma from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';
import logger from '@/lib/logger';
import { MOCK_MODE, MOCK_AGENT_PROFILE, MOCK_WALLETS, MOCK_BENEFICIARIES } from '@/lib/mock-data';
import {
  successResponse,
  unauthorizedResponse,
  forbiddenResponse,
  notFoundResponse,
  errorResponse,
} from '@/lib/response';

export async function GET(req: NextRequest) {
  if (MOCK_MODE) {
    return successResponse({
      profile: {
        businessName: MOCK_AGENT_PROFILE.businessName,
        isVerified: MOCK_AGENT_PROFILE.isVerified,
        commissionRate: MOCK_AGENT_PROFILE.commissionRate,
        totalTransactions: MOCK_AGENT_PROFILE.totalTransactions,
        totalVolume: MOCK_AGENT_PROFILE.totalVolume,
      },
      wallet: MOCK_WALLETS['agent-bob'] || null,
      today: {
        volume: '350.00000000',
        tradeCount: 3,
        dailyLimit: MOCK_AGENT_PROFILE.dailyTransactionLimit,
        dailyRemaining: '49650.00000000',
      },
      month: {
        volume: '5200.00000000',
        tradeCount: 42,
        monthlyLimit: MOCK_AGENT_PROFILE.monthlyTransactionLimit,
        monthlyRemaining: '494800.00000000',
      },
      beneficiaries: {
        total: MOCK_BENEFICIARIES.length,
        active: MOCK_BENEFICIARIES.filter((b) => b.isActive).length,
      },
      recentTrades: [],
      pendingCashouts: [],
    });
  }

  const rateLimited = await rateLimit(req, 'general');
  if (rateLimited) return rateLimited;

  try {
    const session = await auth();
    if (!session?.user) return unauthorizedResponse();

    const role = (session.user as any).role;
    if (role !== 'AGENT') {
      return forbiddenResponse('Agent access required');
    }

    const userId = session.user.id!;

    // Fetch agent profile with user and wallet
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        agentProfile: true,
        wallet: true,
      },
    });

    if (!user || !user.agentProfile) {
      return notFoundResponse('Agent profile not found');
    }

    const profile = user.agentProfile;

    // Today's volume
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    // Month's volume
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);

    const [
      todayAgg,
      monthAgg,
      beneficiaryCount,
      activeBeneficiaryCount,
      recentTrades,
      pendingCashouts,
    ] = await Promise.all([
      // Today's trade volume
      prisma.trade.aggregate({
        where: {
          senderId: userId,
          createdAt: { gte: todayStart },
          status: 'COMPLETED',
        },
        _sum: { tokenAmount: true },
        _count: true,
      }),
      // Month's trade volume
      prisma.trade.aggregate({
        where: {
          senderId: userId,
          createdAt: { gte: monthStart },
          status: 'COMPLETED',
        },
        _sum: { tokenAmount: true },
        _count: true,
      }),
      // Total beneficiary count
      prisma.beneficiary.count({
        where: { agentId: userId },
      }),
      // Active beneficiary count
      prisma.beneficiary.count({
        where: { agentId: userId, isActive: true },
      }),
      // Recent trades (last 10)
      prisma.trade.findMany({
        where: { senderId: userId },
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: {
          receiver: { select: { id: true, displayName: true } },
        },
      }),
      // Pending cashouts
      prisma.cashoutRequest.findMany({
        where: {
          userId,
          status: { in: ['PENDING', 'UNDER_REVIEW', 'PROCESSING'] },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const todayVolume = new Decimal(todayAgg._sum.tokenAmount?.toString() ?? '0');
    const monthVolume = new Decimal(monthAgg._sum.tokenAmount?.toString() ?? '0');
    const dailyLimit = new Decimal(profile.dailyTransactionLimit.toString());
    const monthlyLimit = new Decimal(profile.monthlyTransactionLimit.toString());

    return successResponse({
      profile: {
        businessName: profile.businessName,
        isVerified: profile.isVerified,
        commissionRate: profile.commissionRate.toString(),
        totalTransactions: profile.totalTransactions,
        totalVolume: profile.totalVolume.toString(),
      },
      wallet: user.wallet
        ? {
            balance: user.wallet.balance.toString(),
            frozen: user.wallet.frozen.toString(),
          }
        : null,
      today: {
        volume: todayVolume.toString(),
        tradeCount: todayAgg._count,
        dailyLimit: dailyLimit.toString(),
        dailyRemaining: Decimal.max(dailyLimit.minus(todayVolume), new Decimal(0)).toString(),
      },
      month: {
        volume: monthVolume.toString(),
        tradeCount: monthAgg._count,
        monthlyLimit: monthlyLimit.toString(),
        monthlyRemaining: Decimal.max(monthlyLimit.minus(monthVolume), new Decimal(0)).toString(),
      },
      beneficiaries: {
        total: beneficiaryCount,
        active: activeBeneficiaryCount,
      },
      recentTrades: recentTrades.map((t) => ({
        id: t.id,
        receiverId: t.receiverId,
        receiverName: t.receiver.displayName,
        beneficiaryId: t.beneficiaryId,
        tokenAmount: t.tokenAmount.toString(),
        feeAmount: t.feeAmount.toString(),
        netAmount: t.netAmount.toString(),
        status: t.status,
        note: t.note,
        createdAt: t.createdAt.toISOString(),
      })),
      pendingCashouts: pendingCashouts.map((c) => ({
        id: c.id,
        tokenAmount: c.tokenAmount.toString(),
        localAmount: c.localAmount.toString(),
        currencyCode: c.currencyCode,
        status: c.status,
        createdAt: c.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    logger.error({ err }, 'Failed to fetch agent dashboard');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
