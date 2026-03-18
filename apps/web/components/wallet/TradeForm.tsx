'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import FeeBreakdown from './FeeBreakdown';
import type { UserProfile } from '@kalcoins/shared';

interface TradeFormProps {
  balance: string;
}

export default function TradeForm({ balance }: TradeFormProps) {
  const [recipientQuery, setRecipientQuery] = useState('');
  const [recipientUser, setRecipientUser] = useState<UserProfile | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');

  const [amount, setAmount] = useState('');
  const [message, setMessage] = useState('');
  const [feeCalc, setFeeCalc] = useState<{ gross: string; fee: string; net: string; rate: string } | null>(null);

  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const debounceRef = useRef<NodeJS.Timeout | null>(null);

  // Debounced recipient search
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (!recipientQuery.trim() || recipientQuery.trim().length < 2) {
      setRecipientUser(null);
      setSearchError('');
      setSearching(false);
      return;
    }

    setSearching(true);
    setSearchError('');

    debounceRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/admin/users?search=${encodeURIComponent(recipientQuery.trim())}&limit=1`);
        const data = await res.json();
        if (data.success && data.data?.length > 0) {
          setRecipientUser(data.data[0]);
          setSearchError('');
        } else {
          setRecipientUser(null);
          setSearchError('User not found');
        }
      } catch {
        setSearchError('Failed to search users');
      } finally {
        setSearching(false);
      }
    }, 500);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [recipientQuery]);

  // Fee calculation
  useEffect(() => {
    if (!amount || parseFloat(amount) <= 0) {
      setFeeCalc(null);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const res = await fetch('/api/tokens/trade', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            recipientId: 'dry-run',
            amount: parseFloat(amount),
            dryRun: true,
          }),
        });
        const data = await res.json();
        if (data.success) {
          setFeeCalc(data.data);
        }
      } catch {
        // silently fail
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [amount]);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!recipientUser) {
        setError('Please select a valid recipient');
        return;
      }
      if (!amount || parseFloat(amount) <= 0) {
        setError('Please enter a valid amount');
        return;
      }
      if (parseFloat(amount) > parseFloat(balance)) {
        setError('Insufficient balance');
        return;
      }
      setShowConfirm(true);
    },
    [recipientUser, amount, balance]
  );

  const confirmSend = useCallback(async () => {
    if (!recipientUser) return;

    setSubmitting(true);
    setError('');
    setSuccess('');

    try {
      const res = await fetch('/api/tokens/trade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipientId: recipientUser.id,
          amount: parseFloat(amount),
          message: message.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setSuccess(`Successfully sent tokens to ${recipientUser.displayName}!`);
        setAmount('');
        setMessage('');
        setRecipientQuery('');
        setRecipientUser(null);
        setFeeCalc(null);
      } else {
        setError(data.error || 'Failed to send tokens');
      }
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
      setShowConfirm(false);
    }
  }, [recipientUser, amount, message]);

  const initials = recipientUser
    ? recipientUser.displayName
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2)
    : '';

  return (
    <>
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Recipient search */}
        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-700">
            Recipient
          </label>
          <div className="relative">
            <svg
              className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.5}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
            </svg>
            <input
              type="text"
              value={recipientQuery}
              onChange={(e) => {
                setRecipientQuery(e.target.value);
                setRecipientUser(null);
                setError('');
                setSuccess('');
              }}
              placeholder="Search by username..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 shadow-sm transition-colors focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
            />
            {searching && (
              <svg className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-primary-500" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            )}
          </div>

          {searchError && (
            <p className="mt-1.5 text-xs text-red-500">{searchError}</p>
          )}

          {recipientUser && (
            <div className="mt-3 flex items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 text-sm font-semibold text-emerald-700">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-900">
                  {recipientUser.displayName}
                </p>
                <p className="text-xs text-slate-500">@{recipientUser.username}</p>
              </div>
              <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                recipientUser.status === 'ACTIVE'
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-amber-100 text-amber-700'
              }`}>
                {recipientUser.status === 'ACTIVE' ? 'Active' : recipientUser.status}
              </span>
            </div>
          )}
        </div>

        {/* Amount */}
        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-700">
            Amount
          </label>
          <div className="relative">
            <input
              type="number"
              step="0.01"
              min="0"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setError('');
              }}
              placeholder="0.00"
              className="w-full rounded-lg border border-slate-300 bg-white py-3 pl-4 pr-16 text-lg font-semibold text-slate-900 shadow-sm transition-colors focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
            />
            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-medium text-slate-400">
              KAL
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Available: {parseFloat(balance).toLocaleString('en-US', { minimumFractionDigits: 2 })} KAL
          </p>
        </div>

        {/* Fee breakdown */}
        {feeCalc && (
          <FeeBreakdown
            gross={feeCalc.gross}
            feeRate={feeCalc.rate}
            feeAmount={feeCalc.fee}
            net={feeCalc.net}
            label={{
              gross: 'Amount to Send',
              net: 'Recipient Gets',
            }}
          />
        )}

        {/* Optional message */}
        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-700">
            Message <span className="text-slate-400">(optional)</span>
          </label>
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Add a note..."
            rows={2}
            maxLength={200}
            className="w-full resize-none rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 shadow-sm transition-colors focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
          />
        </div>

        {/* Error / Success */}
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}
        {success && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {success}
          </div>
        )}

        {/* Submit */}
        <button
          type="submit"
          disabled={submitting || !recipientUser || !amount || parseFloat(amount || '0') <= 0}
          className="w-full rounded-xl bg-gradient-to-r from-accent-500 to-teal-500 px-6 py-3.5 text-sm font-semibold text-white shadow-md transition-all hover:from-accent-600 hover:to-teal-600 hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-accent-500/50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Send Tokens
        </button>
      </form>

      {/* Confirmation dialog */}
      {showConfirm && recipientUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="mx-4 w-full max-w-md rounded-2xl bg-white p-6 shadow-xl animate-fade-in">
            <h3 className="text-lg font-semibold text-slate-900">Confirm Transfer</h3>
            <p className="mt-2 text-sm text-slate-600">
              You are about to send{' '}
              <span className="font-semibold text-slate-900">
                {parseFloat(amount).toLocaleString('en-US', { minimumFractionDigits: 2 })} KAL
              </span>{' '}
              to{' '}
              <span className="font-semibold text-slate-900">
                {recipientUser.displayName}
              </span>
              .
            </p>
            {message && (
              <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600 italic">
                &ldquo;{message}&rdquo;
              </p>
            )}
            {feeCalc && (
              <div className="mt-4">
                <FeeBreakdown
                  gross={feeCalc.gross}
                  feeRate={feeCalc.rate}
                  feeAmount={feeCalc.fee}
                  net={feeCalc.net}
                  variant="compact"
                  label={{ net: 'Recipient Gets' }}
                />
              </div>
            )}

            <div className="mt-6 flex gap-3">
              <button
                onClick={() => setShowConfirm(false)}
                disabled={submitting}
                className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={confirmSend}
                disabled={submitting}
                className="flex-1 rounded-xl bg-gradient-to-r from-accent-500 to-teal-500 px-4 py-2.5 text-sm font-semibold text-white transition-all hover:from-accent-600 hover:to-teal-600 disabled:opacity-50"
              >
                {submitting ? (
                  <span className="inline-flex items-center gap-2">
                    <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Sending...
                  </span>
                ) : (
                  'Confirm Send'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
