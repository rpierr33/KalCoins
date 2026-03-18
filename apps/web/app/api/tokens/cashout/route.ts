import { NextRequest } from 'next/server';
import { cashoutSchema } from '@kalcoins/shared';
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
      id: 'mock-cashout-' + Date.now(),
      status: 'PENDING',
      grossTokenAmount: '100.00000000',
      feeAmountTokens: '4.00000000',
      netTokensRedeemed: '96.00000000',
      usdEquivalent: '96.00',
      localCurrency: 'USD',
      localCurrencyEstimate: '96.00',
      fxRateAtRequest: '1.00000000',
      createdAt: new Date().toISOString(),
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
      return errorResponse('Account must be active to request cashout', 403, 'ACCOUNT_INACTIVE');
    }

    const body = await req.json();
    const parsed = cashoutSchema.safeParse(body);

    if (!parsed.success) {
      return validationError(parsed.error);
    }

    const { tokenAmount, localCurrency } = parsed.data;
    const cashoutAmount = new Decimal(tokenAmount);

    // Fetch user with wallet and country
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { wallet: true, country: true },
    });

    if (!user?.wallet) {
      return errorResponse('Wallet not found', 404, 'WALLET_NOT_FOUND');
    }

    if (!user.country.cashoutEnabled) {
      return errorResponse('Cashout is not available in your country', 403, 'COUNTRY_RESTRICTED');
    }

    // Check cashout limits
    if (cashoutAmount.lessThan(user.country.minCashoutTokens)) {
      return errorResponse(
        `Minimum cashout is ${user.country.minCashoutTokens.toString()} tokens`,
        400,
        'BELOW_MINIMUM',
      );
    }

    if (cashoutAmount.greaterThan(user.country.maxCashoutTokens)) {
      return errorResponse(
        `Maximum cashout is ${user.country.maxCashoutTokens.toString()} tokens`,
        400,
        'ABOVE_MAXIMUM',
      );
    }

    // Get fee config for cashouts
    const feeConfig = await prisma.feeConfig.findUnique({
      where: { feeType: 'CASHOUT' },
    });

    const feeRate = feeConfig ? new Decimal(feeConfig.percentage.toString()) : new Decimal('0');
    const feeAmount = cashoutAmount.mul(feeRate);
    const netTokens = cashoutAmount.minus(feeAmount);

    // Check available balance (balance - frozen)
    const availableBalance = new Decimal(user.wallet.balance.toString()).minus(
      new Decimal(user.wallet.frozen.toString()),
    );

    if (availableBalance.lessThan(cashoutAmount)) {
      return errorResponse('Insufficient balance', 400, 'INSUFFICIENT_BALANCE');
    }

    // Get FX rate for estimating local currency payout
    const fxProvider = getFxProvider();
    const fxRate = await fxProvider.getRate('USD', localCurrency.toUpperCase());
    const usdEquivalent = netTokens; // 1 KLC = 1 USD
    const localEstimate = usdEquivalent.mul(fxRate);

    // Create cashout request and freeze tokens in a transaction
    const cashout = await prisma.$transaction(async (tx) => {
      // Freeze the cashout amount in the wallet
      const wallet = await tx.wallet.findUnique({ where: { userId } });
      if (!wallet) throw new Error('Wallet not found');

      const currentFrozen = new Decimal(wallet.frozen.toString());
      const newFrozen = currentFrozen.plus(cashoutAmount);

      await tx.wallet.update({
        where: { userId, version: wallet.version },
        data: {
          frozen: newFrozen.toFixed(8),
          version: { increment: 1 },
        },
      });

      // Create cashout request
      const cashoutRequest = await tx.cashoutRequest.create({
        data: {
          userId,
          tokenAmount: cashoutAmount.toFixed(8),
          feeAmount: feeAmount.toFixed(8),
          netTokens: netTokens.toFixed(8),
          fxRateAtRequest: fxRate.toFixed(8),
          localAmount: localEstimate.toFixed(2),
          currencyCode: localCurrency.toUpperCase(),
          status: 'PENDING',
        },
      });

      // Create ledger transaction for the freeze
      await tx.ledgerTransaction.create({
        data: {
          type: 'CASHOUT',
          status: 'PENDING',
          referenceId: cashoutRequest.id,
          referenceType: 'CASHOUT_REQUEST',
          description: `Cashout request: ${cashoutAmount.toString()} KLC`,
        },
      });

      return cashoutRequest;
    });

    logger.info(
      {
        cashoutId: cashout.id,
        userId,
        tokenAmount: cashoutAmount.toString(),
        localCurrency,
        localEstimate: localEstimate.toString(),
      },
      'Cashout request created',
    );

    return successResponse({
      id: cashout.id,
      status: cashout.status,
      grossTokenAmount: cashoutAmount.toString(),
      feeAmountTokens: feeAmount.toString(),
      netTokensRedeemed: netTokens.toString(),
      usdEquivalent: usdEquivalent.toString(),
      localCurrency: localCurrency.toUpperCase(),
      localCurrencyEstimate: localEstimate.toFixed(2),
      fxRateAtRequest: fxRate.toString(),
      createdAt: cashout.createdAt.toISOString(),
    }, undefined, 201);
  } catch (err) {
    logger.error({ err }, 'Cashout request failed');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
