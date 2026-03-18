'use client';

import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ShieldAlert,
  Loader2,
} from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

interface AgentLimits {
  dailyLimit: number;
  dailyUsed: number;
  monthlyLimit: number;
  monthlyUsed: number;
  verificationStatus: 'VERIFIED' | 'PENDING' | 'REJECTED' | 'UNVERIFIED';
}

export default function AgentLimitsBanner() {
  const { data, isLoading, error } = useQuery<AgentLimits>({
    queryKey: ['agent', 'limits'],
    queryFn: async () => {
      const res = await fetch('/api/agent/limits');
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Failed to load limits');
      return json.data;
    },
    refetchInterval: 60_000,
  });

  if (isLoading) {
    return (
      <div className="rounded-xl border border-gray-100 bg-white p-6 shadow-card">
        <div className="flex items-center justify-center py-4">
          <Loader2 className="h-5 w-5 animate-spin text-amber-500" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return null;
  }

  const dailyPercent = data.dailyLimit > 0 ? (data.dailyUsed / data.dailyLimit) * 100 : 0;
  const monthlyPercent = data.monthlyLimit > 0 ? (data.monthlyUsed / data.monthlyLimit) * 100 : 0;

  const isVerified = data.verificationStatus === 'VERIFIED';
  const isPending = data.verificationStatus === 'PENDING';

  const getDailyColor = () => {
    if (dailyPercent >= 90) return 'from-red-500 to-rose-500';
    if (dailyPercent >= 70) return 'from-amber-500 to-orange-500';
    return 'from-emerald-500 to-teal-500';
  };

  const getMonthlyColor = () => {
    if (monthlyPercent >= 90) return 'from-red-500 to-rose-500';
    if (monthlyPercent >= 70) return 'from-amber-500 to-orange-500';
    return 'from-blue-500 to-indigo-500';
  };

  return (
    <div className="space-y-4">
      {/* Verification Banner */}
      {!isVerified && (
        <div
          className={cn(
            'flex items-center gap-3 rounded-xl border px-5 py-4',
            isPending
              ? 'border-amber-200 bg-amber-50'
              : 'border-red-200 bg-red-50',
          )}
        >
          {isPending ? (
            <Clock className="h-5 w-5 shrink-0 text-amber-600" />
          ) : (
            <ShieldAlert className="h-5 w-5 shrink-0 text-red-600" />
          )}
          <div className="flex-1">
            <p
              className={cn(
                'text-sm font-semibold',
                isPending ? 'text-amber-800' : 'text-red-800',
              )}
            >
              {isPending
                ? 'Your agent account is pending verification'
                : 'Your agent account is not yet verified'}
            </p>
            <p
              className={cn(
                'mt-0.5 text-xs',
                isPending ? 'text-amber-600' : 'text-red-600',
              )}
            >
              {isPending
                ? 'We are reviewing your application. This usually takes 1-2 business days.'
                : 'Please complete the verification process to unlock higher limits and reduced fees.'}
            </p>
          </div>
          <Badge variant={isPending ? 'warning' : 'destructive'}>
            {isPending ? 'Pending' : 'Unverified'}
          </Badge>
        </div>
      )}

      {/* Limits Card */}
      <div className="rounded-xl border border-gray-100 bg-white p-6 shadow-card">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-900">
            Transaction Limits
          </h3>
          {isVerified && (
            <div className="flex items-center gap-1.5 text-emerald-600">
              <CheckCircle2 className="h-4 w-4" />
              <span className="text-xs font-medium">Verified Agent</span>
            </div>
          )}
        </div>

        <div className="space-y-5">
          {/* Daily Limit */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-medium text-gray-500">
                Daily Limit
              </span>
              <span className="text-xs font-semibold text-gray-700">
                {data.dailyUsed.toLocaleString()} / {data.dailyLimit.toLocaleString()} KAL
              </span>
            </div>
            <Progress
              value={data.dailyUsed}
              max={data.dailyLimit}
              className="h-2.5 bg-gray-100"
              indicatorClassName={cn('bg-gradient-to-r', getDailyColor())}
            />
            {dailyPercent >= 90 && (
              <div className="mt-1.5 flex items-center gap-1 text-xs text-red-600">
                <AlertTriangle className="h-3 w-3" />
                <span>Approaching daily limit</span>
              </div>
            )}
          </div>

          {/* Monthly Limit */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-medium text-gray-500">
                Monthly Limit
              </span>
              <span className="text-xs font-semibold text-gray-700">
                {data.monthlyUsed.toLocaleString()} / {data.monthlyLimit.toLocaleString()} KAL
              </span>
            </div>
            <Progress
              value={data.monthlyUsed}
              max={data.monthlyLimit}
              className="h-2.5 bg-gray-100"
              indicatorClassName={cn('bg-gradient-to-r', getMonthlyColor())}
            />
            {monthlyPercent >= 90 && (
              <div className="mt-1.5 flex items-center gap-1 text-xs text-red-600">
                <AlertTriangle className="h-3 w-3" />
                <span>Approaching monthly limit</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
