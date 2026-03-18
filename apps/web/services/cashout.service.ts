import prisma from '../lib/db';
import { Decimal, toDecimal, isPositive, ZERO } from '../lib/decimal';
import { LedgerService } from './ledger.service';
import { FeeService } from './fee.service';
import { FxService } from './fx.service';
import { ComplianceService } from './compliance.service';
import { AuditService } from './audit.service';
import logger from '../lib/logger';

export class CashoutService {
  /**
   * Create a cashout request.
   *
   * Flow:
   * 1. Check user is ACTIVE.
   * 2. ComplianceService.checkCashoutAllowed().
   * 3. Get fee calculation from FeeService.
   * 4. Get FX rate snapshot.
   * 5. Inside prisma.$transaction():
   *    a. Verify user balance >= grossTokenAmount.
   *    b. LedgerService.createTransaction() with entries:
   *       - DEBIT USER_WALLET [grossTokenAmount]
   *       - CREDIT PLATFORM_CASHOUT_LIABILITY [netTokensRedeemed]
   *       - CREDIT PLATFORM_FEE [feeAmountTokens]
   *    c. Create CashoutRequest with status PENDING.
   * 6. Return cashout request.
   */
  static async requestCashout(params: {
    userId: string;
    tokenAmount: Decimal;
    currencyCode: string;
  }) {
    const { userId, tokenAmount, currencyCode } = params;

    if (!isPositive(tokenAmount)) {
      throw new Error('Cashout amount must be positive');
    }

    // ── 1. User status check ─────────────────────────────────────────
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, status: true, countryCode: true, currencyCode: true },
    });

    if (!user) throw new Error('User not found');
    if (user.status !== 'ACTIVE') {
      throw new Error('Account is not active. Cashouts are not permitted.');
    }

    // ── 2. Compliance check ──────────────────────────────────────────
    const complianceCheck = await ComplianceService.checkCashoutAllowed(userId, tokenAmount);
    if (!complianceCheck.allowed) {
      throw new Error(complianceCheck.reason ?? 'Cashout not allowed');
    }

    // ── 3. Fee calculation (role-aware: agents may get reduced rates) ─
    const feeCalc = await FeeService.getCashoutFeeForUser(tokenAmount, userId);

    // ── 4. FX rate snapshot ──────────────────────────────────────────
    const effectiveCurrency = currencyCode || user.currencyCode;
    const fxRate = await FxService.getRate(effectiveCurrency);
    await FxService.snapshotRate(effectiveCurrency, fxRate, 'cashout_request');

    // Estimate local currency amount: netTokens * fxRate (tokens are 1:1 with USD)
    const localAmount = feeCalc.net.mul(fxRate);

    // ── 5. Execute inside transaction ────────────────────────────────
    const result = await prisma.$transaction(async (tx) => {
      // a. Verify balance
      const wallet = await tx.wallet.findUnique({ where: { userId } });
      if (!wallet) throw new Error('User has no wallet');

      const balance = toDecimal(wallet.balance);
      if (balance.lessThan(tokenAmount)) {
        throw new Error(
          `Insufficient balance. Available: ${balance.toString()}, required: ${tokenAmount.toString()}`,
        );
      }

      // b. Ledger entries
      const ledgerTx = await LedgerService.createTransaction(
        {
          type: 'CASHOUT',
          description: `Cashout request: ${tokenAmount.toString()} tokens`,
          entries: [
            {
              walletId: wallet.id,
              entryType: 'DEBIT',
              amount: tokenAmount,
              description: 'Tokens debited for cashout',
            },
            {
              systemAccountType: 'PLATFORM_CASHOUT_LIABILITY',
              entryType: 'CREDIT',
              amount: feeCalc.net,
              description: 'Cashout liability (net of fee)',
            },
            {
              systemAccountType: 'PLATFORM_FEE',
              entryType: 'CREDIT',
              amount: feeCalc.fee,
              description: 'Cashout fee',
            },
          ],
        },
        tx,
      );

      // c. Create CashoutRequest record
      const cashout = await tx.cashoutRequest.create({
        data: {
          userId,
          tokenAmount: tokenAmount as any,
          feeAmount: feeCalc.fee as any,
          netTokens: feeCalc.net as any,
          fxRateAtRequest: fxRate as any,
          localAmount: localAmount.toDecimalPlaces(2) as any,
          currencyCode: effectiveCurrency,
          status: 'PENDING',
        },
      });

      return { cashout, ledgerTx };
    });

    logger.info(
      {
        cashoutId: result.cashout.id,
        userId,
        tokenAmount: tokenAmount.toString(),
        fee: feeCalc.fee.toString(),
        net: feeCalc.net.toString(),
        localAmount: localAmount.toFixed(2),
        currency: effectiveCurrency,
      },
      'Cashout request created',
    );

    // ── 6. Return cashout request ────────────────────────────────────
    return {
      id: result.cashout.id,
      userId,
      grossTokenAmount: tokenAmount.toString(),
      feeAmount: feeCalc.fee.toString(),
      netTokensRedeemed: feeCalc.net.toString(),
      fxRate: fxRate.toString(),
      localAmount: localAmount.toFixed(2),
      currencyCode: effectiveCurrency,
      status: 'PENDING',
      ledgerTransactionId: result.ledgerTx.id,
      createdAt: result.cashout.createdAt.toISOString(),
    };
  }

  /**
   * Admin approves a cashout request.
   * Updates status to PROCESSING (awaiting actual payout).
   */
  static async approveCashout(cashoutId: string, adminId: string, ipAddress?: string) {
    const admin = await prisma.user.findUnique({
      where: { id: adminId },
      select: { id: true, role: true },
    });
    if (!admin || (admin.role !== 'ADMIN' && admin.role !== 'SUPER_ADMIN')) throw new Error('Only admins can approve cashouts');

    const cashout = await prisma.cashoutRequest.findUnique({ where: { id: cashoutId } });
    if (!cashout) throw new Error('Cashout request not found');
    if (cashout.status !== 'PENDING') {
      throw new Error(`Cannot approve cashout in ${cashout.status} status`);
    }

    const updated = await prisma.cashoutRequest.update({
      where: { id: cashoutId },
      data: {
        status: 'PROCESSING',
        processedAt: new Date(),
      },
    });

    await AuditService.log({
      actorId: adminId,
      action: 'CASHOUT_APPROVED',
      targetType: 'CASHOUT_REQUEST',
      targetId: cashoutId,
      before: { status: 'PENDING' },
      after: { status: 'PROCESSING' },
      ipAddress,
    });

    logger.info({ cashoutId, adminId }, 'Cashout approved');

    return updated;
  }

  /**
   * Admin completes a cashout (marks payout as sent).
   */
  static async completeCashout(cashoutId: string, adminId: string, ipAddress?: string) {
    const admin = await prisma.user.findUnique({
      where: { id: adminId },
      select: { id: true, role: true },
    });
    if (!admin || (admin.role !== 'ADMIN' && admin.role !== 'SUPER_ADMIN')) throw new Error('Only admins can complete cashouts');

    const cashout = await prisma.cashoutRequest.findUnique({ where: { id: cashoutId } });
    if (!cashout) throw new Error('Cashout request not found');
    if (cashout.status !== 'PROCESSING') {
      throw new Error(`Cannot complete cashout in ${cashout.status} status`);
    }

    // Reduce the liability since the payout has been sent
    const netTokens = toDecimal(cashout.netTokens);

    await prisma.$transaction(async (tx) => {
      // Debit the liability account (reduce obligation)
      await LedgerService.createTransaction(
        {
          type: 'CASHOUT',
          description: `Cashout completed: payout sent for ${cashout.id}`,
          isMint: true, // single-sided, reducing liability
          entries: [
            {
              systemAccountType: 'PLATFORM_CASHOUT_LIABILITY',
              entryType: 'DEBIT',
              amount: netTokens,
              description: 'Cashout liability settled',
            },
          ],
          referenceId: cashoutId,
          referenceType: 'CASHOUT_COMPLETION',
        },
        tx,
      );

      await tx.cashoutRequest.update({
        where: { id: cashoutId },
        data: {
          status: 'COMPLETED',
          completedAt: new Date(),
        },
      });
    });

    await AuditService.log({
      actorId: adminId,
      action: 'CASHOUT_COMPLETED',
      targetType: 'CASHOUT_REQUEST',
      targetId: cashoutId,
      before: { status: 'PROCESSING' },
      after: { status: 'COMPLETED' },
      ipAddress,
    });

    logger.info({ cashoutId, adminId }, 'Cashout completed');

    return prisma.cashoutRequest.findUnique({ where: { id: cashoutId } });
  }

  /**
   * Admin rejects a cashout request.
   * Reverses the ledger entries: debit liability, credit user wallet.
   * Updates status to CANCELLED.
   */
  static async rejectCashout(
    cashoutId: string,
    adminId: string,
    notes?: string,
    ipAddress?: string,
  ) {
    const admin = await prisma.user.findUnique({
      where: { id: adminId },
      select: { id: true, role: true },
    });
    if (!admin || (admin.role !== 'ADMIN' && admin.role !== 'SUPER_ADMIN')) throw new Error('Only admins can reject cashouts');

    const cashout = await prisma.cashoutRequest.findUnique({ where: { id: cashoutId } });
    if (!cashout) throw new Error('Cashout request not found');
    if (cashout.status !== 'PENDING' && cashout.status !== 'PROCESSING') {
      throw new Error(`Cannot reject cashout in ${cashout.status} status`);
    }

    const grossTokenAmount = toDecimal(cashout.tokenAmount);
    const feeAmount = toDecimal(cashout.feeAmount);
    const netTokens = toDecimal(cashout.netTokens);

    await prisma.$transaction(async (tx) => {
      const wallet = await tx.wallet.findUnique({ where: { userId: cashout.userId } });
      if (!wallet) throw new Error('User wallet not found for refund');

      // Reverse: return tokens to user, remove liability, remove fee
      await LedgerService.createTransaction(
        {
          type: 'REFUND',
          description: `Cashout rejected: refunding ${grossTokenAmount.toString()} tokens for cashout ${cashoutId}`,
          entries: [
            {
              systemAccountType: 'PLATFORM_CASHOUT_LIABILITY',
              entryType: 'DEBIT',
              amount: netTokens,
              description: 'Cashout liability reversed',
            },
            {
              systemAccountType: 'PLATFORM_FEE',
              entryType: 'DEBIT',
              amount: feeAmount,
              description: 'Cashout fee reversed',
            },
            {
              walletId: wallet.id,
              entryType: 'CREDIT',
              amount: grossTokenAmount,
              description: 'Cashout refund: tokens returned',
            },
          ],
          referenceId: cashoutId,
          referenceType: 'CASHOUT_REJECTION',
          metadata: { adminId, notes: notes ?? null },
        },
        tx,
      );

      await tx.cashoutRequest.update({
        where: { id: cashoutId },
        data: {
          status: 'CANCELLED',
          adminNote: notes,
          processedAt: new Date(),
        },
      });
    });

    await AuditService.log({
      actorId: adminId,
      action: 'CASHOUT_REJECTED',
      targetType: 'CASHOUT_REQUEST',
      targetId: cashoutId,
      before: { status: cashout.status },
      after: { status: 'CANCELLED', notes },
      ipAddress,
    });

    logger.info({ cashoutId, adminId, notes }, 'Cashout rejected and refunded');

    return prisma.cashoutRequest.findUnique({ where: { id: cashoutId } });
  }

  /**
   * Get a user's cashout history, paginated.
   */
  static async getUserCashouts(userId: string, page: number = 1, limit: number = 20) {
    const take = Math.min(limit, 100);
    const skip = (page - 1) * take;

    const [cashouts, total] = await Promise.all([
      prisma.cashoutRequest.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      prisma.cashoutRequest.count({ where: { userId } }),
    ]);

    return { cashouts, total, page, limit: take };
  }

  /**
   * Get all pending cashout requests (admin view).
   */
  static async getPendingCashouts(page: number = 1, limit: number = 20) {
    const take = Math.min(limit, 100);
    const skip = (page - 1) * take;

    const where = { status: 'PENDING' as const };

    const [cashouts, total] = await Promise.all([
      prisma.cashoutRequest.findMany({
        where,
        orderBy: { createdAt: 'asc' },
        skip,
        take,
        include: {
          user: { select: { id: true, displayName: true, email: true, countryCode: true } },
        },
      }),
      prisma.cashoutRequest.count({ where }),
    ]);

    return { cashouts, total, page, limit: take };
  }
}
