'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  ArrowLeft,
  Check,
  CheckCircle2,
  Loader2,
  Plus,
  Search,
  User,
  Users,
  Copy,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import BeneficiaryForm, { type BeneficiaryFormData } from './BeneficiaryForm';
import type { Beneficiary } from './BeneficiaryTable';

type Step = 1 | 2 | 3 | 4;

interface RecipientUser {
  id: string;
  displayName: string;
  username: string;
  status: string;
}

interface FeeCalc {
  gross: string;
  fee: string;
  net: string;
  rate: string;
}

interface TransactionResult {
  id: string;
  amount: string;
  fee: string;
  net: string;
  beneficiaryName: string;
  recipientName: string;
  createdAt: string;
}

export default function SendOnBehalfForm() {
  const [step, setStep] = useState<Step>(1);

  // Step 1: Beneficiary
  const [selectedBeneficiary, setSelectedBeneficiary] = useState<Beneficiary | null>(null);
  const [beneficiarySearch, setBeneficiarySearch] = useState('');
  const [addBeneficiaryOpen, setAddBeneficiaryOpen] = useState(false);
  const [addBeneficiaryLoading, setAddBeneficiaryLoading] = useState(false);

  // Step 2: Recipient + Amount
  const [recipientQuery, setRecipientQuery] = useState('');
  const [recipientUser, setRecipientUser] = useState<RecipientUser | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [amount, setAmount] = useState('');
  const [feeCalc, setFeeCalc] = useState<FeeCalc | null>(null);

  // Step 4: Result
  const [result, setResult] = useState<TransactionResult | null>(null);

  // General
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const debounceRef = useRef<NodeJS.Timeout | null>(null);

  // Fetch beneficiaries
  const { data: beneficiaries = [], refetch: refetchBeneficiaries } = useQuery<Beneficiary[]>({
    queryKey: ['agent', 'beneficiaries', 'active'],
    queryFn: async () => {
      const res = await fetch('/api/agent/beneficiaries?status=ACTIVE');
      const json = await res.json();
      if (!json.success) return [];
      return json.data ?? [];
    },
  });

  const filteredBeneficiaries = beneficiaries.filter((b) => {
    if (!beneficiarySearch.trim()) return true;
    const q = beneficiarySearch.toLowerCase();
    return (
      b.firstName.toLowerCase().includes(q) ||
      b.lastName.toLowerCase().includes(q) ||
      b.email?.toLowerCase().includes(q) ||
      b.phone?.includes(q)
    );
  });

  // Debounced recipient search
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (!recipientQuery.trim() || recipientQuery.trim().length < 2) {
      setRecipientUser(null);
      setSearchError('');
      setSearching(false);
      return;
    }

    setSearching(true);
    setSearchError('');

    debounceRef.current = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/admin/users?search=${encodeURIComponent(recipientQuery.trim())}&limit=1`,
        );
        const data = await res.json();
        if (data.success && data.data?.length > 0) {
          setRecipientUser(data.data[0]);
          setSearchError('');
        } else {
          setRecipientUser(null);
          setSearchError('User not found');
        }
      } catch {
        setSearchError('Failed to search users');
      } finally {
        setSearching(false);
      }
    }, 500);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [recipientQuery]);

  // Fee calculation
  useEffect(() => {
    if (!amount || parseFloat(amount) <= 0) {
      setFeeCalc(null);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const res = await fetch('/api/tokens/trade', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            recipientId: 'dry-run',
            amount: parseFloat(amount),
            dryRun: true,
            agentMode: true,
          }),
        });
        const data = await res.json();
        if (data.success) {
          setFeeCalc(data.data);
        }
      } catch {
        // silent
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [amount]);

  const handleAddBeneficiary = async (data: BeneficiaryFormData) => {
    setAddBeneficiaryLoading(true);
    try {
      const res = await fetch('/api/agent/beneficiaries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Failed');
      await refetchBeneficiaries();
      setSelectedBeneficiary(json.data);
      setAddBeneficiaryOpen(false);
    } finally {
      setAddBeneficiaryLoading(false);
    }
  };

  const canProceedStep1 = !!selectedBeneficiary;
  const canProceedStep2 = !!recipientUser && !!amount && parseFloat(amount) > 0;

  const handleConfirm = useCallback(async () => {
    if (!selectedBeneficiary || !recipientUser || !amount) return;

    setSubmitting(true);
    setError('');

    try {
      const res = await fetch('/api/agent/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          beneficiaryId: selectedBeneficiary.id,
          recipientId: recipientUser.id,
          amount: parseFloat(amount),
        }),
      });

      const data = await res.json();
      if (data.success) {
        setResult({
          id: data.data.transactionId,
          amount: data.data.amount,
          fee: data.data.fee,
          net: data.data.net,
          beneficiaryName: `${selectedBeneficiary.firstName} ${selectedBeneficiary.lastName}`,
          recipientName: recipientUser.displayName,
          createdAt: new Date().toISOString(),
        });
        setStep(4);
      } else {
        setError(data.error || 'Failed to send tokens');
      }
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }, [selectedBeneficiary, recipientUser, amount]);

  const resetForm = () => {
    setStep(1);
    setSelectedBeneficiary(null);
    setBeneficiarySearch('');
    setRecipientQuery('');
    setRecipientUser(null);
    setAmount('');
    setFeeCalc(null);
    setResult(null);
    setError('');
  };

  const recipientInitials = recipientUser
    ? recipientUser.displayName
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2)
    : '';

  // Step indicators
  const steps = [
    { num: 1, label: 'Beneficiary' },
    { num: 2, label: 'Recipient & Amount' },
    { num: 3, label: 'Review' },
    { num: 4, label: 'Confirmation' },
  ];

  return (
    <div className="mx-auto max-w-2xl">
      {/* Step indicator */}
      <div className="mb-8 flex items-center justify-between">
        {steps.map((s, idx) => (
          <div key={s.num} className="flex items-center">
            <div className="flex flex-col items-center">
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-semibold transition-all ${
                  step >= s.num
                    ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-md'
                    : 'bg-gray-100 text-gray-400'
                }`}
              >
                {step > s.num ? <Check className="h-4 w-4" /> : s.num}
              </div>
              <span
                className={`mt-1.5 text-xs font-medium ${
                  step >= s.num ? 'text-amber-700' : 'text-gray-400'
                }`}
              >
                {s.label}
              </span>
            </div>
            {idx < steps.length - 1 && (
              <div
                className={`mx-2 h-0.5 w-8 sm:w-16 ${
                  step > s.num ? 'bg-amber-400' : 'bg-gray-200'
                }`}
              />
            )}
          </div>
        ))}
      </div>

      {/* Step 1: Select Beneficiary */}
      {step === 1 && (
        <div className="rounded-xl border border-gray-100 bg-white p-6 shadow-card">
          <h2 className="mb-1 text-lg font-semibold text-gray-900">
            Select Beneficiary
          </h2>
          <p className="mb-5 text-sm text-gray-500">
            Choose who you are sending on behalf of.
          </p>

          <div className="mb-4 flex items-center gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <Input
                value={beneficiarySearch}
                onChange={(e) => setBeneficiarySearch(e.target.value)}
                placeholder="Search beneficiaries..."
                className="pl-10"
              />
            </div>
            <Button
              variant="outline"
              onClick={() => setAddBeneficiaryOpen(true)}
              className="shrink-0"
            >
              <Plus className="mr-2 h-4 w-4" />
              Add New
            </Button>
          </div>

          <div className="max-h-80 space-y-2 overflow-y-auto">
            {filteredBeneficiaries.length === 0 ? (
              <p className="py-8 text-center text-sm text-gray-400">
                No active beneficiaries found
              </p>
            ) : (
              filteredBeneficiaries.map((b) => (
                <button
                  key={b.id}
                  onClick={() => setSelectedBeneficiary(b)}
                  className={`flex w-full items-center gap-3 rounded-lg border p-3 text-left transition-all ${
                    selectedBeneficiary?.id === b.id
                      ? 'border-amber-400 bg-amber-50 ring-1 ring-amber-400'
                      : 'border-gray-200 hover:border-amber-300 hover:bg-amber-50/50'
                  }`}
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-100 text-sm font-bold text-amber-700">
                    {b.firstName[0]}
                    {b.lastName[0]}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-gray-900">
                      {b.firstName} {b.lastName}
                    </p>
                    <p className="truncate text-xs text-gray-500">
                      {b.countryCode} &middot; {b.currency}
                      {b.phone ? ` &middot; ${b.phone}` : ''}
                    </p>
                  </div>
                  {selectedBeneficiary?.id === b.id && (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-amber-600" />
                  )}
                </button>
              ))
            )}
          </div>

          <div className="mt-6 flex justify-end">
            <Button
              onClick={() => setStep(2)}
              disabled={!canProceedStep1}
              className="bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-md hover:from-amber-600 hover:to-orange-600"
            >
              Next: Recipient & Amount
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Step 2: Recipient + Amount */}
      {step === 2 && (
        <div className="rounded-xl border border-gray-100 bg-white p-6 shadow-card">
          <h2 className="mb-1 text-lg font-semibold text-gray-900">
            Recipient & Amount
          </h2>
          <p className="mb-5 text-sm text-gray-500">
            Sending on behalf of{' '}
            <span className="font-medium text-amber-700">
              {selectedBeneficiary?.firstName} {selectedBeneficiary?.lastName}
            </span>
          </p>

          <div className="space-y-5">
            {/* Recipient search */}
            <div>
              <Label className="mb-1.5 block text-sm font-medium text-slate-700">
                Recipient Username
              </Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  value={recipientQuery}
                  onChange={(e) => {
                    setRecipientQuery(e.target.value);
                    setRecipientUser(null);
                    setError('');
                  }}
                  placeholder="Search by username..."
                  className="pl-10"
                />
                {searching && (
                  <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-primary-500" />
                )}
              </div>

              {searchError && (
                <p className="mt-1.5 text-xs text-red-500">{searchError}</p>
              )}

              {recipientUser && (
                <div className="mt-3 flex items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 text-sm font-semibold text-emerald-700">
                    {recipientInitials}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900">
                      {recipientUser.displayName}
                    </p>
                    <p className="text-xs text-slate-500">
                      @{recipientUser.username}
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                      recipientUser.status === 'ACTIVE'
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-amber-100 text-amber-700'
                    }`}
                  >
                    {recipientUser.status === 'ACTIVE' ? 'Active' : recipientUser.status}
                  </span>
                </div>
              )}
            </div>

            {/* Amount */}
            <div>
              <Label className="mb-1.5 block text-sm font-medium text-slate-700">
                Amount
              </Label>
              <div className="relative">
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value);
                    setError('');
                  }}
                  placeholder="0.00"
                  className="pr-16 text-lg font-semibold"
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-medium text-slate-400">
                  KAL
                </span>
              </div>
            </div>

            {/* Fee breakdown */}
            {feeCalc && (
              <div className="rounded-lg border border-blue-100 bg-blue-50/50 p-4">
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-500">Amount to Send</span>
                    <span className="font-medium text-gray-900">
                      {parseFloat(feeCalc.gross).toFixed(2)} KAL
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">
                      Fee ({(parseFloat(feeCalc.rate) * 100).toFixed(1)}% agent rate)
                    </span>
                    <span className="font-medium text-red-600">
                      -{parseFloat(feeCalc.fee).toFixed(2)} KAL
                    </span>
                  </div>
                  <div className="border-t border-blue-200 pt-2">
                    <div className="flex justify-between">
                      <span className="font-medium text-gray-700">
                        Recipient Gets
                      </span>
                      <span className="text-lg font-bold text-emerald-600">
                        {parseFloat(feeCalc.net).toFixed(2)} KAL
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {error && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="mt-6 flex gap-3">
            <Button
              variant="outline"
              onClick={() => setStep(1)}
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back
            </Button>
            <Button
              onClick={() => setStep(3)}
              disabled={!canProceedStep2}
              className="flex-1 bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-md hover:from-amber-600 hover:to-orange-600"
            >
              Review Transfer
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Step 3: Review */}
      {step === 3 && selectedBeneficiary && recipientUser && (
        <div className="rounded-xl border border-gray-100 bg-white p-6 shadow-card">
          <h2 className="mb-1 text-lg font-semibold text-gray-900">
            Review Transfer
          </h2>
          <p className="mb-5 text-sm text-gray-500">
            Please confirm the details below.
          </p>

          <div className="space-y-4">
            {/* Beneficiary */}
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
              <p className="mb-1 text-xs font-medium uppercase tracking-wider text-amber-600">
                On Behalf Of
              </p>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-200 text-sm font-bold text-amber-800">
                  {selectedBeneficiary.firstName[0]}
                  {selectedBeneficiary.lastName[0]}
                </div>
                <div>
                  <p className="font-medium text-gray-900">
                    {selectedBeneficiary.firstName} {selectedBeneficiary.lastName}
                  </p>
                  <p className="text-xs text-gray-500">
                    {selectedBeneficiary.countryCode} &middot;{' '}
                    {selectedBeneficiary.currency}
                  </p>
                </div>
              </div>
            </div>

            {/* Recipient */}
            <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
              <p className="mb-1 text-xs font-medium uppercase tracking-wider text-blue-600">
                Sending To
              </p>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-200 text-sm font-bold text-blue-800">
                  {recipientInitials}
                </div>
                <div>
                  <p className="font-medium text-gray-900">
                    {recipientUser.displayName}
                  </p>
                  <p className="text-xs text-gray-500">
                    @{recipientUser.username}
                  </p>
                </div>
              </div>
            </div>

            {/* Amount summary */}
            <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-500">Amount</span>
                  <span className="font-medium text-gray-900">
                    {parseFloat(amount).toFixed(2)} KAL
                  </span>
                </div>
                {feeCalc && (
                  <>
                    <div className="flex justify-between">
                      <span className="text-gray-500">
                        Fee ({(parseFloat(feeCalc.rate) * 100).toFixed(1)}%)
                      </span>
                      <span className="font-medium text-red-600">
                        -{parseFloat(feeCalc.fee).toFixed(2)} KAL
                      </span>
                    </div>
                    <div className="border-t border-gray-300 pt-2">
                      <div className="flex justify-between">
                        <span className="font-semibold text-gray-700">
                          Recipient Gets
                        </span>
                        <span className="text-xl font-bold text-emerald-600">
                          {parseFloat(feeCalc.net).toFixed(2)} KAL
                        </span>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {error && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="mt-6 flex gap-3">
            <Button variant="outline" onClick={() => setStep(2)}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back
            </Button>
            <Button
              onClick={handleConfirm}
              disabled={submitting}
              className="flex-1 bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-md hover:from-amber-600 hover:to-orange-600"
            >
              {submitting ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Processing...
                </span>
              ) : (
                <>
                  Confirm & Send
                  <Check className="ml-2 h-4 w-4" />
                </>
              )}
            </Button>
          </div>
        </div>
      )}

      {/* Step 4: Confirmation / Receipt */}
      {step === 4 && result && (
        <div className="rounded-xl border border-gray-100 bg-white p-6 shadow-card text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100">
            <CheckCircle2 className="h-8 w-8 text-emerald-600" />
          </div>
          <h2 className="text-xl font-bold text-gray-900">
            Transfer Successful!
          </h2>
          <p className="mt-2 text-sm text-gray-500">
            Tokens have been sent successfully.
          </p>

          <div className="mx-auto mt-6 max-w-sm space-y-3 text-left">
            <div className="rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm">
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span className="text-gray-500">Transaction ID</span>
                  <button
                    onClick={() => navigator.clipboard?.writeText(result.id)}
                    className="flex items-center gap-1 font-mono text-xs text-gray-700 hover:text-amber-600"
                  >
                    {result.id.slice(0, 12)}...
                    <Copy className="h-3 w-3" />
                  </button>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">On Behalf Of</span>
                  <span className="font-medium text-gray-900">
                    {result.beneficiaryName}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Recipient</span>
                  <span className="font-medium text-gray-900">
                    {result.recipientName}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Amount Sent</span>
                  <span className="font-medium text-gray-900">
                    {parseFloat(result.amount).toFixed(2)} KAL
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Fee</span>
                  <span className="font-medium text-red-600">
                    -{parseFloat(result.fee).toFixed(2)} KAL
                  </span>
                </div>
                <div className="border-t border-gray-300 pt-2">
                  <div className="flex justify-between">
                    <span className="font-medium text-gray-700">
                      Recipient Got
                    </span>
                    <span className="text-lg font-bold text-emerald-600">
                      {parseFloat(result.net).toFixed(2)} KAL
                    </span>
                  </div>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Date</span>
                  <span className="text-gray-700">
                    {new Date(result.createdAt).toLocaleString()}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 flex gap-3 justify-center">
            <Button variant="outline" onClick={resetForm}>
              Send Another
            </Button>
            <Button
              variant="ghost"
              onClick={() => (window.location.href = '/agent')}
            >
              Back to Dashboard
            </Button>
          </div>
        </div>
      )}

      {/* Add Beneficiary Dialog */}
      <Dialog open={addBeneficiaryOpen} onOpenChange={setAddBeneficiaryOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add New Beneficiary</DialogTitle>
            <DialogDescription>
              Create a new beneficiary to send tokens on their behalf.
            </DialogDescription>
          </DialogHeader>
          <BeneficiaryForm
            onSubmit={handleAddBeneficiary}
            onCancel={() => setAddBeneficiaryOpen(false)}
            submitLabel="Add Beneficiary"
            isLoading={addBeneficiaryLoading}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
