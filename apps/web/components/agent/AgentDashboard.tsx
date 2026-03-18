'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import {
  ArrowRight,
  Coins,
  History,
  Loader2,
  Send,
  ShoppingCart,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import AgentLimitsBanner from './AgentLimitsBanner';

/* ---------- types ---------- */
interface AgentStats {
  todayVolume: string;
  monthlyVolume: string;
  totalBalance: string;
  activeBeneficiaries: number;
}

interface AgentTransaction {
  id: string;
  type: string;
  amount: string;
  fee: string;
  net: string;
  beneficiaryName: string;
  recipientName: string;
  status: string;
  createdAt: string;
}

/* ---------- stat card ---------- */
function StatCard({
  title,
  value,
  icon: Icon,
  color,
  href,
}: {
  title: string;
  value: string | number;
  icon: React.ElementType;
  color: 'amber' | 'blue' | 'emerald' | 'indigo';
  href: string;
}) {
  const colorMap = {
    amber: 'bg-amber-50 text-amber-600',
    blue: 'bg-blue-50 text-blue-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    indigo: 'bg-indigo-50 text-indigo-600',
  };

  return (
    <Link
      href={href}
      className="group rounded-xl border border-gray-100 bg-white p-6 shadow-card transition-shadow hover:shadow-card-hover"
    >
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-gray-500">{title}</p>
          <p className="mt-2 text-2xl font-bold text-gray-900">{value}</p>
        </div>
        <div
          className={`flex h-10 w-10 items-center justify-center rounded-xl ${colorMap[color]}`}
        >
          <Icon className="h-5 w-5" />
        </div>
      </div>
      <div className="mt-4 flex items-center gap-1 text-xs font-medium text-gray-400 group-hover:text-amber-500">
        View details <ArrowRight className="h-3 w-3" />
      </div>
    </Link>
  );
}

/* ---------- quick action button ---------- */
function QuickAction({
  href,
  icon: Icon,
  label,
  description,
}: {
  href: string;
  icon: React.ElementType;
  label: string;
  description: string;
}) {
  return (
    <Link
      href={href}
      className="group flex items-center gap-4 rounded-xl border border-gray-100 bg-white p-4 shadow-card transition-all hover:border-amber-200 hover:shadow-card-hover"
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-md transition-transform group-hover:scale-105">
        <Icon className="h-5 w-5" />
      </div>
      <div className="flex-1">
        <p className="text-sm font-semibold text-gray-900">{label}</p>
        <p className="text-xs text-gray-500">{description}</p>
      </div>
      <ArrowRight className="h-4 w-4 text-gray-300 transition-colors group-hover:text-amber-500" />
    </Link>
  );
}

/* ---------- status badge ---------- */
const txStatusColors: Record<string, string> = {
  COMPLETED: 'bg-emerald-50 text-emerald-700',
  PENDING: 'bg-amber-50 text-amber-700',
  FAILED: 'bg-red-50 text-red-700',
};

