'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2, Check, X, MessageSquare } from 'lucide-react';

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

interface CashoutQueueProps {
  cashouts: CashoutRequest[];
}

/* ---------- status config ---------- */
const statusStyles: Record<string, string> = {
  PENDING: 'bg-amber-50 text-amber-700',
  PROCESSING: 'bg-blue-50 text-blue-700',
  COMPLETED: 'bg-accent-50 text-accent-700',
  FAILED: 'bg-red-50 text-red-700',
  CANCELLED: 'bg-gray-100 text-gray-600',
};

/* ---------- component ---------- */
export function CashoutQueue({ cashouts }: CashoutQueueProps) {
  const queryClient = useQueryClient();
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [reviewAction, setReviewAction] = useState<'APPROVED' | 'REJECTED' | null>(null);
  const [reviewNotes, setReviewNotes] = useState('');

  const reviewMutation = useMutation({
    mutationFn: async ({ id, action, notes }: { id: string; action: string; notes: string }) => {
      const res = await fetch(`/api/admin/cashouts/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, reviewNotes: notes || undefined }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Review failed');
      return json.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'cashouts'] });
      closeReview();
    },
  });

  const openReview = (id: string, action: 'APPROVED' | 'REJECTED') => {
    setReviewingId(id);
    setReviewAction(action);
    setReviewNotes('');
  };

  const closeReview = () => {
    setReviewingId(null);
    setReviewAction(null);
    setReviewNotes('');
  };

  if (cashouts.length === 0) {
    return <div className="py-12 text-center text-sm text-gray-400">No cashout requests found</div>;
  }

  return (
    <>
      <div className="overflow-x-auto rounded-xl border border-gray-100 bg-white shadow-card">
        <table className="w-full min-w-[1000px]">
          <thead className="border-b border-gray-50 bg-gray-50/50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                User
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                Gross
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                Fee
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                Net
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                Local Est.
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                Status
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                Date
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {cashouts.map((c) => (
              <tr key={c.id} className="hover:bg-gray-50/50">
                <td className="px-4 py-3">
                  <p className="text-sm font-medium text-gray-900">{c.userName}</p>
                  <p className="text-xs text-gray-500">{c.userEmail}</p>
                </td>
                <td className="px-4 py-3 text-sm font-medium text-gray-900">
                  {parseFloat(c.grossTokenAmount).toFixed(2)} KLC
                </td>
                <td className="px-4 py-3 text-sm text-gray-600">
                  {parseFloat(c.feeAmountTokens).toFixed(4)} KLC
                </td>
                <td className="px-4 py-3 text-sm font-medium text-gray-900">
                  {parseFloat(c.netTokensRedeemed).toFixed(2)} KLC
                </td>
                <td className="px-4 py-3 text-sm text-gray-600">
                  {parseFloat(c.localCurrencyEstimate).toFixed(2)} {c.localCurrency}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      statusStyles[c.status] ?? 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {c.status}
                  </span>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-500">
                  {new Date(c.createdAt).toLocaleDateString()}
                </td>
                <td className="px-4 py-3">
                  {c.status === 'PENDING' ? (
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => openReview(c.id, 'APPROVED')}
                        className="rounded-md p-1.5 text-accent transition-colors hover:bg-accent-50"
                        title="Approve"
                      >
                        <Check className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => openReview(c.id, 'REJECTED')}
                        className="rounded-md p-1.5 text-destructive transition-colors hover:bg-red-50"
                        title="Reject"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : c.adminNote ? (
                    <span className="text-xs text-gray-400" title={c.adminNote}>
                      <MessageSquare className="h-4 w-4" />
                    </span>
                  ) : (
                    <span className="text-xs text-gray-300">--</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Review notes modal */}
      {reviewingId && reviewAction && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={closeReview}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="mb-4 text-lg font-semibold text-gray-900">
              {reviewAction === 'APPROVED' ? 'Approve' : 'Reject'} Cashout
            </h3>
            <textarea
              placeholder={`Add notes (${reviewAction === 'REJECTED' ? 'required for rejection' : 'optional'})...`}
              value={reviewNotes}
              onChange={(e) => setReviewNotes(e.target.value)}
              rows={3}
              className="mb-4 w-full resize-none rounded-lg border border-gray-200 px-4 py-2.5 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />

            {reviewMutation.isError && (
              <p className="mb-3 text-sm text-destructive">
                {reviewMutation.error instanceof Error
                  ? reviewMutation.error.message
                  : 'Review failed'}
              </p>
            )}

            <div className="flex gap-3">
              <button
                onClick={closeReview}
                className="flex-1 rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={() =>
                  reviewMutation.mutate({
                    id: reviewingId,
                    action: reviewAction,
                    notes: reviewNotes,
                  })
                }
                disabled={reviewMutation.isPending}
                className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white transition-colors disabled:opacity-50 ${
                  reviewAction === 'APPROVED'
                    ? 'bg-accent hover:bg-accent-600'
                    : 'bg-destructive hover:bg-red-600'
                }`}
              >
                {reviewMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : reviewAction === 'APPROVED' ? (
                  'Approve'
                ) : (
                  'Reject'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
