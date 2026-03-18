'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { X, ArrowRight, Loader2 } from 'lucide-react';

interface InlineTradePromptProps {
  recipientName: string;
  recipientUsername: string;
  onClose: () => void;
  onTradeComplete: (tradeId: string) => void;
}

interface TradeResponse {
  success: boolean;
  data?: {
    id: string;
    grossAmount: string;
    feeAmountTokens: string;
    netAmountReceived: string;
  };
  error?: string;
}

export function InlineTradePrompt({
  recipientName,
  recipientUsername,
  onClose,
  onTradeComplete,
}: InlineTradePromptProps) {
  const [amount, setAmount] = useState('');
  const [message, setMessage] = useState('');

  const feeRate = 0.02; // 2% default — actual rate comes from server
  const numericAmount = parseFloat(amount) || 0;
  const estimatedFee = numericAmount * feeRate;
  const estimatedTotal = numericAmount + estimatedFee;

  const tradeMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch('/api/tokens/trade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipientUsername,
          amount: numericAmount,
          message: message || undefined,
        }),
      });
      const json: TradeResponse = await res.json();
      if (!json.success) throw new Error(json.error || 'Trade failed');
      return json.data!;
    },
    onSuccess: (data) => {
      onTradeComplete(data.id);
      onClose();
    },
  });

  const canSend = numericAmount > 0 && !tradeMutation.isPending;

  return (
    <div className="mx-4 mb-2 rounded-xl border border-primary-200 bg-primary-50 p-4 shadow-card animate-fade-in">
      <div className="mb-3 flex items-center justify-between">
        <h4 className="text-sm font-semibold text-primary-700">Send Tokens</h4>
        <button
          onClick={onClose}
          className="rounded-full p-1 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
          aria-label="Close trade prompt"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-3">
        <div>
          <label htmlFor="trade-amount" className="mb-1 block text-xs font-medium text-gray-600">
            Amount (KLC)
          </label>
          <input
            id="trade-amount"
            type="number"
            min="0.01"
            step="0.01"
            placeholder="0.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>

        <div>
          <label htmlFor="trade-message" className="mb-1 block text-xs font-medium text-gray-600">
            Note (optional)
          </label>
          <input
            id="trade-message"
            type="text"
            placeholder="What's this for?"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>

        {numericAmount > 0 && (
          <div className="rounded-lg bg-white p-3 text-xs text-gray-600">
            <div className="flex justify-between">
              <span>Send to {recipientName}</span>
              <span className="font-medium text-gray-900">{numericAmount.toFixed(2)} KLC</span>
            </div>
            <div className="mt-1 flex justify-between">
              <span>Estimated fee (~2%)</span>
              <span className="font-medium text-gray-900">{estimatedFee.toFixed(4)} KLC</span>
            </div>
            <div className="mt-2 flex justify-between border-t border-gray-100 pt-2">
              <span className="font-semibold text-gray-700">Total deducted</span>
              <span className="font-semibold text-primary">{estimatedTotal.toFixed(4)} KLC</span>
            </div>
          </div>
        )}

        {tradeMutation.isError && (
          <p className="text-xs text-destructive">
            {tradeMutation.error instanceof Error ? tradeMutation.error.message : 'Trade failed'}
          </p>
        )}

        <div className="flex gap-2">
          <button
            onClick={onClose}
            className="flex-1 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            onClick={() => tradeMutation.mutate()}
            disabled={!canSend}
            className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {tradeMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                Send <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
