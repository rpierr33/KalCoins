import { Server, Socket } from 'socket.io';
import { Decimal } from '@prisma/client/runtime/library';
import prisma from '../lib/db';
import logger from '../lib/logger';

// TODO(refactor): The trade execution logic here duplicates the TradeService
// pattern used in the web API routes. Once a shared `packages/services` layer
// exists, both the REST API and socket handler should import from a single
// `executeTrade()` function to guarantee identical business rules.

/**
 * Register trade-related event handlers on a socket.
 *
 * Events:
 *   trade:initiate – validate inputs, execute double-entry trade, emit results
 */
export function registerTradeHandlers(io: Server, socket: Socket): void {
  const userId = socket.data.user.id;

  socket.on('trade:initiate', async (payload: {
    recipientId: string;
    amount: string;
    message?: string;
  }) => {
    try {
      const { recipientId, amount, message } = payload;

      // ── Input validation ───────────────────────────────────────────
      if (!recipientId || !amount) {
        socket.emit('error', { message: 'recipientId and amount are required' });
        return;
      }

      const tokenAmount = new Decimal(amount);

      if (tokenAmount.isNaN() || tokenAmount.lte(0)) {
        socket.emit('error', { message: 'Amount must be greater than 0' });
        return;
      }

      if (recipientId === userId) {
        socket.emit('error', { message: 'Cannot trade with yourself' });
        return;
      }

      // ── Verify recipient exists and is active ─────────────────────
      const recipient = await prisma.user.findUnique({
        where: { id: recipientId },
        select: { id: true, displayName: true, status: true, countryCode: true },
      });

      if (!recipient) {
        socket.emit('error', { message: 'Recipient not found' });
        return;
      }

      if (recipient.status !== 'ACTIVE') {
        socket.emit('error', { message: 'Recipient account is not active' });
        return;
      }

      // ── Check trading is enabled for recipient's country ──────────
      const recipientCountry = await prisma.country.findUnique({
        where: { code: recipient.countryCode },
        select: { tradeEnabled: true },
      });

      if (!recipientCountry?.tradeEnabled) {
        socket.emit('error', { message: 'Trading is not enabled in the recipient\'s region' });
        return;
      }

      // ── Get the sender info ────────────────────────────────────────
      const sender = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, displayName: true, countryCode: true },
      });

      if (!sender) {
        socket.emit('error', { message: 'Sender not found' });
        return;
      }

      const senderCountry = await prisma.country.findUnique({
        where: { code: sender.countryCode },
        select: { tradeEnabled: true },
      });

      if (!senderCountry?.tradeEnabled) {
        socket.emit('error', { message: 'Trading is not enabled in your region' });
        return;
      }

      // ── Fetch fee config ───────────────────────────────────────────
      const feeConfig = await prisma.feeConfig.findUnique({
        where: { feeType: 'TRADE' },
        select: { percentage: true, minFee: true, maxFee: true, isActive: true },
      });

      let feeAmount = new Decimal(0);
      if (feeConfig && feeConfig.isActive) {
        feeAmount = tokenAmount.mul(feeConfig.percentage);
        if (feeAmount.lt(feeConfig.minFee)) {
          feeAmount = new Decimal(feeConfig.minFee.toString());
        }
        if (feeConfig.maxFee && feeAmount.gt(feeConfig.maxFee)) {
          feeAmount = new Decimal(feeConfig.maxFee.toString());
        }
      }

      const netAmount = tokenAmount.sub(feeAmount);

      if (netAmount.lte(0)) {
        socket.emit('error', { message: 'Trade amount too small after fees' });
        return;
      }

      // ── Execute trade in a serializable transaction ────────────────
      // Double-entry ledger: debit sender, credit recipient, credit fee account
      const result = await prisma.$transaction(async (tx) => {
        // Lock sender wallet with optimistic concurrency (version check)
        const senderWallet = await tx.wallet.findUnique({
          where: { userId },
        });

        if (!senderWallet) {
          throw new Error('Sender wallet not found');
        }

        const senderBalance = new Decimal(senderWallet.balance.toString());

        if (senderBalance.lt(tokenAmount)) {
          throw new Error('Insufficient balance');
        }

        // Lock recipient wallet
        const recipientWallet = await tx.wallet.findUnique({
          where: { userId: recipientId },
        });

        if (!recipientWallet) {
          throw new Error('Recipient wallet not found');
        }

        const recipientBalance = new Decimal(recipientWallet.balance.toString());

        // Calculate new balances
        const newSenderBalance = senderBalance.sub(tokenAmount);
        const newRecipientBalance = recipientBalance.add(netAmount);

        // Update sender wallet with version check (optimistic lock)
        const updatedSenderWallet = await tx.wallet.update({
          where: { id: senderWallet.id, version: senderWallet.version },
          data: {
            balance: newSenderBalance.toFixed(8),
            version: { increment: 1 },
          },
        });

        if (!updatedSenderWallet) {
          throw new Error('Concurrent wallet modification detected');
        }

        // Update recipient wallet with version check
        const updatedRecipientWallet = await tx.wallet.update({
          where: { id: recipientWallet.id, version: recipientWallet.version },
          data: {
            balance: newRecipientBalance.toFixed(8),
            version: { increment: 1 },
          },
        });

        if (!updatedRecipientWallet) {
          throw new Error('Concurrent wallet modification detected');
        }

        // Create the trade record
        const trade = await tx.trade.create({
          data: {
            senderId: userId,
            receiverId: recipientId,
            tokenAmount: tokenAmount.toFixed(8),
            feeAmount: feeAmount.toFixed(8),
            netAmount: netAmount.toFixed(8),
            status: 'COMPLETED',
            note: message || null,
            completedAt: new Date(),
          },
        });

        // Create ledger transaction
        const ledgerTx = await tx.ledgerTransaction.create({
          data: {
            type: 'TRADE',
            status: 'COMPLETED',
            referenceId: trade.id,
            referenceType: 'Trade',
            description: `Trade from ${sender.displayName} to ${recipient.displayName}`,
          },
        });

        // Ledger entries: debit sender
        await tx.ledgerEntry.create({
          data: {
            transactionId: ledgerTx.id,
            type: 'DEBIT',
            amount: tokenAmount.toFixed(8),
            balanceBefore: senderBalance.toFixed(8),
            balanceAfter: newSenderBalance.toFixed(8),
            walletId: senderWallet.id,
            userId,
            description: `Trade sent to ${recipient.displayName}`,
          },
        });

        // Ledger entries: credit recipient (net amount)
        await tx.ledgerEntry.create({
          data: {
            transactionId: ledgerTx.id,
            type: 'CREDIT',
            amount: netAmount.toFixed(8),
            balanceBefore: recipientBalance.toFixed(8),
            balanceAfter: newRecipientBalance.toFixed(8),
            walletId: recipientWallet.id,
            userId: recipientId,
            description: `Trade received from ${sender.displayName}`,
          },
        });

        // Ledger entries: credit platform fee account (if fee > 0)
        if (feeAmount.gt(0)) {
          const feeAccount = await tx.systemAccount.findUnique({
            where: { type: 'PLATFORM_FEE' },
          });

          if (feeAccount) {
            const feeBalanceBefore = new Decimal(feeAccount.balance.toString());
            const feeBalanceAfter = feeBalanceBefore.add(feeAmount);

            await tx.systemAccount.update({
              where: { type: 'PLATFORM_FEE' },
              data: {
                balance: feeBalanceAfter.toFixed(8),
                version: { increment: 1 },
              },
            });

            await tx.ledgerEntry.create({
              data: {
                transactionId: ledgerTx.id,
                type: 'CREDIT',
                amount: feeAmount.toFixed(8),
                balanceBefore: feeBalanceBefore.toFixed(8),
                balanceAfter: feeBalanceAfter.toFixed(8),
                systemAccountId: feeAccount.id,
                description: `Trade fee`,
              },
            });
          }
        }

        return {
          trade,
          newSenderBalance,
          newRecipientBalance,
        };
      });

      // ── Build response payloads ────────────────────────────────────
      const tradeView = {
        id: result.trade.id,
        senderId: userId,
        recipientId,
        senderName: sender.displayName,
        recipientName: recipient.displayName,
        status: result.trade.status,
        grossAmount: tokenAmount.toString(),
        feeAmountTokens: feeAmount.toString(),
        netAmountReceived: netAmount.toString(),
        message: result.trade.note,
        initiatedFromChat: false,
        createdAt: result.trade.createdAt.toISOString(),
      };

      // Emit to sender: trade completed + updated wallet
      socket.emit('trade:completed', {
        tradeId: result.trade.id,
        newBalance: result.newSenderBalance.toString(),
      });

      socket.emit('wallet:updated', {
        newBalance: result.newSenderBalance.toString(),
      });

      // Emit to recipient: trade received + updated wallet
      io.to(`user:${recipientId}`).emit('trade:received', { trade: tradeView });

      io.to(`user:${recipientId}`).emit('wallet:updated', {
        newBalance: result.newRecipientBalance.toString(),
      });

      // Create notification for recipient
      try {
        await prisma.notification.create({
          data: {
            userId: recipientId,
            type: 'TOKENS_RECEIVED',
            title: 'Tokens Received',
            body: `${sender.displayName} sent you ${netAmount.toString()} KalCoins`,
            data: { tradeId: result.trade.id, amount: netAmount.toString() },
          },
        });

        io.to(`user:${recipientId}`).emit('notification:new', {
          notification: {
            id: result.trade.id, // placeholder, real id from DB
            type: 'TOKENS_RECEIVED',
            title: 'Tokens Received',
            body: `${sender.displayName} sent you ${netAmount.toString()} KalCoins`,
            metadata: { tradeId: result.trade.id, amount: netAmount.toString() },
            readAt: null,
            createdAt: new Date().toISOString(),
          },
        });
      } catch (notifErr) {
        // Notification failure should not break the trade
        logger.error({ err: notifErr }, 'Failed to create trade notification');
      }

      logger.info({
        tradeId: result.trade.id,
        senderId: userId,
        recipientId,
        amount: tokenAmount.toString(),
        fee: feeAmount.toString(),
        net: netAmount.toString(),
      }, 'Trade completed via socket');

    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Trade execution failed';

      // Distinguish user-facing errors from internal errors
      if (
        errorMessage === 'Insufficient balance' ||
        errorMessage === 'Sender wallet not found' ||
        errorMessage === 'Recipient wallet not found'
      ) {
        socket.emit('error', { message: errorMessage });
      } else if (errorMessage === 'Concurrent wallet modification detected') {
        socket.emit('error', { message: 'Please try again — another transaction is in progress' });
      } else {
        socket.emit('error', { message: 'Trade execution failed' });
      }

      logger.error({ err, userId }, 'Error handling trade:initiate');
    }
  });
}
