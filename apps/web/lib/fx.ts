import Decimal from 'decimal.js';
import redis from './redis';
import logger from './logger';

export interface FxProvider {
  getRate(baseCurrency: string, quoteCurrency: string): Promise<Decimal>;
}

/**
 * Mock FX provider with hardcoded rates relative to USD.
 * Used for development and testing.
 */
export class MockFxProvider implements FxProvider {
  private readonly ratesFromUSD: Record<string, Decimal> = {
    USD: new Decimal('1'),
    GBP: new Decimal('0.79'),
    EUR: new Decimal('0.92'),
    NGN: new Decimal('1550.00'),
    KES: new Decimal('153.50'),
    JPY: new Decimal('149.80'),
    CAD: new Decimal('1.36'),
    AUD: new Decimal('1.53'),
    INR: new Decimal('83.40'),
    BRL: new Decimal('4.97'),
    MXN: new Decimal('17.15'),
    ZAR: new Decimal('18.65'),
    GHS: new Decimal('14.50'),
    CNY: new Decimal('7.24'),
    CHF: new Decimal('0.88'),
    SGD: new Decimal('1.34'),
    HKD: new Decimal('7.82'),
    SEK: new Decimal('10.45'),
    NOK: new Decimal('10.55'),
    DKK: new Decimal('6.88'),
    NZD: new Decimal('1.63'),
    TRY: new Decimal('30.25'),
    AED: new Decimal('3.67'),
    SAR: new Decimal('3.75'),
    PKR: new Decimal('285.00'),
    BDT: new Decimal('110.00'),
    EGP: new Decimal('30.90'),
    PHP: new Decimal('56.20'),
    THB: new Decimal('35.50'),
    VND: new Decimal('24350'),
    IDR: new Decimal('15650'),
    MYR: new Decimal('4.72'),
    KRW: new Decimal('1330'),
    TWD: new Decimal('31.50'),
    COP: new Decimal('3950'),
    CLP: new Decimal('920'),
    PEN: new Decimal('3.72'),
    ARS: new Decimal('830'),
    PLN: new Decimal('4.02'),
    CZK: new Decimal('22.80'),
    HUF: new Decimal('355'),
    RON: new Decimal('4.58'),
    BGN: new Decimal('1.80'),
    HRK: new Decimal('6.95'),
    RUB: new Decimal('92.50'),
    UAH: new Decimal('37.50'),
    ILS: new Decimal('3.65'),
  };

  async getRate(baseCurrency: string, quoteCurrency: string): Promise<Decimal> {
    const base = baseCurrency.toUpperCase();
    const quote = quoteCurrency.toUpperCase();

    if (base === quote) return new Decimal('1');

    const baseToUSD = this.ratesFromUSD[base];
    const quoteToUSD = this.ratesFromUSD[quote];

    if (!baseToUSD) throw new Error(`Unsupported currency: ${base}`);
    if (!quoteToUSD) throw new Error(`Unsupported currency: ${quote}`);

    // rate = quoteToUSD / baseToUSD
    return quoteToUSD.div(baseToUSD);
  }
}

/**
 * OpenExchangeRates API provider.
 * TODO(production): Replace mock usage with this provider in production.
 */
export class OpenExchangeRatesProvider implements FxProvider {
  private readonly appId: string;
  private readonly baseUrl = 'https://openexchangerates.org/api';

  constructor(appId?: string) {
    this.appId = appId || process.env.OPEN_EXCHANGE_RATES_APP_ID || '';
    if (!this.appId) {
      throw new Error('OPEN_EXCHANGE_RATES_APP_ID is not set');
    }
  }

  async getRate(baseCurrency: string, quoteCurrency: string): Promise<Decimal> {
    const base = baseCurrency.toUpperCase();
    const quote = quoteCurrency.toUpperCase();

    if (base === quote) return new Decimal('1');

    // OpenExchangeRates free tier only supports USD as base
    const url = `${this.baseUrl}/latest.json?app_id=${this.appId}&symbols=${base},${quote}`;

    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`FX API error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    const rates = data.rates;

    if (!rates[base] || !rates[quote]) {
      throw new Error(`Missing rate for ${base} or ${quote}`);
    }

    const baseRate = new Decimal(rates[base]);
    const quoteRate = new Decimal(rates[quote]);

    return quoteRate.div(baseRate);
  }
}

const FX_CACHE_PREFIX = 'fx:rate:';
const FX_CACHE_TTL = parseInt(process.env.FX_CACHE_TTL_SECONDS || '300', 10); // 5 minutes default

/**
 * Cached FX provider wrapper. Caches rates in Redis with configurable TTL.
 */
export class CachedFxProvider implements FxProvider {
  constructor(private readonly provider: FxProvider) {}

  async getRate(baseCurrency: string, quoteCurrency: string): Promise<Decimal> {
    const base = baseCurrency.toUpperCase();
    const quote = quoteCurrency.toUpperCase();

    if (base === quote) return new Decimal('1');

    const cacheKey = `${FX_CACHE_PREFIX}${base}:${quote}`;

    try {
      const cached = await redis.get(cacheKey);
      if (cached) {
        return new Decimal(cached);
      }
    } catch (err) {
      logger.warn({ err, cacheKey }, 'Failed to read FX rate from cache');
    }

    const rate = await this.provider.getRate(base, quote);

    try {
      await redis.setex(cacheKey, FX_CACHE_TTL, rate.toString());
    } catch (err) {
      logger.warn({ err, cacheKey }, 'Failed to cache FX rate');
    }

    return rate;
  }
}

/**
 * Factory function to get the configured FX provider.
 * Set FX_PROVIDER=openexchangerates to use the live API.
 * Defaults to mock provider.
 */
export function getFxProvider(): FxProvider {
  const providerName = process.env.FX_PROVIDER || 'mock';

  let baseProvider: FxProvider;

  switch (providerName.toLowerCase()) {
    case 'openexchangerates':
    case 'oxr':
      baseProvider = new OpenExchangeRatesProvider();
      break;
    case 'mock':
    default:
      baseProvider = new MockFxProvider();
      break;
  }

  return new CachedFxProvider(baseProvider);
}
