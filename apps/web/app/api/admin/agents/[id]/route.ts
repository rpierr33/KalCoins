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
        agentProfile: true,
        wallet: true,
        country: true,
        beneficiaries: {
          where: { isActive: true },
          orderBy: { createdAt: 'desc' },
          take: 50,
        },
        _count: {
          select: {
            beneficiaries: true,
            tradesSent: true,
            tradesReceived: true,
            cashouts: true,
          },
        },
      },
    });

    if (!user) {
      return notFoundResponse('User not found');
    }

    if (user.role !== 'AGENT') {
      return errorResponse('User is not an agent', 400, 'NOT_AGENT');
    }

    const profile = user.agentProfile;

    return successResponse({
      id: user.id,
      email: user.email,
      username: user.username,
      displayName: user.displayName,
      countryCode: user.countryCode,
      currencyCode: user.currencyCode,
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
      agentProfile: profile
        ? {
            id: profile.id,
            businessName: profile.businessName,
            businessAddress: profile.businessAddress,
            businessPhone: profile.businessPhone,
            licenseNumber: profile.licenseNumber,
            commissionRate: profile.commissionRate.toString(),
            dailyTransactionLimit: profile.dailyTransactionLimit.toString(),
            monthlyTransactionLimit: profile.monthlyTransactionLimit.toString(),
            isVerified: profile.isVerified,
            verifiedAt: profile.verifiedAt?.toISOString() ?? null,
            verifiedBy: profile.verifiedBy,
            totalTransactions: profile.totalTransactions,
            totalVolume: profile.totalVolume.toString(),
            createdAt: profile.createdAt.toISOString(),
            updatedAt: profile.updatedAt.toISOString(),
          }
        : null,
      beneficiaries: user.beneficiaries.map((b) => ({
        id: b.id,
        firstName: b.firstName,
        lastName: b.lastName,
        email: b.email,
        phone: b.phone,
        countryCode: b.countryCode,
        currencyCode: b.currencyCode,
        isActive: b.isActive,
        createdAt: b.createdAt.toISOString(),
      })),
      stats: {
        beneficiaries: user._count.beneficiaries,
        tradesSent: user._count.tradesSent,
        tradesReceived: user._count.tradesReceived,
        cashouts: user._count.cashouts,
      },
    });
  } catch (err) {
    logger.error({ err }, 'Failed to fetch agent details');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
