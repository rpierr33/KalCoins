'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  Edit,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Send,
  StickyNote,
  Banknote,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import BeneficiaryForm, { type BeneficiaryFormData } from '@/components/agent/BeneficiaryForm';
import type { Beneficiary } from '@/components/agent/BeneficiaryTable';

interface BeneficiaryTransaction {
  id: string;
  type: string;
  amount: string;
  fee: string;
  net: string;
  recipientName: string;
  status: string;
  createdAt: string;
}

const txStatusColors: Record<string, string> = {
  COMPLETED: 'bg-emerald-50 text-emerald-700',
  PENDING: 'bg-amber-50 text-amber-700',
  FAILED: 'bg-red-50 text-red-700',
};

export default function BeneficiaryDetailPage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const beneficiaryId = params.id as string;

  const [editOpen, setEditOpen] = useState(false);
  const [editLoading, setEditLoading] = useState(false);

  const { data: beneficiary, isLoading: beneficiaryLoading } = useQuery<Beneficiary>({
    queryKey: ['agent', 'beneficiaries', beneficiaryId],
    queryFn: async () => {
      const res = await fetch(`/api/agent/beneficiaries/${beneficiaryId}`);
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Not found');
      return json.data;
    },
  });

  const { data: transactions = [], isLoading: txLoading } = useQuery<BeneficiaryTransaction[]>({
    queryKey: ['agent', 'beneficiaries', beneficiaryId, 'transactions'],
    queryFn: async () => {
      const res = await fetch(`/api/agent/beneficiaries/${beneficiaryId}/transactions`);
      const json = await res.json();
      if (!json.success) return [];
      return json.data ?? [];
    },
  });

  const handleEdit = async (data: BeneficiaryFormData) => {
    setEditLoading(true);
    try {
      const res = await fetch(`/api/agent/beneficiaries/${beneficiaryId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Failed');
      queryClient.invalidateQueries({ queryKey: ['agent', 'beneficiaries', beneficiaryId] });
      setEditOpen(false);
    } finally {
      setEditLoading(false);
    }
  };

  if (beneficiaryLoading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-amber-500" />
      </div>
    );
  }

  if (!beneficiary) {
    return (
      <div className="mx-auto max-w-4xl p-4 md:p-6 lg:p-8">
        <p className="text-center text-sm text-gray-400">Beneficiary not found</p>
        <div className="mt-4 text-center">
          <Link href="/agent/beneficiaries" className="text-sm text-amber-600 hover:text-amber-800">
            Back to beneficiaries
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 md:p-6 lg:p-8">
      {/* Back */}
      <Link
        href="/agent/beneficiaries"
        className="inline-flex items-center gap-2 text-sm font-medium text-gray-500 hover:text-gray-700"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Beneficiaries
      </Link>

      {/* Info Card */}
      <div className="rounded-xl border border-gray-100 bg-white p-6 shadow-card">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-amber-400 to-orange-500 text-lg font-bold text-white shadow-md">
              {beneficiary.firstName[0]}
              {beneficiary.lastName[0]}
            </div>
            <div>
              <h1 className="text-xl font-bold text-gray-900">
                {beneficiary.firstName} {beneficiary.lastName}
              </h1>
              <Badge
                variant={beneficiary.status === 'ACTIVE' ? 'success' : 'secondary'}
                className="mt-1"
              >
                {beneficiary.status}
              </Badge>
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setEditOpen(true)}
            >
              <Edit className="mr-2 h-4 w-4" />
              Edit
            </Button>
            <Button
              size="sm"
              className="bg-gradient-to-r from-amber-500 to-orange-500 text-white hover:from-amber-600 hover:to-orange-600"
              onClick={() => router.push(`/agent/send?beneficiary=${beneficiaryId}`)}
            >
              <Send className="mr-2 h-4 w-4" />
              Send Tokens for {beneficiary.firstName}
            </Button>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="flex items-center gap-3 rounded-lg bg-gray-50 p-3">
            <MapPin className="h-4 w-4 text-gray-400" />
            <div>
              <p className="text-xs text-gray-500">Country</p>
              <p className="text-sm font-medium text-gray-900">{beneficiary.countryCode}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-lg bg-gray-50 p-3">
            <Banknote className="h-4 w-4 text-gray-400" />
            <div>
              <p className="text-xs text-gray-500">Currency</p>
              <p className="text-sm font-medium text-gray-900">{beneficiary.currency}</p>
            </div>
          </div>
          {beneficiary.phone && (
            <div className="flex items-center gap-3 rounded-lg bg-gray-50 p-3">
              <Phone className="h-4 w-4 text-gray-400" />
              <div>
                <p className="text-xs text-gray-500">Phone</p>
                <p className="text-sm font-medium text-gray-900">{beneficiary.phone}</p>
              </div>
            </div>
          )}
          {beneficiary.email && (
            <div className="flex items-center gap-3 rounded-lg bg-gray-50 p-3">
              <Mail className="h-4 w-4 text-gray-400" />
              <div>
                <p className="text-xs text-gray-500">Email</p>
                <p className="text-sm font-medium text-gray-900">{beneficiary.email}</p>
              </div>
            </div>
          )}
          {beneficiary.notes && (
            <div className="flex items-start gap-3 rounded-lg bg-gray-50 p-3 sm:col-span-2">
              <StickyNote className="mt-0.5 h-4 w-4 text-gray-400" />
              <div>
                <p className="text-xs text-gray-500">Notes</p>
                <p className="text-sm text-gray-700">{beneficiary.notes}</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Transaction History */}
      <div className="rounded-xl border border-gray-100 bg-white p-6 shadow-card">
        <h2 className="mb-4 text-lg font-semibold text-gray-900">
          Transaction History
        </h2>

        {txLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
          </div>
        ) : transactions.length === 0 ? (
          <p className="py-8 text-center text-sm text-gray-400">
            No transactions for this beneficiary yet
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[500px]">
              <thead>
                <tr className="border-b border-gray-100">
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
                  <tr key={tx.id} className="transition-colors hover:bg-gray-50/60">
                    <td className="py-3 pr-4 text-sm text-gray-900">
                      {tx.recipientName}
                    </td>
                    <td className="py-3 pr-4 text-right text-sm font-semibold text-gray-900">
                      {parseFloat(tx.amount).toFixed(2)} KAL
                    </td>
                    <td className="py-3 pr-4 text-right text-sm text-red-500">
                      -{parseFloat(tx.fee).toFixed(2)}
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
                    <td className="py-3 text-right whitespace-nowrap text-xs text-gray-500">
                      {new Date(tx.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Edit Dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit Beneficiary</DialogTitle>
            <DialogDescription>
              Update information for {beneficiary.firstName} {beneficiary.lastName}.
            </DialogDescription>
          </DialogHeader>
          <BeneficiaryForm
            initialData={{
              firstName: beneficiary.firstName,
              lastName: beneficiary.lastName,
              countryCode: beneficiary.countryCode,
              currency: beneficiary.currency,
              phone: beneficiary.phone,
              email: beneficiary.email,
              notes: beneficiary.notes,
            }}
            onSubmit={handleEdit}
            onCancel={() => setEditOpen(false)}
            submitLabel="Save Changes"
            isLoading={editLoading}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
