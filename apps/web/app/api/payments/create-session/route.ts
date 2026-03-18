import { NextRequest } from 'next/server';
import { createPaymentSessionSchema } from '@kalcoins/shared';
import { Decimal } from '@/lib/decimal';
import { auth } from '@/lib/auth';
import prisma from '@/lib/db';
import { getStripe } from '@/lib/stripe';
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
      checkoutUrl: '#mock-checkout',
      purchaseId: 'mock-purchase-' + Date.now(),
      stripeSessionId: 'mock-session-' + Date.now(),
    });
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
    const parsed = createPaymentSessionSchema.safeParse(body);

    if (!parsed.success) {
      return validationError(parsed.error);
    }

    const { tokenAmount, currency } = parsed.data;
    const tokenDecimal = new Decimal(tokenAmount);
    const upperCurrency = currency.toUpperCase();

    // Fetch user with country
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { country: true },
    });

    if (!user) {
      return errorResponse('User not found', 404, 'NOT_FOUND');
    }

    if (!user.country.purchaseEnabled) {
      return errorResponse('Purchases are not available in your country', 403, 'COUNTRY_RESTRICTED');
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

    // Calculate FX rate
    const fxProvider = getFxProvider();
    const fxRate = await fxProvider.getRate('USD', upperCurrency);

    // Get fee config
    const feeConfig = await prisma.feeConfig.findUnique({
      where: { feeType: 'PURCHASE' },
    });

    const feeRate = feeConfig ? new Decimal(feeConfig.percentage.toString()) : new Decimal('0');
    const feeAmount = tokenDecimal.mul(feeRate);
    const grossTokens = tokenDecimal.plus(feeAmount);
    const usdCost = grossTokens; // 1 KLC = 1 USD
    const localCost = usdCost.mul(fxRate);

    // Create a pending purchase record (using LedgerTransaction as the purchase tracker)
    const purchaseRecord = await prisma.ledgerTransaction.create({
      data: {
        type: 'PURCHASE',
        status: 'PENDING',
        description: `Purchase of ${tokenAmount} KLC tokens via Stripe`,
        metadata: {
          userId,
          tokenAmount: tokenAmount,
          netTokens: tokenDecimal.toString(),
          feeAmount: feeAmount.toString(),
          grossTokens: grossTokens.toString(),
          currency: upperCurrency,
          fxRate: fxRate.toString(),
          localCost: localCost.toFixed(2),
        } as any,
      },
    });

    // Stripe requires amount in smallest currency unit (cents for USD, etc.)
    // For simplicity, we multiply by 100 for most currencies. Some (JPY, KRW) have no decimal.
    const zeroDecimalCurrencies = ['JPY', 'KRW', 'VND', 'IDR', 'CLP', 'HUF'];
    const stripeAmount = zeroDecimalCurrencies.includes(upperCurrency)
      ? Math.round(localCost.toNumber())
      : Math.round(localCost.mul(100).toNumber());

    // Create Stripe Checkout session
    const checkoutSession = await getStripe().checkout.sessions.create({
      payment_method_types: ['card'],
      mode: 'payment',
      line_items: [
        {
          price_data: {
            currency: upperCurrency.toLowerCase(),
            product_data: {
              name: `${tokenAmount} KalCoins`,
              description: `Purchase of ${tokenAmount} KLC tokens`,
            },
            unit_amount: stripeAmount,
          },
          quantity: 1,
        },
      ],
      metadata: {
        purchaseId: purchaseRecord.id,
        userId,
        tokenAmount: tokenAmount,
        netTokens: tokenDecimal.toString(),
        feeAmount: feeAmount.toString(),
      },
      success_url: `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/wallet?purchase=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/wallet?purchase=cancelled`,
      customer_email: user.email,
    });

    // Store Stripe session ID on the purchase record
    await prisma.ledgerTransaction.update({
      where: { id: purchaseRecord.id },
      data: {
        metadata: {
          ...(purchaseRecord.metadata as any),
          stripeSessionId: checkoutSession.id,
        } as any,
      },
    });

    logger.info(
      {
        purchaseId: purchaseRecord.id,
        stripeSessionId: checkoutSession.id,
        userId,
        tokenAmount,
      },
      'Stripe checkout session created',
    );

    return successResponse({
      checkoutUrl: checkoutSession.url,
      purchaseId: purchaseRecord.id,
      stripeSessionId: checkoutSession.id,
    });
  } catch (err) {
    logger.error({ err }, 'Failed to create payment session');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
