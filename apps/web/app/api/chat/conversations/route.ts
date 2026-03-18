import { NextRequest } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { startConversationSchema } from '@kalcoins/shared';
import { auth } from '@/lib/auth';
import prisma from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';
import logger from '@/lib/logger';
import { MOCK_MODE, MOCK_CONVERSATIONS } from '@/lib/mock-data';
import {
  successResponse,
  validationError,
  unauthorizedResponse,
  errorResponse,
  conflictResponse,
  notFoundResponse,
} from '@/lib/response';

export async function GET(req: NextRequest) {
  if (MOCK_MODE) {
    const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });
    const userId = token?.id as string;
    const conversations = MOCK_CONVERSATIONS.filter((c) =>
      c.participants.some((p) => p.userId === userId),
    );
    return successResponse(conversations);
  }

  const rateLimited = await rateLimit(req, 'general');
  if (rateLimited) return rateLimited;

  try {
    const session = await auth();
    if (!session?.user) return unauthorizedResponse();

    const userId = session.user.id!;
    const userStatus = (session.user as any).status;

    if (userStatus === 'SUSPENDED' || userStatus === 'CLOSED') {
      return errorResponse('Account is not active', 403, 'ACCOUNT_INACTIVE');
    }

    // Fetch all conversations where user is a participant
    const participations = await prisma.chatParticipant.findMany({
      where: { userId },
      include: {
        room: {
          include: {
            participants: {
              include: {
                user: {
                  select: {
                    id: true,
                    displayName: true,
                    avatarUrl: true,
                    status: true,
                  },
                },
              },
            },
            messages: {
              orderBy: { createdAt: 'desc' },
              take: 1,
              include: {
                sender: {
                  select: {
                    id: true,
                    displayName: true,
                  },
                },
              },
            },
          },
        },
      },
      orderBy: {
        room: { updatedAt: 'desc' },
      },
    });

    const conversations = participations.map((p) => {
      const room = p.room;
      const lastMessage = room.messages[0] ?? null;

      // Count unread messages (messages after the user's lastReadAt)
      const unreadCount = 0; // Will be computed below if needed

      return {
        id: room.id,
        participants: room.participants.map((part) => ({
          userId: part.user.id,
          displayName: part.user.displayName,
          username: part.user.displayName, // No username field in schema
          avatarUrl: part.user.avatarUrl,
          isOnline: false, // Presence is handled by socket server
        })),
        lastMessage: lastMessage
          ? {
              id: lastMessage.id,
              conversationId: room.id,
              senderId: lastMessage.sender.id,
              senderName: lastMessage.sender.displayName,
              body: lastMessage.content,
              tradeId: null,
              isTradePrompt: false,
              createdAt: lastMessage.createdAt.toISOString(),
            }
          : null,
        unreadCount,
        updatedAt: room.updatedAt.toISOString(),
      };
    });

    // Compute unread counts efficiently
    for (const conv of conversations) {
      const participation = participations.find((p) => p.roomId === conv.id);
      if (participation) {
        const count = await prisma.chatMessage.count({
          where: {
            roomId: conv.id,
            createdAt: { gt: participation.lastReadAt },
            senderId: { not: userId },
          },
        });
        conv.unreadCount = count;
      }
    }

    return successResponse(conversations);
  } catch (err) {
    logger.error({ err }, 'Failed to fetch conversations');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}

export async function POST(req: NextRequest) {
  if (MOCK_MODE) {
    return successResponse(MOCK_CONVERSATIONS[0], undefined, 201);
  }

  const rateLimited = await rateLimit(req, 'general');
  if (rateLimited) return rateLimited;

  try {
    const session = await auth();
    if (!session?.user) return unauthorizedResponse();

    const userId = session.user.id!;
    const userStatus = (session.user as any).status;

    if (userStatus !== 'ACTIVE') {
      return errorResponse('Account must be active to start conversations', 403, 'ACCOUNT_INACTIVE');
    }

    const body = await req.json();
    const parsed = startConversationSchema.safeParse(body);

    if (!parsed.success) {
      return validationError(parsed.error);
    }

    const { participantId } = parsed.data;

    if (participantId === userId) {
      return errorResponse('Cannot start a conversation with yourself', 400, 'SELF_CONVERSATION');
    }

    // Verify participant exists and is active
    const participant = await prisma.user.findUnique({
      where: { id: participantId },
    });

    if (!participant || participant.status !== 'ACTIVE') {
      return notFoundResponse('User not found or not active');
    }

    // Check if a direct conversation already exists between these two users
    const existingRoom = await prisma.chatRoom.findFirst({
      where: {
        isDirect: true,
        AND: [
          { participants: { some: { userId } } },
          { participants: { some: { userId: participantId } } },
        ],
      },
      include: {
        participants: {
          include: {
            user: {
              select: {
                id: true,
                displayName: true,
                avatarUrl: true,
                status: true,
              },
            },
          },
        },
      },
    });

    if (existingRoom) {
      return successResponse({
        id: existingRoom.id,
        participants: existingRoom.participants.map((p) => ({
          userId: p.user.id,
          displayName: p.user.displayName,
          username: p.user.displayName,
          avatarUrl: p.user.avatarUrl,
          isOnline: false,
        })),
        lastMessage: null,
        unreadCount: 0,
        updatedAt: existingRoom.updatedAt.toISOString(),
      });
    }

    // Create new direct conversation
    const room = await prisma.chatRoom.create({
      data: {
        isDirect: true,
        participants: {
          create: [
            { userId },
            { userId: participantId },
          ],
        },
      },
      include: {
        participants: {
          include: {
            user: {
              select: {
                id: true,
                displayName: true,
                avatarUrl: true,
                status: true,
              },
            },
          },
        },
      },
    });

    logger.info({ roomId: room.id, userId, participantId }, 'New conversation created');

    return successResponse(
      {
        id: room.id,
        participants: room.participants.map((p) => ({
          userId: p.user.id,
          displayName: p.user.displayName,
          username: p.user.displayName,
          avatarUrl: p.user.avatarUrl,
          isOnline: false,
        })),
        lastMessage: null,
        unreadCount: 0,
        updatedAt: room.updatedAt.toISOString(),
      },
      undefined,
      201,
    );
  } catch (err) {
    logger.error({ err }, 'Failed to create conversation');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
