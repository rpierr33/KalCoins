'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2, ShieldCheck, ShieldAlert, MessageSquare } from 'lucide-react';

/* ---------- types ---------- */
interface ComplianceFlag {
  id: string;
  userId: string;
  userName: string;
  reason: string;
  status: string;
  description: string;
  createdAt: string;
  reviewedAt: string | null;
  reviewNotes: string | null;
}

interface ComplianceQueueProps {
  flags: ComplianceFlag[];
}

/* ---------- helpers ---------- */
const statusStyles: Record<string, string> = {
  OPEN: 'bg-amber-50 text-amber-700',
  CLEARED: 'bg-accent-50 text-accent-700',
  ESCALATED: 'bg-red-50 text-red-700',
};

/* ---------- component ---------- */
export function ComplianceQueue({ flags }: ComplianceQueueProps) {
  const queryClient = useQueryClient();
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [reviewStatus, setReviewStatus] = useState<'CLEARED' | 'ESCALATED' | null>(null);
  const [reviewNotes, setReviewNotes] = useState('');

  const reviewMutation = useMutation({
    mutationFn: async ({
      id,
      status,
      notes,
    }: {
      id: string;
      status: string;
      notes: string;
    }) => {
      const res = await fetch(`/api/admin/compliance/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, reviewNotes: notes || undefined }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Review failed');
      return json.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'compliance'] });
      closeReview();
    },
  });

  const openReview = (id: string, status: 'CLEARED' | 'ESCALATED') => {
    setReviewingId(id);
    setReviewStatus(status);
    setReviewNotes('');
  };

  const closeReview = () => {
    setReviewingId(null);
    setReviewStatus(null);
    setReviewNotes('');
  };

  if (flags.length === 0) {
    return <div className="py-12 text-center text-sm text-gray-400">No compliance flags found</div>;
  }

  return (
    <>
      <div className="overflow-x-auto rounded-xl border border-gray-100 bg-white shadow-card">
        <table className="w-full min-w-[800px]">
          <thead className="border-b border-gray-50 bg-gray-50/50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                User
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                Reason
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                Status
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                Description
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
            {flags.map((flag) => (
              <tr key={flag.id} className="hover:bg-gray-50/50">
                <td className="px-4 py-3">
                  <p className="text-sm font-medium text-gray-900">{flag.userName || '--'}</p>
                  <p className="font-mono text-xs text-gray-400">{flag.userId.slice(0, 12)}...</p>
                </td>
                <td className="px-4 py-3 text-sm text-gray-700">{flag.reason}</td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      statusStyles[flag.status] ?? 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {flag.status}
                  </span>
                </td>
                <td className="max-w-[200px] px-4 py-3 text-sm text-gray-600">
                  <p className="truncate">{flag.description || '--'}</p>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-500">
                  {new Date(flag.createdAt).toLocaleDateString()}
                </td>
                <td className="px-4 py-3">
                  {flag.status === 'OPEN' ? (
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => openReview(flag.id, 'CLEARED')}
                        className="rounded-md p-1.5 text-accent transition-colors hover:bg-accent-50"
                        title="Clear"
                      >
                        <ShieldCheck className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => openReview(flag.id, 'ESCALATED')}
                        className="rounded-md p-1.5 text-destructive transition-colors hover:bg-red-50"
                        title="Escalate"
                      >
                        <ShieldAlert className="h-4 w-4" />
                      </button>
                    </div>
                  ) : flag.reviewNotes ? (
                    <span
                      className="cursor-help text-xs text-gray-400"
                      title={flag.reviewNotes}
                    >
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

      {/* Review modal */}
      {reviewingId && reviewStatus && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={closeReview}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="mb-4 text-lg font-semibold text-gray-900">
              {reviewStatus === 'CLEARED' ? 'Clear Flag' : 'Escalate Flag'}
            </h3>
            <textarea
              placeholder="Add review notes..."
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
                    status: reviewStatus,
                    notes: reviewNotes,
                  })
                }
                disabled={reviewMutation.isPending}
                className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white transition-colors disabled:opacity-50 ${
                  reviewStatus === 'CLEARED'
                    ? 'bg-accent hover:bg-accent-600'
                    : 'bg-destructive hover:bg-red-600'
                }`}
              >
                {reviewMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : reviewStatus === 'CLEARED' ? (
                  'Clear'
                ) : (
                  'Escalate'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
