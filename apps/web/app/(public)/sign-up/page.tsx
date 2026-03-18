'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { registerSchema } from '@kalcoins/shared';
import { toast } from '@/components/ui/use-toast';
import {
  Eye,
  EyeOff,
  Loader2,
  UserPlus,
  Check,
  ArrowRight,
} from 'lucide-react';

const COUNTRY_CURRENCY_MAP: Record<string, { name: string; currency: string }> = {
  US: { name: 'United States', currency: 'USD' },
  GB: { name: 'United Kingdom', currency: 'GBP' },
  CA: { name: 'Canada', currency: 'CAD' },
  AU: { name: 'Australia', currency: 'AUD' },
  NG: { name: 'Nigeria', currency: 'NGN' },
  GH: { name: 'Ghana', currency: 'GHS' },
  KE: { name: 'Kenya', currency: 'KES' },
  ZA: { name: 'South Africa', currency: 'ZAR' },
  IN: { name: 'India', currency: 'INR' },
  PH: { name: 'Philippines', currency: 'PHP' },
  MX: { name: 'Mexico', currency: 'MXN' },
  BR: { name: 'Brazil', currency: 'BRL' },
  FR: { name: 'France', currency: 'EUR' },
  DE: { name: 'Germany', currency: 'EUR' },
  JP: { name: 'Japan', currency: 'JPY' },
  HT: { name: 'Haiti', currency: 'HTG' },
  JM: { name: 'Jamaica', currency: 'JMD' },
  TT: { name: 'Trinidad & Tobago', currency: 'TTD' },
  CO: { name: 'Colombia', currency: 'COP' },
  SN: { name: 'Senegal', currency: 'XOF' },
};

