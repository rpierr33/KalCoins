'use client';

interface FeeBreakdownProps {
  gross: string;
  feeRate: string;
  feeAmount: string;
  net: string;
  label?: {
    gross?: string;
    fee?: string;
    net?: string;
  };
  variant?: 'default' | 'compact';
}

export default function FeeBreakdown({
  gross,
  feeRate,
  feeAmount,
  net,
  label,
  variant = 'default',
}: FeeBreakdownProps) {
  const grossNum = parseFloat(gross);
  const feeNum = parseFloat(feeAmount);
  const netNum = parseFloat(net);
  const rateNum = parseFloat(feeRate);

  const format = (n: number) =>
    n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  if (variant === 'compact') {
    return (
      <div className="space-y-1.5 text-sm">
        <div className="flex justify-between text-slate-600">
          <span>{label?.gross || 'Gross'}</span>
          <span className="font-medium text-slate-900">{format(grossNum)} KAL</span>
        </div>
        <div className="flex justify-between text-slate-500">
          <span>{label?.fee || 'Fee'} ({(rateNum * 100).toFixed(1)}%)</span>
          <span className="text-red-500">-{format(feeNum)} KAL</span>
        </div>
        <div className="border-t border-dashed border-slate-200 pt-1.5">
          <div className="flex justify-between font-semibold text-slate-900">
            <span>{label?.net || 'Net'}</span>
            <span className="text-emerald-600">{format(netNum)} KAL</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
      <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
        Fee Breakdown
      </h4>
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-sm text-slate-600">{label?.gross || 'Gross Amount'}</span>
          <span className="text-sm font-medium text-slate-900">{format(grossNum)} KAL</span>
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span className="text-sm text-slate-600">{label?.fee || 'Platform Fee'}</span>
            <span className="inline-flex items-center rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
              {(rateNum * 100).toFixed(1)}%
            </span>
          </div>
          <span className="text-sm font-medium text-red-500">-{format(feeNum)} KAL</span>
        </div>

        <div className="border-t border-slate-200" />

        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-slate-900">
            {label?.net || 'You Receive'}
          </span>
          <span className="text-base font-bold text-emerald-600">{format(netNum)} KAL</span>
        </div>
      </div>
    </div>
  );
}
