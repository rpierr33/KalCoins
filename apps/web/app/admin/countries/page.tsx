'use client';

import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2, Search, Globe } from 'lucide-react';

/* ---------- types ---------- */
interface Country {
  code: string;
  name: string;
  currencyCode: string;
  currencySymbol: string;
  purchaseEnabled: boolean;
  cashoutEnabled: boolean;
  tradingEnabled: boolean;
  minPurchaseTokens: string;
  maxPurchaseTokens: string;
  minCashoutTokens: string;
  maxCashoutTokens: string;
  userCount: number;
}

/* ---------- toggle component ---------- */
function Toggle({
  enabled,
  onChange,
  disabled,
}: {
  enabled: boolean;
  onChange: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onChange}
      disabled={disabled}
      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
        enabled ? 'bg-accent' : 'bg-gray-200'
      } ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
      role="switch"
      aria-checked={enabled}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
          enabled ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

/* ---------- country flag emoji ---------- */
function countryFlag(code: string) {
  const codePoints = code
    .toUpperCase()
    .split('')
    .map((char) => 0x1f1e6 - 65 + char.charCodeAt(0));
  return String.fromCodePoint(...codePoints);
}

/* ---------- page ---------- */
export default function AdminCountriesPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');

  const { data, isLoading, isError } = useQuery({
    queryKey: ['admin', 'countries'],
    queryFn: async () => {
      const res = await fetch('/api/admin/countries');
      if (!res.ok) throw new Error('Failed to fetch');
      const json = await res.json();
      return json.data as Country[];
    },
  });

  const countries = data ?? [];

  const filtered = useMemo(() => {
    if (!search.trim()) return countries;
    const q = search.toLowerCase();
    return countries.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.currencyCode.toLowerCase().includes(q),
    );
  }, [countries, search]);

  const toggleMutation = useMutation({
    mutationFn: async ({
      code,
      field,
      value,
    }: {
      code: string;
      field: string;
      value: boolean;
    }) => {
      const res = await fetch(`/api/admin/countries/${code}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [field]: value }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Update failed');
      return json.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'countries'] });
    },
  });

  const handleToggle = (code: string, field: string, currentValue: boolean) => {
    toggleMutation.mutate({ code, field, value: !currentValue });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Country Management</h1>
        <p className="mt-1 text-sm text-gray-500">
          {countries.length} countries configured
        </p>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
        <input
          type="text"
          placeholder="Search countries..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full rounded-lg border border-gray-200 bg-white py-2.5 pl-10 pr-3 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
        />
      </div>

      {/* Table */}
      {isLoading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-500" />
        </div>
      ) : isError ? (
        <div className="rounded-xl border border-red-100 bg-red-50 p-8 text-center text-sm text-red-600">
          Failed to load countries
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-gray-100 bg-white py-12 text-center shadow-card">
          <Globe className="mx-auto mb-3 h-8 w-8 text-gray-300" />
          <p className="text-sm text-gray-400">
            {search ? 'No countries match your search' : 'No countries configured'}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-100 bg-white shadow-card">
          <table className="w-full min-w-[850px]">
            <thead className="border-b border-gray-50 bg-gray-50/50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                  Country
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                  Code
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                  Currency
                </th>
                <th className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wider text-gray-500">
                  Purchase
                </th>
                <th className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wider text-gray-500">
                  Cashout
                </th>
                <th className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wider text-gray-500">
                  Trading
                </th>
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-gray-500">
                  Users
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filtered.map((country) => (
                <tr key={country.code} className="hover:bg-gray-50/50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xl">{countryFlag(country.code)}</span>
                      <span className="text-sm font-medium text-gray-900">{country.name}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-sm text-gray-600">{country.code}</td>
                  <td className="px-4 py-3 text-sm text-gray-600">
                    {country.currencySymbol} {country.currencyCode}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <Toggle
                      enabled={country.purchaseEnabled}
                      onChange={() =>
                        handleToggle(country.code, 'purchaseEnabled', country.purchaseEnabled)
                      }
                      disabled={toggleMutation.isPending}
                    />
                  </td>
                  <td className="px-4 py-3 text-center">
                    <Toggle
                      enabled={country.cashoutEnabled}
                      onChange={() =>
                        handleToggle(country.code, 'cashoutEnabled', country.cashoutEnabled)
                      }
                      disabled={toggleMutation.isPending}
                    />
                  </td>
                  <td className="px-4 py-3 text-center">
                    <Toggle
                      enabled={country.tradingEnabled}
                      onChange={() =>
                        handleToggle(country.code, 'tradingEnabled', country.tradingEnabled)
                      }
                      disabled={toggleMutation.isPending}
                    />
                  </td>
                  <td className="px-4 py-3 text-right text-sm text-gray-600">
                    {country.userCount.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
