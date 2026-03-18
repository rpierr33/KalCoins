'use client';

import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter, useParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { Search, MessageSquarePlus, Loader2 } from 'lucide-react';
import { OnlineDot } from './OnlineDot';

/* ---------- types ---------- */
interface Participant {
  userId: string;
  displayName: string;
  username: string;
  avatarUrl: string | null;
  isOnline: boolean;
}

interface LastMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  body: string;
  tradeId: string | null;
  isTradePrompt: boolean;
  createdAt: string;
}

interface Conversation {
  id: string;
  participants: Participant[];
  lastMessage: LastMessage | null;
  unreadCount: number;
  updatedAt: string;
}

interface ConversationsResponse {
  success: boolean;
  data: Conversation[];
}

/* ---------- helpers ---------- */
function getOtherParticipant(
  participants: Participant[],
  currentUserId: string,
): Participant | undefined {
  return participants.find((p) => p.userId !== currentUserId) ?? participants[0];
}

function formatRelativeTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Now';
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function getInitials(name: string) {
  return name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

/* ---------- component ---------- */
export function ConversationList() {
  const router = useRouter();
  const params = useParams();
  const activeUserId = params?.userId as string | undefined;
  const { data: session } = useSession();
  const currentUserId = session?.user?.id ?? '';
  const [search, setSearch] = useState('');

  const { data, isLoading, isError } = useQuery({
    queryKey: ['conversations'],
    queryFn: async () => {
      const res = await fetch('/api/chat/conversations');
      if (!res.ok) throw new Error('Failed to load conversations');
      const json: ConversationsResponse = await res.json();
      return json.data;
    },
    refetchInterval: 15000, // poll every 15s for updates
  });

  const conversations = data ?? [];

  const filtered = useMemo(() => {
    if (!search.trim()) return conversations;
    const q = search.toLowerCase();
    return conversations.filter((c) => {
      const other = getOtherParticipant(c.participants, currentUserId);
      return (
        other?.displayName.toLowerCase().includes(q) ||
        other?.username.toLowerCase().includes(q) ||
        c.lastMessage?.body.toLowerCase().includes(q)
      );
    });
  }, [conversations, search, currentUserId]);

  // Find userId from a conversation to match the active state
  const getTargetUserId = (conv: Conversation) => {
    const other = getOtherParticipant(conv.participants, currentUserId);
    return other?.userId ?? '';
  };

  const handleNewChat = () => {
    // TODO: open a user search modal / drawer
    // For now, this is a placeholder
  };

  return (
    <aside className="flex h-full w-80 flex-shrink-0 flex-col border-r border-gray-100 bg-white lg:w-96">
      {/* Header */}
      <div className="border-b border-gray-50 p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold text-gray-900">Messages</h2>
          <button
            onClick={handleNewChat}
            className="flex h-8 w-8 items-center justify-center rounded-full text-primary transition-colors hover:bg-primary-50"
            aria-label="New chat"
          >
            <MessageSquarePlus className="h-5 w-5" />
          </button>
        </div>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Search conversations..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-xl border-0 bg-gray-50 py-2.5 pl-10 pr-3 text-sm text-gray-900 placeholder:text-gray-400 focus:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto">
        {isLoading && (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        )}

        {isError && (
          <div className="px-4 py-8 text-center text-sm text-destructive">
            Failed to load conversations
          </div>
        )}

        {!isLoading && !isError && filtered.length === 0 && (
          <div className="px-4 py-12 text-center">
            <p className="text-sm text-gray-400">
              {search ? 'No conversations found' : 'No conversations yet'}
            </p>
          </div>
        )}

        {filtered.map((conv) => {
          const other = getOtherParticipant(conv.participants, currentUserId);
          if (!other) return null;
          const isActive = activeUserId === other.userId;

          return (
            <button
              key={conv.id}
              onClick={() => router.push(`/chat/${other.userId}`)}
              className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors ${
                isActive
                  ? 'bg-primary-50 border-r-2 border-primary'
                  : 'hover:bg-gray-50'
              }`}
            >
              {/* Avatar */}
              <div className="relative flex-shrink-0">
                {other.avatarUrl ? (
                  <img
                    src={other.avatarUrl}
                    alt={other.displayName}
                    className="h-12 w-12 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-fintech text-sm font-bold text-white">
                    {getInitials(other.displayName)}
                  </div>
                )}
                <OnlineDot
                  isOnline={other.isOnline}
                  size="sm"
                  className="absolute -bottom-0.5 -right-0.5"
                />
              </div>

              {/* Details */}
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between">
                  <p className="truncate text-sm font-semibold text-gray-900">
                    {other.displayName}
                  </p>
                  <span className="flex-shrink-0 text-xs text-gray-400">
                    {conv.lastMessage
                      ? formatRelativeTime(conv.lastMessage.createdAt)
                      : formatRelativeTime(conv.updatedAt)}
                  </span>
                </div>
                <div className="mt-0.5 flex items-center justify-between">
                  <p className="truncate text-xs text-gray-500">
                    {conv.lastMessage
                      ? conv.lastMessage.senderId === currentUserId
                        ? `You: ${conv.lastMessage.body}`
                        : conv.lastMessage.body
                      : 'No messages yet'}
                  </p>
                  {conv.unreadCount > 0 && (
                    <span className="ml-2 flex h-5 min-w-[20px] flex-shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-white">
                      {conv.unreadCount > 99 ? '99+' : conv.unreadCount}
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </aside>
  );
}
