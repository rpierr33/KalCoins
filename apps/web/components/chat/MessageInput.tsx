'use client';

import { useState, useRef, useCallback, type KeyboardEvent } from 'react';
import { Send, Coins, Smile } from 'lucide-react';
import { InlineTradePrompt } from './InlineTradePrompt';

interface MessageInputProps {
  recipientName: string;
  recipientUsername: string;
  onSend: (body: string) => void;
  onTradeComplete: (tradeId: string) => void;
  disabled?: boolean;
}

export function MessageInput({
  recipientName,
  recipientUsername,
  onSend,
  onTradeComplete,
  disabled = false,
}: MessageInputProps) {
  const [text, setText] = useState('');
  const [showTrade, setShowTrade] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleSend = useCallback(() => {
    const trimmed = text.trim();
    if (!trimmed) return;
    onSend(trimmed);
    setText('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  }, [text, onSend]);

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleInput = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 120) + 'px';
  };

  return (
    <div className="border-t border-gray-100 bg-white">
      {showTrade && (
        <InlineTradePrompt
          recipientName={recipientName}
          recipientUsername={recipientUsername}
          onClose={() => setShowTrade(false)}
          onTradeComplete={onTradeComplete}
        />
      )}

      <div className="flex items-end gap-2 p-4">
        <button
          onClick={() => setShowTrade(!showTrade)}
          className="mb-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-gray-400 transition-colors hover:bg-accent-50 hover:text-accent"
          title="Send Tokens"
          aria-label="Send Tokens"
        >
          <Coins className="h-5 w-5" />
        </button>

        <button
          className="mb-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
          title="Emoji"
          aria-label="Emoji picker"
        >
          <Smile className="h-5 w-5" />
        </button>

        <div className="flex-1">
          <textarea
            ref={textareaRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            onInput={handleInput}
            disabled={disabled}
            placeholder="Type a message..."
            rows={1}
            className="w-full resize-none rounded-2xl border border-gray-200 bg-gray-50 px-4 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 focus:border-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
          />
        </div>

        <button
          onClick={handleSend}
          disabled={disabled || !text.trim()}
          className="mb-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-primary text-white transition-all hover:bg-primary-600 hover:shadow-glow disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="Send message"
        >
          <Send className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
