import { NextRequest } from 'next/server';
import { createBeneficiarySchema, paginationSchema } from '@kalcoins/shared';
import { auth } from '@/lib/auth';
import prisma from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';
import logger from '@/lib/logger';
import { MOCK_MODE, MOCK_BENEFICIARIES } from '@/lib/mock-data';
import {
  successResponse,
  validationError,
  unauthorizedResponse,
  forbiddenResponse,
  errorResponse,
} from '@/lib/response';

export async function GET(req: NextRequest) {
  if (MOCK_MODE) {
    return successResponse(MOCK_BENEFICIARIES, { total: MOCK_BENEFICIARIES.length, page: 1, limit: 20 });
  }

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

    const { searchParams } = new URL(req.url);
    const parsed = paginationSchema.safeParse({
      page: searchParams.get('page') ?? undefined,
      limit: searchParams.get('limit') ?? undefined,
      sortBy: searchParams.get('sortBy') ?? undefined,
      sortOrder: searchParams.get('sortOrder') ?? undefined,
    });

    if (!parsed.success) {
      return validationError(parsed.error);
    }

    const { page, limit, sortOrder } = parsed.data;
    const skip = (page - 1) * limit;

    const where = {
      agentId: userId,
      isActive: true,
    };

    const [beneficiaries, total] = await Promise.all([
      prisma.beneficiary.findMany({
        where,
        orderBy: { createdAt: sortOrder },
        skip,
        take: limit,
      }),
      prisma.beneficiary.count({ where }),
    ]);

    const data = beneficiaries.map((b) => ({
      id: b.id,
      firstName: b.firstName,
      lastName: b.lastName,
      email: b.email,
      phone: b.phone,
      countryCode: b.countryCode,
      currencyCode: b.currencyCode,
      notes: b.notes,
      isActive: b.isActive,
      createdAt: b.createdAt.toISOString(),
      updatedAt: b.updatedAt.toISOString(),
    }));

    return successResponse(data, { total, page, limit });
  } catch (err) {
    logger.error({ err }, 'Failed to list beneficiaries');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}

export async function POST(req: NextRequest) {
  if (MOCK_MODE) {
    return successResponse({
      id: 'mock-ben-' + Date.now(),
      firstName: 'New',
      lastName: 'Beneficiary',
      email: 'new@example.com',
      phone: '+1234567890',
      countryCode: 'US',
      currencyCode: 'USD',
      notes: null,
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }, undefined, 201);
  }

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

    const body = await req.json();
    const parsed = createBeneficiarySchema.safeParse(body);

    if (!parsed.success) {
      return validationError(parsed.error);
    }

    const { firstName, lastName, email, phone, countryCode, currencyCode, notes } = parsed.data;

    // Verify agent profile exists
    const agentProfile = await prisma.agentProfile.findUnique({
      where: { userId },
    });

    if (!agentProfile) {
      return errorResponse('Agent profile not found', 404, 'AGENT_NOT_FOUND');
    }

    const beneficiary = await prisma.beneficiary.create({
      data: {
        agentId: userId,
        firstName,
        lastName,
        email: email || null,
        phone: phone || null,
        countryCode: countryCode.toUpperCase(),
        currencyCode: currencyCode.toUpperCase(),
        notes: notes ?? null,
      },
    });

    logger.info(
      { agentId: userId, beneficiaryId: beneficiary.id },
      'Beneficiary created',
    );

    return successResponse(
      {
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
      },
      undefined,
      201,
    );
  } catch (err) {
    logger.error({ err }, 'Failed to create beneficiary');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
