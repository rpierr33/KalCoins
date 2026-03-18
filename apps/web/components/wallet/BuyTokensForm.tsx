'use client';

import { useCallback, useEffect, useState } from 'react';
import FeeBreakdown from './FeeBreakdown';

const CURRENCIES = [
  { code: 'USD', name: 'US Dollar', flag: '🇺🇸' },
  { code: 'EUR', name: 'Euro', flag: '🇪🇺' },
  { code: 'GBP', name: 'British Pound', flag: '🇬🇧' },
  { code: 'CAD', name: 'Canadian Dollar', flag: '🇨🇦' },
  { code: 'HTG', name: 'Haitian Gourde', flag: '🇭🇹' },
  { code: 'NGN', name: 'Nigerian Naira', flag: '🇳🇬' },
  { code: 'KES', name: 'Kenyan Shilling', flag: '🇰🇪' },
  { code: 'GHS', name: 'Ghanaian Cedi', flag: '🇬🇭' },
];

interface FxRate {
  rate: string;
  source: string;
  fetchedAt: string;
}

interface FeeCalc {
  gross: string;
  fee: string;
  net: string;
  rate: string;
}

export default function BuyTokensForm({
  preferredCurrency = 'USD',
}: {
  preferredCurrency?: string;
}) {
  const [inputMode, setInputMode] = useState<'tokens' | 'currency'>('currency');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState(preferredCurrency);
  const [fxRate, setFxRate] = useState<FxRate | null>(null);
  const [feeCalc, setFeeCalc] = useState<FeeCalc | null>(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Fetch FX rate when currency changes
  useEffect(() => {
    const fetchRate = async () => {
      try {
        const res = await fetch(`/api/fx/rates?currency=${currency}`);
        const data = await res.json();
        if (data.success) {
          setFxRate(data.data);
        }
      } catch {
        // Silently fail, rate display will be empty
      }
    };
    fetchRate();
  }, [currency]);

  // Calculate fee breakdown when amount or rate changes
  useEffect(() => {
    if (!amount || parseFloat(amount) <= 0 || !fxRate) {
      setFeeCalc(null);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const res = await fetch('/api/tokens/buy', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            amount: parseFloat(amount),
            currency,
            mode: inputMode,
            dryRun: true,
          }),
        });
        const data = await res.json();
        if (data.success) {
          setFeeCalc(data.data);
        }
      } catch {
        // Fee calc failed silently
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [amount, currency, inputMode, fxRate]);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!amount || parseFloat(amount) <= 0) {
        setError('Please enter a valid amount');
        return;
      }

      setSubmitting(true);
      setError('');

      try {
        const res = await fetch('/api/payments/create-session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            amount: parseFloat(amount),
            currency,
            mode: inputMode,
          }),
        });

        const data = await res.json();
        if (data.success && data.data?.url) {
          window.location.href = data.data.url;
        } else {
          setError(data.error || 'Failed to create payment session');
        }
      } catch {
        setError('Something went wrong. Please try again.');
      } finally {
        setSubmitting(false);
      }
    },
    [amount, currency, inputMode]
  );

  const rateDisplay = fxRate
    ? `1 ${currency} = ${parseFloat(fxRate.rate).toFixed(4)} KAL`
    : null;

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Input mode toggle */}
      <div className="flex rounded-lg bg-slate-100 p-1">
        <button
          type="button"
          onClick={() => setInputMode('currency')}
          className={`flex-1 rounded-md px-3 py-2 text-sm font-medium transition-all ${
            inputMode === 'currency'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          Pay in Currency
        </button>
        <button
          type="button"
          onClick={() => setInputMode('tokens')}
          className={`flex-1 rounded-md px-3 py-2 text-sm font-medium transition-all ${
            inputMode === 'tokens'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          Buy Exact Tokens
        </button>
      </div>

      {/* Currency selector */}
      <div>
        <label className="mb-1.5 block text-sm font-medium text-slate-700">
          Currency
        </label>
        <select
          value={currency}
          onChange={(e) => setCurrency(e.target.value)}
          className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 shadow-sm transition-colors focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
        >
          {CURRENCIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.flag} {c.code} - {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* Amount input */}
      <div>
        <label className="mb-1.5 block text-sm font-medium text-slate-700">
          {inputMode === 'currency' ? `Amount (${currency})` : 'Tokens to Buy'}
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
            placeholder={inputMode === 'currency' ? '0.00' : '0'}
            className="w-full rounded-lg border border-slate-300 bg-white py-3 pl-4 pr-16 text-lg font-semibold text-slate-900 shadow-sm transition-colors focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
          />
          <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-medium text-slate-400">
            {inputMode === 'currency' ? currency : 'KAL'}
          </span>
        </div>
      </div>

      {/* FX rate */}
      {rateDisplay && (
        <div className="flex items-center gap-2 rounded-lg bg-blue-50 px-4 py-2.5">
          <svg className="h-4 w-4 text-primary-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5" />
          </svg>
          <span className="text-sm font-medium text-primary-700">{rateDisplay}</span>
        </div>
      )}

      {/* Fee breakdown */}
      {feeCalc && (
        <FeeBreakdown
          gross={feeCalc.gross}
          feeRate={feeCalc.rate}
          feeAmount={feeCalc.fee}
          net={feeCalc.net}
          label={{
            gross: 'Gross Tokens',
            net: 'Net Tokens You Receive',
          }}
        />
      )}

      {/* Error */}
      {error && (
        <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700 border border-red-200">
          {error}
        </div>
      )}

      {/* Submit */}
      <button
        type="submit"
        disabled={submitting || !amount || parseFloat(amount || '0') <= 0}
        className="w-full rounded-xl bg-gradient-to-r from-primary-500 to-primary-600 px-6 py-3.5 text-sm font-semibold text-white shadow-md transition-all hover:from-primary-600 hover:to-primary-700 hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-primary-500/50 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {submitting ? (
          <span className="inline-flex items-center gap-2">
            <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            Processing...
          </span>
        ) : (
          'Buy Tokens'
        )}
      </button>
    </form>
  );
}
