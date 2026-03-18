import 'dotenv/config';
import express from 'express';
import { createServer, Server as HttpServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import cors from 'cors';
import logger from './lib/logger';
import redis from './lib/redis';
import prisma from './lib/db';
import { authMiddleware } from './middleware/auth.middleware';
import { registerPresenceHandlers, clearAllTimers } from './handlers/presence.handler';
import { registerChatHandlers } from './handlers/chat.handler';
import { registerTradeHandlers } from './handlers/trade.handler';

// ─── Configuration ───────────────────────────────────────────────────
const PORT = parseInt(process.env.SOCKET_SERVER_PORT || process.env.PORT || '3001', 10);
const CORS_ORIGIN = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

// ─── Express app ─────────────────────────────────────────────────────
const app = express();
app.use(cors({ origin: CORS_ORIGIN, credentials: true }));
app.use(express.json());

// Health check endpoint
app.get('/health', async (_req, res) => {
  try {
    // Check Redis
    const redisPing = await redis.ping();
    // Check DB
    await prisma.$queryRaw`SELECT 1`;

    res.status(200).json({
      status: 'healthy',
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
      services: {
        redis: redisPing === 'PONG' ? 'connected' : 'error',
        database: 'connected',
      },
    });
  } catch (err) {
    logger.error({ err }, 'Health check failed');
    res.status(503).json({
      status: 'unhealthy',
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
      error: err instanceof Error ? err.message : 'Unknown error',
    });
  }
});

// ─── HTTP + Socket.IO server ─────────────────────────────────────────
const httpServer: HttpServer = createServer(app);

const io = new SocketIOServer(httpServer, {
  cors: {
    origin: CORS_ORIGIN,
    methods: ['GET', 'POST'],
    credentials: true,
  },
  pingInterval: 25_000,
  pingTimeout: 20_000,
  transports: ['websocket', 'polling'],
});

// ─── Auth middleware for all connections ──────────────────────────────
io.use(authMiddleware);

// ─── Connection handler ──────────────────────────────────────────────
io.on('connection', (socket) => {
  const userId = socket.data.user.id;
  logger.info({ socketId: socket.id, userId }, 'Client connected');

  // Register all domain handlers
  registerPresenceHandlers(io, socket);
  registerChatHandlers(io, socket);
  registerTradeHandlers(io, socket);

  // Generic error handler
  socket.on('error', (err) => {
    logger.error({ err, socketId: socket.id, userId }, 'Socket error');
  });
});

// ─── Start server ────────────────────────────────────────────────────
httpServer.listen(PORT, () => {
  logger.info({ port: PORT, cors: CORS_ORIGIN }, 'Socket.IO server started');
});

// ─── Graceful shutdown ───────────────────────────────────────────────
async function gracefulShutdown(signal: string): Promise<void> {
  logger.info({ signal }, 'Shutdown signal received, closing gracefully...');

  // 1. Stop accepting new connections
  io.close();

  // 2. Clear all presence disconnect timers
  clearAllTimers();

  // 3. Close Redis
  try {
    await redis.quit();
    logger.info('Redis connection closed');
  } catch (err) {
    logger.error({ err }, 'Error closing Redis');
  }

  // 4. Close Prisma
  try {
    await prisma.$disconnect();
    logger.info('Database connection closed');
  } catch (err) {
    logger.error({ err }, 'Error closing database');
  }

  // 5. Close HTTP server
  httpServer.close(() => {
    logger.info('HTTP server closed');
    process.exit(0);
  });

  // Force exit after 10s if graceful shutdown stalls
  setTimeout(() => {
    logger.error('Graceful shutdown timed out, forcing exit');
    process.exit(1);
  }, 10_000).unref();
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// Catch unhandled errors
process.on('uncaughtException', (err) => {
  logger.fatal({ err }, 'Uncaught exception');
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  logger.fatal({ reason }, 'Unhandled rejection');
  process.exit(1);
});

export { io, httpServer };
