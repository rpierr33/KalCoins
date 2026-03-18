import { NextRequest } from 'next/server';
import { paginationSchema } from '@kalcoins/shared';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import prisma from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';
import logger from '@/lib/logger';
import { MOCK_MODE, MOCK_USERS, MOCK_WALLETS } from '@/lib/mock-data';
import {
  successResponse,
  validationError,
  unauthorizedResponse,
  forbiddenResponse,
  errorResponse,
} from '@/lib/response';

const adminUserFilterSchema = paginationSchema.extend({
  status: z.enum(['PENDING_VERIFICATION', 'ACTIVE', 'FROZEN', 'SUSPENDED', 'CLOSED']).optional(),
  role: z.enum(['USER', 'ADMIN']).optional(),
  search: z.string().max(100).optional(),
});

export async function GET(req: NextRequest) {
  if (MOCK_MODE) {
    const data = MOCK_USERS.map((u) => ({
      id: u.id,
      email: u.email,
      displayName: u.displayName,
      countryCode: u.countryCode,
      preferredCurrency: u.preferredCurrency,
      role: u.role,
      status: u.status,
      avatarUrl: u.avatarUrl,
      createdAt: u.createdAt.toISOString(),
      lastActiveAt: u.lastActiveAt?.toISOString() ?? null,
      walletBalance: MOCK_WALLETS[u.id]?.balance ?? '0',
      walletFrozen: MOCK_WALLETS[u.id]?.frozen ?? '0',
    }));
    return successResponse(data, { total: MOCK_USERS.length, page: 1, limit: 20 });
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
    const parsed = adminUserFilterSchema.safeParse({
      page: searchParams.get('page') ?? undefined,
      limit: searchParams.get('limit') ?? undefined,
      sortBy: searchParams.get('sortBy') ?? undefined,
      sortOrder: searchParams.get('sortOrder') ?? undefined,
      status: searchParams.get('status') ?? undefined,
      role: searchParams.get('role') ?? undefined,
      search: searchParams.get('search') ?? undefined,
    });

    if (!parsed.success) {
      return validationError(parsed.error);
    }

    const { page, limit, sortOrder, status, role: roleFilter, search } = parsed.data;
    const skip = (page - 1) * limit;

    const where: Record<string, any> = {};

    if (status) where.status = status;
    if (roleFilter) where.role = roleFilter;

    if (search) {
      where.OR = [
        { email: { contains: search, mode: 'insensitive' } },
        { displayName: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        orderBy: { createdAt: sortOrder },
        skip,
        take: limit,
        select: {
          id: true,
          email: true,
          displayName: true,
          countryCode: true,
          preferredCurrency: true,
          role: true,
          status: true,
          avatarUrl: true,
          createdAt: true,
          lastActiveAt: true,
          wallet: {
            select: {
              balance: true,
              frozen: true,
            },
          },
        },
      }),
      prisma.user.count({ where }),
    ]);

    const data = users.map((user) => ({
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      countryCode: user.countryCode,
      preferredCurrency: user.preferredCurrency,
      role: user.role,
      status: user.status,
      avatarUrl: user.avatarUrl,
      createdAt: user.createdAt.toISOString(),
      lastActiveAt: user.lastActiveAt?.toISOString() ?? null,
      walletBalance: user.wallet?.balance.toString() ?? '0',
      walletFrozen: user.wallet?.frozen.toString() ?? '0',
    }));

    return successResponse(data, { total, page, limit });
  } catch (err) {
    logger.error({ err }, 'Failed to list users');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
