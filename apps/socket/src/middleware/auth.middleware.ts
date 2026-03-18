import { Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import prisma from '../lib/db';
import logger from '../lib/logger';

export interface SocketUser {
  id: string;
  email: string;
  role: string;
  status: string;
}

declare module 'socket.io' {
  interface Socket {
    data: {
      user: SocketUser;
    };
  }
}

const JWT_SECRET = process.env.SOCKET_JWT_SECRET || process.env.NEXTAUTH_SECRET;

/**
 * Socket.IO middleware that authenticates incoming connections.
 *
 * Extracts a JWT from either:
 *   1. `socket.handshake.auth.token`
 *   2. The `next-auth.session-token` cookie
 *
 * Verifies the token, looks up the user in the database, and attaches
 * `{ id, email, role, status }` to `socket.data.user`.
 *
 * Rejects the connection when:
 *   - No token is provided
 *   - The JWT is invalid or expired
 *   - The user no longer exists in the database
 *   - The user's status is SUSPENDED or DEACTIVATED
 */
export async function authMiddleware(
  socket: Socket,
  next: (err?: Error) => void,
): Promise<void> {
  try {
    if (!JWT_SECRET) {
      logger.error('SOCKET_JWT_SECRET / NEXTAUTH_SECRET is not configured');
      return next(new Error('Server misconfiguration'));
    }

    // 1. Extract token from handshake auth or cookie
    let token: string | undefined = socket.handshake.auth?.token as string | undefined;

    if (!token) {
      // Try to extract from cookie header
      const cookieHeader = socket.handshake.headers.cookie;
      if (cookieHeader) {
        const cookies = parseCookies(cookieHeader);
        token = cookies['next-auth.session-token'] || cookies['__Secure-next-auth.session-token'];
      }
    }

    if (!token) {
      logger.warn({ socketId: socket.id }, 'Connection rejected: no auth token');
      return next(new Error('Authentication required'));
    }

    // 2. Verify JWT
    let decoded: jwt.JwtPayload;
    try {
      decoded = jwt.verify(token, JWT_SECRET) as jwt.JwtPayload;
    } catch (err) {
      logger.warn({ socketId: socket.id, err }, 'Connection rejected: invalid JWT');
      return next(new Error('Invalid or expired token'));
    }

    // NextAuth JWTs store user id in `sub` or `id`
    const userId = (decoded.sub || decoded.id) as string | undefined;
    if (!userId) {
      logger.warn({ socketId: socket.id }, 'Connection rejected: JWT missing user id');
      return next(new Error('Invalid token payload'));
    }

    // 3. Look up user in DB to get fresh status
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        role: true,
        status: true,
      },
    });

    if (!user) {
      logger.warn({ socketId: socket.id, userId }, 'Connection rejected: user not found');
      return next(new Error('User not found'));
    }

    // 4. Reject frozen / suspended / deactivated users
    if (user.status === 'SUSPENDED' || user.status === 'DEACTIVATED') {
      logger.warn({ socketId: socket.id, userId, status: user.status }, 'Connection rejected: user frozen');
      return next(new Error('Account is frozen or deactivated'));
    }

    // 5. Attach user info to socket
    socket.data.user = {
      id: user.id,
      email: user.email,
      role: user.role,
      status: user.status,
    };

    logger.info({ socketId: socket.id, userId: user.id }, 'Socket authenticated');
    next();
  } catch (err) {
    logger.error({ err, socketId: socket.id }, 'Auth middleware unexpected error');
    next(new Error('Authentication failed'));
  }
}

/**
 * Parse a raw `Cookie` header string into a key-value map.
 */
function parseCookies(cookieHeader: string): Record<string, string> {
  const cookies: Record<string, string> = {};
  cookieHeader.split(';').forEach((pair) => {
    const eqIdx = pair.indexOf('=');
    if (eqIdx === -1) return;
    const key = pair.substring(0, eqIdx).trim();
    const value = pair.substring(eqIdx + 1).trim();
    cookies[key] = decodeURIComponent(value);
  });
  return cookies;
}
