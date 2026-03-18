import { NextRequest } from 'next/server';
import { updateFeeConfigSchema } from '@kalcoins/shared';
import { auth } from '@/lib/auth';
import prisma from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';
import { AuditService } from '@/services/audit.service';
import logger from '@/lib/logger';
import { MOCK_MODE, MOCK_FEE_CONFIG } from '@/lib/mock-data';
import {
  successResponse,
  validationError,
  unauthorizedResponse,
  forbiddenResponse,
  errorResponse,
} from '@/lib/response';

export async function GET(req: NextRequest) {
  if (MOCK_MODE) {
    const data = Object.values(MOCK_FEE_CONFIG).map((c) => ({
      id: c.id,
      feeType: c.feeType,
      percentage: c.percentage,
      minFee: '0.00000000',
      maxFee: null,
      isActive: c.isActive,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }));
    return successResponse(data);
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

    const configs = await prisma.feeConfig.findMany({
      where: { isActive: true },
      orderBy: { feeType: 'asc' },
    });

    const data = configs.map((c) => ({
      id: c.id,
      feeType: c.feeType,
      percentage: c.percentage.toString(),
      minFee: c.minFee.toString(),
      maxFee: c.maxFee?.toString() ?? null,
      isActive: c.isActive,
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
    }));

    return successResponse(data);
  } catch (err) {
    logger.error({ err }, 'Failed to fetch fee configs');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}

export async function POST(req: NextRequest) {
  const rateLimited = await rateLimit(req, 'financial');
  if (rateLimited) return rateLimited;

  try {
    const session = await auth();
    if (!session?.user) return unauthorizedResponse();

    const role = (session.user as any).role;
    if (role !== 'ADMIN' && role !== 'SUPER_ADMIN') {
      return forbiddenResponse('Admin access required');
    }

    const adminId = session.user.id!;
    const body = await req.json();
    const parsed = updateFeeConfigSchema.safeParse(body);

    if (!parsed.success) {
      return validationError(parsed.error);
    }

    const { purchaseFeeRate, tradeFeeRate, cashoutFeeRate, notes } = parsed.data;

    // Fetch current configs for audit log
    const currentConfigs = await prisma.feeConfig.findMany({
      where: { isActive: true },
    });

    const before = currentConfigs.reduce(
      (acc, c) => {
        acc[c.feeType] = c.percentage.toString();
        return acc;
      },
      {} as Record<string, string>,
    );

    // Upsert fee configs in a transaction: deactivate old, create new
    await prisma.$transaction(async (tx) => {
      // Update PURCHASE fee
      await tx.feeConfig.upsert({
        where: { feeType: 'PURCHASE' },
        update: {
          percentage: purchaseFeeRate,
          isActive: true,
        },
        create: {
          feeType: 'PURCHASE',
          percentage: purchaseFeeRate,
          isActive: true,
        },
      });

      // Update TRADE fee
      await tx.feeConfig.upsert({
        where: { feeType: 'TRADE' },
        update: {
          percentage: tradeFeeRate,
          isActive: true,
        },
        create: {
          feeType: 'TRADE',
          percentage: tradeFeeRate,
          isActive: true,
        },
      });

      // Update CASHOUT fee
      await tx.feeConfig.upsert({
        where: { feeType: 'CASHOUT' },
        update: {
          percentage: cashoutFeeRate,
          isActive: true,
        },
        create: {
          feeType: 'CASHOUT',
          percentage: cashoutFeeRate,
          isActive: true,
        },
      });
    });

    const after = {
      PURCHASE: purchaseFeeRate,
      TRADE: tradeFeeRate,
      CASHOUT: cashoutFeeRate,
    };

    // Audit log
    await AuditService.log({
      actorId: adminId,
      action: 'UPDATE_FEE_CONFIG',
      targetType: 'FEE_CONFIG',
      before,
      after: { ...after, notes },
      ipAddress: req.headers.get('x-forwarded-for') ?? undefined,
      userAgent: req.headers.get('user-agent') ?? undefined,
    });

    logger.info({ adminId, before, after }, 'Fee config updated');

    // Fetch updated configs to return
    const updatedConfigs = await prisma.feeConfig.findMany({
      where: { isActive: true },
      orderBy: { feeType: 'asc' },
    });

    const data = updatedConfigs.map((c) => ({
      id: c.id,
      feeType: c.feeType,
      percentage: c.percentage.toString(),
      minFee: c.minFee.toString(),
      maxFee: c.maxFee?.toString() ?? null,
      isActive: c.isActive,
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
    }));

    return successResponse(data, undefined, 201);
  } catch (err) {
    logger.error({ err }, 'Failed to update fee config');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
