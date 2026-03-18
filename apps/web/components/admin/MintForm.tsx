'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2, AlertTriangle, Coins } from 'lucide-react';

interface MintFormProps {
  onSuccess?: () => void;
}

export function MintForm({ onSuccess }: MintFormProps) {
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [showConfirm, setShowConfirm] = useState(false);

  const mintMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch('/api/admin/mint', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: parseFloat(amount),
          reason,
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Mint failed');
      return json.data;
    },
    onSuccess: () => {
      setAmount('');
      setReason('');
      setShowConfirm(false);
      queryClient.invalidateQueries({ queryKey: ['admin'] });
      onSuccess?.();
    },
    onError: () => {
      setShowConfirm(false);
    },
  });

  const numericAmount = parseFloat(amount) || 0;
  const canSubmit = numericAmount > 0 && reason.trim().length > 0;

  return (
    <div className="rounded-xl border border-gray-100 bg-white p-6 shadow-card">
      <div className="mb-5 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
          <Coins className="h-5 w-5" />
        </div>
        <div>
          <h3 className="text-base font-semibold text-gray-900">Mint New Tokens</h3>
          <p className="text-xs text-gray-500">Create new KLC tokens into the platform reserve</p>
        </div>
      </div>

      <div className="space-y-4">
        <div>
          <label htmlFor="mint-amount" className="mb-1.5 block text-sm font-medium text-gray-700">
            Amount (KLC)
          </label>
          <input
            id="mint-amount"
            type="number"
            min="1"
            step="1"
            placeholder="0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full rounded-lg border border-gray-200 px-4 py-2.5 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
          />
        </div>

        <div>
          <label htmlFor="mint-reason" className="mb-1.5 block text-sm font-medium text-gray-700">
            Reason
          </label>
          <textarea
            id="mint-reason"
            rows={3}
            placeholder="Explain why tokens are being minted..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full resize-none rounded-lg border border-gray-200 px-4 py-2.5 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
          />
        </div>

        {mintMutation.isError && (
          <div className="rounded-lg bg-red-50 p-3 text-sm text-red-600">
            {mintMutation.error instanceof Error ? mintMutation.error.message : 'Mint failed'}
          </div>
        )}

        <button
          onClick={() => setShowConfirm(true)}
          disabled={!canSubmit || mintMutation.isPending}
          className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Mint Tokens
        </button>
      </div>

      {/* Confirmation dialog */}
      {showConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setShowConfirm(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-50">
                <AlertTriangle className="h-5 w-5 text-amber-600" />
              </div>
              <h3 className="text-lg font-semibold text-gray-900">Confirm Mint</h3>
            </div>

            <p className="mb-1 text-sm text-gray-600">
              You are about to mint{' '}
              <span className="font-bold text-gray-900">{numericAmount.toLocaleString()} KLC</span>{' '}
              into the platform reserve.
            </p>
            <p className="mb-6 text-xs text-gray-400">
              Reason: {reason}
            </p>

            <div className="flex gap-3">
              <button
                onClick={() => setShowConfirm(false)}
                className="flex-1 rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={() => mintMutation.mutate()}
                disabled={mintMutation.isPending}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
              >
                {mintMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  'Confirm Mint'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
