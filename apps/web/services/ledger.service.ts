import { Prisma } from '@prisma/client';
import prisma from '../lib/db';
import { Decimal, ZERO, toDecimal, isPositive, isNonNegative } from '../lib/decimal';
import logger from '../lib/logger';

// A Prisma interactive-transaction client.
type PrismaTransactionClient = Prisma.TransactionClient;

type LedgerAccountType = 'PLATFORM_RESERVE' | 'PLATFORM_FEE' | 'PLATFORM_CASHOUT_LIABILITY' | 'PLATFORM_ESCROW';

export interface EntrySpec {
  walletId?: string;
  systemAccountType?: LedgerAccountType;
  entryType: 'DEBIT' | 'CREDIT';
  amount: Decimal;
  description?: string;
}

export interface CreateTransactionParams {
  type: 'PURCHASE' | 'TRADE' | 'CASHOUT' | 'FEE' | 'MINT' | 'BURN' | 'REFUND' | 'ADJUSTMENT';
  description: string;
  entries: EntrySpec[];
  metadata?: object;
  referenceId?: string;
  referenceType?: string;
  isMint?: boolean;
}

export class LedgerService {
  /**
   * Create a balanced (or mint) ledger transaction with double-entry entries.
   *
   * MUST be called inside a prisma.$transaction() block -- the caller passes
   * the transactional client `tx`.
   *
   * Steps:
   * 1. Validate entries are balanced (sum debits === sum credits) unless isMint.
   * 2. Create LedgerTransaction row.
   * 3. For each entry resolve the account (wallet or system), snapshot balance,
   *    create LedgerEntry, and update the cached balance on the account.
   * 4. Return the transaction with its entries.
   */
  static async createTransaction(
    params: CreateTransactionParams,
    tx: PrismaTransactionClient,
  ) {
    const { type, description, entries, metadata, referenceId, referenceType, isMint } = params;

    // ── 1. Balance validation ────────────────────────────────────────
    if (!entries.length) {
      throw new Error('Ledger transaction must have at least one entry');
    }

    for (const entry of entries) {
      if (!isPositive(entry.amount)) {
        throw new Error('Ledger entry amount must be positive');
      }
      if (!entry.walletId && !entry.systemAccountType) {
        throw new Error('Each entry must target either a walletId or a systemAccountType');
      }
      if (entry.walletId && entry.systemAccountType) {
        throw new Error('Entry cannot target both a wallet and a system account');
      }
    }

    if (!isMint) {
      const totalDebits = entries
        .filter((e) => e.entryType === 'DEBIT')
        .reduce((sum, e) => sum.plus(e.amount), ZERO);

      const totalCredits = entries
        .filter((e) => e.entryType === 'CREDIT')
        .reduce((sum, e) => sum.plus(e.amount), ZERO);

      if (!totalDebits.equals(totalCredits)) {
        throw new Error(
          `Unbalanced ledger transaction: debits=${totalDebits.toString()} credits=${totalCredits.toString()}`,
        );
      }
    }

    // ── 2. Create LedgerTransaction ──────────────────────────────────
    const ledgerTx = await tx.ledgerTransaction.create({
      data: {
        type,
        status: 'COMPLETED',
        description,
        metadata: metadata as any ?? Prisma.JsonNull,
        referenceId,
        referenceType,
      },
    });

    // ── 3. Process each entry ────────────────────────────────────────
    const createdEntries = [];

    for (const spec of entries) {
      let balanceBefore: Decimal;
      let balanceAfter: Decimal;
      let walletId: string | null = null;
      let systemAccountId: string | null = null;
      let userId: string | null = null;

      if (spec.walletId) {
        // ── Wallet entry ──
        const wallet = await tx.wallet.findUnique({ where: { id: spec.walletId } });
        if (!wallet) throw new Error(`Wallet not found: ${spec.walletId}`);

        walletId = wallet.id;
        userId = wallet.userId;
        balanceBefore = toDecimal(wallet.balance);

        if (spec.entryType === 'DEBIT') {
          balanceAfter = balanceBefore.minus(spec.amount);
          if (balanceAfter.lessThan(ZERO)) {
            throw new Error(
              `Insufficient wallet balance. Available: ${balanceBefore.toString()}, required: ${spec.amount.toString()}`,
            );
          }
        } else {
          balanceAfter = balanceBefore.plus(spec.amount);
        }

        // Update cached balance with optimistic-lock version bump
        await tx.wallet.update({
          where: { id: wallet.id, version: wallet.version },
          data: {
            balance: balanceAfter as any,
            version: { increment: 1 },
          },
        });
      } else if (spec.systemAccountType) {
        // ── System account entry ──
        let sysAccount = await tx.systemAccount.findUnique({
          where: { type: spec.systemAccountType },
        });

        // Auto-create system account if it doesn't exist (first use)
        if (!sysAccount) {
          sysAccount = await tx.systemAccount.create({
            data: { type: spec.systemAccountType, balance: 0 as any },
          });
        }

        systemAccountId = sysAccount.id;
        balanceBefore = toDecimal(sysAccount.balance);

        if (spec.entryType === 'DEBIT') {
          balanceAfter = balanceBefore.minus(spec.amount);
          // System accounts CAN go negative for PLATFORM_RESERVE during mint reversal etc.
          // but PLATFORM_RESERVE should not go below zero in normal operations.
          if (
            spec.systemAccountType === 'PLATFORM_RESERVE' &&
            balanceAfter.lessThan(ZERO)
          ) {
            throw new Error(
              `Insufficient platform reserve. Available: ${balanceBefore.toString()}, required: ${spec.amount.toString()}`,
            );
          }
        } else {
          balanceAfter = balanceBefore.plus(spec.amount);
        }

        await tx.systemAccount.update({
          where: { type: spec.systemAccountType, version: sysAccount.version },
          data: {
            balance: balanceAfter as any,
            version: { increment: 1 },
          },
        });
      } else {
        throw new Error('Unreachable: entry must have walletId or systemAccountType');
      }

      const entry = await tx.ledgerEntry.create({
        data: {
          transactionId: ledgerTx.id,
          type: spec.entryType,
          amount: spec.amount as any,
          balanceBefore: balanceBefore as any,
          balanceAfter: balanceAfter as any,
          walletId,
          userId,
          systemAccountId,
          description: spec.description ?? description,
        },
      });

      createdEntries.push(entry);
    }

    // ── 4. Return completed transaction ──────────────────────────────
    return { ...ledgerTx, entries: createdEntries };
  }

