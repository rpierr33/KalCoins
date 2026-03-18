'use client';

import { useQuery } from '@tanstack/react-query';
import { Loader2, Coins } from 'lucide-react';
import { MintForm } from '@/components/admin/MintForm';

/* ---------- types ---------- */
interface LedgerEntry {
  id: string;
  entryType: string;
  amount: string;
  description: string;
  createdAt: string;
  transaction: {
    id: string;
    type: string;
    description: string;
  };
}

/* ---------- page ---------- */
export default function AdminMintPage() {
  // Fetch recent mint transactions from ledger
  const mintsQuery = useQuery({
    queryKey: ['admin', 'recent-mints'],
    queryFn: async () => {
      const res = await fetch('/api/admin/ledger?limit=20&sortOrder=desc');
      const json = await res.json();
      if (!json.success) throw new Error('Failed to fetch');
      // Filter for MINT type transactions
      return (json.data as LedgerEntry[]).filter(
        (e) => e.transaction.type === 'MINT',
      );
    },
  });

  const recentMints = mintsQuery.data ?? [];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Mint Tokens</h1>
        <p className="mt-1 text-sm text-gray-500">
          Create new KLC tokens and add them to the platform reserve
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Mint form */}
        <MintForm />

        {/* Reserve balance card */}
        <div className="rounded-xl border border-gray-100 bg-white p-6 shadow-card">
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Coins className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-gray-900">Platform Reserve</h3>
              <p className="text-xs text-gray-500">Current token reserve balance</p>
            </div>
          </div>
          <p className="text-3xl font-bold text-gray-900">--</p>
          <p className="mt-1 text-xs text-gray-400">
            Reserve balance is updated after each mint operation
          </p>
        </div>
      </div>

      {/* Recent mints table */}
      <div className="rounded-xl border border-gray-100 bg-white shadow-card">
        <div className="border-b border-gray-50 px-6 py-4">
          <h3 className="text-sm font-semibold text-gray-900">Recent Mints</h3>
        </div>

        {mintsQuery.isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
          </div>
        ) : recentMints.length === 0 ? (
          <div className="py-12 text-center text-sm text-gray-400">No mint operations yet</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-gray-50 bg-gray-50/50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                    Date
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                    Amount
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                    Description
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                    Transaction ID
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {recentMints.map((entry) => (
                  <tr key={entry.id} className="hover:bg-gray-50/50">
                    <td className="whitespace-nowrap px-6 py-3 text-sm text-gray-500">
                      {new Date(entry.createdAt).toLocaleString()}
                    </td>
                    <td className="px-6 py-3 text-sm font-semibold text-accent">
                      +{parseFloat(entry.amount).toFixed(2)} KLC
                    </td>
                    <td className="px-6 py-3 text-sm text-gray-700">
                      {entry.description || entry.transaction.description}
                    </td>
                    <td className="px-6 py-3 font-mono text-xs text-gray-400">
                      {entry.transaction.id.slice(0, 12)}...
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
