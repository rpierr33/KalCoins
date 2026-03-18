import { NextRequest } from 'next/server';
import { headers } from 'next/headers';
import Stripe from 'stripe';
import { Decimal } from '@/lib/decimal';
import { getStripe } from '@/lib/stripe';
import prisma from '@/lib/db';
import logger from '@/lib/logger';
import { errorResponse } from '@/lib/response';
import { NextResponse } from 'next/server';

const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

export async function POST(req: NextRequest) {
  if (!webhookSecret) {
    logger.error('STRIPE_WEBHOOK_SECRET is not configured');
    return errorResponse('Webhook not configured', 500, 'WEBHOOK_CONFIG_ERROR');
  }

  let event: Stripe.Event;

  try {
    const body = await req.text();
    const headersList = await headers();
    const signature = headersList.get('stripe-signature');

    if (!signature) {
      return errorResponse('Missing stripe-signature header', 400, 'MISSING_SIGNATURE');
    }

    event = getStripe().webhooks.constructEvent(body, signature, webhookSecret);
  } catch (err: any) {
    logger.error({ err: err.message }, 'Stripe webhook signature verification failed');
    return errorResponse('Invalid signature', 400, 'INVALID_SIGNATURE');
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;

        if (session.payment_status !== 'paid') {
          logger.warn({ sessionId: session.id }, 'Checkout session completed but not paid');
          break;
        }

        const purchaseId = session.metadata?.purchaseId;
        const userId = session.metadata?.userId;
        const netTokensStr = session.metadata?.netTokens;
        const feeAmountStr = session.metadata?.feeAmount;

        if (!purchaseId || !userId || !netTokensStr) {
          logger.error(
            { metadata: session.metadata },
            'Missing metadata in checkout session',
          );
          break;
        }

        const netTokens = new Decimal(netTokensStr);
        const feeAmount = feeAmountStr ? new Decimal(feeAmountStr) : new Decimal('0');

        // Prevent double-processing: check if already completed
        const existingTx = await prisma.ledgerTransaction.findUnique({
          where: { id: purchaseId },
        });

        if (!existingTx) {
          logger.error({ purchaseId }, 'Purchase record not found');
          break;
        }

        if (existingTx.status === 'COMPLETED') {
          logger.warn({ purchaseId }, 'Purchase already processed, skipping');
          break;
        }

        // Process the purchase in a transaction
        await prisma.$transaction(async (tx) => {
          // Credit the user's wallet
          const wallet = await tx.wallet.findUnique({ where: { userId } });
          if (!wallet) throw new Error(`Wallet not found for user ${userId}`);

          const currentBalance = new Decimal(wallet.balance.toString());
          const newBalance = currentBalance.plus(netTokens);

          await tx.wallet.update({
            where: { userId, version: wallet.version },
            data: {
              balance: newBalance.toFixed(8),
              version: { increment: 1 },
            },
          });

          // Update the purchase transaction status
          await tx.ledgerTransaction.update({
            where: { id: purchaseId },
            data: {
              status: 'COMPLETED',
              metadata: {
                ...(existingTx.metadata as any),
                stripePaymentIntentId: session.payment_intent,
                completedAt: new Date().toISOString(),
              } as any,
            },
          });

          // Create ledger entries
          await tx.ledgerEntry.create({
            data: {
              transactionId: purchaseId,
              type: 'CREDIT',
              amount: netTokens.toFixed(8),
              balanceBefore: currentBalance.toFixed(8),
              balanceAfter: newBalance.toFixed(8),
              walletId: wallet.id,
              userId,
              description: `Token purchase: +${netTokens.toString()} KLC`,
            },
          });

          // Credit fee to platform fee account if applicable
          if (feeAmount.greaterThan(0)) {
            const feeAccount = await tx.systemAccount.findUnique({
              where: { type: 'PLATFORM_FEE' },
            });

            if (feeAccount) {
              const feeBalance = new Decimal(feeAccount.balance.toString());
              const newFeeBalance = feeBalance.plus(feeAmount);

              await tx.systemAccount.update({
                where: { type: 'PLATFORM_FEE' },
                data: {
                  balance: newFeeBalance.toFixed(8),
                  version: { increment: 1 },
                },
              });

              await tx.ledgerEntry.create({
                data: {
                  transactionId: purchaseId,
                  type: 'CREDIT',
                  amount: feeAmount.toFixed(8),
                  balanceBefore: feeBalance.toFixed(8),
                  balanceAfter: newFeeBalance.toFixed(8),
                  systemAccountId: feeAccount.id,
                  description: 'Purchase fee',
                },
              });
            }
          }

          // Create notification for user
          await tx.notification.create({
            data: {
              userId,
              type: 'TOKENS_PURCHASED',
              title: 'Tokens Purchased',
              body: `You have received ${netTokens.toString()} KLC tokens.`,
              data: {
                purchaseId,
                amount: netTokens.toString(),
              } as any,
            },
          });
        });

        logger.info(
          { purchaseId, userId, netTokens: netTokens.toString() },
          'Purchase processed successfully via Stripe webhook',
        );
        break;
      }

      case 'checkout.session.expired': {
        const session = event.data.object as Stripe.Checkout.Session;
        const purchaseId = session.metadata?.purchaseId;

        if (purchaseId) {
          await prisma.ledgerTransaction.update({
            where: { id: purchaseId },
            data: { status: 'EXPIRED' },
          });
          logger.info({ purchaseId }, 'Purchase expired');
        }
        break;
      }

      default:
        logger.debug({ eventType: event.type }, 'Unhandled Stripe event type');
    }

    return NextResponse.json({ received: true }, { status: 200 });
  } catch (err) {
    logger.error({ err, eventType: event.type }, 'Error processing Stripe webhook');
    // Return 200 to prevent Stripe from retrying on application errors
    // The error is logged and can be investigated
    return NextResponse.json({ received: true, error: 'Processing error' }, { status: 200 });
  }
}
