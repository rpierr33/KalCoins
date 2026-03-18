'use client';

import { useCallback, useEffect, useState } from 'react';
import FeeBreakdown from './FeeBreakdown';

interface CashoutFormProps {
  balance: string;
  preferredCurrency?: string;
}

export default function CashoutForm({ balance, preferredCurrency = 'USD' }: CashoutFormProps) {
  const [amount, setAmount] = useState('');
  const [feeCalc, setFeeCalc] = useState<{ gross: string; fee: string; net: string; rate: string } | null>(null);
  const [fxRate, setFxRate] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Fetch FX rate
  useEffect(() => {
    const fetchRate = async () => {
      try {
        const res = await fetch(`/api/fx/rates?currency=${preferredCurrency}`);
        const data = await res.json();
        if (data.success && data.data?.rate) {
          setFxRate(parseFloat(data.data.rate));
        }
      } catch {
        // silent
      }
    };
    fetchRate();
  }, [preferredCurrency]);

  // Calculate fees
  useEffect(() => {
    if (!amount || parseFloat(amount) <= 0) {
      setFeeCalc(null);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const res = await fetch('/api/tokens/cashout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            amount: parseFloat(amount),
            dryRun: true,
          }),
        });
        const data = await res.json();
        if (data.success) {
          setFeeCalc(data.data);
        }
      } catch {
        // silent
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [amount]);

  const netTokens = feeCalc ? parseFloat(feeCalc.net) : 0;
  const localEstimate = fxRate && netTokens > 0 ? netTokens / fxRate : 0;

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!amount || parseFloat(amount) <= 0) {
        setError('Please enter a valid amount');
        return;
      }
      if (parseFloat(amount) > parseFloat(balance)) {
        setError('Insufficient balance');
        return;
      }

      setSubmitting(true);
      setError('');
      setSuccess('');

      try {
        const res = await fetch('/api/tokens/cashout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            amount: parseFloat(amount),
          }),
        });

        const data = await res.json();
        if (data.success) {
          setSuccess('Cashout request submitted! You will receive funds after admin approval.');
          setAmount('');
          setFeeCalc(null);
        } else {
          setError(data.error || 'Failed to submit cashout request');
        }
      } catch {
        setError('Something went wrong. Please try again.');
      } finally {
        setSubmitting(false);
      }
    },
    [amount, balance]
  );

  const quickAmounts = [100, 500, 1000, 5000];

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Amount input */}
      <div>
        <label className="mb-1.5 block text-sm font-medium text-slate-700">
          Amount to Cash Out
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
              setSuccess('');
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

      {/* Quick amount buttons */}
      <div className="flex flex-wrap gap-2">
        {quickAmounts.map((qa) => (
          <button
            key={qa}
            type="button"
            onClick={() => {
              setAmount(qa.toString());
              setError('');
              setSuccess('');
            }}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              amount === qa.toString()
                ? 'border-primary-300 bg-primary-50 text-primary-700'
                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
            }`}
          >
            {qa.toLocaleString()} KAL
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            setAmount(balance);
            setError('');
            setSuccess('');
          }}
          className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-700 transition-colors hover:bg-amber-100"
        >
          Max
        </button>
      </div>

      {/* Fee breakdown */}
      {feeCalc && (
        <FeeBreakdown
          gross={feeCalc.gross}
          feeRate={feeCalc.rate}
          feeAmount={feeCalc.fee}
          net={feeCalc.net}
          label={{
            gross: 'Gross Tokens',
            fee: 'Cashout Fee',
            net: 'Net Tokens Redeemed',
          }}
        />
      )}

      {/* Payout estimate */}
      {localEstimate > 0 && (
        <div className="rounded-xl border border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50 p-4">
          <p className="text-xs font-medium text-emerald-600">Estimated Payout</p>
          <p className="mt-1 text-2xl font-bold text-emerald-700">
            {localEstimate.toLocaleString('en-US', {
              style: 'currency',
              currency: preferredCurrency,
              minimumFractionDigits: 2,
            })}
          </p>
          <p className="mt-0.5 text-xs text-emerald-500">
            Rate: 1 KAL = {fxRate ? (1 / fxRate).toFixed(4) : '...'} {preferredCurrency}
          </p>
        </div>
      )}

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
        disabled={submitting || !amount || parseFloat(amount || '0') <= 0}
        className="w-full rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-6 py-3.5 text-sm font-semibold text-white shadow-md transition-all hover:from-amber-600 hover:to-orange-600 hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-amber-500/50 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {submitting ? (
          <span className="inline-flex items-center gap-2">
            <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            Submitting...
          </span>
        ) : (
          'Request Cash Out'
        )}
      </button>
    </form>
  );
}
