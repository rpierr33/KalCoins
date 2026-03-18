import { NextRequest } from 'next/server';
import { tradeTokensSchema } from '@kalcoins/shared';
import { Decimal } from '@/lib/decimal';
import { auth } from '@/lib/auth';
import prisma from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';
import logger from '@/lib/logger';
import { MOCK_MODE, MOCK_TRADES } from '@/lib/mock-data';
import {
  successResponse,
  validationError,
  unauthorizedResponse,
  forbiddenResponse,
  errorResponse,
  notFoundResponse,
} from '@/lib/response';

export async function POST(req: NextRequest) {
  if (MOCK_MODE) {
    return successResponse({
      id: 'mock-trade-' + Date.now(),
      senderId: 'user-alice',
      recipientId: 'agent-bob',
      senderName: 'Alice Johnson',
      recipientName: 'Bob Williams',
      status: 'COMPLETED',
      grossAmount: '51.50000000',
      feeAmountTokens: '1.50000000',
      netAmountReceived: '50.00000000',
      message: 'Mock trade',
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
    const userRole = (session.user as any).role;

    if (userStatus !== 'ACTIVE') {
      return errorResponse('Account must be active to trade tokens', 403, 'ACCOUNT_INACTIVE');
    }

    const body = await req.json();
    const parsed = tradeTokensSchema.safeParse(body);

    if (!parsed.success) {
      return validationError(parsed.error);
    }

    const { recipientUsername, amount, message } = parsed.data;
    const beneficiaryId = (body as any).beneficiaryId as string | undefined;
    const tradeAmount = new Decimal(amount);

    // If user is an AGENT and beneficiaryId is provided, verify ownership
    if (userRole === 'AGENT' && beneficiaryId) {
      const beneficiary = await prisma.beneficiary.findUnique({
        where: { id: beneficiaryId },
      });

      if (!beneficiary || beneficiary.agentId !== userId || !beneficiary.isActive) {
        return forbiddenResponse('Beneficiary not found or does not belong to this agent');
      }
    }

    // Find recipient by display name (the schema has no username field, so we search displayName)
    const recipient = await prisma.user.findFirst({
      where: {
        displayName: recipientUsername,
        status: 'ACTIVE',
      },
      include: { country: true },
    });

    if (!recipient) {
      return notFoundResponse('Recipient not found or account is not active');
    }

    if (recipient.id === userId) {
      return errorResponse('Cannot trade tokens to yourself', 400, 'SELF_TRADE');
    }

    if (!recipient.country.tradeEnabled) {
      return errorResponse('Trading is not available in the recipient\'s country', 403, 'COUNTRY_RESTRICTED');
    }

    // Get sender with wallet and country
    const sender = await prisma.user.findUnique({
      where: { id: userId },
      include: { wallet: true, country: true },
    });

    if (!sender?.wallet) {
      return errorResponse('Sender wallet not found', 404, 'WALLET_NOT_FOUND');
    }

    if (!sender.country.tradeEnabled) {
      return errorResponse('Trading is not available in your country', 403, 'COUNTRY_RESTRICTED');
    }

    // Get fee config for trades
    const feeConfig = await prisma.feeConfig.findUnique({
      where: { feeType: 'TRADE' },
    });

    const feeRate = feeConfig ? new Decimal(feeConfig.percentage.toString()) : new Decimal('0');
    const feeAmount = tradeAmount.mul(feeRate);
    const grossAmount = tradeAmount.plus(feeAmount);

    // Check sender has sufficient balance
    const availableBalance = new Decimal(sender.wallet.balance.toString()).minus(
      new Decimal(sender.wallet.frozen.toString()),
    );

    if (availableBalance.lessThan(grossAmount)) {
      return errorResponse(
        'Insufficient balance for this trade',
        400,
        'INSUFFICIENT_BALANCE',
      );
    }

    // Execute the trade in a transaction with optimistic locking
    const trade = await prisma.$transaction(async (tx) => {
      // Lock sender wallet with version check
      const senderWallet = await tx.wallet.findUnique({
        where: { userId },
      });

      if (!senderWallet) throw new Error('Sender wallet not found');

      const currentBalance = new Decimal(senderWallet.balance.toString());
      const currentFrozen = new Decimal(senderWallet.frozen.toString());
      const available = currentBalance.minus(currentFrozen);

      if (available.lessThan(grossAmount)) {
        throw new Error('INSUFFICIENT_BALANCE');
      }

      // Debit sender
      const senderNewBalance = currentBalance.minus(grossAmount);
      await tx.wallet.update({
        where: { userId, version: senderWallet.version },
        data: {
          balance: senderNewBalance.toFixed(8),
          version: { increment: 1 },
        },
      });

      // Credit recipient
      const recipientWallet = await tx.wallet.findUnique({
        where: { userId: recipient.id },
      });

      if (!recipientWallet) throw new Error('Recipient wallet not found');

      const recipientNewBalance = new Decimal(recipientWallet.balance.toString()).plus(tradeAmount);
      await tx.wallet.update({
        where: { userId: recipient.id, version: recipientWallet.version },
        data: {
          balance: recipientNewBalance.toFixed(8),
          version: { increment: 1 },
        },
      });

      // Create trade record
      const tradeRecord = await tx.trade.create({
        data: {
          senderId: userId,
          receiverId: recipient.id,
          beneficiaryId: (userRole === 'AGENT' && beneficiaryId) ? beneficiaryId : undefined,
          tokenAmount: grossAmount.toFixed(8),
          feeAmount: feeAmount.toFixed(8),
          netAmount: tradeAmount.toFixed(8),
          status: 'COMPLETED',
          note: message,
          completedAt: new Date(),
        },
      });

      // Create ledger transaction
      const ledgerTx = await tx.ledgerTransaction.create({
        data: {
          type: 'TRADE',
          status: 'COMPLETED',
          referenceId: tradeRecord.id,
          referenceType: 'TRADE',
          description: `Trade: ${sender.displayName} -> ${recipient.displayName}`,
        },
      });

      // Create ledger entries
      await tx.ledgerEntry.createMany({
        data: [
          {
            transactionId: ledgerTx.id,
            type: 'DEBIT',
            amount: grossAmount.toFixed(8),
            balanceBefore: currentBalance.toFixed(8),
            balanceAfter: senderNewBalance.toFixed(8),
            walletId: senderWallet.id,
            userId,
            description: `Trade to ${recipient.displayName}`,
          },
          {
            transactionId: ledgerTx.id,
            type: 'CREDIT',
            amount: tradeAmount.toFixed(8),
            balanceBefore: recipientWallet.balance.toFixed(8),
            balanceAfter: recipientNewBalance.toFixed(8),
            walletId: recipientWallet.id,
            userId: recipient.id,
            description: `Trade from ${sender.displayName}`,
          },
        ],
      });

      // Credit fee to platform fee account if there's a fee
      if (feeAmount.greaterThan(0)) {
        const feeAccount = await tx.systemAccount.findUnique({
          where: { type: 'PLATFORM_FEE' },
        });

        if (feeAccount) {
          await tx.systemAccount.update({
            where: { type: 'PLATFORM_FEE' },
            data: {
              balance: { increment: parseFloat(feeAmount.toFixed(8)) },
              version: { increment: 1 },
            },
          });

          await tx.ledgerEntry.create({
            data: {
              transactionId: ledgerTx.id,
              type: 'CREDIT',
              amount: feeAmount.toFixed(8),
              balanceBefore: feeAccount.balance.toFixed(8),
              balanceAfter: new Decimal(feeAccount.balance.toString()).plus(feeAmount).toFixed(8),
              systemAccountId: feeAccount.id,
              description: 'Trade fee',
            },
          });
        }
      }

      return tradeRecord;
    });

    logger.info(
      {
        tradeId: trade.id,
        senderId: userId,
        recipientId: recipient.id,
        amount: tradeAmount.toString(),
        fee: feeAmount.toString(),
      },
      'Trade executed successfully',
    );

    return successResponse({
      id: trade.id,
      senderId: userId,
      recipientId: recipient.id,
      senderName: sender.displayName,
      recipientName: recipient.displayName,
      status: trade.status,
      grossAmount: grossAmount.toString(),
      feeAmountTokens: feeAmount.toString(),
      netAmountReceived: tradeAmount.toString(),
      message: trade.note,
      createdAt: trade.createdAt.toISOString(),
    }, undefined, 201);
  } catch (err: any) {
    if (err?.message === 'INSUFFICIENT_BALANCE') {
      return errorResponse('Insufficient balance for this trade', 400, 'INSUFFICIENT_BALANCE');
    }
    logger.error({ err }, 'Trade execution failed');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
