'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import TradeForm from '@/components/wallet/TradeForm';

interface RecentTrade {
  id: string;
  entryType: string;
  amount: string;
  description?: string | null;
  transactionDescription?: string;
  createdAt: string;
}

export default function TradePage() {
  const [balance, setBalance] = useState('0');
  const [recentTrades, setRecentTrades] = useState<RecentTrade[]>([]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [walletRes, historyRes] = await Promise.all([
          fetch('/api/wallet'),
          fetch('/api/wallet/history?type=TRADE&limit=10'),
        ]);

        const walletData = await walletRes.json();
        if (walletData.success) {
          setBalance(walletData.data.wallet.balance);
        }

        const historyData = await historyRes.json();
        if (historyData.success) {
          setRecentTrades(historyData.data.entries || []);
        }
      } catch {
        // silent
      }
    };
    fetchData();
  }, []);

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6 lg:p-8">
      {/* Breadcrumb */}
      <nav className="flex items-center gap-2 text-sm text-slate-500">
        <Link href="/dashboard" className="hover:text-primary-600 transition-colors">
          Dashboard
        </Link>
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
        </svg>
        <span className="font-medium text-slate-900">Send Tokens</span>
      </nav>

      <div>
        <h1 className="text-2xl font-bold text-slate-900">Send Tokens</h1>
        <p className="mt-1 text-sm text-slate-500">
          Transfer KalCoins to another user instantly.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Left - Trade form */}
        <div className="lg:col-span-3">
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-card">
            <TradeForm balance={balance} />
          </div>
        </div>

        {/* Right - Recent trades */}
        <div className="space-y-6 lg:col-span-2">
          {/* Tips */}
          <div className="rounded-xl border border-emerald-100 bg-gradient-to-br from-emerald-50 to-teal-50 p-5">
            <div className="flex items-center gap-2">
              <svg className="h-4 w-4 text-accent-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
              </svg>
              <h4 className="text-sm font-semibold text-accent-800">Safe Transfers</h4>
            </div>
            <p className="mt-2 text-xs text-accent-700 leading-relaxed">
              All transfers are recorded on the KalCoins ledger. Tokens are
              transferred instantly and cannot be reversed. Please verify the
              recipient before confirming.
            </p>
          </div>

          {/* Recent trades */}
          <div className="rounded-xl border border-slate-200 bg-white shadow-card">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
              <h3 className="text-sm font-semibold text-slate-900">Recent Trades</h3>
              <Link
                href="/history"
                className="text-xs font-medium text-primary-600 hover:text-primary-700"
              >
                View all
              </Link>
            </div>

            {recentTrades.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center px-5">
                <svg className="h-8 w-8 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5" />
                </svg>
                <p className="mt-2 text-xs text-slate-400">No trades yet</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-50">
                {recentTrades.map((trade) => {
                  const amount = parseFloat(trade.amount);
                  const isCredit = trade.entryType === 'CREDIT';

                  return (
                    <div key={trade.id} className="flex items-center justify-between px-5 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {trade.transactionDescription || trade.description || 'Token Trade'}
                        </p>
                        <p className="text-xs text-slate-500">
                          {new Date(trade.createdAt).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                      </div>
                      <span
                        className={`text-sm font-semibold ${
                          isCredit ? 'text-emerald-600' : 'text-slate-900'
                        }`}
                      >
                        {isCredit ? '+' : '-'}
                        {amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
