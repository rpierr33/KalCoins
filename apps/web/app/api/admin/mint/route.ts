import { NextRequest } from 'next/server';
import { mintTokensSchema } from '@kalcoins/shared';
import { Decimal } from '@/lib/decimal';
import { auth } from '@/lib/auth';
import prisma from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';
import { AuditService } from '@/services/audit.service';
import logger from '@/lib/logger';
import { MOCK_MODE } from '@/lib/mock-data';
import {
  successResponse,
  validationError,
  unauthorizedResponse,
  forbiddenResponse,
  errorResponse,
} from '@/lib/response';

export async function POST(req: NextRequest) {
  if (MOCK_MODE) {
    return successResponse({
      transactionId: 'mock-mint-' + Date.now(),
      amountMinted: '1000',
      newReserveBalance: '999311.00000000',
      reason: 'Mock mint',
    }, undefined, 201);
  }

  const rateLimited = await rateLimit(req, 'financial');
  if (rateLimited) return rateLimited;

  try {
    const session = await auth();
    if (!session?.user) return unauthorizedResponse();

    const role = (session.user as any).role;
    if (role !== 'ADMIN' && role !== 'SUPER_ADMIN') {
      return forbiddenResponse('Admin access required');
    }

    const body = await req.json();
    const parsed = mintTokensSchema.safeParse(body);

    if (!parsed.success) {
      return validationError(parsed.error);
    }

    const { amount, reason } = parsed.data;
    const mintAmount = new Decimal(amount);
    const adminId = session.user.id!;

    // Mint tokens into the platform reserve
    const result = await prisma.$transaction(async (tx) => {
      const reserve = await tx.systemAccount.findUnique({
        where: { type: 'PLATFORM_RESERVE' },
      });

      if (!reserve) {
        throw new Error('Platform reserve account not found');
      }

      const currentBalance = new Decimal(reserve.balance.toString());
      const newBalance = currentBalance.plus(mintAmount);

      await tx.systemAccount.update({
        where: { type: 'PLATFORM_RESERVE', version: reserve.version },
        data: {
          balance: newBalance.toFixed(8),
          version: { increment: 1 },
        },
      });

      // Create ledger transaction
      const ledgerTx = await tx.ledgerTransaction.create({
        data: {
          type: 'MINT',
          status: 'COMPLETED',
          description: `Mint: ${amount} KLC - ${reason}`,
          metadata: {
            adminId,
            reason,
            amount: amount,
          } as any,
        },
      });

      // Create ledger entry for the reserve credit
      await tx.ledgerEntry.create({
        data: {
          transactionId: ledgerTx.id,
          type: 'CREDIT',
          amount: mintAmount.toFixed(8),
          balanceBefore: currentBalance.toFixed(8),
          balanceAfter: newBalance.toFixed(8),
          systemAccountId: reserve.id,
          description: `Mint: ${reason}`,
        },
      });

      return {
        transactionId: ledgerTx.id,
        newReserveBalance: newBalance.toString(),
      };
    });

    // Audit log
    await AuditService.log({
      actorId: adminId,
      action: 'MINT_TOKENS',
      targetType: 'SYSTEM_ACCOUNT',
      targetId: 'PLATFORM_RESERVE',
      after: {
        amount: amount,
        reason,
        newReserveBalance: result.newReserveBalance,
      },
      ipAddress: req.headers.get('x-forwarded-for') ?? undefined,
      userAgent: req.headers.get('user-agent') ?? undefined,
    });

    logger.info(
      { adminId, amount, reason, transactionId: result.transactionId },
      'Tokens minted successfully',
    );

    return successResponse({
      transactionId: result.transactionId,
      amountMinted: amount,
      newReserveBalance: result.newReserveBalance,
      reason,
    }, undefined, 201);
  } catch (err) {
    logger.error({ err }, 'Token minting failed');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
