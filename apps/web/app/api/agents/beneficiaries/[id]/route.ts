import { NextRequest } from 'next/server';
import { updateBeneficiarySchema } from '@kalcoins/shared';
import { auth } from '@/lib/auth';
import prisma from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';
import logger from '@/lib/logger';
import {
  successResponse,
  validationError,
  unauthorizedResponse,
  forbiddenResponse,
  notFoundResponse,
  errorResponse,
} from '@/lib/response';

async function getBeneficiaryForAgent(beneficiaryId: string, agentId: string) {
  const beneficiary = await prisma.beneficiary.findUnique({
    where: { id: beneficiaryId },
  });

  if (!beneficiary || beneficiary.agentId !== agentId) {
    return null;
  }

  return beneficiary;
}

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
    if (role !== 'AGENT') {
      return forbiddenResponse('Agent access required');
    }

    const userId = session.user.id!;
    const { id } = await params;

    const beneficiary = await getBeneficiaryForAgent(id, userId);
    if (!beneficiary) {
      return notFoundResponse('Beneficiary not found');
    }

    return successResponse({
      id: beneficiary.id,
      firstName: beneficiary.firstName,
      lastName: beneficiary.lastName,
      email: beneficiary.email,
      phone: beneficiary.phone,
      countryCode: beneficiary.countryCode,
      currencyCode: beneficiary.currencyCode,
      notes: beneficiary.notes,
      isActive: beneficiary.isActive,
      createdAt: beneficiary.createdAt.toISOString(),
      updatedAt: beneficiary.updatedAt.toISOString(),
    });
  } catch (err) {
    logger.error({ err }, 'Failed to fetch beneficiary');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}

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
    if (role !== 'AGENT') {
      return forbiddenResponse('Agent access required');
    }

    const userId = session.user.id!;
    const { id } = await params;

    const body = await req.json();
    const parsed = updateBeneficiarySchema.safeParse(body);

    if (!parsed.success) {
      return validationError(parsed.error);
    }

    const beneficiary = await getBeneficiaryForAgent(id, userId);
    if (!beneficiary) {
      return notFoundResponse('Beneficiary not found');
    }

    if (!beneficiary.isActive) {
      return errorResponse('Cannot update an inactive beneficiary', 400, 'BENEFICIARY_INACTIVE');
    }

    const data: Record<string, unknown> = {};
    if (parsed.data.firstName !== undefined) data.firstName = parsed.data.firstName;
    if (parsed.data.lastName !== undefined) data.lastName = parsed.data.lastName;
    if (parsed.data.email !== undefined) data.email = parsed.data.email || null;
    if (parsed.data.phone !== undefined) data.phone = parsed.data.phone || null;
    if (parsed.data.countryCode !== undefined) data.countryCode = parsed.data.countryCode.toUpperCase();
    if (parsed.data.currencyCode !== undefined) data.currencyCode = parsed.data.currencyCode.toUpperCase();
    if (parsed.data.notes !== undefined) data.notes = parsed.data.notes ?? null;

    if (Object.keys(data).length === 0) {
      return errorResponse('No fields to update', 400, 'NO_CHANGE');
    }

    const updated = await prisma.beneficiary.update({
      where: { id },
      data,
    });

    logger.info({ agentId: userId, beneficiaryId: id }, 'Beneficiary updated');

    return successResponse({
      id: updated.id,
      firstName: updated.firstName,
      lastName: updated.lastName,
      email: updated.email,
      phone: updated.phone,
      countryCode: updated.countryCode,
      currencyCode: updated.currencyCode,
      notes: updated.notes,
      isActive: updated.isActive,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    });
  } catch (err) {
    logger.error({ err }, 'Failed to update beneficiary');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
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
    const { id } = await params;

    const beneficiary = await getBeneficiaryForAgent(id, userId);
    if (!beneficiary) {
      return notFoundResponse('Beneficiary not found');
    }

    if (!beneficiary.isActive) {
      return errorResponse('Beneficiary is already inactive', 400, 'ALREADY_INACTIVE');
    }

    await prisma.beneficiary.update({
      where: { id },
      data: { isActive: false },
    });

    logger.info({ agentId: userId, beneficiaryId: id }, 'Beneficiary soft-deleted');

    return successResponse({ id, isActive: false });
  } catch (err) {
    logger.error({ err }, 'Failed to delete beneficiary');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
