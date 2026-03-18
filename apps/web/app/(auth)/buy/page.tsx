'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import BuyTokensForm from '@/components/wallet/BuyTokensForm';
import type { TokenPurchaseView } from '@kalcoins/shared';

export default function BuyPage() {
  const [recentPurchases, setRecentPurchases] = useState<TokenPurchaseView[]>([]);

  useEffect(() => {
    const fetchRecent = async () => {
      try {
        const res = await fetch('/api/wallet/history?type=PURCHASE&limit=5');
        const data = await res.json();
        if (data.success && data.data?.entries) {
          setRecentPurchases(data.data.entries);
        }
      } catch {
        // silent
      }
    };
    fetchRecent();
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
        <span className="font-medium text-slate-900">Buy Tokens</span>
      </nav>

      <div>
        <h1 className="text-2xl font-bold text-slate-900">Buy Tokens</h1>
        <p className="mt-1 text-sm text-slate-500">
          Purchase KalCoins tokens using your local currency.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Left - Buy Form */}
        <div className="lg:col-span-3">
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-card">
            <BuyTokensForm />
          </div>
        </div>

        {/* Right - Info */}
        <div className="space-y-6 lg:col-span-2">
          {/* Purchase info */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
            <h3 className="text-base font-semibold text-slate-900">How It Works</h3>
            <div className="mt-4 space-y-3">
              <div className="flex items-start gap-3">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-50 text-xs font-bold text-primary-600">
                  1
                </div>
                <div>
                  <p className="text-sm font-medium text-slate-900">Choose amount</p>
                  <p className="text-xs text-slate-500">Enter how much you want to buy in tokens or your local currency.</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-50 text-xs font-bold text-primary-600">
                  2
                </div>
                <div>
                  <p className="text-sm font-medium text-slate-900">Secure payment</p>
                  <p className="text-xs text-slate-500">Pay securely via Stripe with your card or preferred method.</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent-50 text-xs font-bold text-accent-600">
                  3
                </div>
                <div>
                  <p className="text-sm font-medium text-slate-900">Receive tokens</p>
                  <p className="text-xs text-slate-500">Tokens are credited instantly to your wallet after payment.</p>
                </div>
              </div>
            </div>
          </div>

          {/* Fee info */}
          <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-5">
            <div className="flex items-center gap-2">
              <svg className="h-4 w-4 text-primary-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M11.25 11.25l.041-.02a.75.75 0 011.063.852l-.708 2.836a.75.75 0 001.063.853l.041-.021M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9-3.75h.008v.008H12V8.25z" />
              </svg>
              <h4 className="text-sm font-semibold text-primary-800">About Fees</h4>
            </div>
            <p className="mt-2 text-xs text-primary-700 leading-relaxed">
              A small platform fee is applied to every purchase. The fee covers
              payment processing and platform maintenance. The exact fee rate is
              shown in the breakdown before you confirm.
            </p>
          </div>

          {/* Recent purchases */}
          {recentPurchases.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white shadow-card">
              <div className="border-b border-slate-100 px-5 py-3">
                <h3 className="text-sm font-semibold text-slate-900">Recent Purchases</h3>
              </div>
              <div className="divide-y divide-slate-50">
                {recentPurchases.map((p: any) => (
                  <div key={p.id} className="flex items-center justify-between px-5 py-3">
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        +{parseFloat(p.amount || p.netTokensReceived || '0').toLocaleString('en-US', { minimumFractionDigits: 2 })} KAL
                      </p>
                      <p className="text-xs text-slate-500">
                        {new Date(p.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                      </p>
                    </div>
                    <span className="inline-flex items-center rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-xs font-medium text-emerald-700">
                      Completed
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
