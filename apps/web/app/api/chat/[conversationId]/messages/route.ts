import { NextRequest } from 'next/server';
import { paginationSchema } from '@kalcoins/shared';
import { auth } from '@/lib/auth';
import prisma from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';
import logger from '@/lib/logger';
import { MOCK_MODE, MOCK_MESSAGES } from '@/lib/mock-data';
import {
  successResponse,
  validationError,
  unauthorizedResponse,
  errorResponse,
  forbiddenResponse,
  notFoundResponse,
} from '@/lib/response';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ conversationId: string }> },
) {
  if (MOCK_MODE) {
    const { conversationId } = await params;
    const messages = MOCK_MESSAGES[conversationId] || [];
    return successResponse(messages, { total: messages.length, page: 1, limit: 50 });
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

    const { conversationId } = await params;

    // Verify the conversation exists
    const room = await prisma.chatRoom.findUnique({
      where: { id: conversationId },
    });

    if (!room) {
      return notFoundResponse('Conversation not found');
    }

    // Verify the user is a participant
    const participation = await prisma.chatParticipant.findUnique({
      where: {
        roomId_userId: {
          roomId: conversationId,
          userId,
        },
      },
    });

    if (!participation) {
      return forbiddenResponse('You are not a participant in this conversation');
    }

    // Parse pagination
    const { searchParams } = new URL(req.url);
    const parsed = paginationSchema.safeParse({
      page: searchParams.get('page') ?? undefined,
      limit: searchParams.get('limit') ?? undefined,
      sortOrder: searchParams.get('sortOrder') ?? 'desc',
    });

    if (!parsed.success) {
      return validationError(parsed.error);
    }

    const { page, limit, sortOrder } = parsed.data;
    const skip = (page - 1) * limit;

    const [messages, total] = await Promise.all([
      prisma.chatMessage.findMany({
        where: { roomId: conversationId },
        orderBy: { createdAt: sortOrder },
        skip,
        take: limit,
        include: {
          sender: {
            select: {
              id: true,
              displayName: true,
            },
          },
        },
      }),
      prisma.chatMessage.count({ where: { roomId: conversationId } }),
    ]);

    // Update lastReadAt for the participant
    await prisma.chatParticipant.update({
      where: {
        roomId_userId: {
          roomId: conversationId,
          userId,
        },
      },
      data: { lastReadAt: new Date() },
    });

    const data = messages.map((msg) => ({
      id: msg.id,
      conversationId: msg.roomId,
      senderId: msg.sender.id,
      senderName: msg.sender.displayName,
      body: msg.content,
      tradeId: null,
      isTradePrompt: false,
      createdAt: msg.createdAt.toISOString(),
    }));

    return successResponse(data, { total, page, limit });
  } catch (err) {
    logger.error({ err }, 'Failed to fetch messages');
    return errorResponse('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
