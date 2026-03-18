import { NextRequest } from 'next/server';
import { updateAgentFeeSchema } from '@kalcoins/shared';
import { auth } from '@/lib/auth';
import prisma from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';
import { AuditService } from '@/services/audit.service';
import logger from '@/lib/logger';
import {
  successResponse,
  validationError,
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

    // Verify the user is an agent
    const targetUser = await prisma.user.findUnique({
      where: { id },
      select: { id: true, role: true, displayName: true },
    });

    if (!targetUser) {
      return notFoundResponse('User not found');
    }

    if (targetUser.role !== 'AGENT') {
      return errorResponse('User is not an agent', 400, 'NOT_AGENT');
    }

    // Get agent-specific fee config, or fall back to default
    let feeConfig = await prisma.agentFeeConfig.findFirst({
      where: { agentId: id, isActive: true },
    });

    if (!feeConfig) {
      // Fall back to the default agent fee config
      feeConfig = await prisma.agentFeeConfig.findFirst({
        where: { isDefault: true, isActive: true },
      });
    }

    if (!feeConfig) {
      return successResponse({
        agentId: id,
        agentName: targetUser.displayName,
        isCustom: false,
        feeConfig: null,
      });
    }

    return successResponse({
      agentId: id,
      agentName: targetUser.displayName,
      isCustom: feeConfig.agentId === id,
      feeConfig: {
        id: feeConfig.id,
        purchaseRate: feeConfig.purchaseRate.toString(),
        tradeRate: feeConfig.tradeRate.toString(),
        cashoutRate: feeConfig.cashoutRate.toString(),
        isDefault: feeConfig.isDefault,
        isActive: feeConfig.isActive,
        createdAt: feeConfig.createdAt.toISOString(),
        updatedAt: feeConfig.updatedAt.toISOString(),
      },
    });
  } catch (err) {
    logger.error({ err }, 'Failed to fetch agent fee config');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const rateLimited = await rateLimit(req, 'financial');
  if (rateLimited) return rateLimited;

  try {
    const session = await auth();
    if (!session?.user) return unauthorizedResponse();

    const role = (session.user as any).role;
    if (role !== 'ADMIN' && role !== 'SUPER_ADMIN') {
      return forbiddenResponse('Admin access required');
    }

    const { id } = await params;
    const adminId = session.user.id!;

    const body = await req.json();
    const parsed = updateAgentFeeSchema.safeParse(body);

    if (!parsed.success) {
      return validationError(parsed.error);
    }

    const { purchaseRate, tradeRate, cashoutRate } = parsed.data;

    // Verify the user is an agent
    const targetUser = await prisma.user.findUnique({
      where: { id },
      select: { id: true, role: true, displayName: true },
    });

    if (!targetUser) {
      return notFoundResponse('User not found');
    }

    if (targetUser.role !== 'AGENT') {
      return errorResponse('User is not an agent', 400, 'NOT_AGENT');
    }

    // Get existing custom fee config for audit
    const existingConfig = await prisma.agentFeeConfig.findFirst({
      where: { agentId: id, isActive: true },
    });

    const before = existingConfig
      ? {
          purchaseRate: existingConfig.purchaseRate.toString(),
          tradeRate: existingConfig.tradeRate.toString(),
          cashoutRate: existingConfig.cashoutRate.toString(),
        }
      : null;

    // Upsert the agent fee config
    let feeConfig;
    if (existingConfig) {
      feeConfig = await prisma.agentFeeConfig.update({
        where: { id: existingConfig.id },
        data: {
          purchaseRate: parseFloat(purchaseRate),
          tradeRate: parseFloat(tradeRate),
          cashoutRate: parseFloat(cashoutRate),
        },
      });
    } else {
      feeConfig = await prisma.agentFeeConfig.create({
        data: {
          agentId: id,
          purchaseRate: parseFloat(purchaseRate),
          tradeRate: parseFloat(tradeRate),
          cashoutRate: parseFloat(cashoutRate),
          isDefault: false,
          isActive: true,
        },
      });
    }

    const after = { purchaseRate, tradeRate, cashoutRate };

    // Audit log
    await AuditService.log({
      actorId: adminId,
      action: 'UPDATE_AGENT_FEES',
      targetType: 'AGENT_FEE_CONFIG',
      targetId: id,
      before,
      after,
      ipAddress: req.headers.get('x-forwarded-for') ?? undefined,
      userAgent: req.headers.get('user-agent') ?? undefined,
    });

    logger.info(
      { adminId, agentUserId: id, before, after },
      'Agent fee config updated',
    );

    return successResponse({
      agentId: id,
      agentName: targetUser.displayName,
      feeConfig: {
        id: feeConfig.id,
        purchaseRate: feeConfig.purchaseRate.toString(),
        tradeRate: feeConfig.tradeRate.toString(),
        cashoutRate: feeConfig.cashoutRate.toString(),
        isDefault: feeConfig.isDefault,
        isActive: feeConfig.isActive,
        createdAt: feeConfig.createdAt.toISOString(),
        updatedAt: feeConfig.updatedAt.toISOString(),
      },
    });
  } catch (err) {
    logger.error({ err }, 'Failed to update agent fee config');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
