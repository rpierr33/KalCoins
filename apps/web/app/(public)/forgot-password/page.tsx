'use client';

import Link from 'next/link';
import { useState } from 'react';
import { forgotPasswordSchema } from '@kalcoins/shared';
import { toast } from '@/components/ui/use-toast';
import { Loader2, Mail, ArrowLeft, CheckCircle } from 'lucide-react';

export default function ForgotPasswordPage() {
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    const result = forgotPasswordSchema.safeParse({ email });
    if (!result.success) {
      setError(result.error.errors[0].message);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();

      // Always show success to prevent email enumeration
      setSubmitted(true);
    } catch {
      toast({
        title: 'Error',
        description: 'Something went wrong. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-[calc(100vh-64px)] flex items-center justify-center p-6 bg-gray-50">
      <div className="w-full max-w-md">
        {/* Back link */}
        <Link
          href="/sign-in"
          className="inline-flex items-center gap-1.5 text-sm text-gray-600 hover:text-primary-600 transition-colors mb-8"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Sign In
        </Link>

        {submitted ? (
          /* Success State */
          <div className="bg-white rounded-2xl shadow-card p-8 text-center">
            <div className="w-16 h-16 rounded-full bg-accent-50 flex items-center justify-center mx-auto mb-6">
              <CheckCircle className="w-8 h-8 text-accent-600" />
            </div>
            <h1 className="text-2xl font-bold text-gray-900 mb-3">
              Check your email
            </h1>
            <p className="text-gray-600 mb-6 leading-relaxed">
              If an account exists with <strong>{email}</strong>, we&apos;ve
              sent a password reset link. Please check your inbox and spam
              folder.
            </p>
            <p className="text-sm text-gray-500 mb-6">
              The link will expire in 1 hour.
            </p>
            <button
              onClick={() => {
                setSubmitted(false);
                setEmail('');
              }}
              className="text-primary-600 font-medium text-sm hover:text-primary-700 transition-colors"
            >
              Didn&apos;t receive it? Try again
            </button>
          </div>
        ) : (
          /* Form State */
          <div className="bg-white rounded-2xl shadow-card p-8">
            <div className="w-14 h-14 rounded-xl bg-primary-50 flex items-center justify-center mb-6">
              <Mail className="w-7 h-7 text-primary-600" />
            </div>
            <h1 className="text-2xl font-bold text-gray-900 mb-2">
              Forgot your password?
            </h1>
            <p className="text-gray-600 mb-8">
              No worries. Enter your email and we&apos;ll send you a link to
              reset it.
            </p>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  Email address
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setError('');
                  }}
                  placeholder="john@example.com"
                  autoComplete="email"
                  className={`w-full px-4 py-3 rounded-xl border ${
                    error ? 'border-red-400 ring-1 ring-red-400' : 'border-gray-200'
                  } bg-white text-gray-900 placeholder-gray-400 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 outline-none transition-all`}
                />
                {error && <p className="mt-1 text-sm text-red-500">{error}</p>}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 px-6 py-3.5 text-white font-semibold gradient-bg rounded-xl hover:opacity-90 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-primary-500/25"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Sending...
                  </>
                ) : (
                  'Send Reset Link'
                )}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