/* ---------- main component ---------- */
export default function AgentDashboard({
  displayName,
}: {
  displayName: string;
}) {
  const statsQuery = useQuery<AgentStats>({
    queryKey: ['agent', 'stats'],
    queryFn: async () => {
      const res = await fetch('/api/agent/stats');
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Failed');
      return json.data;
    },
  });

  const transactionsQuery = useQuery<AgentTransaction[]>({
    queryKey: ['agent', 'transactions', 'recent'],
    queryFn: async () => {
      const res = await fetch('/api/agent/transactions?limit=10');
      const json = await res.json();
      if (!json.success) return [];
      return json.data ?? [];
    },
  });

  const stats = statsQuery.data;
  const transactions = transactionsQuery.data ?? [];

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-6 lg:p-8">
      {/* Welcome */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900 md:text-3xl">
          Hi, {displayName}!
        </h1>
        <p className="mt-1 text-sm text-gray-500">
          Your agent dashboard &mdash; manage your beneficiaries and bulk transactions.
        </p>
      </div>

      {/* Limits & Verification Banner */}
      <AgentLimitsBanner />

      {/* Stats Grid */}
      {statsQuery.isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-amber-500" />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Today's Volume"
            value={stats ? `${parseFloat(stats.todayVolume).toLocaleString()} KAL` : '--'}
            icon={TrendingUp}
            color="amber"
            href="/agent/send"
          />
          <StatCard
            title="Monthly Volume"
            value={stats ? `${parseFloat(stats.monthlyVolume).toLocaleString()} KAL` : '--'}
            icon={Coins}
            color="blue"
            href="/history"
          />
          <StatCard
            title="Total Balance"
            value={stats ? `${parseFloat(stats.totalBalance).toLocaleString()} KAL` : '--'}
            icon={Wallet}
            color="emerald"
            href="/wallet"
          />
          <StatCard
            title="Active Beneficiaries"
            value={stats?.activeBeneficiaries ?? '--'}
            icon={Users}
            color="indigo"
            href="/agent/beneficiaries"
          />
        </div>
      )}

      {/* Quick Actions + Recent Transactions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Quick Actions */}
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-gray-900">Quick Actions</h3>
          <div className="space-y-2">
            <QuickAction
              href="/agent/send"
              icon={Send}
              label="Send on Behalf"
              description="Send tokens for a beneficiary"
            />
            <QuickAction
              href="/agent/beneficiaries"
              icon={Users}
              label="Add Beneficiary"
              description="Register a new beneficiary"
            />
            <QuickAction
              href="/buy"
              icon={ShoppingCart}
              label="Buy Tokens (Bulk)"
              description="Purchase tokens in bulk"
            />
            <QuickAction
              href="/history"
              icon={History}
              label="View History"
              description="See all past transactions"
            />
          </div>
        </div>

        {/* Recent Agent Transactions */}
        <div className="lg:col-span-2 rounded-xl border border-gray-100 bg-white p-6 shadow-card">
          <h3 className="mb-4 text-sm font-semibold text-gray-900">
            Recent Agent Transactions
          </h3>

          {transactionsQuery.isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
            </div>
          ) : transactions.length === 0 ? (
            <p className="py-8 text-center text-sm text-gray-400">
              No agent transactions yet
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px]">
                <thead>
                  <tr className="border-b border-gray-100">
                    <th className="pb-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                      Beneficiary
                    </th>
                    <th className="pb-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                      Recipient
                    </th>
                    <th className="pb-3 text-right text-xs font-semibold uppercase tracking-wider text-gray-500">
                      Amount
                    </th>
                    <th className="pb-3 text-right text-xs font-semibold uppercase tracking-wider text-gray-500">
                      Fee
                    </th>
                    <th className="pb-3 text-center text-xs font-semibold uppercase tracking-wider text-gray-500">
                      Status
                    </th>
                    <th className="pb-3 text-right text-xs font-semibold uppercase tracking-wider text-gray-500">
                      Date
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {transactions.map((tx) => (
                    <tr
                      key={tx.id}
                      className="transition-colors hover:bg-gray-50/60"
                    >
                      <td className="py-3 pr-4">
                        <span className="text-sm font-medium text-gray-900">
                          {tx.beneficiaryName}
                        </span>
                      </td>
                      <td className="py-3 pr-4">
                        <span className="text-sm text-gray-600">
                          {tx.recipientName}
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-right">
                        <span className="text-sm font-semibold text-gray-900">
                          {parseFloat(tx.amount).toFixed(2)} KAL
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-right">
                        <span className="text-sm text-red-500">
                          -{parseFloat(tx.fee).toFixed(2)}
                        </span>
                      </td>
                      <td className="py-3 text-center">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                            txStatusColors[tx.status] || 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {tx.status}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <span className="whitespace-nowrap text-xs text-gray-500">
                          {new Date(tx.createdAt).toLocaleDateString()}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <Link
            href="/history"
            className="mt-4 flex items-center gap-1 text-sm font-medium text-amber-600 hover:text-amber-800"
          >
            View all transactions <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
