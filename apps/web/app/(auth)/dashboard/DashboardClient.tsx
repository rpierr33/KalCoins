'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import BalanceCard from '@/components/dashboard/BalanceCard';
import QuickActions from '@/components/dashboard/QuickActions';
import RecentActivity from '@/components/dashboard/RecentActivity';
import OnlineUsers from '@/components/dashboard/OnlineUsers';
import { getSocket } from '@/lib/socket-client';

interface WalletData {
  wallet: {
    id: string;
    balance: string;
    frozen: string;
    updatedAt: string;
  };
  recentActivity: any[];
}

interface DashboardClientProps {
  displayName: string;
  walletData: WalletData | null;
}

const CURRENCIES = [
  { code: 'USD', name: 'US Dollar', flag: '\u{1F1FA}\u{1F1F8}' },
  { code: 'EUR', name: 'Euro', flag: '\u{1F1EA}\u{1F1FA}' },
  { code: 'GBP', name: 'British Pound', flag: '\u{1F1EC}\u{1F1E7}' },
  { code: 'CAD', name: 'Canadian Dollar', flag: '\u{1F1E8}\u{1F1E6}' },
  { code: 'HTG', name: 'Haitian Gourde', flag: '\u{1F1ED}\u{1F1F9}' },
  { code: 'NGN', name: 'Nigerian Naira', flag: '\u{1F1F3}\u{1F1EC}' },
];

function ExchangeRateWidget() {
  const [currency, setCurrency] = useState('USD');
  const [rate, setRate] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchRate = async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/fx/rates?currency=${currency}`);
        const data = await res.json();
        if (data.success && data.data?.rate) {
          setRate(data.data.rate);
        }
      } catch {
        setRate(null);
      } finally {
        setLoading(false);
      }
    };
    fetchRate();
  }, [currency]);

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-card">
      <div className="border-b border-slate-100 px-5 py-4">
        <h3 className="text-base font-semibold text-slate-900">Exchange Rate</h3>
      </div>
      <div className="p-5 space-y-4">
        <select
          value={currency}
          onChange={(e) => setCurrency(e.target.value)}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
        >
          {CURRENCIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.flag} {c.code} - {c.name}
            </option>
          ))}
        </select>

        <div className="rounded-lg bg-gradient-to-r from-blue-50 to-indigo-50 p-4 text-center">
          {loading ? (
            <div className="flex items-center justify-center py-2">
              <svg className="h-5 w-5 animate-spin text-primary-500" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            </div>
          ) : rate ? (
            <>
              <p className="text-xs text-slate-500">1 {currency} =</p>
              <p className="mt-1 text-2xl font-bold text-primary-700">
                {parseFloat(rate).toFixed(4)}
              </p>
              <p className="text-xs text-slate-500">KAL tokens</p>
            </>
          ) : (
            <p className="text-sm text-slate-400">Rate unavailable</p>
          )}
        </div>

        <Link
          href="/buy"
          className="block w-full rounded-lg bg-primary-500 px-4 py-2.5 text-center text-sm font-semibold text-white transition hover:bg-primary-600"
        >
          Buy Tokens
        </Link>
      </div>
    </div>
  );
}

function QuickSendSection() {
  const [recentRecipients, setRecentRecipients] = useState<
    { userId: string; displayName: string; username: string }[]
  >([]);

  useEffect(() => {
    // Fetch recent trade recipients
    const fetchRecent = async () => {
      try {
        const res = await fetch('/api/wallet/history?type=TRADE_SEND&limit=5');
        const data = await res.json();
        if (data.success && data.data?.entries) {
          // Deduplicate recipients
          const seen = new Set<string>();
          const recipients: { userId: string; displayName: string; username: string }[] = [];
          for (const entry of data.data.entries) {
            if (entry.recipientId && !seen.has(entry.recipientId)) {
              seen.add(entry.recipientId);
              recipients.push({
                userId: entry.recipientId,
                displayName: entry.recipientName || 'User',
                username: entry.recipientUsername || '',
              });
            }
          }
          setRecentRecipients(recipients);
        }
      } catch {
        // silent
      }
    };
    fetchRecent();
  }, []);

  const colors = [
    'bg-primary-100 text-primary-700',
    'bg-accent-100 text-accent-700',
    'bg-amber-100 text-amber-700',
    'bg-purple-100 text-purple-700',
    'bg-rose-100 text-rose-700',
  ];

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
      <h3 className="mb-4 text-base font-semibold text-slate-900">Quick Send</h3>
      <div className="flex gap-4 overflow-x-auto pb-2">
        {/* New contact button */}
        <Link
          href="/trade"
          className="flex shrink-0 flex-col items-center gap-2"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-dashed border-slate-300 text-slate-400 transition hover:border-primary-400 hover:text-primary-500">
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
          </div>
          <span className="text-xs text-slate-500">New</span>
        </Link>

        {recentRecipients.map((r, i) => {
          const initials = r.displayName
            .split(' ')
            .map((n) => n[0])
            .join('')
            .toUpperCase()
            .slice(0, 2);

          return (
            <Link
              key={r.userId}
              href={`/trade?recipient=${r.userId}`}
              className="flex shrink-0 flex-col items-center gap-2"
            >
              <div
                className={`flex h-12 w-12 items-center justify-center rounded-full text-sm font-semibold ${colors[i % colors.length]}`}
              >
                {initials}
              </div>
              <span className="max-w-[56px] truncate text-xs text-slate-600">
                {r.displayName.split(' ')[0]}
              </span>
            </Link>
          );
        })}

        {recentRecipients.length === 0 && (
          <p className="py-2 text-sm text-slate-400">
            Send tokens to see recent contacts here
          </p>
        )}
      </div>
    </div>
  );
}

export default function DashboardClient({
  displayName,
  walletData,
}: DashboardClientProps) {
  const balance = walletData?.wallet?.balance || '0';
  const frozen = walletData?.wallet?.frozen || '0';
  const recentActivity = walletData?.recentActivity || [];

  // Calculate approximate USD equivalent (1:1 for now, updated by FX)
  const usdEquivalent = balance;

  useEffect(() => {
    const socket = getSocket();
    if (!socket.connected) {
      socket.connect();
    }
    socket.emit('presence:ping');

    return () => {
      // Don't disconnect on unmount - socket is shared
    };
  }, []);

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-6 lg:p-8">
      {/* Welcome */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900 md:text-3xl">
          Hi, {displayName}!
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Here&apos;s what&apos;s happening with your KalCoins today.
        </p>
      </div>

      {/* Balance card */}
      <BalanceCard
        balance={balance}
        usdEquivalent={usdEquivalent}
        frozen={frozen}
      />

      {/* Quick Actions */}
      <QuickActions />

      {/* Two-column layout */}
      <div className="grid gap-6 lg:grid-cols-5">
        {/* Left column - 3/5 */}
        <div className="space-y-6 lg:col-span-3">
          <QuickSendSection />
          <RecentActivity entries={recentActivity} />
        </div>

        {/* Right column - 2/5 */}
        <div className="space-y-6 lg:col-span-2">
          <ExchangeRateWidget />
          <OnlineUsers />
        </div>
      </div>
    </div>
  );
}
