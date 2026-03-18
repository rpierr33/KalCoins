'use client';

import { useSession } from 'next-auth/react';
import { useRouter, usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import AppShell from '@/components/layout/app-shell';

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { data: session, status } = useSession();
  const router = useRouter();
  const pathname = usePathname();

  // Determine user role from session
  const role = (session?.user as any)?.role;
  const isAgent = role === 'AGENT';

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.replace('/sign-in');
    }
  }, [status, router]);

  // Redirect agents hitting /dashboard to /agent
  useEffect(() => {
    if (status === 'authenticated' && isAgent && pathname === '/dashboard') {
      router.replace('/agent');
    }
  }, [status, isAgent, pathname, router]);

  if (status === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-xl gradient-bg flex items-center justify-center animate-pulse">
            <span className="text-white font-bold">KC</span>
          </div>
          <Loader2 className="w-6 h-6 animate-spin text-primary-500" />
          <p className="text-sm text-gray-500">Loading...</p>
        </div>
      </div>
    );
  }

  if (!session) {
    return null;
  }

  return <AppShell>{children}</AppShell>;
}
