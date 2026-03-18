import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import AgentDashboard from '@/components/agent/AgentDashboard';

export const metadata = {
  title: 'Agent Dashboard | KalCoins',
};

export default async function AgentDashboardPage() {
  const session = await auth();

  if (!session?.user) {
    redirect('/sign-in');
  }

  const displayName = session.user.name || 'Agent';

  return <AgentDashboard displayName={displayName} />;
}
