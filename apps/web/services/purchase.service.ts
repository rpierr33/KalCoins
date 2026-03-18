import prisma from '../lib/db';
import { Decimal, toDecimal, isPositive, ZERO } from '../lib/decimal';
import { LedgerService } from './ledger.service';
import { FeeService } from './fee.service';
import { FxService } from './fx.service';
import { WalletService } from './wallet.service';
import { ComplianceService } from './compliance.service';
import { AuditService } from './audit.service';
import logger from '../lib/logger';

export class PurchaseService {
  /**
   * Initiate a token purchase. Creates a pending record that will be fulfilled
   * after payment confirmation (e.g., Stripe webhook).
   *
   * This records intent + FX snapshot but does NOT move tokens yet.
   */
  static async initiatePurchase(params: {
    userId: string;
    localCurrencyAmount: Decimal;
    currencyCode: string;
    paymentIntentId?: string;
  }) {
    const { userId, localCurrencyAmount, currencyCode, paymentIntentId } = params;

    // Validate user
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, status: true, countryCode: true, currencyCode: true },
    });

    if (!user) throw new Error('User not found');
    if (user.status !== 'ACTIVE') throw new Error('Account is not active');

    // Convert local currency to USD (tokens are 1:1 with USD)
    const { usdAmount, rate: fxRate } = await FxService.convertToUsd(localCurrencyAmount, currencyCode);

    // The gross token amount = usdAmount (1 token = 1 USD)
    const grossTokenAmount = usdAmount;

    // Compliance check
    const complianceCheck = await ComplianceService.checkPurchaseAllowed(
      userId,
      user.countryCode,
      grossTokenAmount,
    );
    if (!complianceCheck.allowed) {
      throw new Error(complianceCheck.reason ?? 'Purchase not allowed');
    }

    // Calculate fees (role-aware: agents may get reduced rates)
    const feeCalc = await FeeService.getPurchaseFeeForUser(grossTokenAmount, userId);

    // Snapshot the FX rate for audit
    await FxService.snapshotRate(currencyCode, fxRate, 'purchase_initiation');

    // Store in audit log since we don't have a TokenPurchase model
    // We use LedgerTransaction.referenceId to track this
    const purchaseRecord = await prisma.ledgerTransaction.create({
      data: {
        type: 'PURCHASE',
        status: 'PENDING',
        description: `Token purchase: ${grossTokenAmount.toString()} tokens`,
        referenceType: 'PURCHASE',
        metadata: {
          userId,
          localCurrencyAmount: localCurrencyAmount.toString(),
          currencyCode,
          fxRate: fxRate.toString(),
          grossTokenAmount: grossTokenAmount.toString(),
          feeAmount: feeCalc.fee.toString(),
          netTokens: feeCalc.net.toString(),
          paymentIntentId: paymentIntentId ?? null,
        } as any,
      },
    });

    return {
      purchaseId: purchaseRecord.id,
      grossTokenAmount: grossTokenAmount.toString(),
      feeAmount: feeCalc.fee.toString(),
      netTokensToReceive: feeCalc.net.toString(),
      fxRate: fxRate.toString(),
      localCurrencyAmount: localCurrencyAmount.toString(),
      currencyCode,
      status: 'PENDING',
    };
  }

  /**
   * Fulfill a token purchase after payment has been confirmed.
   * Called from the Stripe webhook handler (or equivalent payment confirmation).
   *
   * Flow:
   * 1. Load the pending purchase transaction.
   * 2. Verify status is PENDING.
   * 3. Inside prisma.$transaction():
   *    a. Check PLATFORM_RESERVE has enough tokens.
   *    b. Get or create user wallet.
   *    c. LedgerService.createTransaction() with entries:
   *       - DEBIT PLATFORM_RESERVE [grossTokenAmount]
   *       - CREDIT USER_WALLET [netTokensReceived]
   *       - CREDIT PLATFORM_FEE [feeAmountTokens]
   *    d. Update purchase transaction status to COMPLETED.
   * 4. Return updated purchase.
   */
  static async fulfillPurchase(purchaseId: string) {
    // ── 1. Load pending purchase ─────────────────────────────────────
    const purchase = await prisma.ledgerTransaction.findUnique({
      where: { id: purchaseId },
    });

    if (!purchase) throw new Error('Purchase not found');
    if (purchase.referenceType !== 'PURCHASE') throw new Error('Not a purchase transaction');

    // ── 2. Verify status ─────────────────────────────────────────────
    if (purchase.status !== 'PENDING') {
      throw new Error(`Purchase is in ${purchase.status} status, expected PENDING`);
    }

    const meta = purchase.metadata as any;
    if (!meta?.userId || !meta?.grossTokenAmount) {
      throw new Error('Purchase metadata is missing required fields');
    }

    const userId: string = meta.userId;
    const grossTokenAmount = toDecimal(meta.grossTokenAmount);
    const feeAmount = toDecimal(meta.feeAmount);
    const netTokens = toDecimal(meta.netTokens);

    // ── 3. Execute inside transaction ────────────────────────────────
    const result = await prisma.$transaction(async (tx) => {
      // a. Check reserve
      const reserve = await tx.systemAccount.findUnique({
        where: { type: 'PLATFORM_RESERVE' },
      });

      if (!reserve || toDecimal(reserve.balance).lessThan(grossTokenAmount)) {
        throw new Error('Insufficient platform reserve for this purchase');
      }

      // b. Get or create wallet
      let wallet = await tx.wallet.findUnique({ where: { userId } });
      if (!wallet) {
        wallet = await tx.wallet.create({
          data: { userId, balance: 0 as any, frozen: 0 as any },
        });
      }

      // c. Ledger entries
      const ledgerTx = await LedgerService.createTransaction(
        {
          type: 'PURCHASE',
          description: `Token purchase fulfilled: ${grossTokenAmount.toString()} tokens`,
          referenceId: purchaseId,
          referenceType: 'PURCHASE',
          entries: [
            {
              systemAccountType: 'PLATFORM_RESERVE',
              entryType: 'DEBIT',
              amount: grossTokenAmount,
              description: 'Tokens released from reserve',
            },
            {
              walletId: wallet.id,
              entryType: 'CREDIT',
              amount: netTokens,
              description: 'Tokens received from purchase',
            },
            {
              systemAccountType: 'PLATFORM_FEE',
              entryType: 'CREDIT',
              amount: feeAmount,
              description: 'Purchase fee',
            },
          ],
        },
        tx,
      );

      // d. Update purchase record status
      await tx.ledgerTransaction.update({
        where: { id: purchaseId },
        data: { status: 'COMPLETED' },
      });

      return { ledgerTx, wallet };
    });

    logger.info(
      { purchaseId, userId, grossTokenAmount: grossTokenAmount.toString() },
      'Purchase fulfilled successfully',
    );

    return {
      purchaseId,
      userId,
      grossTokenAmount: grossTokenAmount.toString(),
      feeAmount: feeAmount.toString(),
      netTokensReceived: netTokens.toString(),
      status: 'COMPLETED',
      ledgerTransactionId: result.ledgerTx.id,
    };
  }

  /**
   * Cancel a pending purchase (e.g., payment failed or expired).
   */
  static async cancelPurchase(purchaseId: string, reason?: string) {
    const purchase = await prisma.ledgerTransaction.findUnique({
      where: { id: purchaseId },
    });

    if (!purchase) throw new Error('Purchase not found');
    if (purchase.status !== 'PENDING') {
      throw new Error(`Cannot cancel purchase in ${purchase.status} status`);
    }

    await prisma.ledgerTransaction.update({
      where: { id: purchaseId },
      data: {
        status: 'CANCELLED',
        metadata: {
          ...(purchase.metadata as any),
          cancelledReason: reason ?? 'Payment not completed',
        } as any,
      },
    });

    logger.info({ purchaseId, reason }, 'Purchase cancelled');

    return { purchaseId, status: 'CANCELLED' };
  }
}
