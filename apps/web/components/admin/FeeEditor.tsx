'use client';

import { useState, useEffect } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2, Save, Percent } from 'lucide-react';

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

interface FeeEditorProps {
  configs: FeeConfig[];
}

/* ---------- component ---------- */
export function FeeEditor({ configs }: FeeEditorProps) {
  const queryClient = useQueryClient();

  // Derive initial values from props
  const getRate = (type: string) => {
    const cfg = configs.find((c) => c.feeType === type);
    return cfg ? cfg.percentage : '0';
  };

  const [purchaseRate, setPurchaseRate] = useState(getRate('PURCHASE'));
  const [tradeRate, setTradeRate] = useState(getRate('TRADE'));
  const [cashoutRate, setCashoutRate] = useState(getRate('CASHOUT'));
  const [notes, setNotes] = useState('');

  // Sync when configs change
  useEffect(() => {
    setPurchaseRate(getRate('PURCHASE'));
    setTradeRate(getRate('TRADE'));
    setCashoutRate(getRate('CASHOUT'));
  }, [configs]);

  const updateMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch('/api/admin/fees', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          purchaseFeeRate: purchaseRate,
          tradeFeeRate: tradeRate,
          cashoutFeeRate: cashoutRate,
          notes: notes || undefined,
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Update failed');
      return json.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'fees'] });
      setNotes('');
    },
  });

  const hasChanges =
    purchaseRate !== getRate('PURCHASE') ||
    tradeRate !== getRate('TRADE') ||
    cashoutRate !== getRate('CASHOUT');

  // Preview: show what a 100 KLC transaction would cost
  const previewAmount = 100;
  const preview = (rate: string) => {
    const r = parseFloat(rate) || 0;
    return (previewAmount * r).toFixed(4);
  };

  return (
    <div className="rounded-xl border border-gray-100 bg-white p-6 shadow-card">
      <div className="mb-6 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
          <Percent className="h-5 w-5" />
        </div>
        <div>
          <h3 className="text-base font-semibold text-gray-900">Update Fee Rates</h3>
          <p className="text-xs text-gray-500">Rates are expressed as decimals (e.g. 0.02 = 2%)</p>
        </div>
      </div>

      <div className="space-y-5">
        {/* Purchase Fee */}
        <div>
          <label className="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700">
            Purchase Fee Rate
            <span className="text-xs font-normal text-gray-400">
              Preview: 100 KLC = {preview(purchaseRate)} KLC fee
            </span>
          </label>
          <input
            type="number"
            min="0"
            max="1"
            step="0.001"
            value={purchaseRate}
            onChange={(e) => setPurchaseRate(e.target.value)}
            className="w-full rounded-lg border border-gray-200 px-4 py-2.5 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
          />
        </div>

        {/* Trade Fee */}
        <div>
          <label className="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700">
            Trade Fee Rate
            <span className="text-xs font-normal text-gray-400">
              Preview: 100 KLC = {preview(tradeRate)} KLC fee
            </span>
          </label>
          <input
            type="number"
            min="0"
            max="1"
            step="0.001"
            value={tradeRate}
            onChange={(e) => setTradeRate(e.target.value)}
            className="w-full rounded-lg border border-gray-200 px-4 py-2.5 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
          />
        </div>

        {/* Cashout Fee */}
        <div>
          <label className="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700">
            Cashout Fee Rate
            <span className="text-xs font-normal text-gray-400">
              Preview: 100 KLC = {preview(cashoutRate)} KLC fee
            </span>
          </label>
          <input
            type="number"
            min="0"
            max="1"
            step="0.001"
            value={cashoutRate}
            onChange={(e) => setCashoutRate(e.target.value)}
            className="w-full rounded-lg border border-gray-200 px-4 py-2.5 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
          />
        </div>

        {/* Notes */}
        <div>
          <label className="mb-1.5 block text-sm font-medium text-gray-700">
            Notes (optional)
          </label>
          <input
            type="text"
            placeholder="Reason for change..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-lg border border-gray-200 px-4 py-2.5 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
          />
        </div>

        {updateMutation.isError && (
          <div className="rounded-lg bg-red-50 p-3 text-sm text-red-600">
            {updateMutation.error instanceof Error ? updateMutation.error.message : 'Update failed'}
          </div>
        )}

        {updateMutation.isSuccess && (
          <div className="rounded-lg bg-accent-50 p-3 text-sm text-accent-700">
            Fee rates updated successfully
          </div>
        )}

        <button
          onClick={() => updateMutation.mutate()}
          disabled={!hasChanges || updateMutation.isPending}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {updateMutation.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <>
              <Save className="h-4 w-4" /> Save Changes
            </>
          )}
        </button>
      </div>
    </div>
  );
}
