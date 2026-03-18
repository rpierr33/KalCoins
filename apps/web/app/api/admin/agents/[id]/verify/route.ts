import { NextRequest } from 'next/server';
import { verifyAgentSchema } from '@kalcoins/shared';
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
    const parsed = verifyAgentSchema.safeParse(body);

    if (!parsed.success) {
      return validationError(parsed.error);
    }

    const { verified, notes } = parsed.data;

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

    const previousVerified = targetUser.agentProfile.isVerified;

    if (previousVerified === verified) {
      return errorResponse(
        `Agent is already ${verified ? 'verified' : 'unverified'}`,
        400,
        'NO_CHANGE',
      );
    }

    // Update verification status
    const updatedProfile = await prisma.agentProfile.update({
      where: { userId: id },
      data: {
        isVerified: verified,
        verifiedAt: verified ? new Date() : null,
        verifiedBy: verified ? adminId : null,
      },
    });

    // Audit log
    await AuditService.log({
      actorId: adminId,
      action: verified ? 'VERIFY_AGENT' : 'UNVERIFY_AGENT',
      targetType: 'AGENT_PROFILE',
      targetId: id,
      before: { isVerified: previousVerified },
      after: { isVerified: verified, notes },
      ipAddress: req.headers.get('x-forwarded-for') ?? undefined,
      userAgent: req.headers.get('user-agent') ?? undefined,
    });

    logger.info(
      { adminId, agentUserId: id, verified, notes },
      `Agent ${verified ? 'verified' : 'unverified'}`,
    );

    return successResponse({
      id: targetUser.id,
      email: targetUser.email,
      displayName: targetUser.displayName,
      isVerified: updatedProfile.isVerified,
      verifiedAt: updatedProfile.verifiedAt?.toISOString() ?? null,
      verifiedBy: updatedProfile.verifiedBy,
    });
  } catch (err) {
    logger.error({ err }, 'Failed to verify/unverify agent');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
