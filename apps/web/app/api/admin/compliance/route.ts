import { NextRequest } from 'next/server';
import { paginationSchema } from '@kalcoins/shared';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import prisma from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';
import logger from '@/lib/logger';
import { MOCK_MODE } from '@/lib/mock-data';
import {
  successResponse,
  validationError,
  unauthorizedResponse,
  forbiddenResponse,
  errorResponse,
} from '@/lib/response';

const complianceFilterSchema = paginationSchema.extend({
  status: z.enum(['OPEN', 'CLEARED', 'ESCALATED']).optional(),
});

/**
 * Compliance flags are stored in the audit_logs table with action = 'COMPLIANCE_FLAG'.
 * Each flag has metadata containing: reason, description, status, userId, reviewedAt, reviewNotes.
 * This is a pragmatic approach until a dedicated ComplianceFlag model is added.
 */
export async function GET(req: NextRequest) {
  if (MOCK_MODE) {
    return successResponse([], { total: 0, page: 1, limit: 20 });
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
    const parsed = complianceFilterSchema.safeParse({
      page: searchParams.get('page') ?? undefined,
      limit: searchParams.get('limit') ?? undefined,
      sortOrder: searchParams.get('sortOrder') ?? undefined,
      status: searchParams.get('status') ?? undefined,
    });

    if (!parsed.success) {
      return validationError(parsed.error);
    }

    const { page, limit, sortOrder, status } = parsed.data;
    const skip = (page - 1) * limit;

    // Build the where clause for compliance flags stored as audit logs
    const where: Record<string, any> = {
      action: 'COMPLIANCE_FLAG',
    };

    // Filter by status in metadata if provided
    // Since Prisma supports JSON filtering on PostgreSQL:
    if (status) {
      where.metadata = { path: ['status'], equals: status };
    }

    const [flags, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: sortOrder },
        skip,
        take: limit,
      }),
      prisma.auditLog.count({ where }),
    ]);

    const data = flags.map((flag) => {
      const meta = (flag.metadata ?? {}) as Record<string, any>;
      return {
        id: flag.id,
        userId: meta.userId ?? flag.resourceId ?? '',
        userName: meta.userName ?? '',
        reason: meta.reason ?? flag.resource ?? '',
        status: meta.status ?? 'OPEN',
        description: meta.description ?? '',
        createdAt: flag.createdAt.toISOString(),
        reviewedAt: meta.reviewedAt ?? null,
        reviewNotes: meta.reviewNotes ?? null,
      };
    });

    return successResponse(data, { total, page, limit });
  } catch (err) {
    logger.error({ err }, 'Failed to list compliance flags');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
