'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getSocket } from '@/lib/socket-client';

interface BalanceCardProps {
  balance: string;
  usdEquivalent?: string;
  frozen?: string;
}

export default function BalanceCard({ balance, usdEquivalent, frozen }: BalanceCardProps) {
  const [currentBalance, setCurrentBalance] = useState(balance);
  const [animating, setAnimating] = useState(false);

  useEffect(() => {
    const socket = getSocket();

    const handleWalletUpdate = (data: { newBalance: string }) => {
      setAnimating(true);
      setCurrentBalance(data.newBalance);
      setTimeout(() => setAnimating(false), 600);
    };

    socket.on('wallet:updated', handleWalletUpdate);
    return () => {
      socket.off('wallet:updated', handleWalletUpdate);
    };
  }, []);

  useEffect(() => {
    setCurrentBalance(balance);
  }, [balance]);

  const formattedBalance = parseFloat(currentBalance).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  const formattedUsd = usdEquivalent
    ? parseFloat(usdEquivalent).toLocaleString('en-US', {
        style: 'currency',
        currency: 'USD',
      })
    : null;

  return (
    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary-500 via-primary-600 to-indigo-700 p-6 md:p-8 text-white shadow-glow">
      {/* Background decorative circles */}
      <div className="absolute -right-8 -top-8 h-40 w-40 rounded-full bg-white/5" />
      <div className="absolute -bottom-12 -left-12 h-56 w-56 rounded-full bg-white/5" />
      <div className="absolute right-16 bottom-4 h-20 w-20 rounded-full bg-white/10" />

      <div className="relative z-10">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-blue-100">Your Balance</p>
            <p
              className={`mt-2 text-4xl font-bold tracking-tight transition-transform duration-300 ${
                animating ? 'scale-105' : 'scale-100'
              }`}
            >
              {formattedBalance}
              <span className="ml-2 text-lg font-normal text-blue-200">KAL</span>
            </p>
            {formattedUsd && (
              <p className="mt-1 text-sm text-blue-200">
                &asymp; {formattedUsd} USD
              </p>
            )}
          </div>

          {/* Sparkline placeholder */}
          <div className="hidden md:flex flex-col items-end gap-1">
            <div className="flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-xs font-medium backdrop-blur-sm">
              <svg className="h-3 w-3 text-emerald-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
              </svg>
              <span className="text-emerald-200">Active</span>
            </div>
            {/* Mini trend bars */}
            <div className="flex items-end gap-0.5 mt-2">
              {[40, 55, 35, 60, 50, 70, 65].map((h, i) => (
                <div
                  key={i}
                  className="w-1.5 rounded-full bg-white/25"
                  style={{ height: `${h * 0.4}px` }}
                />
              ))}
            </div>
          </div>
        </div>

        {frozen && parseFloat(frozen) > 0 && (
          <p className="mt-2 text-xs text-blue-200">
            Frozen: {parseFloat(frozen).toLocaleString('en-US', { minimumFractionDigits: 2 })} KAL
          </p>
        )}

        <div className="mt-6 flex items-center gap-3">
          <Link
            href="/buy"
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-primary-600 shadow-md transition hover:bg-blue-50 hover:shadow-lg"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            Add Tokens
          </Link>
          <Link
            href="/wallet"
            className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/25"
          >
            View Wallet
          </Link>
        </div>
      </div>
    </div>
  );
}
