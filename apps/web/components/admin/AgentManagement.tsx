'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import {
  Search,
  Eye,
  ShieldCheck,
  ShieldOff,
  Edit,
  Loader2,
  ChevronUp,
  ChevronDown,
  Filter,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';

/* ---------- types ---------- */
interface Agent {
  id: string;
  businessName: string;
  contactName: string;
  username: string;
  email: string;
  status: 'ACTIVE' | 'SUSPENDED' | 'PENDING_VERIFICATION';
  verified: boolean;
  dailyVolume: string;
  monthlyVolume: string;
  dailyLimit: number;
  monthlyLimit: number;
  feeRate: string;
  createdAt: string;
}

interface AgentListResponse {
  data: Agent[];
  meta: { total: number; page: number; limit: number };
}

/* ---------- helpers ---------- */
const statusColors: Record<string, string> = {
  ACTIVE: 'bg-emerald-50 text-emerald-700',
  SUSPENDED: 'bg-red-50 text-red-700',
  PENDING_VERIFICATION: 'bg-amber-50 text-amber-700',
};

/* ---------- component ---------- */
export default function AgentManagement() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [filterVerified, setFilterVerified] = useState<'all' | 'verified' | 'unverified'>('all');
  const [sortField, setSortField] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  // Edit limits dialog
  const [editLimitsOpen, setEditLimitsOpen] = useState(false);
  const [editingAgent, setEditingAgent] = useState<Agent | null>(null);
  const [limitForm, setLimitForm] = useState({ dailyLimit: '', monthlyLimit: '', feeRate: '' });

  const { data, isLoading, error } = useQuery<AgentListResponse>({
    queryKey: ['admin', 'agents', search, filterVerified, sortField, sortOrder, page],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(page),
        limit: '20',
        sortField,
        sortOrder,
      });
      if (search) params.set('search', search);
      if (filterVerified !== 'all') params.set('verified', filterVerified === 'verified' ? 'true' : 'false');

      const res = await fetch(`/api/admin/agents?${params}`);
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Failed to load agents');
      return json;
    },
  });

  const verifyMutation = useMutation({
    mutationFn: async ({ agentId, verify }: { agentId: string; verify: boolean }) => {
      const res = await fetch(`/api/admin/agents/${agentId}/verify`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ verified: verify }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Failed');
      return json.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'agents'] });
    },
  });

  const updateLimitsMutation = useMutation({
    mutationFn: async ({
      agentId,
      dailyLimit,
      monthlyLimit,
      feeRate,
    }: {
      agentId: string;
      dailyLimit: number;
      monthlyLimit: number;
      feeRate: number;
    }) => {
      const res = await fetch(`/api/admin/agents/${agentId}/limits`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dailyLimit, monthlyLimit, feeRate }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Failed');
      return json.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'agents'] });
      setEditLimitsOpen(false);
      setEditingAgent(null);
    },
  });

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  const openEditLimits = (agent: Agent) => {
    setEditingAgent(agent);
    setLimitForm({
      dailyLimit: String(agent.dailyLimit),
      monthlyLimit: String(agent.monthlyLimit),
      feeRate: agent.feeRate,
    });
    setEditLimitsOpen(true);
  };

  const handleSaveLimits = () => {
    if (!editingAgent) return;
    updateLimitsMutation.mutate({
      agentId: editingAgent.id,
      dailyLimit: parseInt(limitForm.dailyLimit) || 0,
      monthlyLimit: parseInt(limitForm.monthlyLimit) || 0,
      feeRate: parseFloat(limitForm.feeRate) || 0,
    });
  };

  const SortIcon = ({ field }: { field: string }) => {
    if (sortField !== field) return null;
    return sortOrder === 'asc' ? (
      <ChevronUp className="ml-1 inline h-3 w-3" />
    ) : (
      <ChevronDown className="ml-1 inline h-3 w-3" />
    );
  };

  const th = (label: string, field: string) => (
    <th
      className="cursor-pointer whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500 hover:text-gray-700"
      onClick={() => handleSort(field)}
    >
      {label}
      <SortIcon field={field} />
    </th>
  );

  const agents = data?.data ?? [];
  const total = data?.meta?.total ?? 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Agent Management</h1>
        <p className="mt-1 text-sm text-gray-500">
          Manage agent accounts, verification, limits, and fees.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search agents..."
            className="pl-10"
          />
        </div>
        <div className="flex gap-2">
          {(['all', 'verified', 'unverified'] as const).map((f) => (
            <button
              key={f}
              onClick={() => {
                setFilterVerified(f);
                setPage(1);
              }}
              className={`rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                filterVerified === f
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {f === 'all' ? 'All' : f === 'verified' ? 'Verified' : 'Unverified'}
            </button>
          ))}
        </div>
      </div>

      {/* Stats summary */}
      <div className="flex gap-4 text-sm">
        <span className="text-gray-500">
          Total: <span className="font-semibold text-gray-900">{total}</span>
        </span>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-gray-100 bg-white shadow-card">
        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-amber-500" />
          </div>
        ) : error ? (
          <div className="py-16 text-center text-sm text-red-500">
            Failed to load agents
          </div>
        ) : agents.length === 0 ? (
          <div className="py-16 text-center text-sm text-gray-400">
            No agents found
          </div>
        ) : (
          <table className="w-full min-w-[1000px]">
            <thead className="border-b border-gray-50 bg-gray-50/50">
              <tr>
                {th('Business Name', 'businessName')}
                {th('Contact', 'contactName')}
                {th('Username', 'username')}
                {th('Status', 'status')}
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                  Verified
                </th>
                {th('Daily Volume', 'dailyVolume')}
                {th('Monthly Volume', 'monthlyVolume')}
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {agents.map((agent) => (
                <tr
                  key={agent.id}
                  className="transition-colors hover:bg-gray-50/60"
                >
                  <td className="px-4 py-3">
                    <span className="text-sm font-medium text-gray-900">
                      {agent.businessName}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div>
                      <p className="text-sm text-gray-900">{agent.contactName}</p>
                      <p className="text-xs text-gray-500">{agent.email}</p>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-600">
                    @{agent.username}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        statusColors[agent.status] || 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {agent.status.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {agent.verified ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                        <ShieldCheck className="h-3 w-3" />
                        Yes
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-600">
                        <ShieldOff className="h-3 w-3" />
                        No
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-sm font-medium text-gray-900">
                    {parseFloat(agent.dailyVolume).toLocaleString()} KAL
                  </td>
                  <td className="px-4 py-3 text-sm font-medium text-gray-900">
                    {parseFloat(agent.monthlyVolume).toLocaleString()} KAL
                  </td>
                  <td className="px-4 py-3">
                    <div
                      className="flex items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Link
                        href={`/admin/agents/${agent.id}`}
                        className="rounded-md p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
                        title="View details"
                      >
                        <Eye className="h-4 w-4" />
                      </Link>
                      <button
                        onClick={() =>
                          verifyMutation.mutate({
                            agentId: agent.id,
                            verify: !agent.verified,
                          })
                        }
                        disabled={verifyMutation.isPending}
                        className={`rounded-md p-1.5 transition-colors ${
                          agent.verified
                            ? 'text-red-400 hover:bg-red-50 hover:text-red-600'
                            : 'text-emerald-400 hover:bg-emerald-50 hover:text-emerald-600'
                        }`}
                        title={agent.verified ? 'Revoke verification' : 'Verify'}
                      >
                        {agent.verified ? (
                          <ShieldOff className="h-4 w-4" />
                        ) : (
                          <ShieldCheck className="h-4 w-4" />
                        )}
                      </button>
                      <button
                        onClick={() => openEditLimits(agent)}
                        className="rounded-md p-1.5 text-gray-400 transition-colors hover:bg-amber-50 hover:text-amber-600"
                        title="Edit limits & fees"
                      >
                        <Edit className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination */}
      {total > 20 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-gray-500">
            Page {page} of {Math.ceil(total / 20)}
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => p + 1)}
              disabled={page * 20 >= total}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      {/* Edit Limits Dialog */}
      <Dialog
        open={editLimitsOpen}
        onOpenChange={(open) => {
          setEditLimitsOpen(open);
          if (!open) setEditingAgent(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Agent Limits & Fees</DialogTitle>
            <DialogDescription>
              {editingAgent
                ? `Configure limits for ${editingAgent.businessName}`
                : 'Configure agent limits'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div>
              <Label className="mb-1.5 text-sm font-medium text-gray-700">
                Daily Limit (KAL)
              </Label>
              <Input
                type="number"
                value={limitForm.dailyLimit}
                onChange={(e) =>
                  setLimitForm((prev) => ({ ...prev, dailyLimit: e.target.value }))
                }
                placeholder="50000"
              />
            </div>
            <div>
              <Label className="mb-1.5 text-sm font-medium text-gray-700">
                Monthly Limit (KAL)
              </Label>
              <Input
                type="number"
                value={limitForm.monthlyLimit}
                onChange={(e) =>
                  setLimitForm((prev) => ({ ...prev, monthlyLimit: e.target.value }))
                }
                placeholder="500000"
              />
            </div>
            <div>
              <Label className="mb-1.5 text-sm font-medium text-gray-700">
                Fee Rate (e.g., 0.005 = 0.5%)
              </Label>
              <Input
                type="number"
                step="0.001"
                value={limitForm.feeRate}
                onChange={(e) =>
                  setLimitForm((prev) => ({ ...prev, feeRate: e.target.value }))
                }
                placeholder="0.005"
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setEditLimitsOpen(false);
                setEditingAgent(null);
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={handleSaveLimits}
              disabled={updateLimitsMutation.isPending}
              className="bg-gradient-to-r from-amber-500 to-orange-500 text-white hover:from-amber-600 hover:to-orange-600"
            >
              {updateLimitsMutation.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : null}
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
