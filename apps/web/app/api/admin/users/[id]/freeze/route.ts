import { NextRequest } from 'next/server';
import { freezeUserSchema } from '@kalcoins/shared';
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
    const parsed = freezeUserSchema.safeParse(body);

    if (!parsed.success) {
      return validationError(parsed.error);
    }

    const { freeze, reason } = parsed.data;

    // Find the target user
    const targetUser = await prisma.user.findUnique({
      where: { id },
    });

    if (!targetUser) {
      return notFoundResponse('User not found');
    }

    // Prevent freezing other admins (unless SUPER_ADMIN)
    if (targetUser.role === 'ADMIN' && role !== 'SUPER_ADMIN') {
      return forbiddenResponse('Cannot freeze another admin');
    }

    // Prevent freezing yourself
    if (targetUser.id === adminId) {
      return errorResponse('Cannot freeze your own account', 400, 'SELF_ACTION');
    }

    const previousStatus = targetUser.status;
    const newStatus = freeze ? 'SUSPENDED' : 'ACTIVE';

    if (previousStatus === newStatus) {
      return errorResponse(
        `User is already ${freeze ? 'suspended' : 'active'}`,
        400,
        'NO_CHANGE',
      );
    }

    // Update user status
    const updatedUser = await prisma.user.update({
      where: { id },
      data: { status: newStatus },
    });

    // Audit log
    await AuditService.log({
      actorId: adminId,
      action: freeze ? 'FREEZE_USER' : 'UNFREEZE_USER',
      targetType: 'USER',
      targetId: id,
      before: { status: previousStatus },
      after: { status: newStatus, reason },
      ipAddress: req.headers.get('x-forwarded-for') ?? undefined,
      userAgent: req.headers.get('user-agent') ?? undefined,
    });

    logger.info(
      { adminId, targetUserId: id, freeze, reason },
      `User ${freeze ? 'frozen' : 'unfrozen'}`,
    );

    return successResponse({
      id: updatedUser.id,
      email: updatedUser.email,
      displayName: updatedUser.displayName,
      status: updatedUser.status,
      reason,
    });
  } catch (err) {
    logger.error({ err }, 'Failed to freeze/unfreeze user');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