export default function SignUpPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [form, setForm] = useState({
    displayName: '',
    username: '',
    email: '',
    password: '',
    countryCode: '',
    preferredCurrency: 'USD',
  });

  function handleCountryChange(code: string) {
    const currency = COUNTRY_CURRENCY_MAP[code]?.currency || 'USD';
    setForm((prev) => ({ ...prev, countryCode: code, preferredCurrency: currency }));
    setErrors((prev) => {
      const next = { ...prev };
      delete next.countryCode;
      return next;
    });
  }

  function handleChange(field: string, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});

    const result = registerSchema.safeParse(form);
    if (!result.success) {
      const fieldErrors: Record<string, string> = {};
      result.error.errors.forEach((err) => {
        const field = err.path[0] as string;
        if (!fieldErrors[field]) fieldErrors[field] = err.message;
      });
      setErrors(fieldErrors);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(result.data),
      });
      const data = await res.json();

      if (!data.success) {
        if (data.code === 'DUPLICATE_EMAIL') {
          setErrors({ email: 'An account with this email already exists' });
        } else if (data.code === 'DUPLICATE_USERNAME') {
          setErrors({ username: 'This username is already taken' });
        } else {
          toast({ title: 'Error', description: data.error || 'Registration failed', variant: 'destructive' });
        }
        return;
      }

      toast({ title: 'Account created!', description: 'Please sign in to continue.', variant: 'success' });
      router.push('/sign-in?registered=true');
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Please try again.', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }

  const passwordChecks = [
    { label: 'At least 8 characters', met: form.password.length >= 8 },
    { label: 'One uppercase letter', met: /[A-Z]/.test(form.password) },
    { label: 'One lowercase letter', met: /[a-z]/.test(form.password) },
    { label: 'One number', met: /[0-9]/.test(form.password) },
  ];

  return (
    <div className="min-h-[calc(100vh-64px)] flex">
      {/* Left: Branding */}
      <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-primary-600 via-indigo-600 to-primary-700" />
        <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHZpZXdCb3g9IjAgMCA2MCA2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxnIGZpbGw9IiNmZmYiIGZpbGwtb3BhY2l0eT0iLjA1Ij48cGF0aCBkPSJNMzYgMzRoLTJ2LTRoMnYtMmgtNHY2aDR2MmgtMnYyaDJ2LTRoMnYtMmgtMnYyem0wLTMwVjBoMnY2aC0yem0tNCA0SDI4di0yaDR2MnptLTQgMjhoLTJ2Mmgydi0yem0tMiA0di0yaDJ2MmgtMnoiLz48L2c+PC9nPjwvc3ZnPg==')] opacity-30" />

        <div className="relative z-10 flex flex-col justify-center px-16 text-white">
          <div className="w-16 h-16 rounded-2xl bg-white/10 backdrop-blur flex items-center justify-center mb-8">
            <span className="text-3xl font-extrabold">KC</span>
          </div>
          <h2 className="text-4xl font-bold mb-4">
            Start your token journey today
          </h2>
          <p className="text-primary-100 text-lg leading-relaxed mb-10 max-w-md">
            Join a growing community of users who buy, trade, and cash out
            KalCoins across the globe.
          </p>

          <div className="space-y-4">
            {[
              'Free to create an account',
              'Instant token purchases',
              'Trade with anyone, anywhere',
              'Cash out to local currency',
            ].map((item) => (
              <div key={item} className="flex items-center gap-3">
                <div className="w-6 h-6 rounded-full bg-accent-500 flex items-center justify-center flex-shrink-0">
                  <Check className="w-3.5 h-3.5 text-white" />
                </div>
                <span className="text-primary-100">{item}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right: Form */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-6 md:p-12 bg-gray-50">
        <div className="w-full max-w-md">
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-gray-900 mb-2">
              Create your account
            </h1>
            <p className="text-gray-600">
              Already have an account?{' '}
              <Link
                href="/sign-in"
                className="text-primary-600 font-medium hover:text-primary-700 transition-colors"
              >
                Sign in
              </Link>
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Display Name */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Display Name
              </label>
              <input
                type="text"
                value={form.displayName}
                onChange={(e) => handleChange('displayName', e.target.value)}
                placeholder="John Doe"
                className={`w-full px-4 py-3 rounded-xl border ${
                  errors.displayName ? 'border-red-400 ring-1 ring-red-400' : 'border-gray-200'
                } bg-white text-gray-900 placeholder-gray-400 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 outline-none transition-all`}
              />
              {errors.displayName && (
                <p className="mt-1 text-sm text-red-500">{errors.displayName}</p>
              )}
            </div>

            {/* Username */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Username
              </label>
              <input
                type="text"
                value={form.username}
                onChange={(e) => handleChange('username', e.target.value)}
                placeholder="johndoe"
                className={`w-full px-4 py-3 rounded-xl border ${
                  errors.username ? 'border-red-400 ring-1 ring-red-400' : 'border-gray-200'
                } bg-white text-gray-900 placeholder-gray-400 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 outline-none transition-all`}
              />
              {errors.username && (
                <p className="mt-1 text-sm text-red-500">{errors.username}</p>
              )}
            </div>

            {/* Email */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Email
              </label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => handleChange('email', e.target.value)}
                placeholder="john@example.com"
                className={`w-full px-4 py-3 rounded-xl border ${
                  errors.email ? 'border-red-400 ring-1 ring-red-400' : 'border-gray-200'
                } bg-white text-gray-900 placeholder-gray-400 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 outline-none transition-all`}
              />
              {errors.email && (
                <p className="mt-1 text-sm text-red-500">{errors.email}</p>
              )}
            </div>

            {/* Password */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={form.password}
                  onChange={(e) => handleChange('password', e.target.value)}
                  placeholder="Create a strong password"
                  className={`w-full px-4 py-3 pr-12 rounded-xl border ${
                    errors.password ? 'border-red-400 ring-1 ring-red-400' : 'border-gray-200'
                  } bg-white text-gray-900 placeholder-gray-400 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 outline-none transition-all`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
              {errors.password && (
                <p className="mt-1 text-sm text-red-500">{errors.password}</p>
              )}
              {form.password.length > 0 && (
                <div className="mt-2 grid grid-cols-2 gap-1">
                  {passwordChecks.map((check) => (
                    <div
                      key={check.label}
                      className={`flex items-center gap-1.5 text-xs ${
                        check.met ? 'text-accent-600' : 'text-gray-400'
                      }`}
                    >
                      <Check className={`w-3 h-3 ${check.met ? 'opacity-100' : 'opacity-30'}`} />
                      {check.label}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Country */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Country
              </label>
              <select
                value={form.countryCode}
                onChange={(e) => handleCountryChange(e.target.value)}
                className={`w-full px-4 py-3 rounded-xl border ${
                  errors.countryCode ? 'border-red-400 ring-1 ring-red-400' : 'border-gray-200'
                } bg-white text-gray-900 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 outline-none transition-all appearance-none`}
              >
                <option value="">Select your country</option>
                {Object.entries(COUNTRY_CURRENCY_MAP)
                  .sort(([, a], [, b]) => a.name.localeCompare(b.name))
                  .map(([code, { name }]) => (
                    <option key={code} value={code}>
                      {name}
                    </option>
                  ))}
              </select>
              {errors.countryCode && (
                <p className="mt-1 text-sm text-red-500">{errors.countryCode}</p>
              )}
            </div>

            {/* Currency (auto) */}
            {form.countryCode && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  Currency
                </label>
                <div className="w-full px-4 py-3 rounded-xl border border-gray-200 bg-gray-100 text-gray-700 text-sm">
                  {form.preferredCurrency} (auto-detected from country)
                </div>
              </div>
            )}

            {/* Submit */}
            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 px-6 py-3.5 text-white font-semibold gradient-bg rounded-xl hover:opacity-90 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-primary-500/25"
            >
              {loading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Creating account...
                </>
              ) : (
                <>
                  <UserPlus className="w-5 h-5" />
                  Create Account
                </>
              )}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-gray-500">
            By creating an account, you agree to our{' '}
            <a href="#" className="text-primary-600 hover:underline">
              Terms of Service
            </a>{' '}
            and{' '}
            <a href="#" className="text-primary-600 hover:underline">
              Privacy Policy
            </a>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
