import { NextRequest } from 'next/server';
import { paginationSchema } from '@kalcoins/shared';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import prisma from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';
import logger from '@/lib/logger';
import { MOCK_MODE, MOCK_USERS, MOCK_WALLETS, MOCK_AGENT_PROFILE, MOCK_BENEFICIARIES } from '@/lib/mock-data';
import {
  successResponse,
  validationError,
  unauthorizedResponse,
  forbiddenResponse,
  errorResponse,
} from '@/lib/response';

const adminAgentFilterSchema = paginationSchema.extend({
  verified: z.enum(['true', 'false']).optional(),
  search: z.string().max(100).optional(),
});

export async function GET(req: NextRequest) {
  if (MOCK_MODE) {
    const bob = MOCK_USERS.find((u) => u.role === 'AGENT')!;
    const data = [{
      id: bob.id,
      email: bob.email,
      username: bob.username,
      displayName: bob.displayName,
      countryCode: bob.countryCode,
      status: bob.status,
      createdAt: bob.createdAt.toISOString(),
      lastActiveAt: bob.lastActiveAt?.toISOString() ?? null,
      wallet: MOCK_WALLETS[bob.id] || null,
      agentProfile: MOCK_AGENT_PROFILE,
      stats: {
        beneficiaries: MOCK_BENEFICIARIES.length,
        tradesSent: 2,
      },
    }];
    return successResponse(data, { total: 1, page: 1, limit: 20 });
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
    const parsed = adminAgentFilterSchema.safeParse({
      page: searchParams.get('page') ?? undefined,
      limit: searchParams.get('limit') ?? undefined,
      sortBy: searchParams.get('sortBy') ?? undefined,
      sortOrder: searchParams.get('sortOrder') ?? undefined,
      verified: searchParams.get('verified') ?? undefined,
      search: searchParams.get('search') ?? undefined,
    });

    if (!parsed.success) {
      return validationError(parsed.error);
    }

    const { page, limit, sortOrder, verified, search } = parsed.data;
    const skip = (page - 1) * limit;

    const where: Record<string, any> = {
      role: 'AGENT',
    };

    if (search) {
      where.OR = [
        { email: { contains: search, mode: 'insensitive' } },
        { displayName: { contains: search, mode: 'insensitive' } },
        { username: { contains: search, mode: 'insensitive' } },
        { agentProfile: { businessName: { contains: search, mode: 'insensitive' } } },
      ];
    }

    if (verified !== undefined) {
      where.agentProfile = {
        ...(where.agentProfile ?? {}),
        isVerified: verified === 'true',
      };
    }

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        orderBy: { createdAt: sortOrder },
        skip,
        take: limit,
        include: {
          agentProfile: true,
          wallet: {
            select: {
              balance: true,
              frozen: true,
            },
          },
          _count: {
            select: {
              beneficiaries: true,
              tradesSent: true,
            },
          },
        },
      }),
      prisma.user.count({ where }),
    ]);

    const data = users.map((user) => ({
      id: user.id,
      email: user.email,
      username: user.username,
      displayName: user.displayName,
      countryCode: user.countryCode,
      status: user.status,
      createdAt: user.createdAt.toISOString(),
      lastActiveAt: user.lastActiveAt?.toISOString() ?? null,
      wallet: user.wallet
        ? {
            balance: user.wallet.balance.toString(),
            frozen: user.wallet.frozen.toString(),
          }
        : null,
      agentProfile: user.agentProfile
        ? {
            id: user.agentProfile.id,
            businessName: user.agentProfile.businessName,
            businessAddress: user.agentProfile.businessAddress,
            businessPhone: user.agentProfile.businessPhone,
            licenseNumber: user.agentProfile.licenseNumber,
            commissionRate: user.agentProfile.commissionRate.toString(),
            dailyTransactionLimit: user.agentProfile.dailyTransactionLimit.toString(),
            monthlyTransactionLimit: user.agentProfile.monthlyTransactionLimit.toString(),
            isVerified: user.agentProfile.isVerified,
            verifiedAt: user.agentProfile.verifiedAt?.toISOString() ?? null,
            totalTransactions: user.agentProfile.totalTransactions,
            totalVolume: user.agentProfile.totalVolume.toString(),
          }
        : null,
      stats: {
        beneficiaries: user._count.beneficiaries,
        tradesSent: user._count.tradesSent,
      },
    }));

    return successResponse(data, { total, page, limit });
  } catch (err) {
    logger.error({ err }, 'Failed to list agents');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
