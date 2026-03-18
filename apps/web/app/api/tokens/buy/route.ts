import { NextRequest } from 'next/server';
import { buyTokensSchema } from '@kalcoins/shared';
import { Decimal } from '@/lib/decimal';
import { auth } from '@/lib/auth';
import prisma from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';
import { getFxProvider } from '@/lib/fx';
import logger from '@/lib/logger';
import { MOCK_MODE } from '@/lib/mock-data';
import {
  successResponse,
  validationError,
  unauthorizedResponse,
  errorResponse,
} from '@/lib/response';

export async function POST(req: NextRequest) {
  if (MOCK_MODE) {
    return successResponse({
      purchaseId: 'mock-purchase-' + Date.now(),
      tokenAmount: '100',
      grossTokenAmount: '102.00000000',
      feeAmountTokens: '2.00000000',
      localCurrencyAmount: '102.00',
      localCurrency: 'USD',
      fxRateToUsd: '1.00000000',
      status: 'INITIATED',
    }, undefined, 201);
  }

  const rateLimited = await rateLimit(req, 'financial');
  if (rateLimited) return rateLimited;

  try {
    const session = await auth();
    if (!session?.user) return unauthorizedResponse();

    const userId = session.user.id!;
    const userStatus = (session.user as any).status;

    if (userStatus !== 'ACTIVE') {
      return errorResponse('Account must be active to purchase tokens', 403, 'ACCOUNT_INACTIVE');
    }

    const body = await req.json();
    const parsed = buyTokensSchema.safeParse(body);

    if (!parsed.success) {
      return validationError(parsed.error);
    }

    const { tokenAmount, currency } = parsed.data;
    const tokenDecimal = new Decimal(tokenAmount);

    // Fetch user with country info for purchase limits
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { country: true },
    });

    if (!user) {
      return errorResponse('User not found', 404, 'NOT_FOUND');
    }

    if (!user.country.purchaseEnabled) {
      return errorResponse('Token purchases are not available in your country', 403, 'COUNTRY_RESTRICTED');
    }

    // Check purchase limits
    if (tokenDecimal.lessThan(user.country.minPurchaseTokens)) {
      return errorResponse(
        `Minimum purchase is ${user.country.minPurchaseTokens.toString()} tokens`,
        400,
        'BELOW_MINIMUM',
      );
    }

    if (tokenDecimal.greaterThan(user.country.maxPurchaseTokens)) {
      return errorResponse(
        `Maximum purchase is ${user.country.maxPurchaseTokens.toString()} tokens`,
        400,
        'ABOVE_MAXIMUM',
      );
    }

    // Get FX rate to calculate local currency amount
    const fxProvider = getFxProvider();
    const fxRate = await fxProvider.getRate('USD', currency.toUpperCase());

    // Get active fee config for purchases
    const feeConfig = await prisma.feeConfig.findUnique({
      where: { feeType: 'PURCHASE' },
    });

    const feeRate = feeConfig ? new Decimal(feeConfig.percentage.toString()) : new Decimal('0');
    const feeAmount = tokenDecimal.mul(feeRate);
    const grossTokens = tokenDecimal.plus(feeAmount);

    // 1 KLC token = 1 USD equivalent. Calculate local currency cost.
    const usdCost = grossTokens; // tokens are pegged 1:1 to USD
    const localCurrencyCost = usdCost.mul(fxRate);

    // Create a ledger transaction record to track this initiated purchase
    const transaction = await prisma.ledgerTransaction.create({
      data: {
        type: 'PURCHASE',
        status: 'PENDING',
        description: `Purchase of ${tokenAmount} KLC tokens`,
        metadata: {
          tokenAmount: tokenAmount,
          currency: currency.toUpperCase(),
          fxRate: fxRate.toString(),
          feeRate: feeRate.toString(),
          feeAmount: feeAmount.toString(),
          grossTokens: grossTokens.toString(),
          localCurrencyCost: localCurrencyCost.toString(),
          userId,
        } as any,
      },
    });

    logger.info(
      {
        userId,
        purchaseId: transaction.id,
        tokenAmount,
        currency,
        localCost: localCurrencyCost.toString(),
      },
      'Token purchase initiated',
    );

    return successResponse({
      purchaseId: transaction.id,
      tokenAmount: tokenAmount,
      grossTokenAmount: grossTokens.toString(),
      feeAmountTokens: feeAmount.toString(),
      localCurrencyAmount: localCurrencyCost.toFixed(2),
      localCurrency: currency.toUpperCase(),
      fxRateToUsd: fxRate.toString(),
      status: 'INITIATED',
    }, undefined, 201);
  } catch (err) {
    logger.error({ err }, 'Token purchase initiation failed');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
