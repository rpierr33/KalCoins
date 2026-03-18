import prisma from '../lib/db';
import logger from '../lib/logger';

export class AuditService {
  /**
   * Create an audit log entry for any admin or system action.
   * This writes to the `audit_logs` table.
   */
  static async log(params: {
    actorId: string;
    action: string;
    targetType?: string;
    targetId?: string;
    before?: unknown;
    after?: unknown;
    ipAddress?: string;
    userAgent?: string;
  }) {
    try {
      return await prisma.auditLog.create({
        data: {
          actorId: params.actorId,
          action: params.action,
          resource: params.targetType ?? 'SYSTEM',
          resourceId: params.targetId,
          metadata: {
            before: params.before ?? null,
            after: params.after ?? null,
          } as any,
          ipAddress: params.ipAddress,
          userAgent: params.userAgent,
        },
      });
    } catch (err) {
      // Audit logging must never break the calling operation.
      // Log the failure and swallow so the business transaction succeeds.
      logger.error({ err, params }, 'Failed to write audit log');
      return null;
    }
  }

  /**
   * Query audit logs with pagination and optional filters.
   */
  static async query(params: {
    actorId?: string;
    action?: string;
    resource?: string;
    resourceId?: string;
    page?: number;
    limit?: number;
  }) {
    const page = params.page ?? 1;
    const limit = Math.min(params.limit ?? 50, 200);
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {};
    if (params.actorId) where.actorId = params.actorId;
    if (params.action) where.action = params.action;
    if (params.resource) where.resource = params.resource;
    if (params.resourceId) where.resourceId = params.resourceId;

    const [items, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.auditLog.count({ where }),
    ]);

    return { items, total, page, limit };
  }
}
