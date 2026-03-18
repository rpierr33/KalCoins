import prisma from '../lib/db';
import logger from '../lib/logger';

export class ChatService {
  /**
   * Get or create a direct-message conversation between two users.
   * Finds an existing ChatRoom where both users are participants and isDirect=true,
   * or creates a new one.
   */
  static async getOrCreateConversation(userId1: string, userId2: string) {
    if (userId1 === userId2) {
      throw new Error('Cannot create a conversation with yourself');
    }

    // Look for an existing direct chat room that contains both users
    const existingRoom = await prisma.chatRoom.findFirst({
      where: {
        isDirect: true,
        AND: [
          { participants: { some: { userId: userId1 } } },
          { participants: { some: { userId: userId2 } } },
        ],
      },
      include: {
        participants: {
          include: {
            user: {
              select: { id: true, displayName: true, avatarUrl: true },
            },
          },
        },
      },
    });

    if (existingRoom) return existingRoom;

    // Create new direct chat room with both participants
    const room = await prisma.chatRoom.create({
      data: {
        isDirect: true,
        participants: {
          create: [
            { userId: userId1 },
            { userId: userId2 },
          ],
        },
      },
      include: {
        participants: {
          include: {
            user: {
              select: { id: true, displayName: true, avatarUrl: true },
            },
          },
        },
      },
    });

    return room;
  }

  /**
   * List all conversations for a user with last message and unread count.
   */
  static async getConversations(userId: string) {
    // Find all rooms the user participates in
    const participations = await prisma.chatParticipant.findMany({
      where: { userId },
      select: { roomId: true, lastReadAt: true },
    });

    if (participations.length === 0) return [];

    const roomIds = participations.map((p) => p.roomId);
    const lastReadMap = new Map(participations.map((p) => [p.roomId, p.lastReadAt]));

    // Fetch rooms with participants and last message
    const rooms = await prisma.chatRoom.findMany({
      where: { id: { in: roomIds } },
      include: {
        participants: {
          include: {
            user: {
              select: { id: true, displayName: true, avatarUrl: true },
            },
          },
        },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: {
            sender: {
              select: { id: true, displayName: true },
            },
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    // Compute unread counts
    const conversationsWithUnread = await Promise.all(
      rooms.map(async (room) => {
        const lastReadAt = lastReadMap.get(room.id) ?? new Date(0);

        const unreadCount = await prisma.chatMessage.count({
          where: {
            roomId: room.id,
            senderId: { not: userId },
            createdAt: { gt: lastReadAt },
          },
        });

        return {
          id: room.id,
          isDirect: room.isDirect,
          participants: room.participants.map((p) => ({
            userId: p.user.id,
            displayName: p.user.displayName,
            avatarUrl: p.user.avatarUrl,
          })),
          lastMessage: room.messages[0]
            ? {
                id: room.messages[0].id,
                senderId: room.messages[0].senderId,
                senderName: room.messages[0].sender.displayName,
                content: room.messages[0].content,
                createdAt: room.messages[0].createdAt.toISOString(),
              }
            : null,
          unreadCount,
          updatedAt: room.updatedAt.toISOString(),
        };
      }),
    );

    return conversationsWithUnread;
  }

  /**
   * Get paginated messages for a conversation.
   * The user must be a participant.
   */
  static async getMessages(
    conversationId: string,
    userId: string,
    page: number = 1,
    limit: number = 50,
  ) {
    // Verify the user is a participant
    const participant = await prisma.chatParticipant.findUnique({
      where: {
        roomId_userId: { roomId: conversationId, userId },
      },
    });

    if (!participant) {
      throw new Error('You are not a participant in this conversation');
    }

    const take = Math.min(limit, 100);
    const skip = (page - 1) * take;

    const [messages, total] = await Promise.all([
      prisma.chatMessage.findMany({
        where: { roomId: conversationId },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: {
          sender: {
            select: { id: true, displayName: true, avatarUrl: true },
          },
        },
      }),
      prisma.chatMessage.count({ where: { roomId: conversationId } }),
    ]);

    return {
      messages: messages.map((m) => ({
        id: m.id,
        conversationId: m.roomId,
        senderId: m.senderId,
        senderName: m.sender.displayName,
        senderAvatar: m.sender.avatarUrl,
        body: m.content,
        status: m.status,
        createdAt: m.createdAt.toISOString(),
      })),
      total,
      page,
      limit: take,
    };
  }

  /**
   * Send a message in a conversation.
   * The sender must be a participant.
   */
  static async sendMessage(
    conversationId: string,
    senderId: string,
    body: string,
    isTradePrompt?: boolean,
    tradeId?: string,
  ) {
    if (!body.trim()) throw new Error('Message body cannot be empty');

    // Verify participant
    const participant = await prisma.chatParticipant.findUnique({
      where: {
        roomId_userId: { roomId: conversationId, userId: senderId },
      },
    });

    if (!participant) {
      throw new Error('You are not a participant in this conversation');
    }

    // Build message content; embed trade metadata in the content if trade prompt
    let content = body;
    if (isTradePrompt && tradeId) {
      // We store trade reference as a JSON prefix that the frontend parses
      content = JSON.stringify({ type: 'TRADE_PROMPT', tradeId, message: body });
    }

    const message = await prisma.chatMessage.create({
      data: {
        roomId: conversationId,
        senderId,
        content,
        status: 'SENT',
      },
      include: {
        sender: {
          select: { id: true, displayName: true, avatarUrl: true },
        },
      },
    });

    // Update room's updatedAt to sort conversations by recency
    await prisma.chatRoom.update({
      where: { id: conversationId },
      data: { updatedAt: new Date() },
    });

    return {
      id: message.id,
      conversationId: message.roomId,
      senderId: message.senderId,
      senderName: message.sender.displayName,
      body: message.content,
      isTradePrompt: isTradePrompt ?? false,
      tradeId: tradeId ?? null,
      status: message.status,
      createdAt: message.createdAt.toISOString(),
    };
  }

  /**
   * Mark all messages in a conversation as read for a user.
   * Updates the participant's lastReadAt timestamp.
   */
  static async markAsRead(conversationId: string, userId: string) {
    const participant = await prisma.chatParticipant.findUnique({
      where: {
        roomId_userId: { roomId: conversationId, userId },
      },
    });

    if (!participant) {
      throw new Error('You are not a participant in this conversation');
    }

    await prisma.chatParticipant.update({
      where: { id: participant.id },
      data: { lastReadAt: new Date() },
    });

    // Also mark messages as READ status for messages sent by others
    await prisma.chatMessage.updateMany({
      where: {
        roomId: conversationId,
        senderId: { not: userId },
        status: { not: 'READ' },
      },
      data: { status: 'READ' },
    });

    return { success: true };
  }
}
