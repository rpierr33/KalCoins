'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getSocket } from '@/lib/socket-client';
import type { PresenceUpdate } from '@kalcoins/shared';

interface OnlineUser {
  userId: string;
  displayName: string;
  username: string;
  avatarUrl?: string | null;
}

interface OnlineUsersProps {
  initialUsers?: OnlineUser[];
}

function UserAvatar({
  user,
  size = 'md',
}: {
  user: OnlineUser;
  size?: 'sm' | 'md';
}) {
  const sizeClasses = size === 'sm' ? 'h-8 w-8 text-xs' : 'h-10 w-10 text-sm';
  const dotSize = size === 'sm' ? 'h-2.5 w-2.5' : 'h-3 w-3';

  const initials = user.displayName
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  const colors = [
    'bg-primary-100 text-primary-700',
    'bg-accent-100 text-accent-700',
    'bg-amber-100 text-amber-700',
    'bg-purple-100 text-purple-700',
    'bg-rose-100 text-rose-700',
    'bg-cyan-100 text-cyan-700',
  ];
  const colorIndex =
    user.userId.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0) %
    colors.length;

  return (
    <div className="relative">
      {user.avatarUrl ? (
        <img
          src={user.avatarUrl}
          alt={user.displayName}
          className={`${sizeClasses} rounded-full object-cover ring-2 ring-white`}
        />
      ) : (
        <div
          className={`${sizeClasses} flex items-center justify-center rounded-full font-semibold ring-2 ring-white ${colors[colorIndex]}`}
        >
          {initials}
        </div>
      )}
      <span
        className={`absolute -bottom-0.5 -right-0.5 ${dotSize} rounded-full border-2 border-white bg-emerald-400`}
      />
    </div>
  );
}

export default function OnlineUsers({ initialUsers = [] }: OnlineUsersProps) {
  const [users, setUsers] = useState<OnlineUser[]>(initialUsers);

  useEffect(() => {
    const socket = getSocket();

    const handlePresenceUpdate = (data: PresenceUpdate & { displayName?: string; username?: string; avatarUrl?: string | null }) => {
      if (data.isOnline && data.displayName) {
        setUsers((prev) => {
          if (prev.some((u) => u.userId === data.userId)) return prev;
          return [
            ...prev,
            {
              userId: data.userId,
              displayName: data.displayName!,
              username: data.username || '',
              avatarUrl: data.avatarUrl,
            },
          ];
        });
      } else {
        setUsers((prev) => prev.filter((u) => u.userId !== data.userId));
      }
    };

    socket.on('presence:update', handlePresenceUpdate);
    return () => {
      socket.off('presence:update', handlePresenceUpdate);
    };
  }, []);

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-card">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <div className="flex items-center gap-2">
          <h3 className="text-base font-semibold text-slate-900">Online Users</h3>
          <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
            {users.length}
          </span>
        </div>
        <Link
          href="/chat"
          className="text-xs font-medium text-primary-600 hover:text-primary-700 transition-colors"
        >
          See all
        </Link>
      </div>

      {users.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-8 text-center px-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100">
            <svg className="h-5 w-5 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z" />
            </svg>
          </div>
          <p className="mt-2 text-xs text-slate-500">No users online right now</p>
        </div>
      ) : (
        <div className="divide-y divide-slate-50">
          {users.slice(0, 8).map((user) => (
            <Link
              key={user.userId}
              href={`/chat?user=${user.userId}`}
              className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-slate-50/60"
            >
              <UserAvatar user={user} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-900">
                  {user.displayName}
                </p>
                <p className="truncate text-xs text-slate-500">@{user.username}</p>
              </div>
              <svg className="h-4 w-4 shrink-0 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M8.625 9.75a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H8.25m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H12m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0h-.375m-13.5 3.01c0 1.6 1.123 2.994 2.707 3.227 1.087.16 2.185.283 3.293.369V21l4.184-4.183a1.14 1.14 0 01.778-.332 48.294 48.294 0 005.83-.498c1.585-.233 2.708-1.626 2.708-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z" />
              </svg>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
