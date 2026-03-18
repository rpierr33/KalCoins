import prisma from '../lib/db';
import { Decimal, toDecimal } from '../lib/decimal';
import { getFxProvider } from '../lib/fx';
import logger from '../lib/logger';

export class FxService {
  private static provider = getFxProvider();

  /**
   * Get the FX rate from the configured provider (USD -> target currency).
   */
  static async getRate(currency: string): Promise<Decimal> {
    const upper = currency.toUpperCase();
    if (upper === 'USD') return new Decimal('1');
    return FxService.provider.getRate('USD', upper);
  }

  /**
   * Convert a local currency amount to USD.
   * Returns the USD amount and the rate used.
   */
  static async convertToUsd(
    amount: Decimal,
    currency: string,
  ): Promise<{ usdAmount: Decimal; rate: Decimal }> {
    const upper = currency.toUpperCase();
    if (upper === 'USD') {
      return { usdAmount: amount, rate: new Decimal('1') };
    }

    // rate = how many units of `currency` per 1 USD
    const rate = await FxService.getRate(upper);
    // usdAmount = localAmount / rate
    const usdAmount = amount.div(rate);

    return { usdAmount, rate };
  }

  /**
   * Convert a USD amount to a local currency.
   * Returns the local amount and the rate used.
   */
  static async convertFromUsd(
    usdAmount: Decimal,
    currency: string,
  ): Promise<{ localAmount: Decimal; rate: Decimal }> {
    const upper = currency.toUpperCase();
    if (upper === 'USD') {
      return { localAmount: usdAmount, rate: new Decimal('1') };
    }

    // rate = how many units of `currency` per 1 USD
    const rate = await FxService.getRate(upper);
    // localAmount = usdAmount * rate
    const localAmount = usdAmount.mul(rate);

    return { localAmount, rate };
  }

  /**
   * Persist an FX rate snapshot to the database for audit trail / historical reference.
   */
  static async snapshotRate(
    quoteCurrency: string,
    rate: Decimal,
    source: string,
  ) {
    const now = new Date();
    try {
      return await prisma.fxRate.create({
        data: {
          baseCurrency: 'USD',
          currency: quoteCurrency.toUpperCase(),
          rate: rate as any, // Prisma Decimal compatible
          source,
          fetchedAt: now,
        },
      });
    } catch (err) {
      logger.error({ err, quoteCurrency, rate: rate.toString(), source }, 'Failed to snapshot FX rate');
      throw err;
    }
  }

  /**
   * Get the most recent stored rate for a currency pair.
   * Useful for displaying historical rates or auditing past transactions.
   */
  static async getLatestSnapshot(quoteCurrency: string) {
    return prisma.fxRate.findFirst({
      where: {
        baseCurrency: 'USD',
        currency: quoteCurrency.toUpperCase(),
      },
      orderBy: { fetchedAt: 'desc' },
    });
  }
}
