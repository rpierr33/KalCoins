import { NextRequest } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import prisma from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';
import logger from '@/lib/logger';
import { MOCK_MODE, MOCK_AGENT_PROFILE, MOCK_WALLETS, MOCK_BENEFICIARIES } from '@/lib/mock-data';
import {
  successResponse,
  validationError,
  unauthorizedResponse,
  forbiddenResponse,
  notFoundResponse,
  errorResponse,
} from '@/lib/response';

const updateAgentProfileSchema = z.object({
  businessPhone: z.string().max(20).optional(),
  businessAddress: z.string().max(500).optional(),
});

export async function GET(req: NextRequest) {
  if (MOCK_MODE) {
    return successResponse({
      ...MOCK_AGENT_PROFILE,
      userId: 'agent-bob',
      email: 'bob_agent@demo.local',
      displayName: 'Bob Williams',
      username: 'bob_agent',
      country: {
        code: 'GB',
        name: 'United Kingdom',
        currencyCode: 'GBP',
      },
      wallet: MOCK_WALLETS['agent-bob'] || null,
      stats: {
        beneficiaryCount: MOCK_BENEFICIARIES.length,
        tradesSent: 2,
      },
      createdAt: new Date('2025-03-20').toISOString(),
      updatedAt: new Date().toISOString(),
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

    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        agentProfile: true,
        wallet: true,
        country: true,
        _count: {
          select: {
            beneficiaries: true,
            tradesSent: true,
          },
        },
      },
    });

    if (!user || !user.agentProfile) {
      return notFoundResponse('Agent profile not found');
    }

    const profile = user.agentProfile;

    return successResponse({
      id: profile.id,
      userId: user.id,
      email: user.email,
      displayName: user.displayName,
      username: (user as any).username,
      businessName: profile.businessName,
      businessAddress: profile.businessAddress,
      businessPhone: profile.businessPhone,
      licenseNumber: profile.licenseNumber,
      commissionRate: profile.commissionRate.toString(),
      dailyTransactionLimit: profile.dailyTransactionLimit.toString(),
      monthlyTransactionLimit: profile.monthlyTransactionLimit.toString(),
      isVerified: profile.isVerified,
      verifiedAt: profile.verifiedAt?.toISOString() ?? null,
      totalTransactions: profile.totalTransactions,
      totalVolume: profile.totalVolume.toString(),
      country: {
        code: user.country.code,
        name: user.country.name,
        currencyCode: user.country.currencyCode,
      },
      wallet: user.wallet
        ? {
            balance: user.wallet.balance.toString(),
            frozen: user.wallet.frozen.toString(),
          }
        : null,
      stats: {
        beneficiaryCount: user._count.beneficiaries,
        tradesSent: user._count.tradesSent,
      },
      createdAt: profile.createdAt.toISOString(),
      updatedAt: profile.updatedAt.toISOString(),
    });
  } catch (err) {
    logger.error({ err }, 'Failed to fetch agent profile');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}

export async function PUT(req: NextRequest) {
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

    const body = await req.json();
    const parsed = updateAgentProfileSchema.safeParse(body);

    if (!parsed.success) {
      return validationError(parsed.error);
    }

    const existing = await prisma.agentProfile.findUnique({
      where: { userId },
    });

    if (!existing) {
      return notFoundResponse('Agent profile not found');
    }

    const data: Record<string, unknown> = {};
    if (parsed.data.businessPhone !== undefined) data.businessPhone = parsed.data.businessPhone;
    if (parsed.data.businessAddress !== undefined) data.businessAddress = parsed.data.businessAddress;

    if (Object.keys(data).length === 0) {
      return errorResponse('No fields to update', 400, 'NO_CHANGE');
    }

    const updated = await prisma.agentProfile.update({
      where: { userId },
      data,
    });

    logger.info({ userId }, 'Agent profile updated');

    return successResponse({
      id: updated.id,
      businessName: updated.businessName,
      businessAddress: updated.businessAddress,
      businessPhone: updated.businessPhone,
      updatedAt: updated.updatedAt.toISOString(),
    });
  } catch (err) {
    logger.error({ err }, 'Failed to update agent profile');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
