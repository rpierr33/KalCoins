import NextAuth from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import bcrypt from 'bcryptjs';
import { MOCK_MODE, getMockUser } from './mock-data';

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    CredentialsProvider({
      name: 'credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          return null;
        }

        const email = credentials.email as string;
        const password = credentials.password as string;

        // ── Mock mode: bypass DB entirely ──
        if (MOCK_MODE) {
          const mockUser = getMockUser(email);
          if (!mockUser) return null;
          // Accept any non-empty password in mock mode
          if (!password) return null;
          return {
            id: mockUser.id,
            email: mockUser.email,
            name: mockUser.displayName || mockUser.username,
            role: mockUser.role,
            status: mockUser.status,
            username: mockUser.username,
            displayName: mockUser.displayName,
          };
        }

        // ── Real mode: query database ──
        const prisma = (await import('./db')).default;

        const user = await prisma.user.findUnique({
          where: { email: email.toLowerCase().trim() },
        });

        if (!user || !user.passwordHash) {
          return null;
        }

        const isValidPassword = await bcrypt.compare(password, user.passwordHash);

        if (!isValidPassword) {
          return null;
        }

        if (user.status !== 'ACTIVE' && user.status !== 'PENDING_VERIFICATION') {
          return null;
        }

        return {
          id: user.id,
          email: user.email,
          name: user.displayName || user.username,
          role: user.role,
          status: user.status,
          username: user.username,
          displayName: user.displayName,
        };
      },
    }),
  ],
  session: {
    strategy: 'jwt',
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },
  pages: {
    signIn: '/sign-in',
    error: '/sign-in',
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = (user as unknown as Record<string, string>).role;
        token.status = (user as unknown as Record<string, string>).status;
        token.username = (user as unknown as Record<string, string>).username;
        token.displayName = (user as unknown as Record<string, string>).displayName;
      }
      return token;
    },
    async session({ session, token }) {
      if (token && session.user) {
        session.user.id = token.id as string;
        (session.user as Record<string, unknown>).role = token.role as string;
        (session.user as Record<string, unknown>).status = token.status as string;
        (session.user as Record<string, unknown>).username = token.username as string;
        (session.user as Record<string, unknown>).displayName = token.displayName as string;
      }
      return session;
    },
  },
  secret: process.env.NEXTAUTH_SECRET,
});
