import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { Providers } from './providers';
import { Toaster } from '@/components/ui/toaster';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

export const metadata: Metadata = {
  title: 'KalCoins - Token Platform',
  description:
    'The future of digital tokens. Buy, trade, and cash out KalCoins instantly with global access, a secure ledger, and real-time chat.',
  keywords: ['kalcoins', 'digital tokens', 'fintech', 'trading', 'crypto'],
  openGraph: {
    title: 'KalCoins - Token Platform',
    description: 'The future of digital tokens. Buy, trade, and cash out instantly.',
    type: 'website',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={inter.variable}>
      <body className={`${inter.className} min-h-screen`}>
        <Providers>
          {children}
          <Toaster />
        </Providers>
      </body>
    </html>
  );
}
