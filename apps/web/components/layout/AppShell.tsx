'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import { Sidebar } from '@/components/layout/Sidebar';
import { Topbar } from '@/components/layout/Topbar';
import { TooltipProvider } from '@/components/ui/tooltip';

interface AppShellProps {
  children: React.ReactNode;
  title?: string;
  showSearch?: boolean;
  user?: {
    name?: string | null;
    email?: string | null;
    image?: string | null;
  };
  notificationCount?: number;
}

export function AppShell({
  children,
  title = 'Dashboard',
  showSearch = true,
  user,
  notificationCount = 0,
}: AppShellProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);

  return (
    <TooltipProvider>
      <div className="min-h-screen bg-gray-50/50">
        {/* Sidebar */}
        <Sidebar
          collapsed={sidebarCollapsed}
          onCollapse={setSidebarCollapsed}
          mobileOpen={mobileOpen}
          onMobileClose={() => setMobileOpen(false)}
          user={user}
        />

        {/* Main area */}
        <div
          className={cn(
            'transition-all duration-300',
            sidebarCollapsed ? 'lg:pl-[72px]' : 'lg:pl-64',
          )}
        >
          {/* Topbar */}
          <Topbar
            title={title}
            showSearch={showSearch}
            sidebarCollapsed={sidebarCollapsed}
            notificationCount={notificationCount}
            user={user}
            onMenuClick={() => {
              if (window.innerWidth < 1024) {
                setMobileOpen(true);
              } else {
                setSidebarCollapsed(!sidebarCollapsed);
              }
            }}
          />

          {/* Content */}
          <main className="p-4 sm:p-6 lg:p-8">
            {children}
          </main>
        </div>
      </div>
    </TooltipProvider>
  );
}
