'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  Edit,
  Loader2,
  Mail,
  ShieldCheck,
  ShieldOff,
  User,
  Users,
  Briefcase,
  Phone,
  Calendar,
  TrendingUp,
  Wallet,
  Save,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';

/* ---------- types ---------- */
interface AgentDetail {
  id: string;
  businessName: string;
  contactName: string;
  username: string;
  email: string;
  phone: string;
  status: string;
  verified: boolean;
  dailyLimit: number;
  monthlyLimit: number;
  dailyUsed: number;
  monthlyUsed: number;
  feeRate: string;
  totalVolume: string;
  createdAt: string;
}

interface AgentBeneficiary {
  id: string;
  firstName: string;
  lastName: string;
  countryCode: string;
  currency: string;
  status: string;
}

interface AgentTransaction {
  id: string;
  amount: string;
  fee: string;
  beneficiaryName: string;
  recipientName: string;
  status: string;
  createdAt: string;
}

const txStatusColors: Record<string, string> = {
  COMPLETED: 'bg-emerald-50 text-emerald-700',
  PENDING: 'bg-amber-50 text-amber-700',
  FAILED: 'bg-red-50 text-red-700',
};

/* ---------- page ---------- */
export default function AdminAgentDetailPage() {
  const params = useParams();
  const queryClient = useQueryClient();
  const agentId = params.id as string;

  const [editingLimits, setEditingLimits] = useState(false);
  const [limitsForm, setLimitsForm] = useState({
    dailyLimit: '',
    monthlyLimit: '',
    feeRate: '',
  });

  // Fetch agent details
  const { data: agent, isLoading: agentLoading } = useQuery<AgentDetail>({
    queryKey: ['admin', 'agents', agentId],
    queryFn: async () => {
      const res = await fetch(`/api/admin/agents/${agentId}`);
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Not found');
      return json.data;
    },
    onSuccess: (data: AgentDetail) => {
      setLimitsForm({
        dailyLimit: String(data.dailyLimit),
        monthlyLimit: String(data.monthlyLimit),
        feeRate: data.feeRate,
      });
    },
  } as any);

  // Fetch beneficiaries
  const { data: beneficiaries = [] } = useQuery<AgentBeneficiary[]>({
    queryKey: ['admin', 'agents', agentId, 'beneficiaries'],
    queryFn: async () => {
      const res = await fetch(`/api/admin/agents/${agentId}/beneficiaries`);
      const json = await res.json();
      if (!json.success) return [];
      return json.data ?? [];
    },
  });

  // Fetch recent transactions
  const { data: transactions = [] } = useQuery<AgentTransaction[]>({
    queryKey: ['admin', 'agents', agentId, 'transactions'],
    queryFn: async () => {
      const res = await fetch(`/api/admin/agents/${agentId}/transactions?limit=15`);
      const json = await res.json();
      if (!json.success) return [];
      return json.data ?? [];
    },
  });

  // Verify/unverify mutation
  const verifyMutation = useMutation({
    mutationFn: async (verify: boolean) => {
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
      queryClient.invalidateQueries({ queryKey: ['admin', 'agents', agentId] });
    },
  });

  // Update limits mutation
  const updateLimitsMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/admin/agents/${agentId}/limits`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dailyLimit: parseInt(limitsForm.dailyLimit) || 0,
          monthlyLimit: parseInt(limitsForm.monthlyLimit) || 0,
          feeRate: parseFloat(limitsForm.feeRate) || 0,
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Failed');
      return json.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'agents', agentId] });
      setEditingLimits(false);
    },
  });

  if (agentLoading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-amber-500" />
      </div>
    );
  }

  if (!agent) {
    return (
      <div className="space-y-4 text-center">
        <p className="text-sm text-gray-400">Agent not found</p>
        <Link href="/admin/agents" className="text-sm text-amber-600 hover:text-amber-800">
          Back to agents
        </Link>
      </div>
    );
  }

  const dailyPercent = agent.dailyLimit > 0 ? (agent.dailyUsed / agent.dailyLimit) * 100 : 0;
  const monthlyPercent = agent.monthlyLimit > 0 ? (agent.monthlyUsed / agent.monthlyLimit) * 100 : 0;

  return (
    <div className="space-y-6">
      {/* Back */}
      <Link
        href="/admin/agents"
        className="inline-flex items-center gap-2 text-sm font-medium text-gray-500 hover:text-gray-700"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Agents
      </Link>

      {/* Agent Profile Card */}
      <div className="rounded-xl border border-gray-100 bg-white p-6 shadow-card">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-amber-400 to-orange-500 text-lg font-bold text-white shadow-md">
              {agent.contactName
                .split(' ')
                .map((n) => n[0])
                .join('')
                .toUpperCase()
                .slice(0, 2)}
            </div>
            <div>
              <h1 className="text-xl font-bold text-gray-900">{agent.businessName}</h1>
              <p className="text-sm text-gray-500">@{agent.username}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {agent.verified ? (
              <Badge variant="success" className="gap-1">
                <ShieldCheck className="h-3 w-3" />
                Verified
              </Badge>
            ) : (
              <Badge variant="warning" className="gap-1">
                <ShieldOff className="h-3 w-3" />
                Unverified
              </Badge>
            )}
            <Button
              variant={agent.verified ? 'destructive' : 'default'}
              size="sm"
              onClick={() => verifyMutation.mutate(!agent.verified)}
              disabled={verifyMutation.isPending}
              className={
                !agent.verified
                  ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white hover:from-emerald-600 hover:to-teal-600'
                  : ''
              }
            >
              {verifyMutation.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : agent.verified ? (
                <ShieldOff className="mr-2 h-4 w-4" />
              ) : (
                <ShieldCheck className="mr-2 h-4 w-4" />
              )}
              {agent.verified ? 'Revoke Verification' : 'Verify Agent'}
            </Button>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex items-center gap-3 rounded-lg bg-gray-50 p-3">
            <User className="h-4 w-4 text-gray-400" />
            <div>
              <p className="text-xs text-gray-500">Contact</p>
              <p className="text-sm font-medium text-gray-900">{agent.contactName}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-lg bg-gray-50 p-3">
            <Mail className="h-4 w-4 text-gray-400" />
            <div>
              <p className="text-xs text-gray-500">Email</p>
              <p className="text-sm font-medium text-gray-900">{agent.email}</p>
            </div>
          </div>
          {agent.phone && (
            <div className="flex items-center gap-3 rounded-lg bg-gray-50 p-3">
              <Phone className="h-4 w-4 text-gray-400" />
              <div>
                <p className="text-xs text-gray-500">Phone</p>
                <p className="text-sm font-medium text-gray-900">{agent.phone}</p>
              </div>
            </div>
          )}
          <div className="flex items-center gap-3 rounded-lg bg-gray-50 p-3">
            <Calendar className="h-4 w-4 text-gray-400" />
            <div>
              <p className="text-xs text-gray-500">Joined</p>
              <p className="text-sm font-medium text-gray-900">
                {new Date(agent.createdAt).toLocaleDateString()}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-lg bg-amber-50 p-3">
            <TrendingUp className="h-4 w-4 text-amber-500" />
            <div>
              <p className="text-xs text-amber-600">Total Volume</p>
              <p className="text-sm font-bold text-amber-800">
                {parseFloat(agent.totalVolume).toLocaleString()} KAL
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Limits & Fees Editor */}
      <div className="rounded-xl border border-gray-100 bg-white p-6 shadow-card">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900">
            Transaction Limits & Fees
          </h2>
          {!editingLimits ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setEditingLimits(true)}
            >
              <Edit className="mr-2 h-4 w-4" />
              Edit
            </Button>
          ) : (
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setEditingLimits(false)}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => updateLimitsMutation.mutate()}
                disabled={updateLimitsMutation.isPending}
                className="bg-gradient-to-r from-amber-500 to-orange-500 text-white hover:from-amber-600 hover:to-orange-600"
              >
                {updateLimitsMutation.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Save className="mr-2 h-4 w-4" />
                )}
                Save
              </Button>
            </div>
          )}
        </div>

        {editingLimits ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <Label className="mb-1.5 text-sm font-medium text-gray-700">
                Daily Limit (KAL)
              </Label>
              <Input
                type="number"
                value={limitsForm.dailyLimit}
                onChange={(e) =>
                  setLimitsForm((prev) => ({ ...prev, dailyLimit: e.target.value }))
                }
              />
            </div>
            <div>
              <Label className="mb-1.5 text-sm font-medium text-gray-700">
                Monthly Limit (KAL)
              </Label>
              <Input
                type="number"
                value={limitsForm.monthlyLimit}
                onChange={(e) =>
                  setLimitsForm((prev) => ({ ...prev, monthlyLimit: e.target.value }))
                }
              />
            </div>
            <div>
              <Label className="mb-1.5 text-sm font-medium text-gray-700">
                Fee Rate (e.g. 0.005 = 0.5%)
              </Label>
              <Input
                type="number"
                step="0.001"
                value={limitsForm.feeRate}
                onChange={(e) =>
                  setLimitsForm((prev) => ({ ...prev, feeRate: e.target.value }))
                }
              />
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Daily */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-medium text-gray-600">Daily Limit</span>
                <span className="text-sm font-semibold text-gray-900">
                  {agent.dailyUsed.toLocaleString()} / {agent.dailyLimit.toLocaleString()} KAL
                </span>
              </div>
              <Progress
                value={agent.dailyUsed}
                max={agent.dailyLimit}
                className="h-3 bg-gray-100"
                indicatorClassName={`bg-gradient-to-r ${
                  dailyPercent >= 90
                    ? 'from-red-500 to-rose-500'
                    : dailyPercent >= 70
                      ? 'from-amber-500 to-orange-500'
                      : 'from-emerald-500 to-teal-500'
                }`}
              />
            </div>

            {/* Monthly */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-medium text-gray-600">Monthly Limit</span>
                <span className="text-sm font-semibold text-gray-900">
                  {agent.monthlyUsed.toLocaleString()} / {agent.monthlyLimit.toLocaleString()} KAL
                </span>
              </div>
              <Progress
                value={agent.monthlyUsed}
                max={agent.monthlyLimit}
                className="h-3 bg-gray-100"
                indicatorClassName={`bg-gradient-to-r ${
                  monthlyPercent >= 90
                    ? 'from-red-500 to-rose-500'
                    : monthlyPercent >= 70
                      ? 'from-amber-500 to-orange-500'
                      : 'from-blue-500 to-indigo-500'
                }`}
              />
            </div>

            {/* Fee */}
            <div className="rounded-lg bg-gray-50 p-3">
              <span className="text-sm text-gray-600">Custom Fee Rate: </span>
              <span className="text-sm font-bold text-gray-900">
                {(parseFloat(agent.feeRate) * 100).toFixed(2)}%
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Two column: Transactions + Beneficiaries */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Recent Transactions */}
        <div className="lg:col-span-2 rounded-xl border border-gray-100 bg-white p-6 shadow-card">
          <h2 className="mb-4 text-lg font-semibold text-gray-900">
            Recent Transactions
          </h2>

          {transactions.length === 0 ? (
            <p className="py-8 text-center text-sm text-gray-400">
              No transactions yet
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[500px]">
                <thead>
                  <tr className="border-b border-gray-100">
                    <th className="pb-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                      Beneficiary
                    </th>
                    <th className="pb-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                      Recipient
                    </th>
                    <th className="pb-3 text-right text-xs font-semibold uppercase tracking-wider text-gray-500">
                      Amount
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
                    <tr key={tx.id} className="hover:bg-gray-50/60">
                      <td className="py-2.5 pr-3 text-sm text-gray-900">
                        {tx.beneficiaryName}
                      </td>
                      <td className="py-2.5 pr-3 text-sm text-gray-600">
                        {tx.recipientName}
                      </td>
                      <td className="py-2.5 pr-3 text-right text-sm font-semibold text-gray-900">
                        {parseFloat(tx.amount).toFixed(2)} KAL
                      </td>
                      <td className="py-2.5 text-center">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                            txStatusColors[tx.status] || 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {tx.status}
                        </span>
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap text-xs text-gray-500">
                        {new Date(tx.createdAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Beneficiary List */}
        <div className="rounded-xl border border-gray-100 bg-white p-6 shadow-card">
          <h2 className="mb-4 text-lg font-semibold text-gray-900">
            Beneficiaries ({beneficiaries.length})
          </h2>

          {beneficiaries.length === 0 ? (
            <p className="py-8 text-center text-sm text-gray-400">
              No beneficiaries
            </p>
          ) : (
            <div className="space-y-2">
              {beneficiaries.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center gap-3 rounded-lg border border-gray-100 p-3 hover:bg-gray-50"
                >
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-100 text-xs font-bold text-amber-700">
                    {b.firstName[0]}
                    {b.lastName[0]}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-gray-900">
                      {b.firstName} {b.lastName}
                    </p>
                    <p className="text-xs text-gray-500">
                      {b.countryCode} &middot; {b.currency}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      b.status === 'ACTIVE'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-gray-100 text-gray-500'
                    }`}
                  >
                    {b.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
