import prisma from '../lib/db';
import { Decimal, ZERO, toDecimal } from '../lib/decimal';
import { LedgerService } from './ledger.service';

export class WalletService {
  /**
   * Get the user's wallet, or create one if it doesn't exist yet.
   * Called lazily on first interaction that requires a wallet.
   */
  static async getOrCreateWallet(userId: string) {
    const existing = await prisma.wallet.findUnique({
      where: { userId },
    });

    if (existing) return existing;

    return prisma.wallet.create({
      data: {
        userId,
        balance: 0 as any,
        frozen: 0 as any,
      },
    });
  }

  /**
   * Return the cached balance for a user.
   * The cached balance on the wallet row is kept in sync by LedgerService
   * inside every transaction.
   */
  static async getBalance(userId: string): Promise<Decimal> {
    const wallet = await prisma.wallet.findUnique({
      where: { userId },
      select: { balance: true },
    });

    if (!wallet) return ZERO;

    return toDecimal(wallet.balance);
  }

  /**
   * Return a wallet overview: balance + the 10 most recent ledger entries.
   */
  static async getWalletOverview(userId: string) {
    const wallet = await WalletService.getOrCreateWallet(userId);

    const recentActivity = await prisma.ledgerEntry.findMany({
      where: { walletId: wallet.id },
      orderBy: { createdAt: 'desc' },
      take: 10,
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
    });

    return {
      wallet: {
        id: wallet.id,
        balance: toDecimal(wallet.balance).toString(),
        frozen: toDecimal(wallet.frozen).toString(),
        updatedAt: wallet.updatedAt.toISOString(),
      },
      recentActivity: recentActivity.map((entry) => ({
        id: entry.id,
        entryType: entry.type,
        amount: toDecimal(entry.amount).toString(),
        balanceAfter: toDecimal(entry.balanceAfter).toString(),
        description: entry.description,
        createdAt: entry.createdAt.toISOString(),
        transactionType: entry.transaction.type,
        transactionDescription: entry.transaction.description,
      })),
    };
  }

  /**
   * Paginated transaction history for a user's wallet.
   */
  static async getHistory(userId: string, page: number = 1, limit: number = 20) {
    const wallet = await prisma.wallet.findUnique({
      where: { userId },
      select: { id: true },
    });

    if (!wallet) {
      return { entries: [], total: 0, page, limit };
    }

    return LedgerService.getWalletHistory(wallet.id, page, limit);
  }

  /**
   * Reconcile a wallet's cached balance against the ledger.
   * Returns the ledger-computed balance and whether it matches the cached value.
   * Intended for admin / background job use.
   */
  static async reconcile(userId: string) {
    const wallet = await prisma.wallet.findUnique({ where: { userId } });
    if (!wallet) throw new Error(`No wallet for user ${userId}`);

    const ledgerBalance = await LedgerService.getWalletBalance(wallet.id);
    const cachedBalance = toDecimal(wallet.balance);
    const matches = ledgerBalance.equals(cachedBalance);

    return {
      walletId: wallet.id,
      cachedBalance: cachedBalance.toString(),
      ledgerBalance: ledgerBalance.toString(),
      matches,
    };
  }
}
