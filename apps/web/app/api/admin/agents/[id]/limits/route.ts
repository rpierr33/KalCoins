import { NextRequest } from 'next/server';
import { updateAgentLimitsSchema } from '@kalcoins/shared';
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

export async function PUT(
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
    const adminId = session.user.id!;

    const body = await req.json();
    const parsed = updateAgentLimitsSchema.safeParse(body);

    if (!parsed.success) {
      return validationError(parsed.error);
    }

    const { dailyTransactionLimit, monthlyTransactionLimit, commissionRate } = parsed.data;

    // Find the target user with agent profile
    const targetUser = await prisma.user.findUnique({
      where: { id },
      include: { agentProfile: true },
    });

    if (!targetUser) {
      return notFoundResponse('User not found');
    }

    if (targetUser.role !== 'AGENT') {
      return errorResponse('User is not an agent', 400, 'NOT_AGENT');
    }

    if (!targetUser.agentProfile) {
      return notFoundResponse('Agent profile not found');
    }

    const before = {
      dailyTransactionLimit: targetUser.agentProfile.dailyTransactionLimit.toString(),
      monthlyTransactionLimit: targetUser.agentProfile.monthlyTransactionLimit.toString(),
      commissionRate: targetUser.agentProfile.commissionRate.toString(),
    };

    // Update limits
    const updatedProfile = await prisma.agentProfile.update({
      where: { userId: id },
      data: {
        dailyTransactionLimit: parseFloat(dailyTransactionLimit),
        monthlyTransactionLimit: parseFloat(monthlyTransactionLimit),
        commissionRate: parseFloat(commissionRate),
      },
    });

    const after = {
      dailyTransactionLimit,
      monthlyTransactionLimit,
      commissionRate,
    };

    // Audit log
    await AuditService.log({
      actorId: adminId,
      action: 'UPDATE_AGENT_LIMITS',
      targetType: 'AGENT_PROFILE',
      targetId: id,
      before,
      after,
      ipAddress: req.headers.get('x-forwarded-for') ?? undefined,
      userAgent: req.headers.get('user-agent') ?? undefined,
    });

    logger.info(
      { adminId, agentUserId: id, before, after },
      'Agent limits updated',
    );

    return successResponse({
      id: targetUser.id,
      email: targetUser.email,
      displayName: targetUser.displayName,
      dailyTransactionLimit: updatedProfile.dailyTransactionLimit.toString(),
      monthlyTransactionLimit: updatedProfile.monthlyTransactionLimit.toString(),
      commissionRate: updatedProfile.commissionRate.toString(),
    });
  } catch (err) {
    logger.error({ err }, 'Failed to update agent limits');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
