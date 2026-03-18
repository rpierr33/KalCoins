import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getToken } from 'next-auth/jwt';

const publicRoutes = [
  '/',
  '/sign-up',
  '/sign-in',
  '/forgot-password',
  '/reset-password',
];

const publicApiRoutes = [
  '/api/auth',
  '/api/health',
  '/api/payments/webhook',
];

const authRoutes = [
  '/dashboard',
  '/wallet',
  '/buy',
  '/trade',
  '/cashout',
  '/chat',
  '/history',
  '/settings',
  '/agent',
];

function isPublicRoute(pathname: string): boolean {
  if (publicRoutes.includes(pathname)) return true;
  for (const route of publicApiRoutes) {
    if (pathname.startsWith(route)) return true;
  }
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/favicon') ||
    pathname.includes('.')
  ) {
    return true;
  }
  return false;
}

function isAuthRoute(pathname: string): boolean {
  return authRoutes.some(
    (route) => pathname === route || pathname.startsWith(route + '/'),
  );
}

function isAdminRoute(pathname: string): boolean {
  return pathname.startsWith('/admin');
}

function needsAuth(pathname: string): boolean {
  return isAuthRoute(pathname) || isAdminRoute(pathname) ||
    (pathname.startsWith('/api/') && !isPublicRoute(pathname));
}

export default async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Allow public routes — no auth check needed
  if (isPublicRoute(pathname)) {
    return NextResponse.next();
  }

  // Only fetch token when auth is actually needed
  if (!needsAuth(pathname)) {
    return NextResponse.next();
  }

  // Use getToken (JWT-only, no DB call) instead of auth()
  const token = await getToken({
    req: request,
    secret: process.env.NEXTAUTH_SECRET,
  });

  // Protected page routes — redirect to sign-in
  if (isAuthRoute(pathname) || isAdminRoute(pathname)) {
    if (!token) {
      const signInUrl = new URL('/sign-in', request.url);
      signInUrl.searchParams.set('callbackUrl', pathname);
      return NextResponse.redirect(signInUrl);
    }

    if (isAdminRoute(pathname)) {
      if (token.role !== 'ADMIN' && token.role !== 'SUPER_ADMIN') {
        return NextResponse.redirect(new URL('/dashboard', request.url));
      }
    }

    return NextResponse.next();
  }

  // Protected API routes — return JSON errors
  if (pathname.startsWith('/api/')) {
    if (!token) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 },
      );
    }

    if (pathname.startsWith('/api/admin/')) {
      if (token.role !== 'ADMIN' && token.role !== 'SUPER_ADMIN') {
        return NextResponse.json(
          { success: false, error: 'Forbidden' },
          { status: 403 },
        );
      }
    }

    if (pathname.startsWith('/api/agents/')) {
      if (token.role !== 'AGENT') {
        return NextResponse.json(
          { success: false, error: 'Agent access required' },
          { status: 403 },
        );
      }
    }

    return NextResponse.next();
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
