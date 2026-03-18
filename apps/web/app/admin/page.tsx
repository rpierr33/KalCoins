'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import {
  Users,
  Coins,
  ArrowDownToLine,
  Percent,
  Loader2,
  ArrowRight,
  TrendingUp,
  Briefcase,
  ShieldCheck,
} from 'lucide-react';

/* ---------- types ---------- */
interface DashboardStats {
  totalUsers: number;
  totalCirculation: string;
  pendingCashouts: number;
  platformFeeBalance: string;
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
  color: 'blue' | 'emerald' | 'amber' | 'indigo';
  href: string;
}) {
  const colorMap = {
    blue: 'bg-blue-50 text-blue-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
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
        <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${colorMap[color]}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
      <div className="mt-4 flex items-center gap-1 text-xs font-medium text-gray-400 group-hover:text-indigo-500">
        View details <ArrowRight className="h-3 w-3" />
      </div>
    </Link>
  );
}

/* ---------- quick links ---------- */
const quickLinks = [
  { label: 'Manage Users', href: '/admin/users', icon: Users },
  { label: 'Manage Agents', href: '/admin/agents', icon: Briefcase },
  { label: 'Mint Tokens', href: '/admin/mint', icon: Coins },
  { label: 'Review Cashouts', href: '/admin/cashouts', icon: ArrowDownToLine },
  { label: 'Fee Settings', href: '/admin/fees', icon: Percent },
];

/* ---------- page ---------- */
export default function AdminDashboardPage() {
  // Fetch stats from multiple endpoints
  const usersQuery = useQuery({
    queryKey: ['admin', 'users-count'],
    queryFn: async () => {
      const res = await fetch('/api/admin/users?limit=1');
      const json = await res.json();
      return json.meta?.total ?? 0;
    },
  });

  const cashoutsQuery = useQuery({
    queryKey: ['admin', 'pending-cashouts'],
    queryFn: async () => {
      const res = await fetch('/api/admin/cashouts?status=PENDING&limit=1');
      const json = await res.json();
      return json.meta?.total ?? 0;
    },
  });

  const ledgerQuery = useQuery({
    queryKey: ['admin', 'ledger-summary'],
    queryFn: async () => {
      const res = await fetch('/api/admin/ledger?limit=10&sortOrder=desc');
      const json = await res.json();
      return json.data ?? [];
    },
  });

  const agentStatsQuery = useQuery({
    queryKey: ['admin', 'agent-stats'],
    queryFn: async () => {
      const res = await fetch('/api/admin/agents/stats');
      const json = await res.json();
      if (!json.success) return { totalAgents: 0, pendingVerification: 0, totalVolume: '0' };
      return json.data;
    },
  });

  const isLoading = usersQuery.isLoading || cashoutsQuery.isLoading;

  const stats: DashboardStats = {
    totalUsers: (usersQuery.data as number) ?? 0,
    totalCirculation: '--',
    pendingCashouts: (cashoutsQuery.data as number) ?? 0,
    platformFeeBalance: '--',
  };

  const recentActivity = (ledgerQuery.data as any[]) ?? [];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Admin Dashboard</h1>
        <p className="mt-1 text-sm text-gray-500">Overview of the KalCoins platform</p>
      </div>

      {/* Stats grid */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-500" />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Total Users"
            value={stats.totalUsers.toLocaleString()}
            icon={Users}
            color="blue"
            href="/admin/users"
          />
          <StatCard
            title="Tokens in Circulation"
            value={stats.totalCirculation}
            icon={TrendingUp}
            color="emerald"
            href="/admin/ledger"
          />
          <StatCard
            title="Pending Cashouts"
            value={stats.pendingCashouts.toLocaleString()}
            icon={ArrowDownToLine}
            color="amber"
            href="/admin/cashouts"
          />
          <StatCard
            title="Platform Fee Balance"
            value={stats.platformFeeBalance}
            icon={Coins}
            color="indigo"
            href="/admin/fees"
          />
        </div>
      )}

      {/* Agent Stats Section */}
      <div className="rounded-xl border border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50 p-6 shadow-card">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100">
              <Briefcase className="h-4 w-4 text-amber-600" />
            </div>
            <h3 className="text-sm font-semibold text-gray-900">Agents</h3>
          </div>
          <Link
            href="/admin/agents"
            className="flex items-center gap-1 text-xs font-medium text-amber-600 hover:text-amber-800"
          >
            Manage Agents <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
        {agentStatsQuery.isLoading ? (
          <div className="flex items-center justify-center py-4">
            <Loader2 className="h-5 w-5 animate-spin text-amber-500" />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-lg bg-white/70 p-4">
              <p className="text-xs font-medium text-gray-500">Total Agents</p>
              <p className="mt-1 text-xl font-bold text-gray-900">
                {(agentStatsQuery.data as any)?.totalAgents?.toLocaleString() ?? 0}
              </p>
            </div>
            <div className="rounded-lg bg-white/70 p-4">
              <div className="flex items-center gap-1">
                <ShieldCheck className="h-3 w-3 text-amber-500" />
                <p className="text-xs font-medium text-gray-500">Pending Verification</p>
              </div>
              <p className="mt-1 text-xl font-bold text-amber-700">
                {(agentStatsQuery.data as any)?.pendingVerification?.toLocaleString() ?? 0}
              </p>
            </div>
            <div className="rounded-lg bg-white/70 p-4">
              <p className="text-xs font-medium text-gray-500">Total Agent Volume</p>
              <p className="mt-1 text-xl font-bold text-gray-900">
                {parseFloat((agentStatsQuery.data as any)?.totalVolume ?? '0').toLocaleString()} KAL
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Quick links and recent activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Quick Links */}
        <div className="rounded-xl border border-gray-100 bg-white p-6 shadow-card">
          <h3 className="mb-4 text-sm font-semibold text-gray-900">Quick Actions</h3>
          <div className="space-y-2">
            {quickLinks.map((link) => {
              const Icon = link.icon;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-gray-700 transition-colors hover:bg-indigo-50 hover:text-indigo-700"
                >
                  <Icon className="h-4 w-4" />
                  {link.label}
                </Link>
              );
            })}
          </div>
        </div>

        {/* Recent Activity */}
        <div className="lg:col-span-2 rounded-xl border border-gray-100 bg-white p-6 shadow-card">
          <h3 className="mb-4 text-sm font-semibold text-gray-900">Recent Ledger Activity</h3>

          {ledgerQuery.isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
            </div>
          ) : recentActivity.length === 0 ? (
            <p className="py-8 text-center text-sm text-gray-400">No recent activity</p>
          ) : (
            <div className="space-y-3">
              {recentActivity.slice(0, 8).map((entry: any) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between rounded-lg px-3 py-2 text-sm hover:bg-gray-50"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-gray-700">
                      {entry.transaction?.type ?? 'Unknown'} &middot;{' '}
                      {entry.description || entry.transaction?.description || '--'}
                    </p>
                    <p className="text-xs text-gray-400">
                      {new Date(entry.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <span
                    className={`ml-4 font-semibold ${
                      entry.entryType === 'CREDIT' ? 'text-accent' : 'text-destructive'
                    }`}
                  >
                    {entry.entryType === 'CREDIT' ? '+' : '-'}
                    {parseFloat(entry.amount).toFixed(2)} KLC
                  </span>
                </div>
              ))}
            </div>
          )}

          <Link
            href="/admin/ledger"
            className="mt-4 flex items-center gap-1 text-sm font-medium text-indigo-600 hover:text-indigo-800"
          >
            View full ledger <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
