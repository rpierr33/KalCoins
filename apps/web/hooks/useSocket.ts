'use client';

import { useEffect, useRef, useCallback, useState } from 'react';
import { useSession } from 'next-auth/react';
import { getSocket, disconnectSocket } from '@/lib/socket-client';
import type { Socket } from 'socket.io-client';

export function useSocket() {
  const { data: session } = useSession();
  const socketRef = useRef<Socket | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!session?.user) return;

    const socket = getSocket();
    socketRef.current = socket;

    // Attach auth token for the socket handshake
    socket.auth = {
      userId: (session.user as any).id,
      username: (session.user as any).username,
    };

    function onConnect() {
      setConnected(true);
      // Send initial presence ping
      socket.emit('presence:ping');
    }

    function onDisconnect() {
      setConnected(false);
    }

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);

    if (!socket.connected) {
      socket.connect();
    } else {
      setConnected(true);
    }

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      disconnectSocket();
      setConnected(false);
    };
  }, [session]);

  const emit = useCallback(
    (event: string, data?: unknown) => {
      if (socketRef.current?.connected) {
        socketRef.current.emit(event, data);
      }
    },
    [],
  );

  const on = useCallback(
    (event: string, handler: (...args: any[]) => void) => {
      socketRef.current?.on(event, handler);
      return () => {
        socketRef.current?.off(event, handler);
      };
    },
    [],
  );

  const off = useCallback(
    (event: string, handler?: (...args: any[]) => void) => {
      if (handler) {
        socketRef.current?.off(event, handler);
      } else {
        socketRef.current?.removeAllListeners(event);
      }
    },
    [],
  );

  return {
    socket: socketRef.current,
    connected,
    emit,
    on,
    off,
  };
}
