'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loader2, ChevronLeft, ChevronRight } from 'lucide-react';
import { CashoutQueue } from '@/components/admin/CashoutQueue';

/* ---------- types ---------- */
interface CashoutRequest {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  userCountry: string;
  status: string;
  grossTokenAmount: string;
  feeAmountTokens: string;
  netTokensRedeemed: string;
  fxRateAtRequest: string;
  localCurrency: string;
  localCurrencyEstimate: string;
  adminNote: string | null;
  createdAt: string;
  processedAt: string | null;
  completedAt: string | null;
}

const statusTabs = ['All', 'PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED'] as const;

/* ---------- page ---------- */
export default function AdminCashoutsPage() {
  const [page, setPage] = useState(1);
  const [activeTab, setActiveTab] = useState<string>('All');
  const limit = 20;

  const statusParam = activeTab === 'All' ? '' : activeTab;
  const params = new URLSearchParams({
    page: page.toString(),
    limit: limit.toString(),
    sortOrder: 'desc',
    ...(statusParam && { status: statusParam }),
  });

  const { data, isLoading, isError } = useQuery({
    queryKey: ['admin', 'cashouts', page, activeTab],
    queryFn: async () => {
      const res = await fetch(`/api/admin/cashouts?${params}`);
      if (!res.ok) throw new Error('Failed to fetch');
      return res.json();
    },
  });

  const cashouts: CashoutRequest[] = data?.data ?? [];
  const total = data?.meta?.total ?? 0;
  const totalPages = Math.ceil(total / limit);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Cashout Management</h1>
        <p className="mt-1 text-sm text-gray-500">{total} total request{total !== 1 ? 's' : ''}</p>
      </div>

      {/* Status tabs */}
      <div className="flex flex-wrap gap-1 rounded-lg bg-gray-50 p-1">
        {statusTabs.map((tab) => (
          <button
            key={tab}
            onClick={() => {
              setActiveTab(tab);
              setPage(1);
            }}
            className={`rounded-md px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === tab
                ? 'bg-white text-indigo-700 shadow-sm'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            {tab === 'All' ? 'All' : tab.charAt(0) + tab.slice(1).toLowerCase()}
          </button>
        ))}
      </div>

      {/* Table */}
      {isLoading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-500" />
        </div>
      ) : isError ? (
        <div className="rounded-xl border border-red-100 bg-red-50 p-8 text-center text-sm text-red-600">
          Failed to load cashout requests
        </div>
      ) : (
        <CashoutQueue cashouts={cashouts} />
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-gray-500">
            Page {page} of {totalPages}
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" /> Previous
            </button>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-40"
            >
              Next <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
