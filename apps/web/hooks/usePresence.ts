'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useSocket } from './useSocket';
import type { PresenceUpdate } from '@kalcoins/shared';

export function usePresence() {
  const { on, emit, connected } = useSocket();
  const [onlineUsers, setOnlineUsers] = useState<Set<string>>(new Set());
  const pingInterval = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!connected) return;

    // Listen for presence updates
    const unsubPresence = on('presence:update', (data: PresenceUpdate) => {
      setOnlineUsers((prev) => {
        const next = new Set(prev);
        if (data.isOnline) {
          next.add(data.userId);
        } else {
          next.delete(data.userId);
        }
        return next;
      });
    });

    // Periodic presence ping (every 30s)
    emit('presence:ping');
    pingInterval.current = setInterval(() => {
      emit('presence:ping');
    }, 30000);

    return () => {
      unsubPresence();
      if (pingInterval.current) {
        clearInterval(pingInterval.current);
        pingInterval.current = null;
      }
    };
  }, [connected, on, emit]);

  const isOnline = useCallback(
    (userId: string) => onlineUsers.has(userId),
    [onlineUsers],
  );

  return {
    onlineUsers,
    isOnline,
    onlineCount: onlineUsers.size,
  };
}
