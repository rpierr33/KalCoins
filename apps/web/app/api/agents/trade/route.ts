import { NextRequest } from 'next/server';
import { agentTradeSchema } from '@kalcoins/shared';
import { Decimal } from '@/lib/decimal';
import { auth } from '@/lib/auth';
import prisma from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';
import { TradeService } from '@/services/trade.service';
import logger from '@/lib/logger';
import {
  successResponse,
  validationError,
  unauthorizedResponse,
  forbiddenResponse,
  notFoundResponse,
  errorResponse,
} from '@/lib/response';

export async function POST(req: NextRequest) {
  const rateLimited = await rateLimit(req, 'financial');
  if (rateLimited) return rateLimited;

  try {
    const session = await auth();
    if (!session?.user) return unauthorizedResponse();

    const role = (session.user as any).role;
    if (role !== 'AGENT') {
      return forbiddenResponse('Agent access required');
    }

    const userId = session.user.id!;
    const userStatus = (session.user as any).status;

    if (userStatus !== 'ACTIVE') {
      return errorResponse('Account must be active to trade tokens', 403, 'ACCOUNT_INACTIVE');
    }

    const body = await req.json();
    const parsed = agentTradeSchema.safeParse(body);

    if (!parsed.success) {
      return validationError(parsed.error);
    }

    const { beneficiaryId, recipientUsername, amount, message } = parsed.data;
    const tradeAmount = new Decimal(amount);

    // Verify agent is verified
    const agentProfile = await prisma.agentProfile.findUnique({
      where: { userId },
    });

    if (!agentProfile) {
      return notFoundResponse('Agent profile not found');
    }

    if (!agentProfile.isVerified) {
      return forbiddenResponse('Agent must be verified to execute trades');
    }

    // Verify agent owns the beneficiary
    const beneficiary = await prisma.beneficiary.findUnique({
      where: { id: beneficiaryId },
    });

    if (!beneficiary || beneficiary.agentId !== userId || !beneficiary.isActive) {
      return notFoundResponse('Beneficiary not found');
    }

    // Check daily transaction limit
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const todayTrades = await prisma.trade.aggregate({
      where: {
        senderId: userId,
        createdAt: { gte: todayStart },
        status: 'COMPLETED',
      },
      _sum: { tokenAmount: true },
    });

    const dailyVolume = new Decimal(todayTrades._sum.tokenAmount?.toString() ?? '0');
    const dailyLimit = new Decimal(agentProfile.dailyTransactionLimit.toString());

    if (dailyVolume.plus(tradeAmount).greaterThan(dailyLimit)) {
      return errorResponse(
        `Daily transaction limit exceeded. Limit: ${dailyLimit.toString()}, used: ${dailyVolume.toString()}`,
        400,
        'DAILY_LIMIT_EXCEEDED',
      );
    }

    // Check monthly transaction limit
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);

    const monthTrades = await prisma.trade.aggregate({
      where: {
        senderId: userId,
        createdAt: { gte: monthStart },
        status: 'COMPLETED',
      },
      _sum: { tokenAmount: true },
    });

    const monthlyVolume = new Decimal(monthTrades._sum.tokenAmount?.toString() ?? '0');
    const monthlyLimit = new Decimal(agentProfile.monthlyTransactionLimit.toString());

    if (monthlyVolume.plus(tradeAmount).greaterThan(monthlyLimit)) {
      return errorResponse(
        `Monthly transaction limit exceeded. Limit: ${monthlyLimit.toString()}, used: ${monthlyVolume.toString()}`,
        400,
        'MONTHLY_LIMIT_EXCEEDED',
      );
    }

    // Find recipient by username
    const recipient = await prisma.user.findFirst({
      where: {
        OR: [
          { username: recipientUsername },
          { displayName: recipientUsername },
        ],
        status: 'ACTIVE',
      },
    });

    if (!recipient) {
      return notFoundResponse('Recipient not found or account is not active');
    }

    if (recipient.id === userId) {
      return errorResponse('Cannot trade tokens to yourself', 400, 'SELF_TRADE');
    }

    // Execute trade via TradeService
    const result = await TradeService.executeTrade({
      senderId: userId,
      recipientId: recipient.id,
      amount: tradeAmount,
      note: message ?? `Agent trade for beneficiary: ${beneficiary.firstName} ${beneficiary.lastName}`,
    });

    // Update the trade record with beneficiaryId
    await prisma.trade.update({
      where: { id: result.id },
      data: { beneficiaryId },
    });

    // Update agent profile stats
    await prisma.agentProfile.update({
      where: { userId },
      data: {
        totalTransactions: { increment: 1 },
        totalVolume: { increment: parseFloat(tradeAmount.toFixed(8)) },
      },
    });

    logger.info(
      {
        tradeId: result.id,
        agentId: userId,
        beneficiaryId,
        recipientId: recipient.id,
        amount: tradeAmount.toString(),
      },
      'Agent trade executed successfully',
    );

    return successResponse(
      {
        ...result,
        beneficiaryId,
        beneficiaryName: `${beneficiary.firstName} ${beneficiary.lastName}`,
      },
      undefined,
      201,
    );
  } catch (err: any) {
    if (err?.message?.includes('Insufficient balance')) {
      return errorResponse('Insufficient balance for this trade', 400, 'INSUFFICIENT_BALANCE');
    }
    if (err?.message?.includes('not active')) {
      return errorResponse(err.message, 403, 'ACCOUNT_INACTIVE');
    }
    if (err?.message?.includes('not allowed')) {
      return errorResponse(err.message, 403, 'TRADE_NOT_ALLOWED');
    }
    logger.error({ err }, 'Agent trade execution failed');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
