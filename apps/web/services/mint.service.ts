import prisma from '../lib/db';
import { Decimal, toDecimal, isPositive } from '../lib/decimal';
import { LedgerService } from './ledger.service';
import { AuditService } from './audit.service';
import logger from '../lib/logger';

export class MintService {
  /**
   * Mint new tokens into the platform reserve.
   *
   * Flow:
   * 1. Validate that the actor has ADMIN role.
   * 2. Inside prisma.$transaction():
   *    a. LedgerService.createTransaction() with a single-sided CREDIT to
   *       PLATFORM_RESERVE (isMint=true bypasses double-entry balance check).
   * 3. AuditService.log() the mint action.
   * 4. Return the ledger transaction.
   *
   * This is a privileged operation -- only callable by admins.
   */
  static async mint(params: {
    adminId: string;
    amount: Decimal;
    reason: string;
    ipAddress?: string;
  }) {
    const { adminId, amount, reason, ipAddress } = params;

    // ── 1. Validate admin role ───────────────────────────────────────
    const admin = await prisma.user.findUnique({
      where: { id: adminId },
      select: { id: true, role: true, displayName: true },
    });

    if (!admin || admin.role !== 'ADMIN') {
      throw new Error('Only admins can mint tokens');
    }

    if (!isPositive(amount)) {
      throw new Error('Mint amount must be positive');
    }

    // ── 2. Ledger transaction inside DB transaction ──────────────────
    const ledgerTx = await prisma.$transaction(async (tx) => {
      const result = await LedgerService.createTransaction(
        {
          type: 'MINT',
          description: `Mint ${amount.toString()} tokens: ${reason}`,
          isMint: true,
          entries: [
            {
              systemAccountType: 'PLATFORM_RESERVE',
              entryType: 'CREDIT',
              amount,
              description: `Token mint by ${admin.displayName}`,
            },
          ],
          metadata: { adminId, reason },
        },
        tx,
      );

      return result;
    });

    // ── 3. Audit log (outside txn -- non-critical) ───────────────────
    await AuditService.log({
      actorId: adminId,
      action: 'TOKEN_MINT',
      targetType: 'LEDGER_TRANSACTION',
      targetId: ledgerTx.id,
      after: {
        amount: amount.toString(),
        reason,
      },
      ipAddress,
    });

    logger.info(
      { adminId, amount: amount.toString(), ledgerTxId: ledgerTx.id },
      'Tokens minted successfully',
    );

    // ── 4. Return ────────────────────────────────────────────────────
    return {
      ledgerTransactionId: ledgerTx.id,
      amount: amount.toString(),
      reason,
      mintedBy: adminId,
      createdAt: ledgerTx.createdAt,
    };
  }

  /**
   * Burn tokens from the platform reserve.
   * Mirrors mint but with a DEBIT to PLATFORM_RESERVE.
   */
  static async burn(params: {
    adminId: string;
    amount: Decimal;
    reason: string;
    ipAddress?: string;
  }) {
    const { adminId, amount, reason, ipAddress } = params;

    const admin = await prisma.user.findUnique({
      where: { id: adminId },
      select: { id: true, role: true, displayName: true },
    });

    if (!admin || admin.role !== 'ADMIN') {
      throw new Error('Only admins can burn tokens');
    }

    if (!isPositive(amount)) {
      throw new Error('Burn amount must be positive');
    }

    const ledgerTx = await prisma.$transaction(async (tx) => {
      return LedgerService.createTransaction(
        {
          type: 'BURN',
          description: `Burn ${amount.toString()} tokens: ${reason}`,
          isMint: true, // single-sided entry
          entries: [
            {
              systemAccountType: 'PLATFORM_RESERVE',
              entryType: 'DEBIT',
              amount,
              description: `Token burn by ${admin.displayName}`,
            },
          ],
          metadata: { adminId, reason },
        },
        tx,
      );
    });

    await AuditService.log({
      actorId: adminId,
      action: 'TOKEN_BURN',
      targetType: 'LEDGER_TRANSACTION',
      targetId: ledgerTx.id,
      after: { amount: amount.toString(), reason },
      ipAddress,
    });

    logger.info(
      { adminId, amount: amount.toString(), ledgerTxId: ledgerTx.id },
      'Tokens burned successfully',
    );

    return {
      ledgerTransactionId: ledgerTx.id,
      amount: amount.toString(),
      reason,
      burnedBy: adminId,
      createdAt: ledgerTx.createdAt,
    };
  }
}
