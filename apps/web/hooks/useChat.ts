'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSocket } from './useSocket';
import type {
  ChatConversationView,
  ChatMessageView,
} from '@kalcoins/shared';

export function useConversations() {
  return useQuery<ChatConversationView[]>({
    queryKey: ['conversations'],
    queryFn: async () => {
      const res = await fetch('/api/chat/conversations');
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      return data.data;
    },
    refetchInterval: 15000, // refresh every 15s
  });
}

export function useMessages(conversationId: string | null) {
  return useQuery<ChatMessageView[]>({
    queryKey: ['messages', conversationId],
    queryFn: async () => {
      if (!conversationId) return [];
      const res = await fetch(
        `/api/chat/${conversationId}/messages`,
      );
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      return data.data;
    },
    enabled: !!conversationId,
    refetchInterval: 10000,
  });
}

export function useStartConversation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (participantId: string) => {
      const res = await fetch('/api/chat/conversations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ participantId }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      return data.data as ChatConversationView;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    },
  });
}

export function useChat(conversationId: string | null) {
  const { on, emit, connected } = useSocket();
  const queryClient = useQueryClient();
  const [typingUsers, setTypingUsers] = useState<Set<string>>(new Set());
  const typingTimeouts = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map(),
  );

  // Join/leave conversation room
  useEffect(() => {
    if (!connected || !conversationId) return;

    emit('chat:join', { conversationId });

    return () => {
      emit('chat:leave', { conversationId });
    };
  }, [connected, conversationId, emit]);

  // Listen for new messages
  useEffect(() => {
    if (!connected || !conversationId) return;

    const unsubMessage = on(
      'chat:message',
      (payload: { message: ChatMessageView }) => {
        // Add message to cache
        queryClient.setQueryData<ChatMessageView[]>(
          ['messages', conversationId],
          (old) => {
            if (!old) return [payload.message];
            // Prevent duplicates
            if (old.some((m) => m.id === payload.message.id)) return old;
            return [...old, payload.message];
          },
        );

        // Refresh conversation list (for last message preview)
        queryClient.invalidateQueries({ queryKey: ['conversations'] });
      },
    );

    const unsubTyping = on(
      'chat:typing',
      (data: { conversationId: string; userId: string }) => {
        if (data.conversationId !== conversationId) return;

        setTypingUsers((prev) => {
          const next = new Set(prev);
          next.add(data.userId);
          return next;
        });

        // Clear typing after 3s
        const existingTimeout = typingTimeouts.current.get(data.userId);
        if (existingTimeout) clearTimeout(existingTimeout);

        const timeout = setTimeout(() => {
          setTypingUsers((prev) => {
            const next = new Set(prev);
            next.delete(data.userId);
            return next;
          });
          typingTimeouts.current.delete(data.userId);
        }, 3000);

        typingTimeouts.current.set(data.userId, timeout);
      },
    );

    return () => {
      unsubMessage();
      unsubTyping();
      // Clear all typing timeouts
      typingTimeouts.current.forEach((t) => clearTimeout(t));
      typingTimeouts.current.clear();
      setTypingUsers(new Set());
    };
  }, [connected, conversationId, on, queryClient]);

  const sendMessage = useCallback(
    (body: string, options?: { isTradePrompt?: boolean; tradeId?: string }) => {
      if (!connected || !conversationId) return;

      emit('chat:send', {
        conversationId,
        body,
        ...(options || {}),
      });
    },
    [connected, conversationId, emit],
  );

  const sendTyping = useCallback(() => {
    if (!connected || !conversationId) return;
    emit('chat:typing', { conversationId });
  }, [connected, conversationId, emit]);

  return {
    sendMessage,
    sendTyping,
    typingUsers,
    isTyping: typingUsers.size > 0,
  };
}
