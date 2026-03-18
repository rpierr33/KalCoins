import { Server, Socket } from 'socket.io';
import prisma from '../lib/db';
import logger from '../lib/logger';

/**
 * Register chat-related event handlers on a socket.
 *
 * Events:
 *   chat:join   – join a conversation room (validates participant membership)
 *   chat:leave  – leave a conversation room
 *   chat:send   – persist a message and broadcast to the room
 *   chat:typing – broadcast a typing indicator (ephemeral, no persistence)
 */
export function registerChatHandlers(io: Server, socket: Socket): void {
  const userId = socket.data.user.id;

  // ── Join conversation ──────────────────────────────────────────────
  socket.on('chat:join', async (payload: { conversationId: string }) => {
    try {
      const { conversationId } = payload;

      if (!conversationId) {
        socket.emit('error', { message: 'conversationId is required' });
        return;
      }

      // Verify the user is a participant in this room
      const participant = await prisma.chatParticipant.findUnique({
        where: {
          roomId_userId: {
            roomId: conversationId,
            userId,
          },
        },
      });

      if (!participant) {
        socket.emit('error', { message: 'You are not a participant in this conversation' });
        logger.warn({ userId, conversationId }, 'Unauthorized chat:join attempt');
        return;
      }

      socket.join(`chat:${conversationId}`);

      // Update last read timestamp
      await prisma.chatParticipant.update({
        where: { id: participant.id },
        data: { lastReadAt: new Date() },
      });

      logger.debug({ userId, conversationId }, 'User joined chat room');
    } catch (err) {
      logger.error({ err, userId }, 'Error handling chat:join');
      socket.emit('error', { message: 'Failed to join conversation' });
    }
  });

  // ── Leave conversation ─────────────────────────────────────────────
  socket.on('chat:leave', (payload: { conversationId: string }) => {
    try {
      const { conversationId } = payload;

      if (!conversationId) {
        socket.emit('error', { message: 'conversationId is required' });
        return;
      }

      socket.leave(`chat:${conversationId}`);
      logger.debug({ userId, conversationId }, 'User left chat room');
    } catch (err) {
      logger.error({ err, userId }, 'Error handling chat:leave');
    }
  });

  // ── Send message ───────────────────────────────────────────────────
  socket.on('chat:send', async (payload: {
    conversationId: string;
    body: string;
    isTradePrompt?: boolean;
    tradeId?: string;
  }) => {
    try {
      const { conversationId, body, isTradePrompt, tradeId } = payload;

      // Basic validation
      if (!conversationId || !body || body.trim().length === 0) {
        socket.emit('error', { message: 'conversationId and body are required' });
        return;
      }

      if (body.length > 2000) {
        socket.emit('error', { message: 'Message body exceeds 2000 characters' });
        return;
      }

      // Verify user is a participant
      const participant = await prisma.chatParticipant.findUnique({
        where: {
          roomId_userId: {
            roomId: conversationId,
            userId,
          },
        },
      });

      if (!participant) {
        socket.emit('error', { message: 'You are not a participant in this conversation' });
        return;
      }

      // Persist the message
      const message = await prisma.chatMessage.create({
        data: {
          roomId: conversationId,
          senderId: userId,
          content: body.trim(),
        },
        include: {
          sender: {
            select: {
              id: true,
              displayName: true,
            },
          },
        },
      });

      // Update room's updatedAt
      await prisma.chatRoom.update({
        where: { id: conversationId },
        data: { updatedAt: new Date() },
      });

      // Build the message payload that matches ChatMessageView
      const messagePayload = {
        id: message.id,
        conversationId: message.roomId,
        senderId: message.senderId,
        senderName: message.sender.displayName,
        body: message.content,
        tradeId: tradeId || null,
        isTradePrompt: isTradePrompt || false,
        createdAt: message.createdAt.toISOString(),
      };

      // Broadcast to all participants in the room
      io.to(`chat:${conversationId}`).emit('chat:message', { message: messagePayload });

      // If this is a trade prompt, also emit trade:received to the other participants
      if (isTradePrompt && tradeId) {
        const participants = await prisma.chatParticipant.findMany({
          where: {
            roomId: conversationId,
            userId: { not: userId },
          },
          select: { userId: true },
        });

        // Fetch the trade for the payload
        const trade = await prisma.trade.findUnique({
          where: { id: tradeId },
          include: {
            sender: { select: { id: true, displayName: true } },
            receiver: { select: { id: true, displayName: true } },
          },
        });

        if (trade) {
          const tradePayload = {
            id: trade.id,
            senderId: trade.senderId,
            recipientId: trade.receiverId,
            senderName: trade.sender.displayName,
            recipientName: trade.receiver.displayName,
            status: trade.status,
            grossAmount: trade.tokenAmount.toString(),
            feeAmountTokens: trade.feeAmount.toString(),
            netAmountReceived: trade.netAmount.toString(),
            message: trade.note,
            initiatedFromChat: true,
            createdAt: trade.createdAt.toISOString(),
          };

          for (const p of participants) {
            io.to(`user:${p.userId}`).emit('trade:received', { trade: tradePayload });
          }
        }
      }

      logger.debug({ userId, conversationId, messageId: message.id }, 'Chat message sent');
    } catch (err) {
      logger.error({ err, userId }, 'Error handling chat:send');
      socket.emit('error', { message: 'Failed to send message' });
    }
  });

  // ── Typing indicator ───────────────────────────────────────────────
  socket.on('chat:typing', (payload: { conversationId: string }) => {
    try {
      const { conversationId } = payload;

      if (!conversationId) return;

      // Broadcast to everyone else in the room (not the sender)
      socket.to(`chat:${conversationId}`).emit('chat:typing', {
        conversationId,
        userId,
      });
    } catch (err) {
      logger.error({ err, userId }, 'Error handling chat:typing');
    }
  });
}
