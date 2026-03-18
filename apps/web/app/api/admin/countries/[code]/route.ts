import { NextRequest } from 'next/server';
import { updateCountrySchema } from '@kalcoins/shared';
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
  { params }: { params: Promise<{ code: string }> },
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

    const { code } = await params;
    const adminId = session.user.id!;
    const upperCode = code.toUpperCase();

    const body = await req.json();
    const parsed = updateCountrySchema.safeParse(body);

    if (!parsed.success) {
      return validationError(parsed.error);
    }

    const updates = parsed.data;

    // Find existing country
    const country = await prisma.country.findUnique({
      where: { code: upperCode },
    });

    if (!country) {
      return notFoundResponse('Country not found');
    }

    // Build the update data, mapping from shared schema fields to Prisma fields
    const updateData: Record<string, any> = {};
    if (updates.purchaseEnabled !== undefined) updateData.purchaseEnabled = updates.purchaseEnabled;
    if (updates.cashoutEnabled !== undefined) updateData.cashoutEnabled = updates.cashoutEnabled;
    if (updates.tradingEnabled !== undefined) updateData.tradeEnabled = updates.tradingEnabled;
    // kycRequired, riskLevel, and notes are not in the Prisma schema yet.
    // We store them in a best-effort manner by logging in the audit trail.

    const before = {
      purchaseEnabled: country.purchaseEnabled,
      cashoutEnabled: country.cashoutEnabled,
      tradingEnabled: country.tradeEnabled,
    };

    const updated = await prisma.country.update({
      where: { code: upperCode },
      data: updateData,
    });

    const after = {
      purchaseEnabled: updated.purchaseEnabled,
      cashoutEnabled: updated.cashoutEnabled,
      tradingEnabled: updated.tradeEnabled,
      // Include schema-level fields in the audit even if not persisted on the model
      ...(updates.kycRequired !== undefined ? { kycRequired: updates.kycRequired } : {}),
      ...(updates.riskLevel !== undefined ? { riskLevel: updates.riskLevel } : {}),
      ...(updates.notes !== undefined ? { notes: updates.notes } : {}),
    };

    // Audit log
    await AuditService.log({
      actorId: adminId,
      action: 'UPDATE_COUNTRY',
      targetType: 'COUNTRY',
      targetId: upperCode,
      before,
      after,
      ipAddress: req.headers.get('x-forwarded-for') ?? undefined,
      userAgent: req.headers.get('user-agent') ?? undefined,
    });

    logger.info({ adminId, countryCode: upperCode, updates }, 'Country settings updated');

    return successResponse({
      code: updated.code,
      name: updated.name,
      currencyCode: updated.currencyCode,
      currencySymbol: updated.currencySymbol,
      purchaseEnabled: updated.purchaseEnabled,
      cashoutEnabled: updated.cashoutEnabled,
      tradingEnabled: updated.tradeEnabled,
      minPurchaseTokens: updated.minPurchaseTokens.toString(),
      maxPurchaseTokens: updated.maxPurchaseTokens.toString(),
      minCashoutTokens: updated.minCashoutTokens.toString(),
      maxCashoutTokens: updated.maxCashoutTokens.toString(),
    });
  } catch (err) {
    logger.error({ err }, 'Failed to update country settings');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
