'use client';

import { useState, Fragment } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

/* ---------- types ---------- */
interface LedgerEntry {
  id: string;
  entryType: string;
  amount: string;
  balanceBefore: string;
  balanceAfter: string;
  walletId: string | null;
  userId: string | null;
  systemAccountId: string | null;
  description: string;
  createdAt: string;
  user: {
    id: string;
    email: string;
    displayName: string;
  } | null;
  transaction: {
    id: string;
    type: string;
    status: string;
    description: string;
    referenceId: string | null;
    referenceType: string | null;
    createdAt: string;
  };
}

interface LedgerExplorerProps {
  entries: LedgerEntry[];
}

/* ---------- helpers ---------- */
const typeBadge: Record<string, string> = {
  CREDIT: 'bg-accent-50 text-accent-700',
  DEBIT: 'bg-red-50 text-red-700',
};

const txTypeBadge: Record<string, string> = {
  PURCHASE: 'bg-blue-50 text-blue-700',
  TRADE: 'bg-violet-50 text-violet-700',
  CASHOUT: 'bg-amber-50 text-amber-700',
  MINT: 'bg-emerald-50 text-emerald-700',
  FEE: 'bg-gray-100 text-gray-600',
};

/* ---------- component ---------- */
export function LedgerExplorer({ entries }: LedgerExplorerProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (entries.length === 0) {
    return <div className="py-12 text-center text-sm text-gray-400">No ledger entries found</div>;
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-gray-100 bg-white shadow-card">
      <table className="w-full min-w-[900px]">
        <thead className="border-b border-gray-50 bg-gray-50/50">
          <tr>
            <th className="w-8 px-2 py-3" />
            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
              Date
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
              Transaction
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
              Account
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
              Type
            </th>
            <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-gray-500">
              Amount
            </th>
            <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-gray-500">
              Balance After
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-50">
          {entries.map((entry) => {
            const isExpanded = expandedId === entry.id;

            return (
              <Fragment key={entry.id}>
                <tr
                  className="cursor-pointer hover:bg-gray-50/50"
                  onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                >
                  <td className="px-2 py-3 text-gray-400">
                    {isExpanded ? (
                      <ChevronDown className="h-4 w-4" />
                    ) : (
                      <ChevronRight className="h-4 w-4" />
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-500">
                    {new Date(entry.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                        txTypeBadge[entry.transaction.type] ?? 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {entry.transaction.type}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-700">
                    {entry.user?.displayName ?? (entry.systemAccountId ? 'System' : '--')}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                        typeBadge[entry.entryType] ?? 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {entry.entryType}
                    </span>
                  </td>
                  <td
                    className={`px-4 py-3 text-right text-sm font-semibold ${
                      entry.entryType === 'CREDIT' ? 'text-accent' : 'text-destructive'
                    }`}
                  >
                    {entry.entryType === 'CREDIT' ? '+' : '-'}
                    {parseFloat(entry.amount).toFixed(4)} KLC
                  </td>
                  <td className="px-4 py-3 text-right text-sm text-gray-700">
                    {parseFloat(entry.balanceAfter).toFixed(4)} KLC
                  </td>
                </tr>

                {isExpanded && (
                  <tr>
                    <td colSpan={7} className="bg-gray-50/30 px-8 py-4">
                      <div className="grid grid-cols-2 gap-4 text-sm lg:grid-cols-4">
                        <div>
                          <span className="text-xs text-gray-400">Transaction ID</span>
                          <p className="font-mono text-xs text-gray-700">{entry.transaction.id}</p>
                        </div>
                        <div>
                          <span className="text-xs text-gray-400">Status</span>
                          <p className="text-gray-700">{entry.transaction.status}</p>
                        </div>
                        <div>
                          <span className="text-xs text-gray-400">Balance Before</span>
                          <p className="text-gray-700">
                            {parseFloat(entry.balanceBefore).toFixed(4)} KLC
                          </p>
                        </div>
                        <div>
                          <span className="text-xs text-gray-400">Description</span>
                          <p className="text-gray-700">
                            {entry.description || entry.transaction.description || '--'}
                          </p>
                        </div>
                        {entry.transaction.referenceId && (
                          <div>
                            <span className="text-xs text-gray-400">Reference</span>
                            <p className="font-mono text-xs text-gray-700">
                              {entry.transaction.referenceType}: {entry.transaction.referenceId}
                            </p>
                          </div>
                        )}
                        {entry.user && (
                          <div>
                            <span className="text-xs text-gray-400">User</span>
                            <p className="text-gray-700">
                              {entry.user.displayName} ({entry.user.email})
                            </p>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

