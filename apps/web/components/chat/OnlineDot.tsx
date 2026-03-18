'use client';

import { cn } from '@/lib/utils';

interface OnlineDotProps {
  isOnline: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const sizeMap = {
  sm: 'h-2 w-2',
  md: 'h-2.5 w-2.5',
  lg: 'h-3 w-3',
};

export function OnlineDot({ isOnline, size = 'md', className }: OnlineDotProps) {
  return (
    <span
      className={cn(
        'inline-block rounded-full border-2 border-white',
        sizeMap[size],
        isOnline ? 'bg-accent' : 'bg-gray-300',
        className,
      )}
      aria-label={isOnline ? 'Online' : 'Offline'}
    />
  );
}
