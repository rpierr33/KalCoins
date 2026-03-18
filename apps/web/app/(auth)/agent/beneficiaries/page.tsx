'use client';

import { useQuery } from '@tanstack/react-query';
import BeneficiaryTable, { type Beneficiary } from '@/components/agent/BeneficiaryTable';

export default function BeneficiariesPage() {
  const { data: beneficiaries = [], isLoading } = useQuery<Beneficiary[]>({
    queryKey: ['agent', 'beneficiaries'],
    queryFn: async () => {
      const res = await fetch('/api/agent/beneficiaries');
      const json = await res.json();
      if (!json.success) return [];
      return json.data ?? [];
    },
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-6 lg:p-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Beneficiaries</h1>
        <p className="mt-1 text-sm text-gray-500">
          Manage the people you send tokens on behalf of.
        </p>
      </div>

      <BeneficiaryTable beneficiaries={beneficiaries} isLoading={isLoading} />
    </div>
  );
}
