import { NextRequest } from 'next/server';
import { reviewCashoutSchema } from '@kalcoins/shared';
import { Decimal } from '@/lib/decimal';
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
  const rateLimited = await rateLimit(req, 'financial');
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
    const parsed = reviewCashoutSchema.safeParse(body);

    if (!parsed.success) {
      return validationError(parsed.error);
    }

    const { action, reviewNotes } = parsed.data;

    const cashout = await prisma.cashoutRequest.findUnique({
      where: { id },
      include: { user: { include: { wallet: true } } },
    });

    if (!cashout) {
      return notFoundResponse('Cashout request not found');
    }

    if (cashout.status !== 'PENDING') {
      return errorResponse(
        `Cannot review a cashout with status: ${cashout.status}`,
        400,
        'INVALID_STATUS',
      );
    }

    const now = new Date();

    if (action === 'APPROVED') {
      // Process the approval: debit wallet, unfreeze, complete cashout
      await prisma.$transaction(async (tx) => {
        const wallet = await tx.wallet.findUnique({
          where: { userId: cashout.userId },
        });

        if (!wallet) throw new Error('Wallet not found');

        const currentBalance = new Decimal(wallet.balance.toString());
        const currentFrozen = new Decimal(wallet.frozen.toString());
        const cashoutAmount = new Decimal(cashout.tokenAmount.toString());
        const feeAmount = new Decimal(cashout.feeAmount.toString());

        // Debit the full cashout amount from balance
        const newBalance = currentBalance.minus(cashoutAmount);
        // Unfreeze the amount
        const newFrozen = currentFrozen.minus(cashoutAmount);

        if (newBalance.lessThan(0)) {
          throw new Error('INSUFFICIENT_BALANCE');
        }

        await tx.wallet.update({
          where: { userId: cashout.userId, version: wallet.version },
          data: {
            balance: newBalance.toFixed(8),
            frozen: newFrozen.lessThan(0) ? '0' : newFrozen.toFixed(8),
            version: { increment: 1 },
          },
        });

        // Update cashout request
        await tx.cashoutRequest.update({
          where: { id },
          data: {
            status: 'COMPLETED',
            adminNote: reviewNotes,
            processedAt: now,
            completedAt: now,
          },
        });

        // Create ledger transaction
        const ledgerTx = await tx.ledgerTransaction.create({
          data: {
            type: 'CASHOUT',
            status: 'COMPLETED',
            referenceId: id,
            referenceType: 'CASHOUT_REQUEST',
            description: `Cashout approved: ${cashout.tokenAmount.toString()} KLC`,
          },
        });

        // Create ledger entries
        await tx.ledgerEntry.create({
          data: {
            transactionId: ledgerTx.id,
            type: 'DEBIT',
            amount: cashoutAmount.toFixed(8),
            balanceBefore: currentBalance.toFixed(8),
            balanceAfter: newBalance.toFixed(8),
            walletId: wallet.id,
            userId: cashout.userId,
            description: `Cashout: -${cashout.tokenAmount.toString()} KLC`,
          },
        });

        // Credit fee to platform fee account
        if (feeAmount.greaterThan(0)) {
          const feeAccount = await tx.systemAccount.findUnique({
            where: { type: 'PLATFORM_FEE' },
          });

          if (feeAccount) {
            const feeBalance = new Decimal(feeAccount.balance.toString());
            await tx.systemAccount.update({
              where: { type: 'PLATFORM_FEE' },
              data: {
                balance: feeBalance.plus(feeAmount).toFixed(8),
                version: { increment: 1 },
              },
            });

            await tx.ledgerEntry.create({
              data: {
                transactionId: ledgerTx.id,
                type: 'CREDIT',
                amount: feeAmount.toFixed(8),
                balanceBefore: feeBalance.toFixed(8),
                balanceAfter: feeBalance.plus(feeAmount).toFixed(8),
                systemAccountId: feeAccount.id,
                description: 'Cashout fee',
              },
            });
          }
        }

        // Create notification
        await tx.notification.create({
          data: {
            userId: cashout.userId,
            type: 'CASHOUT_APPROVED',
            title: 'Cashout Approved',
            body: `Your cashout of ${cashout.tokenAmount.toString()} KLC has been approved.`,
            data: { cashoutId: id } as any,
          },
        });
      });
    } else {
      // Rejected: unfreeze tokens, update status
      await prisma.$transaction(async (tx) => {
        const wallet = await tx.wallet.findUnique({
          where: { userId: cashout.userId },
        });

        if (wallet) {
          const currentFrozen = new Decimal(wallet.frozen.toString());
          const cashoutAmount = new Decimal(cashout.tokenAmount.toString());
          const newFrozen = currentFrozen.minus(cashoutAmount);

          await tx.wallet.update({
            where: { userId: cashout.userId, version: wallet.version },
            data: {
              frozen: newFrozen.lessThan(0) ? '0' : newFrozen.toFixed(8),
              version: { increment: 1 },
            },
          });
        }

        await tx.cashoutRequest.update({
          where: { id },
          data: {
            status: 'CANCELLED',
            adminNote: reviewNotes,
            processedAt: now,
          },
        });

        // Create notification
        await tx.notification.create({
          data: {
            userId: cashout.userId,
            type: 'CASHOUT_REJECTED',
            title: 'Cashout Rejected',
            body: `Your cashout of ${cashout.tokenAmount.toString()} KLC has been rejected.${reviewNotes ? ` Reason: ${reviewNotes}` : ''}`,
            data: { cashoutId: id } as any,
          },
        });
      });
    }

    // Audit log
    await AuditService.log({
      actorId: adminId,
      action: action === 'APPROVED' ? 'APPROVE_CASHOUT' : 'REJECT_CASHOUT',
      targetType: 'CASHOUT_REQUEST',
      targetId: id,
      before: { status: 'PENDING' },
      after: { status: action === 'APPROVED' ? 'COMPLETED' : 'CANCELLED', reviewNotes },
      ipAddress: req.headers.get('x-forwarded-for') ?? undefined,
      userAgent: req.headers.get('user-agent') ?? undefined,
    });

    logger.info({ adminId, cashoutId: id, action, reviewNotes }, 'Cashout reviewed');

    return successResponse({
      id,
      status: action === 'APPROVED' ? 'COMPLETED' : 'CANCELLED',
      reviewNotes,
      processedAt: now.toISOString(),
    });
  } catch (err: any) {
    if (err?.message === 'INSUFFICIENT_BALANCE') {
      return errorResponse('User has insufficient balance', 400, 'INSUFFICIENT_BALANCE');
    }
    logger.error({ err }, 'Failed to review cashout');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
