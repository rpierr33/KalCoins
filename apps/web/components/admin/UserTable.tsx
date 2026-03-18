'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ChevronUp,
  ChevronDown,
  Shield,
  ShieldOff,
  Loader2,
  Eye,
} from 'lucide-react';

/* ---------- types ---------- */
interface AdminUser {
  id: string;
  email: string;
  displayName: string;
  countryCode: string;
  preferredCurrency: string;
  role: string;
  status: string;
  avatarUrl: string | null;
  createdAt: string;
  lastActiveAt: string | null;
  walletBalance: string;
  walletFrozen: string;
}

interface UserTableProps {
  users: AdminUser[];
  sortField: string;
  sortOrder: 'asc' | 'desc';
  onSort: (field: string) => void;
  onViewUser: (user: AdminUser) => void;
}

/* ---------- helpers ---------- */
const statusBadge: Record<string, string> = {
  PENDING_VERIFICATION: 'bg-amber-50 text-amber-700',
  ACTIVE: 'bg-accent-50 text-accent-700',
  FROZEN: 'bg-blue-50 text-blue-700',
  SUSPENDED: 'bg-red-50 text-red-700',
  CLOSED: 'bg-gray-100 text-gray-600',
};

const roleBadge: Record<string, string> = {
  USER: 'bg-gray-100 text-gray-600',
  ADMIN: 'bg-indigo-50 text-indigo-700',
  SUPER_ADMIN: 'bg-violet-50 text-violet-700',
};

function getInitials(name: string) {
  return name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

/* ---------- component ---------- */
export function UserTable({ users, sortField, sortOrder, onSort, onViewUser }: UserTableProps) {
  const queryClient = useQueryClient();
  const [freezingId, setFreezingId] = useState<string | null>(null);

  const freezeMutation = useMutation({
    mutationFn: async ({ userId, freeze, reason }: { userId: string; freeze: boolean; reason: string }) => {
      setFreezingId(userId);
      const res = await fetch(`/api/admin/users/${userId}/freeze`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ freeze, reason }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Failed');
      return json.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
    onSettled: () => {
      setFreezingId(null);
    },
  });

  const handleFreeze = (user: AdminUser) => {
    const freeze = user.status !== 'SUSPENDED';
    const reason = freeze
      ? prompt('Reason for freezing this account:')
      : prompt('Reason for unfreezing this account:');
    if (reason === null) return;
    freezeMutation.mutate({ userId: user.id, freeze, reason });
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
      onClick={() => onSort(field)}
    >
      {label}
      <SortIcon field={field} />
    </th>
  );

  if (users.length === 0) {
    return (
      <div className="py-12 text-center text-sm text-gray-400">No users found</div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-gray-100 bg-white shadow-card">
      <table className="w-full min-w-[900px]">
        <thead className="border-b border-gray-50 bg-gray-50/50">
          <tr>
            {th('User', 'displayName')}
            {th('Email', 'email')}
            {th('Country', 'countryCode')}
            {th('Status', 'status')}
            {th('Role', 'role')}
            {th('Balance', 'walletBalance')}
            {th('Joined', 'createdAt')}
            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
              Actions
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-50">
          {users.map((user) => (
            <tr
              key={user.id}
              className="cursor-pointer transition-colors hover:bg-gray-50/60"
              onClick={() => onViewUser(user)}
            >
              <td className="px-4 py-3">
                <div className="flex items-center gap-3">
                  {user.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.displayName}
                      className="h-8 w-8 rounded-full object-cover"
                    />
                  ) : (
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-fintech text-xs font-bold text-white">
                      {getInitials(user.displayName)}
                    </div>
                  )}
                  <span className="text-sm font-medium text-gray-900">{user.displayName}</span>
                </div>
              </td>
              <td className="px-4 py-3 text-sm text-gray-600">{user.email}</td>
              <td className="px-4 py-3 text-sm text-gray-600">{user.countryCode}</td>
              <td className="px-4 py-3">
                <span
                  className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    statusBadge[user.status] ?? 'bg-gray-100 text-gray-600'
                  }`}
                >
                  {user.status}
                </span>
              </td>
              <td className="px-4 py-3">
                <span
                  className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    roleBadge[user.role] ?? 'bg-gray-100 text-gray-600'
                  }`}
                >
                  {user.role}
                </span>
              </td>
              <td className="px-4 py-3 text-sm font-medium text-gray-900">
                {parseFloat(user.walletBalance).toFixed(2)} KLC
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-500">
                {new Date(user.createdAt).toLocaleDateString()}
              </td>
              <td className="px-4 py-3">
                <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                  <button
                    onClick={() => onViewUser(user)}
                    className="rounded-md p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
                    title="View details"
                  >
                    <Eye className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => handleFreeze(user)}
                    disabled={freezingId === user.id}
                    className={`rounded-md p-1.5 transition-colors ${
                      user.status === 'SUSPENDED'
                        ? 'text-accent hover:bg-accent-50'
                        : 'text-destructive hover:bg-red-50'
                    } disabled:opacity-50`}
                    title={user.status === 'SUSPENDED' ? 'Unfreeze' : 'Freeze'}
                  >
                    {freezingId === user.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : user.status === 'SUSPENDED' ? (
                      <ShieldOff className="h-4 w-4" />
                    ) : (
                      <Shield className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
