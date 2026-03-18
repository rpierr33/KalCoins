'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import {
  Eye,
  Edit,
  UserX,
  UserCheck,
  Loader2,
  Search,
  Plus,
  MoreHorizontal,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import BeneficiaryForm, { type BeneficiaryFormData } from './BeneficiaryForm';

export interface Beneficiary {
  id: string;
  firstName: string;
  lastName: string;
  countryCode: string;
  currency: string;
  phone: string;
  email: string;
  notes: string;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
}

interface BeneficiaryTableProps {
  beneficiaries: Beneficiary[];
  isLoading: boolean;
}

const statusColors: Record<string, string> = {
  ACTIVE: 'bg-emerald-50 text-emerald-700',
  INACTIVE: 'bg-gray-100 text-gray-600',
};

export default function BeneficiaryTable({
  beneficiaries,
  isLoading,
}: BeneficiaryTableProps) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingBeneficiary, setEditingBeneficiary] = useState<Beneficiary | null>(null);
  const [addLoading, setAddLoading] = useState(false);
  const [editLoading, setEditLoading] = useState(false);

  const toggleStatusMutation = useMutation({
    mutationFn: async ({ id, activate }: { id: string; activate: boolean }) => {
      const res = await fetch(`/api/agent/beneficiaries/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: activate ? 'ACTIVE' : 'INACTIVE' }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Failed to update status');
      return json.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['agent', 'beneficiaries'] });
    },
  });

  const handleAdd = async (data: BeneficiaryFormData) => {
    setAddLoading(true);
    try {
      const res = await fetch('/api/agent/beneficiaries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Failed to add beneficiary');
      queryClient.invalidateQueries({ queryKey: ['agent', 'beneficiaries'] });
      setAddDialogOpen(false);
    } finally {
      setAddLoading(false);
    }
  };

  const handleEdit = async (data: BeneficiaryFormData) => {
    if (!editingBeneficiary) return;
    setEditLoading(true);
    try {
      const res = await fetch(`/api/agent/beneficiaries/${editingBeneficiary.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Failed to update beneficiary');
      queryClient.invalidateQueries({ queryKey: ['agent', 'beneficiaries'] });
      setEditDialogOpen(false);
      setEditingBeneficiary(null);
    } finally {
      setEditLoading(false);
    }
  };

  const openEdit = (b: Beneficiary) => {
    setEditingBeneficiary(b);
    setEditDialogOpen(true);
  };

  const filtered = beneficiaries.filter((b) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      b.firstName.toLowerCase().includes(q) ||
      b.lastName.toLowerCase().includes(q) ||
      b.email.toLowerCase().includes(q) ||
      b.phone.includes(q) ||
      b.countryCode.toLowerCase().includes(q)
    );
  });

  return (
    <>
      {/* Search + Add */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search beneficiaries..."
            className="pl-10"
          />
        </div>
        <Button
          onClick={() => setAddDialogOpen(true)}
          className="bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-md hover:from-amber-600 hover:to-orange-600"
        >
          <Plus className="mr-2 h-4 w-4" />
          Add Beneficiary
        </Button>
      </div>

      {/* Table */}
      <div className="mt-4 overflow-x-auto rounded-xl border border-gray-100 bg-white shadow-card">
        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-amber-500" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-sm text-gray-400">
              {search ? 'No beneficiaries match your search' : 'No beneficiaries yet'}
            </p>
            {!search && (
              <Button
                variant="outline"
                className="mt-4"
                onClick={() => setAddDialogOpen(true)}
              >
                <Plus className="mr-2 h-4 w-4" />
                Add your first beneficiary
              </Button>
            )}
          </div>
        ) : (
          <table className="w-full min-w-[800px]">
            <thead className="border-b border-gray-50 bg-gray-50/50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                  Name
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                  Country
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                  Currency
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                  Phone
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                  Email
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                  Status
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filtered.map((b) => (
                <tr
                  key={b.id}
                  className="transition-colors hover:bg-gray-50/60"
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-100 text-xs font-bold text-amber-700">
                        {b.firstName[0]}
                        {b.lastName[0]}
                      </div>
                      <Link
                        href={`/agent/beneficiaries/${b.id}`}
                        className="text-sm font-medium text-gray-900 hover:text-amber-600"
                      >
                        {b.firstName} {b.lastName}
                      </Link>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-600">
                    {b.countryCode}
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-600">
                    {b.currency}
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-600">
                    {b.phone || '--'}
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-600">
                    {b.email || '--'}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        statusColors[b.status] || 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {b.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <Link
                        href={`/agent/beneficiaries/${b.id}`}
                        className="rounded-md p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
                        title="View details"
                      >
                        <Eye className="h-4 w-4" />
                      </Link>
                      <button
                        onClick={() => openEdit(b)}
                        className="rounded-md p-1.5 text-gray-400 transition-colors hover:bg-amber-50 hover:text-amber-600"
                        title="Edit"
                      >
                        <Edit className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() =>
                          toggleStatusMutation.mutate({
                            id: b.id,
                            activate: b.status !== 'ACTIVE',
                          })
                        }
                        disabled={toggleStatusMutation.isPending}
                        className={`rounded-md p-1.5 transition-colors ${
                          b.status === 'ACTIVE'
                            ? 'text-gray-400 hover:bg-red-50 hover:text-red-600'
                            : 'text-gray-400 hover:bg-emerald-50 hover:text-emerald-600'
                        }`}
                        title={b.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                      >
                        {b.status === 'ACTIVE' ? (
                          <UserX className="h-4 w-4" />
                        ) : (
                          <UserCheck className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Add Dialog */}
      <Dialog open={addDialogOpen} onOpenChange={setAddDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add Beneficiary</DialogTitle>
            <DialogDescription>
              Add a new person you frequently send tokens on behalf of.
            </DialogDescription>
          </DialogHeader>
          <BeneficiaryForm
            onSubmit={handleAdd}
            onCancel={() => setAddDialogOpen(false)}
            submitLabel="Add Beneficiary"
            isLoading={addLoading}
          />
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog
        open={editDialogOpen}
        onOpenChange={(open) => {
          setEditDialogOpen(open);
          if (!open) setEditingBeneficiary(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit Beneficiary</DialogTitle>
            <DialogDescription>
              Update beneficiary information.
            </DialogDescription>
          </DialogHeader>
          {editingBeneficiary && (
            <BeneficiaryForm
              initialData={{
                firstName: editingBeneficiary.firstName,
                lastName: editingBeneficiary.lastName,
                countryCode: editingBeneficiary.countryCode,
                currency: editingBeneficiary.currency,
                phone: editingBeneficiary.phone,
                email: editingBeneficiary.email,
                notes: editingBeneficiary.notes,
              }}
              onSubmit={handleEdit}
              onCancel={() => {
                setEditDialogOpen(false);
                setEditingBeneficiary(null);
              }}
              submitLabel="Save Changes"
              isLoading={editLoading}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
