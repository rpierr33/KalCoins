'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Wallet,
  Coins,
  ArrowLeftRight,
  Banknote,
  MessageCircle,
  History,
  Settings,
  LogOut,
  X,
  ChevronLeft,
  Send,
  Users,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';

interface NavItem {
  label: string;
  href: string;
  icon: React.ElementType;
  isAgent?: boolean;
}

const navItems: NavItem[] = [
  { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { label: 'Wallet', href: '/wallet', icon: Wallet },
  { label: 'Buy Tokens', href: '/buy', icon: Coins },
  { label: 'Trade', href: '/trade', icon: ArrowLeftRight },
  { label: 'Cash Out', href: '/cashout', icon: Banknote },
  { label: 'Chat', href: '/chat', icon: MessageCircle },
  { label: 'History', href: '/history', icon: History },
  { label: 'Settings', href: '/settings', icon: Settings },
];

const agentNavItems: NavItem[] = [
  { label: 'Agent Dashboard', href: '/agent', icon: LayoutDashboard, isAgent: true },
  { label: 'Send on Behalf', href: '/agent/send', icon: Send, isAgent: true },
  { label: 'Beneficiaries', href: '/agent/beneficiaries', icon: Users, isAgent: true },
  { label: 'Buy Tokens', href: '/buy', icon: Coins },
  { label: 'Cash Out', href: '/cashout', icon: Banknote },
  { label: 'Chat', href: '/chat', icon: MessageCircle },
  { label: 'History', href: '/history', icon: History },
  { label: 'Settings', href: '/settings', icon: Settings },
];

interface SidebarProps {
  collapsed?: boolean;
  onCollapse?: (collapsed: boolean) => void;
  mobileOpen?: boolean;
  onMobileClose?: () => void;
  user?: {
    name?: string | null;
    email?: string | null;
    image?: string | null;
    role?: string;
  };
}

export function Sidebar({
  collapsed = false,
  onCollapse,
  mobileOpen = false,
  onMobileClose,
  user,
}: SidebarProps) {
  const pathname = usePathname();
  const isAgent = user?.role === 'AGENT';
  const activeNavItems = isAgent ? agentNavItems : navItems;

  const sidebarContent = (
    <div className="flex h-full flex-col">
      {/* Logo */}
      <div className="flex h-16 items-center justify-between px-4">
        <Link href="/dashboard" className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary-500 to-indigo-600 shadow-md">
            <Coins className="h-5 w-5 text-white" />
          </div>
          {!collapsed && (
            <span className="text-xl font-bold gradient-text">KalCoins</span>
          )}
        </Link>
        {/* Mobile close */}
        <Button
          variant="ghost"
          size="icon"
          className="lg:hidden"
          onClick={onMobileClose}
        >
          <X className="h-5 w-5" />
        </Button>
        {/* Desktop collapse */}
        {!collapsed && (
          <Button
            variant="ghost"
            size="icon"
            className="hidden lg:flex"
            onClick={() => onCollapse?.(!collapsed)}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
        )}
      </div>

      <Separator />

      {/* Navigation */}
      <ScrollArea className="flex-1 px-3 py-4">
        <TooltipProvider delayDuration={0}>
          <nav className="flex flex-col gap-1">
            {activeNavItems.map((item) => {
              const isActive =
                pathname === item.href ||
                pathname?.startsWith(item.href + '/');
              const Icon = item.icon;
              const isAgentItem = item.isAgent;

              const linkContent = (
                <Link
                  href={item.href}
                  onClick={onMobileClose}
                  className={cn(
                    'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-200',
                    isActive
                      ? isAgentItem
                        ? 'bg-amber-50 text-amber-700 shadow-sm'
                        : 'bg-primary-50 text-primary-700 shadow-sm'
                      : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900',
                    collapsed && 'justify-center px-2',
                  )}
                >
                  <Icon
                    className={cn(
                      'h-5 w-5 shrink-0',
                      isActive
                        ? isAgentItem
                          ? 'text-amber-600'
                          : 'text-primary-600'
                        : isAgentItem
                          ? 'text-amber-400'
                          : 'text-gray-400',
                    )}
                  />
                  {!collapsed && <span>{item.label}</span>}
                  {isActive && !collapsed && (
                    <div className={cn(
                      'ml-auto h-2 w-2 rounded-full',
                      isAgentItem ? 'bg-amber-500' : 'bg-primary-500',
                    )} />
                  )}
                </Link>
              );

              if (collapsed) {
                return (
                  <Tooltip key={item.href}>
                    <TooltipTrigger asChild>{linkContent}</TooltipTrigger>
                    <TooltipContent side="right">
                      <p>{item.label}</p>
                    </TooltipContent>
                  </Tooltip>
                );
              }

              return (
                <React.Fragment key={item.href}>{linkContent}</React.Fragment>
              );
            })}
          </nav>
        </TooltipProvider>
      </ScrollArea>

      <Separator />

      {/* User section */}
      <div className={cn('p-4', collapsed && 'px-2')}>
        <div
          className={cn(
            'flex items-center gap-3',
            collapsed && 'flex-col gap-2',
          )}
        >
          <Avatar className="h-9 w-9">
            <AvatarImage src={user?.image || ''} alt={user?.name || 'User'} />
            <AvatarFallback>
              {user?.name
                ?.split(' ')
                .map((n) => n[0])
                .join('')
                .toUpperCase() || 'U'}
            </AvatarFallback>
          </Avatar>
          {!collapsed && (
            <div className="flex-1 overflow-hidden">
              <p className="truncate text-sm font-medium text-gray-900">
                {user?.name || 'User'}
              </p>
              <p className="truncate text-xs text-gray-500">
                {user?.email || ''}
              </p>
            </div>
          )}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0 text-gray-400 hover:text-red-500"
              >
                <LogOut className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side={collapsed ? 'right' : 'top'}>
              <p>Sign out</p>
            </TooltipContent>
          </Tooltip>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm lg:hidden"
          onClick={onMobileClose}
        />
      )}

      {/* Mobile drawer */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 w-72 border-r bg-white transition-transform duration-300 lg:hidden',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        {sidebarContent}
      </aside>

      {/* Desktop sidebar */}
      <aside
        className={cn(
          'hidden h-screen border-r bg-white transition-all duration-300 lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:flex-col',
          collapsed ? 'lg:w-[72px]' : 'lg:w-64',
        )}
      >
        {sidebarContent}
      </aside>
    </>
  );
}
