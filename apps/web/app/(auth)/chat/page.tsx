'use client';

import { MessageSquare } from 'lucide-react';
import { ConversationList } from '@/components/chat/ConversationList';

export default function ChatPage() {
  return (
    <div className="flex h-[calc(100vh-64px)] bg-white">
      <ConversationList />

      {/* Right panel: placeholder */}
      <div className="hidden flex-1 flex-col items-center justify-center bg-gray-50/50 md:flex">
        <div className="flex flex-col items-center gap-4">
          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-primary-50">
            <MessageSquare className="h-10 w-10 text-primary" />
          </div>
          <div className="text-center">
            <h3 className="text-lg font-semibold text-gray-900">Your Messages</h3>
            <p className="mt-1 max-w-xs text-sm text-gray-500">
              Select a conversation from the left to start chatting, or create a new one.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
