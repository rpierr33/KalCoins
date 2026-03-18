'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import CashoutForm from '@/components/wallet/CashoutForm';
import type { CashoutRequestView } from '@kalcoins/shared';

function CashoutStatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
    APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    REJECTED: 'bg-red-50 text-red-700 border-red-200',
    PROCESSING: 'bg-blue-50 text-blue-700 border-blue-200',
    COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${
        styles[status] || 'bg-slate-50 text-slate-600 border-slate-200'
      }`}
    >
      {status.charAt(0) + status.slice(1).toLowerCase()}
    </span>
  );
}

export default function CashoutPage() {
  const [balance, setBalance] = useState('0');
  const [pendingCashouts, setPendingCashouts] = useState<CashoutRequestView[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [walletRes, historyRes] = await Promise.all([
          fetch('/api/wallet'),
          fetch('/api/wallet/history?type=CASHOUT&limit=10'),
        ]);

        const walletData = await walletRes.json();
        if (walletData.success) {
          setBalance(walletData.data.wallet.balance);
        }

        const historyData = await historyRes.json();
        if (historyData.success) {
          setPendingCashouts(historyData.data.entries || []);
        }
      } catch {
        // silent
      } finally {
        setLoading(false);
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
        <span className="font-medium text-slate-900">Cash Out</span>
      </nav>

      <div>
        <h1 className="text-2xl font-bold text-slate-900">Cash Out</h1>
        <p className="mt-1 text-sm text-slate-500">
          Redeem your KalCoins tokens for local currency.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Left - Cashout form */}
        <div className="lg:col-span-3">
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-card">
            <CashoutForm balance={balance} />
          </div>
        </div>

        {/* Right - Info + pending */}
        <div className="space-y-6 lg:col-span-2">
          {/* How it works */}
          <div className="rounded-xl border border-amber-100 bg-gradient-to-br from-amber-50 to-orange-50 p-5">
            <div className="flex items-center gap-2">
              <svg className="h-4 w-4 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <h4 className="text-sm font-semibold text-amber-800">Processing Time</h4>
            </div>
            <p className="mt-2 text-xs text-amber-700 leading-relaxed">
              Cashout requests are reviewed by our team, usually within 24-48 hours.
              Once approved, funds are sent to your registered payment method. You
              will be notified when your request is processed.
            </p>
          </div>

          {/* Pending cashouts */}
          <div className="rounded-xl border border-slate-200 bg-white shadow-card">
            <div className="border-b border-slate-100 px-5 py-3">
              <h3 className="text-sm font-semibold text-slate-900">Cashout Requests</h3>
            </div>

            {loading ? (
              <div className="flex items-center justify-center py-8">
                <svg className="h-5 w-5 animate-spin text-primary-500" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
              </div>
            ) : pendingCashouts.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center px-5">
                <svg className="h-8 w-8 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 18.75a60.07 60.07 0 0115.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 013 6h-.75m0 0v-.375c0-.621.504-1.125 1.125-1.125H20.25M2.25 6v9m18-10.5v.75c0 .414.336.75.75.75h.75m-1.5-1.5h.375c.621 0 1.125.504 1.125 1.125v9.75c0 .621-.504 1.125-1.125 1.125h-.375m1.5-1.5H21a.75.75 0 00-.75.75v.75m0 0H3.75m0 0h-.375a1.125 1.125 0 01-1.125-1.125V15m1.5 1.5v-.75A.75.75 0 003 15h-.75M15 10.5a3 3 0 11-6 0 3 3 0 016 0zm3 0h.008v.008H18V10.5zm-12 0h.008v.008H6V10.5z" />
                </svg>
                <p className="mt-2 text-xs text-slate-400">No cashout requests yet</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-50">
                {pendingCashouts.map((c: any) => (
                  <div key={c.id} className="px-5 py-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-slate-900">
                        {parseFloat(c.amount || c.grossTokenAmount || '0').toLocaleString('en-US', { minimumFractionDigits: 2 })} KAL
                      </span>
                      <CashoutStatusBadge status={c.status || 'PENDING'} />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {new Date(c.createdAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                    {c.localCurrencyEstimate && (
                      <p className="mt-0.5 text-xs text-slate-400">
                        Est. payout: {c.localCurrencyEstimate} {c.localCurrency}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
