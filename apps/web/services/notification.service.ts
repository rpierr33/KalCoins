import prisma from '../lib/db';
import logger from '../lib/logger';

type NotificationType =
  | 'TRADE_REQUEST'
  | 'TRADE_ACCEPTED'
  | 'TRADE_REJECTED'
  | 'TRADE_COMPLETED'
  | 'TRADE_CANCELLED'
  | 'CASHOUT_SUBMITTED'
  | 'CASHOUT_APPROVED'
  | 'CASHOUT_REJECTED'
  | 'CASHOUT_COMPLETED'
  | 'TOKENS_RECEIVED'
  | 'TOKENS_PURCHASED'
  | 'SYSTEM_ANNOUNCEMENT'
  | 'CHAT_MESSAGE';

export class NotificationService {
  /**
   * Create a notification for a user.
   */
  static async create(
    userId: string,
    type: NotificationType,
    title: string,
    body: string,
    metadata?: object,
  ) {
    const notification = await prisma.notification.create({
      data: {
        userId,
        type,
        title,
        body,
        data: metadata as any ?? undefined,
        isRead: false,
      },
    });

    return {
      id: notification.id,
      userId: notification.userId,
      type: notification.type,
      title: notification.title,
      body: notification.body,
      metadata: notification.data,
      readAt: null,
      createdAt: notification.createdAt.toISOString(),
    };
  }

  /**
   * Get all unread notifications for a user, ordered by most recent first.
   */
  static async getUnread(userId: string) {
    const notifications = await prisma.notification.findMany({
      where: { userId, isRead: false },
      orderBy: { createdAt: 'desc' },
    });

    return notifications.map((n) => ({
      id: n.id,
      type: n.type,
      title: n.title,
      body: n.body,
      metadata: n.data,
      readAt: n.readAt?.toISOString() ?? null,
      createdAt: n.createdAt.toISOString(),
    }));
  }

  /**
   * Get all notifications for a user, paginated.
   */
  static async getAll(userId: string, page: number = 1, limit: number = 30) {
    const take = Math.min(limit, 100);
    const skip = (page - 1) * take;

    const [notifications, total] = await Promise.all([
      prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      prisma.notification.count({ where: { userId } }),
    ]);

    return {
      notifications: notifications.map((n) => ({
        id: n.id,
        type: n.type,
        title: n.title,
        body: n.body,
        metadata: n.data,
        readAt: n.readAt?.toISOString() ?? null,
        createdAt: n.createdAt.toISOString(),
      })),
      total,
      page,
      limit: take,
    };
  }

  /**
   * Mark a single notification as read.
   * Verifies ownership before updating.
   */
  static async markRead(notificationId: string, userId: string) {
    const notification = await prisma.notification.findUnique({
      where: { id: notificationId },
      select: { id: true, userId: true, isRead: true },
    });

    if (!notification) throw new Error('Notification not found');
    if (notification.userId !== userId) throw new Error('Not authorized');
    if (notification.isRead) return { success: true, alreadyRead: true };

    await prisma.notification.update({
      where: { id: notificationId },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    });

    return { success: true, alreadyRead: false };
  }

  /**
   * Mark all unread notifications as read for a user.
   */
  static async markAllRead(userId: string) {
    const result = await prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    });

    return { success: true, updatedCount: result.count };
  }

  /**
   * Get the count of unread notifications for a user.
   * Useful for badge display.
   */
  static async getUnreadCount(userId: string): Promise<number> {
    return prisma.notification.count({
      where: { userId, isRead: false },
    });
  }
}
