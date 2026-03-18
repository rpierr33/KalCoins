'use client';

import { useQuery } from '@tanstack/react-query';
import { Loader2, Percent, ArrowUpRight } from 'lucide-react';
import { FeeEditor } from '@/components/admin/FeeEditor';

/* ---------- types ---------- */
interface FeeConfig {
  id: string;
  feeType: string;
  percentage: string;
  minFee: string;
  maxFee: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

/* ---------- helpers ---------- */
const feeLabels: Record<string, string> = {
  PURCHASE: 'Purchase',
  TRADE: 'Trade',
  CASHOUT: 'Cashout',
};

const feeColors: Record<string, string> = {
  PURCHASE: 'bg-blue-50 text-blue-600 border-blue-100',
  TRADE: 'bg-violet-50 text-violet-600 border-violet-100',
  CASHOUT: 'bg-amber-50 text-amber-600 border-amber-100',
};

/* ---------- page ---------- */
export default function AdminFeesPage() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['admin', 'fees'],
    queryFn: async () => {
      const res = await fetch('/api/admin/fees');
      if (!res.ok) throw new Error('Failed to fetch');
      const json = await res.json();
      return json.data as FeeConfig[];
    },
  });

  const configs = data ?? [];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Fee Management</h1>
        <p className="mt-1 text-sm text-gray-500">
          View and update platform fee rates
        </p>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-500" />
        </div>
      ) : isError ? (
        <div className="rounded-xl border border-red-100 bg-red-50 p-8 text-center text-sm text-red-600">
          Failed to load fee configuration
        </div>
      ) : (
        <>
          {/* Current rates cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {configs.map((config) => (
              <div
                key={config.id}
                className={`rounded-xl border p-5 ${feeColors[config.feeType] ?? 'bg-gray-50 text-gray-600 border-gray-100'}`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">
                    {feeLabels[config.feeType] ?? config.feeType} Fee
                  </span>
                  <Percent className="h-4 w-4 opacity-50" />
                </div>
                <p className="mt-2 text-3xl font-bold">
                  {(parseFloat(config.percentage) * 100).toFixed(1)}%
                </p>
                <p className="mt-1 text-xs opacity-70">
                  Min: {parseFloat(config.minFee).toFixed(2)} KLC
                  {config.maxFee ? ` / Max: ${parseFloat(config.maxFee).toFixed(2)} KLC` : ''}
                </p>
                <p className="mt-2 text-xs opacity-50">
                  Updated {new Date(config.updatedAt).toLocaleDateString()}
                </p>
              </div>
            ))}
          </div>

          {/* Editor */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <FeeEditor configs={configs} />

            {/* Fee history placeholder */}
            <div className="rounded-xl border border-gray-100 bg-white p-6 shadow-card">
              <h3 className="mb-4 text-base font-semibold text-gray-900">Fee Change History</h3>
              <div className="space-y-3">
                {configs.map((config) => (
                  <div
                    key={config.id}
                    className="flex items-center justify-between rounded-lg bg-gray-50 px-4 py-3 text-sm"
                  >
                    <div>
                      <p className="font-medium text-gray-700">
                        {feeLabels[config.feeType] ?? config.feeType}
                      </p>
                      <p className="text-xs text-gray-400">
                        Created {new Date(config.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 text-gray-600">
                      <ArrowUpRight className="h-3.5 w-3.5" />
                      {(parseFloat(config.percentage) * 100).toFixed(1)}%
                    </div>
                  </div>
                ))}
                {configs.length === 0 && (
                  <p className="py-8 text-center text-sm text-gray-400">No fee history</p>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