  /**
   * Compute the authoritative wallet balance from ledger entries.
   * credits - debits for the given wallet.
   * Use this for reconciliation; the cached `wallet.balance` is the hot path.
   */
  static async getWalletBalance(
    walletId: string,
    tx?: PrismaTransactionClient,
  ): Promise<Decimal> {
    const client = tx ?? prisma;

    const credits = await client.ledgerEntry.aggregate({
      where: { walletId, type: 'CREDIT' },
      _sum: { amount: true },
    });

    const debits = await client.ledgerEntry.aggregate({
      where: { walletId, type: 'DEBIT' },
      _sum: { amount: true },
    });

    const totalCredits = credits._sum.amount ? toDecimal(credits._sum.amount) : ZERO;
    const totalDebits = debits._sum.amount ? toDecimal(debits._sum.amount) : ZERO;

    return totalCredits.minus(totalDebits);
  }

  /**
   * Paginated ledger entry history for a wallet.
   */
  static async getWalletHistory(
    walletId: string,
    page: number = 1,
    limit: number = 20,
  ) {
    const take = Math.min(limit, 100);
    const skip = (page - 1) * take;

    const [entries, total] = await Promise.all([
      prisma.ledgerEntry.findMany({
        where: { walletId },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: {
          transaction: {
            select: {
              id: true,
              type: true,
              description: true,
              referenceId: true,
              referenceType: true,
              createdAt: true,
            },
          },
        },
      }),
      prisma.ledgerEntry.count({ where: { walletId } }),
    ]);

    return { entries, total, page, limit: take };
  }

  /**
   * Get the ledger-computed balance for a system account.
   */
  static async getSystemAccountBalance(
    accountType: LedgerAccountType,
    tx?: PrismaTransactionClient,
  ): Promise<Decimal> {
    const client = tx ?? prisma;

    const sysAccount = await client.systemAccount.findUnique({
      where: { type: accountType },
    });

    if (!sysAccount) return ZERO;

    const credits = await client.ledgerEntry.aggregate({
      where: { systemAccountId: sysAccount.id, type: 'CREDIT' },
      _sum: { amount: true },
    });

    const debits = await client.ledgerEntry.aggregate({
      where: { systemAccountId: sysAccount.id, type: 'DEBIT' },
      _sum: { amount: true },
    });

    const totalCredits = credits._sum.amount ? toDecimal(credits._sum.amount) : ZERO;
    const totalDebits = debits._sum.amount ? toDecimal(debits._sum.amount) : ZERO;

    return totalCredits.minus(totalDebits);
  }
}
