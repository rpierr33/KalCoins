'use client';

import SendOnBehalfForm from '@/components/agent/SendOnBehalfForm';

export default function AgentSendPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 md:p-6 lg:p-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Send on Behalf</h1>
        <p className="mt-1 text-sm text-gray-500">
          Send tokens on behalf of one of your beneficiaries.
        </p>
      </div>

      <SendOnBehalfForm />
    </div>
  );
}
