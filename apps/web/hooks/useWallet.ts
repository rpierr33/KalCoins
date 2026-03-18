'use client';

import { useQuery } from '@tanstack/react-query';
import type { WalletOverview } from '@kalcoins/shared';

export function useWallet() {
  return useQuery<WalletOverview>({
    queryKey: ['wallet'],
    queryFn: async () => {
      const res = await fetch('/api/wallet');
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      return data.data;
    },
    refetchInterval: 30000, // refresh every 30s
  });
}
