'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2, Coins } from 'lucide-react';
import { ConversationList } from '@/components/chat/ConversationList';
import { MessageThread } from '@/components/chat/MessageThread';
import { MessageInput } from '@/components/chat/MessageInput';
import { OnlineDot } from '@/components/chat/OnlineDot';
import { getSocket } from '@/lib/socket-client';

/* ---------- types ---------- */
interface Participant {
  userId: string;
  displayName: string;
  username: string;
  avatarUrl: string | null;
  isOnline: boolean;
}

interface ConversationInfo {
  id: string;
  participants: Participant[];
}

interface ApiResponse<T> {
  success: boolean;
  data: T;
  error?: string;
}

/* ---------- component ---------- */
export default function ActiveChatPage() {
  const params = useParams();
  const targetUserId = params.userId as string;
  const { data: session } = useSession();
  const currentUserId = session?.user?.id ?? '';
  const queryClient = useQueryClient();

  const [conversation, setConversation] = useState<ConversationInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Resolve or create conversation with this user
  useEffect(() => {
    if (!currentUserId || !targetUserId) return;

    let cancelled = false;
    setLoading(true);
    setError(null);

    (async () => {
      try {
        // First try to find existing conversation from the list
        const listRes = await fetch('/api/chat/conversations');
        const listJson: ApiResponse<ConversationInfo[]> = await listRes.json();

        if (listJson.success) {
          const existing = listJson.data.find((c) =>
            c.participants.some((p) => p.userId === targetUserId),
          );
          if (existing && !cancelled) {
            setConversation(existing);
            setLoading(false);
            return;
          }
        }

        // Create a new conversation
        const createRes = await fetch('/api/chat/conversations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ participantId: targetUserId }),
        });
        const createJson: ApiResponse<ConversationInfo> = await createRes.json();

        if (!cancelled) {
          if (createJson.success) {
            setConversation(createJson.data);
            queryClient.invalidateQueries({ queryKey: ['conversations'] });
          } else {
            setError(createJson.error || 'Failed to start conversation');
          }
          setLoading(false);
        }
      } catch {
        if (!cancelled) {
          setError('Failed to load conversation');
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [currentUserId, targetUserId, queryClient]);

  // Send message mutation
  const sendMutation = useMutation({
    mutationFn: async (body: string) => {
      if (!conversation) throw new Error('No conversation');
      const socket = getSocket();
      if (!socket.connected) socket.connect();

      // Emit via socket for real-time delivery
      socket.emit('send_message', {
        roomId: conversation.id,
        content: body,
      });

      return true;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['messages', conversation?.id] });
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    },
  });

  const handleSend = useCallback(
    (body: string) => {
      sendMutation.mutate(body);
    },
    [sendMutation],
  );

  const handleTradeComplete = useCallback(
    (tradeId: string) => {
      // Refresh messages and conversations after trade
      if (conversation) {
        queryClient.invalidateQueries({ queryKey: ['messages', conversation.id] });
      }
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    },
    [conversation, queryClient],
  );

  const other = conversation?.participants.find((p) => p.userId !== currentUserId);

  return (
    <div className="flex h-[calc(100vh-64px)] bg-white">
      {/* Left panel */}
      <div className="hidden lg:block">
        <ConversationList />
      </div>

      {/* Right panel: active chat */}
      <div className="flex flex-1 flex-col">
        {loading ? (
          <div className="flex flex-1 items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : error ? (
          <div className="flex flex-1 items-center justify-center">
            <p className="text-sm text-destructive">{error}</p>
          </div>
        ) : conversation && other ? (
          <>
            {/* Chat header */}
            <div className="flex items-center justify-between border-b border-gray-100 px-6 py-3">
              <div className="flex items-center gap-3">
                {other.avatarUrl ? (
                  <img
                    src={other.avatarUrl}
                    alt={other.displayName}
                    className="h-10 w-10 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-fintech text-sm font-bold text-white">
                    {other.displayName
                      .split(' ')
                      .map((w) => w[0])
                      .join('')
                      .toUpperCase()
                      .slice(0, 2)}
                  </div>
                )}
                <div>
                  <p className="text-sm font-semibold text-gray-900">{other.displayName}</p>
                  <div className="flex items-center gap-1.5">
                    <OnlineDot isOnline={other.isOnline} size="sm" />
                    <span className="text-xs text-gray-400">
                      {other.isOnline ? 'Online' : 'Offline'}
                    </span>
                  </div>
                </div>
              </div>

              <button
                onClick={() => {
                  // Scroll to trade prompt section or trigger inline trade
                  const tradeBtn = document.querySelector<HTMLButtonElement>(
                    '[aria-label="Send Tokens"]',
                  );
                  tradeBtn?.click();
                }}
                className="flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white transition-all hover:bg-accent-600 hover:shadow-glow-accent"
              >
                <Coins className="h-4 w-4" />
                Send Tokens
              </button>
            </div>

            {/* Message thread */}
            <MessageThread
              conversationId={conversation.id}
              currentUserId={currentUserId}
            />

            {/* Message input */}
            <MessageInput
              recipientName={other.displayName}
              recipientUsername={other.username}
              onSend={handleSend}
              onTradeComplete={handleTradeComplete}
              disabled={sendMutation.isPending}
            />
          </>
        ) : null}
      </div>
    </div>
  );
}
