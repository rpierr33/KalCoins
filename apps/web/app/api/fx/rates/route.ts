import { NextRequest } from 'next/server';
import { fxRateQuerySchema } from '@kalcoins/shared';
import { auth } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import { getFxProvider } from '@/lib/fx';
import logger from '@/lib/logger';
import { MOCK_MODE, MOCK_FX_RATES } from '@/lib/mock-data';
import {
  successResponse,
  validationError,
  unauthorizedResponse,
  errorResponse,
} from '@/lib/response';

export async function GET(req: NextRequest) {
  if (MOCK_MODE) {
    const { searchParams } = new URL(req.url);
    const currency = (searchParams.get('currency') ?? 'USD').toUpperCase();
    const rate = MOCK_FX_RATES[currency] || '1.00000000';
    return successResponse({
      baseCurrency: 'USD',
      quoteCurrency: currency,
      rate,
      source: 'mock',
      fetchedAt: new Date().toISOString(),
    });
  }

  const rateLimited = await rateLimit(req, 'general');
  if (rateLimited) return rateLimited;

  try {
    const session = await auth();
    if (!session?.user) return unauthorizedResponse();

    const { searchParams } = new URL(req.url);
    const parsed = fxRateQuerySchema.safeParse({
      currency: searchParams.get('currency'),
    });

    if (!parsed.success) {
      return validationError(parsed.error);
    }

    const { currency } = parsed.data;
    const upperCurrency = currency.toUpperCase();

    const fxProvider = getFxProvider();
    const rate = await fxProvider.getRate('USD', upperCurrency);

    return successResponse({
      baseCurrency: 'USD',
      quoteCurrency: upperCurrency,
      rate: rate.toString(),
      source: process.env.FX_PROVIDER || 'mock',
      fetchedAt: new Date().toISOString(),
    });
  } catch (err: any) {
    if (err?.message?.includes('Unsupported currency')) {
      return errorResponse(err.message, 400, 'UNSUPPORTED_CURRENCY');
    }
    logger.error({ err }, 'Failed to fetch FX rate');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
