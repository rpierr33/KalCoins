import { NextRequest } from 'next/server';
import { reviewComplianceFlagSchema } from '@kalcoins/shared';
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
    const parsed = reviewComplianceFlagSchema.safeParse(body);

    if (!parsed.success) {
      return validationError(parsed.error);
    }

    const { status, reviewNotes } = parsed.data;

    // Find the compliance flag (stored as audit log entry)
    const flag = await prisma.auditLog.findUnique({
      where: { id },
    });

    if (!flag || flag.action !== 'COMPLIANCE_FLAG') {
      return notFoundResponse('Compliance flag not found');
    }

    const currentMeta = (flag.metadata ?? {}) as Record<string, any>;

    if (currentMeta.status === 'CLEARED' || currentMeta.status === 'ESCALATED') {
      return errorResponse(
        `Flag has already been reviewed with status: ${currentMeta.status}`,
        400,
        'ALREADY_REVIEWED',
      );
    }

    // Update the audit log metadata with the review
    const updatedMeta = {
      ...currentMeta,
      status,
      reviewNotes: reviewNotes ?? null,
      reviewedAt: new Date().toISOString(),
      reviewedBy: adminId,
    };

    await prisma.auditLog.update({
      where: { id },
      data: {
        metadata: updatedMeta as any,
      },
    });

    // Create an audit trail for the review itself
    await AuditService.log({
      actorId: adminId,
      action: 'REVIEW_COMPLIANCE_FLAG',
      targetType: 'COMPLIANCE_FLAG',
      targetId: id,
      before: { status: currentMeta.status ?? 'OPEN' },
      after: { status, reviewNotes },
      ipAddress: req.headers.get('x-forwarded-for') ?? undefined,
      userAgent: req.headers.get('user-agent') ?? undefined,
    });

    logger.info({ adminId, flagId: id, status, reviewNotes }, 'Compliance flag reviewed');

    return successResponse({
      id,
      status,
      reviewNotes: reviewNotes ?? null,
      reviewedAt: updatedMeta.reviewedAt,
    });
  } catch (err) {
    logger.error({ err }, 'Failed to review compliance flag');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
