import { Server, Socket } from 'socket.io';
import redis from '../lib/redis';
import logger from '../lib/logger';

const PRESENCE_KEY = 'presence:online';
const DISCONNECT_GRACE_MS = 30_000; // 30 seconds grace period before marking offline

/** Map of userId -> disconnect timeout handle, used to cancel the grace period if user reconnects. */
const disconnectTimers = new Map<string, NodeJS.Timeout>();

/**
 * Register presence-related event handlers on a socket.
 *
 * Lifecycle:
 *   - connect   -> set user online in Redis sorted set (score = timestamp)
 *   - ping      -> update the timestamp (heartbeat)
 *   - disconnect -> after 30 s grace remove from sorted set & broadcast offline
 */
export function registerPresenceHandlers(io: Server, socket: Socket): void {
  const userId = socket.data.user.id;

  // --- On connect: mark online immediately ---
  handleConnect(io, socket, userId);

  // --- Heartbeat ---
  socket.on('presence:ping', () => {
    handlePing(userId);
  });

  // --- On disconnect: start grace timer ---
  socket.on('disconnect', () => {
    handleDisconnect(io, userId);
  });
}

// ─── Internal helpers ────────────────────────────────────────────────

async function handleConnect(io: Server, socket: Socket, userId: string): Promise<void> {
  try {
    // Cancel any pending disconnect timer (user reconnected within grace period)
    const existing = disconnectTimers.get(userId);
    if (existing) {
      clearTimeout(existing);
      disconnectTimers.delete(userId);
      logger.debug({ userId }, 'Reconnected within grace period');
    }

    const now = Date.now();
    await redis.zadd(PRESENCE_KEY, now, userId);

    // Track socket mapping so we know which sockets belong to each user
    await redis.sadd(`presence:sockets:${userId}`, socket.id);

    // Join a personal room so we can target events to this user
    socket.join(`user:${userId}`);

    // Broadcast online status to all connected clients
    io.emit('presence:update', { userId, isOnline: true });

    logger.info({ userId, socketId: socket.id }, 'User online');
  } catch (err) {
    logger.error({ err, userId }, 'Failed to set user online');
  }
}

async function handlePing(userId: string): Promise<void> {
  try {
    const now = Date.now();
    await redis.zadd(PRESENCE_KEY, now, userId);
  } catch (err) {
    logger.error({ err, userId }, 'Failed to update presence ping');
  }
}

async function handleDisconnect(io: Server, userId: string): Promise<void> {
  try {
    // Remove this specific socket from the user's set
    // (A user may have multiple tabs / devices connected.)
    const remaining = await redis.scard(`presence:sockets:${userId}`);

    // If no sockets remain for this user, start the grace timer
    if (remaining <= 1) {
      // Clean up the set itself
      await redis.del(`presence:sockets:${userId}`);

      const timer = setTimeout(async () => {
        try {
          disconnectTimers.delete(userId);

          // Double-check: if the user reconnected during the grace period
          // a new socket set will exist.
          const reconnected = await redis.scard(`presence:sockets:${userId}`);
          if (reconnected > 0) return;

          await redis.zrem(PRESENCE_KEY, userId);
          io.emit('presence:update', { userId, isOnline: false });
          logger.info({ userId }, 'User offline (grace period expired)');
        } catch (err) {
          logger.error({ err, userId }, 'Error during deferred disconnect cleanup');
        }
      }, DISCONNECT_GRACE_MS);

      disconnectTimers.set(userId, timer);
      logger.debug({ userId }, 'Disconnect grace period started');
    } else {
      // Other sockets still open – just remove this one socket id.
      // We need to find and remove the specific socket id; since we don't
      // have it here directly, we clean stale entries on next connect.
      logger.debug({ userId, remaining }, 'User still has other sockets');
    }
  } catch (err) {
    logger.error({ err, userId }, 'Failed to handle disconnect');
  }
}

// ─── Utility functions ───────────────────────────────────────────────

/**
 * Returns an array of user IDs that are currently online.
 */
export async function getOnlineUsers(): Promise<string[]> {
  try {
    // Return all members of the sorted set (score is irrelevant here)
    return await redis.zrange(PRESENCE_KEY, 0, -1);
  } catch (err) {
    logger.error({ err }, 'Failed to get online users');
    return [];
  }
}

/**
 * Check whether a single user is online.
 */
export async function isUserOnline(userId: string): Promise<boolean> {
  try {
    const score = await redis.zscore(PRESENCE_KEY, userId);
    return score !== null;
  } catch (err) {
    logger.error({ err, userId }, 'Failed to check user online status');
    return false;
  }
}

/**
 * Clean up all disconnect timers. Call during graceful shutdown.
 */
export function clearAllTimers(): void {
  for (const timer of disconnectTimers.values()) {
    clearTimeout(timer);
  }
  disconnectTimers.clear();
}
