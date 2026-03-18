'use client';

import { useEffect, useRef, useCallback, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Loader2, ArrowDown, CheckCheck } from 'lucide-react';
import { useSession } from 'next-auth/react';
import { getSocket } from '@/lib/socket-client';

/* ---------- types ---------- */
interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  body: string;
  tradeId: string | null;
  isTradePrompt: boolean;
  createdAt: string;
}

interface MessagesApiResponse {
  success: boolean;
  data: Message[];
  meta?: { total: number; page: number; limit: number };
}

interface MessageThreadProps {
  conversationId: string;
  currentUserId: string;
}

/* ---------- helpers ---------- */
function groupByDate(messages: Message[]): Record<string, Message[]> {
  const groups: Record<string, Message[]> = {};
  for (const msg of messages) {
    const dateKey = new Date(msg.createdAt).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    if (!groups[dateKey]) groups[dateKey] = [];
    groups[dateKey].push(msg);
  }
  return groups;
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

/* ---------- component ---------- */
export function MessageThread({ conversationId, currentUserId }: MessageThreadProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const [realtimeMessages, setRealtimeMessages] = useState<Message[]>([]);
  const [showScrollDown, setShowScrollDown] = useState(false);
  const [typingUser, setTypingUser] = useState<string | null>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout>>();

  const {
    data,
    isLoading,
    isError,
    error,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ['messages', conversationId],
    queryFn: async ({ pageParam = 1 }) => {
      const res = await fetch(
        `/api/chat/${conversationId}/messages?page=${pageParam}&limit=40&sortOrder=desc`,
      );
      if (!res.ok) throw new Error('Failed to load messages');
      const json: MessagesApiResponse = await res.json();
      return json;
    },
    getNextPageParam: (lastPage, allPages) => {
      if (!lastPage.meta) return undefined;
      const fetched = allPages.reduce((n, p) => n + p.data.length, 0);
      return fetched < lastPage.meta.total ? allPages.length + 1 : undefined;
    },
    initialPageParam: 1,
  });

  // Flatten and sort all fetched messages (oldest first)
  const fetchedMessages = (data?.pages.flatMap((p) => p.data) ?? [])
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  // Merge with real-time messages, dedup by id
  const seenIds = new Set(fetchedMessages.map((m) => m.id));
  const allMessages = [
    ...fetchedMessages,
    ...realtimeMessages.filter((m) => !seenIds.has(m.id)),
  ];

  // Socket real-time listener
  useEffect(() => {
    const socket = getSocket();
    if (!socket.connected) socket.connect();

    socket.emit('join_room', conversationId);

    const handleNewMessage = (msg: Message) => {
      if (msg.conversationId === conversationId) {
        setRealtimeMessages((prev) => [...prev, msg]);
      }
    };

    const handleTyping = (payload: { userId: string; displayName: string; roomId: string }) => {
      if (payload.roomId === conversationId && payload.userId !== currentUserId) {
        setTypingUser(payload.displayName);
        clearTimeout(typingTimerRef.current);
        typingTimerRef.current = setTimeout(() => setTypingUser(null), 3000);
      }
    };

    socket.on('new_message', handleNewMessage);
    socket.on('typing', handleTyping);

    return () => {
      socket.off('new_message', handleNewMessage);
      socket.off('typing', handleTyping);
      socket.emit('leave_room', conversationId);
      clearTimeout(typingTimerRef.current);
    };
  }, [conversationId, currentUserId]);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const isNearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 150;
    if (isNearBottom) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    } else {
      setShowScrollDown(true);
    }
  }, [allMessages.length]);

  // Initial scroll
  useEffect(() => {
    bottomRef.current?.scrollIntoView();
  }, [conversationId]);

  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;

    // Near bottom check
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 150;
    setShowScrollDown(!nearBottom);

    // Load more when scrolled to top
    if (el.scrollTop < 60 && hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const scrollToBottom = () => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    setShowScrollDown(false);
  };

  if (isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-destructive">
        {error instanceof Error ? error.message : 'Failed to load messages'}
      </div>
    );
  }

  const grouped = groupByDate(allMessages);

  return (
    <div className="relative flex flex-1 flex-col overflow-hidden">
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-4 py-4"
      >
        {isFetchingNextPage && (
          <div className="mb-4 flex justify-center">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          </div>
        )}

        {allMessages.length === 0 && (
          <div className="flex h-full items-center justify-center">
            <p className="text-sm text-gray-400">No messages yet. Say hello!</p>
          </div>
        )}

        {Object.entries(grouped).map(([date, msgs]) => (
          <div key={date}>
            <div className="my-4 flex items-center gap-3">
              <div className="h-px flex-1 bg-gray-100" />
              <span className="text-xs font-medium text-gray-400">{date}</span>
              <div className="h-px flex-1 bg-gray-100" />
            </div>

            <div className="space-y-1">
              {msgs.map((msg) => {
                const isOwn = msg.senderId === currentUserId;
                const isTrade = msg.isTradePrompt || !!msg.tradeId;

                if (isTrade) {
                  return (
                    <div key={msg.id} className="my-3 flex justify-center">
                      <div className="w-72 rounded-xl border border-accent-200 bg-accent-50 p-4 shadow-sm">
                        <div className="mb-1 flex items-center gap-2">
                          <div className="flex h-6 w-6 items-center justify-center rounded-full bg-accent text-white">
                            <CheckCheck className="h-3.5 w-3.5" />
                          </div>
                          <span className="text-xs font-semibold text-accent-700">Token Transfer</span>
                        </div>
                        <p className="text-sm text-gray-700">{msg.body}</p>
                        <p className="mt-2 text-xs text-gray-400">{formatTime(msg.createdAt)}</p>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={msg.id}
                    className={`flex ${isOwn ? 'justify-end' : 'justify-start'}`}
                  >
                    <div className="group max-w-[75%]">
                      {!isOwn && (
                        <p className="mb-0.5 pl-3 text-xs font-medium text-gray-400">
                          {msg.senderName}
                        </p>
                      )}
                      <div
                        className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                          isOwn
                            ? 'rounded-br-md bg-primary text-white'
                            : 'rounded-bl-md bg-gray-100 text-gray-800'
                        }`}
                      >
                        {msg.body}
                      </div>
                      <p
                        className={`mt-0.5 text-[10px] text-gray-400 opacity-0 transition-opacity group-hover:opacity-100 ${
                          isOwn ? 'text-right pr-1' : 'pl-3'
                        }`}
                      >
                        {formatTime(msg.createdAt)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}

        {typingUser && (
          <div className="mt-2 flex items-center gap-2 pl-3">
            <div className="flex gap-1">
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-gray-400 [animation-delay:0ms]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-gray-400 [animation-delay:150ms]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-gray-400 [animation-delay:300ms]" />
            </div>
            <span className="text-xs text-gray-400">{typingUser} is typing</span>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {showScrollDown && (
        <button
          onClick={scrollToBottom}
          className="absolute bottom-4 right-4 flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-card-hover transition-transform hover:scale-105"
          aria-label="Scroll to bottom"
        >
          <ArrowDown className="h-4 w-4 text-gray-600" />
        </button>
      )}
    </div>
  );
}
