import prisma from '../lib/db';
import { Decimal, toDecimal, isPositive, ZERO } from '../lib/decimal';
import { LedgerService } from './ledger.service';
import { FeeService } from './fee.service';
import { ComplianceService } from './compliance.service';
import { WalletService } from './wallet.service';
import logger from '../lib/logger';

export class TradeService {
  /**
   * Execute a peer-to-peer token trade.
   *
   * This is the single code path for both the trade page AND chat inline trades.
   *
   * Flow:
   * 1. Validate sender !== recipient.
   * 2. Check both users are ACTIVE (not FROZEN/SUSPENDED/CLOSED).
   * 3. ComplianceService.checkTradeAllowed().
   * 4. Get fee calculation from FeeService (role-aware).
   * 5. If beneficiaryId is provided, verify the sender (agent) owns it.
   * 6. Inside prisma.$transaction():
   *    a. Get sender wallet, verify balance >= grossAmount.
   *    b. Get recipient wallet.
   *    c. LedgerService.createTransaction() with entries:
   *       - DEBIT sender wallet [grossAmount]
   *       - CREDIT recipient wallet [netAmountReceived]
   *       - CREDIT PLATFORM_FEE [feeAmountTokens]
   *    d. Create Trade record with COMPLETED status (including beneficiaryId if provided).
   * 6. Return trade record.
   */
  static async executeTrade(params: {
    senderId: string;
    recipientId: string;
    amount: Decimal;
    note?: string;
    initiatedFromChat?: boolean;
    beneficiaryId?: string;
  }) {
    const { senderId, recipientId, amount, note, initiatedFromChat, beneficiaryId } = params;

    // ── 1. Self-trade prevention ─────────────────────────────────────
    if (senderId === recipientId) {
      throw new Error('Cannot trade with yourself');
    }

    if (!isPositive(amount)) {
      throw new Error('Trade amount must be positive');
    }

    // ── 2. User status checks ────────────────────────────────────────
    const [sender, recipient] = await Promise.all([
      prisma.user.findUnique({
        where: { id: senderId },
        select: { id: true, status: true, role: true, displayName: true },
      }),
      prisma.user.findUnique({
        where: { id: recipientId },
        select: { id: true, status: true, role: true, displayName: true },
      }),
    ]);

    if (!sender) throw new Error('Sender not found');
    if (!recipient) throw new Error('Recipient not found');

    if (sender.status !== 'ACTIVE') {
      throw new Error('Your account is not active. Trades are not permitted.');
    }
    if (recipient.status !== 'ACTIVE') {
      throw new Error('Recipient account is not active. Trades are not permitted.');
    }

    // ── 3. Beneficiary verification (for agent trades) ─────────────
    if (beneficiaryId) {
      if (sender.role !== 'AGENT') {
        throw new Error('Only agents can trade on behalf of beneficiaries');
      }

      const beneficiary = await prisma.beneficiary.findUnique({
        where: { id: beneficiaryId },
      });

      if (!beneficiary) {
        throw new Error('Beneficiary not found');
      }

      if (beneficiary.agentId !== senderId) {
        throw new Error('You do not own this beneficiary');
      }

      if (!beneficiary.isActive) {
        throw new Error('Beneficiary is inactive');
      }
    }

    // ── 4. Compliance check ──────────────────────────────────────────
    const complianceCheck = await ComplianceService.checkTradeAllowed(senderId, recipientId, amount);
    if (!complianceCheck.allowed) {
      throw new Error(complianceCheck.reason ?? 'Trade not allowed');
    }

    // ── 5. Fee calculation (role-aware) ────────────────────────────
    const feeCalc = await FeeService.getTradeFeeForUser(amount, senderId);

    // ── 6. Execute inside transaction ────────────────────────────────
    const result = await prisma.$transaction(async (tx) => {
      // a. Sender wallet + balance check
      const senderWallet = await tx.wallet.findUnique({ where: { userId: senderId } });
      if (!senderWallet) throw new Error('Sender has no wallet');

      const senderBalance = toDecimal(senderWallet.balance);
      if (senderBalance.lessThan(amount)) {
        throw new Error(
          `Insufficient balance. Available: ${senderBalance.toString()}, required: ${amount.toString()}`,
        );
      }

      // b. Recipient wallet (create if needed)
      let recipientWallet = await tx.wallet.findUnique({ where: { userId: recipientId } });
      if (!recipientWallet) {
        recipientWallet = await tx.wallet.create({
          data: { userId: recipientId, balance: 0 as any, frozen: 0 as any },
        });
      }

      // c. Ledger entries
      const ledgerTx = await LedgerService.createTransaction(
        {
          type: 'TRADE',
          description: `Trade: ${sender.displayName} -> ${recipient.displayName} (${amount.toString()} tokens)`,
          entries: [
            {
              walletId: senderWallet.id,
              entryType: 'DEBIT',
              amount,
              description: `Sent ${amount.toString()} tokens to ${recipient.displayName}`,
            },
            {
              walletId: recipientWallet.id,
              entryType: 'CREDIT',
              amount: feeCalc.net,
              description: `Received ${feeCalc.net.toString()} tokens from ${sender.displayName}`,
            },
            {
              systemAccountType: 'PLATFORM_FEE',
              entryType: 'CREDIT',
              amount: feeCalc.fee,
              description: 'Trade fee',
            },
          ],
          metadata: {
            senderId,
            recipientId,
            initiatedFromChat: initiatedFromChat ?? false,
            note: note ?? null,
            beneficiaryId: beneficiaryId ?? null,
          },
        },
        tx,
      );

      // d. Create Trade record
      const trade = await tx.trade.create({
        data: {
          senderId,
          receiverId: recipientId,
          beneficiaryId: beneficiaryId ?? null,
          tokenAmount: amount as any,
          feeAmount: feeCalc.fee as any,
          netAmount: feeCalc.net as any,
          status: 'COMPLETED',
          note: note ?? null,
          completedAt: new Date(),
        },
      });

      return { trade, ledgerTx };
    });

    logger.info(
      {
        tradeId: result.trade.id,
        senderId,
        recipientId,
        beneficiaryId: beneficiaryId ?? null,
        amount: amount.toString(),
        fee: feeCalc.fee.toString(),
        net: feeCalc.net.toString(),
      },
      'Trade completed',
    );

    // ── 7. Return trade record ───────────────────────────────────────
    return {
      id: result.trade.id,
      senderId,
      recipientId,
      beneficiaryId: beneficiaryId ?? null,
      senderName: sender.displayName,
      recipientName: recipient.displayName,
      grossAmount: amount.toString(),
      feeAmount: feeCalc.fee.toString(),
      netAmountReceived: feeCalc.net.toString(),
      status: 'COMPLETED',
      note: note ?? null,
      initiatedFromChat: initiatedFromChat ?? false,
      ledgerTransactionId: result.ledgerTx.id,
      createdAt: result.trade.createdAt.toISOString(),
    };
  }

  /**
   * Get trade history for a user (as sender or receiver), paginated.
   */
  static async getUserTrades(userId: string, page: number = 1, limit: number = 20) {
    const take = Math.min(limit, 100);
    const skip = (page - 1) * take;

    const where = {
      OR: [{ senderId: userId }, { receiverId: userId }],
    };

    const [trades, total] = await Promise.all([
      prisma.trade.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: {
          sender: { select: { id: true, displayName: true } },
          receiver: { select: { id: true, displayName: true } },
        },
      }),
      prisma.trade.count({ where }),
    ]);

    return { trades, total, page, limit: take };
  }

  /**
   * Get a single trade by ID with full details.
   */
  static async getTradeById(tradeId: string) {
    return prisma.trade.findUnique({
      where: { id: tradeId },
      include: {
        sender: { select: { id: true, displayName: true } },
        receiver: { select: { id: true, displayName: true } },
      },
    });
  }
}
