import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import DashboardClient from './DashboardClient';

export const metadata = {
  title: 'Dashboard | KalCoins',
  description: 'Your KalCoins dashboard',
};

export default async function DashboardPage() {
  const session = await auth();
  if (!session?.user) redirect('/sign-in');

  const displayName = session.user.name || 'User';

  // Wallet data will be fetched client-side via useWallet hook
  const walletData = null;

  return (
    <DashboardClient
      displayName={displayName}
      walletData={walletData}
    />
  );
}
