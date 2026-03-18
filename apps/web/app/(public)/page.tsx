'use client';

import Link from 'next/link';
import {
  ArrowRight,
  Zap,
  Globe,
  Shield,
  MessageCircle,
  UserPlus,
  Coins,
  ArrowLeftRight,
  Banknote,
  TrendingUp,
  Users,
  Lock,
  ChevronRight,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

/* ---------- Animated Counter ---------- */
function AnimatedCounter({
  target,
  suffix = '',
  prefix = '',
  duration = 2000,
}: {
  target: number;
  suffix?: string;
  prefix?: string;
  duration?: number;
}) {
  const [count, setCount] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !started.current) {
          started.current = true;
          const startTime = Date.now();
          const tick = () => {
            const elapsed = Date.now() - startTime;
            const progress = Math.min(elapsed / duration, 1);
            const eased = 1 - Math.pow(1 - progress, 3);
            setCount(Math.floor(eased * target));
            if (progress < 1) requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        }
      },
      { threshold: 0.3 },
    );
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, [target, duration]);

  return (
    <div ref={ref} className="text-4xl md:text-5xl font-bold gradient-text">
      {prefix}
      {count.toLocaleString()}
      {suffix}
    </div>
  );
}

/* ---------- Feature Card ---------- */
function FeatureCard({
  icon: Icon,
  title,
  description,
}: {
  icon: React.ElementType;
  title: string;
  description: string;
}) {
  return (
    <div className="group relative bg-white rounded-2xl p-8 shadow-card hover:shadow-card-hover transition-all duration-300 border border-gray-100 hover:border-primary-200 hover:-translate-y-1">
      <div className="w-14 h-14 rounded-xl gradient-bg flex items-center justify-center mb-5 group-hover:scale-110 transition-transform duration-300 shadow-lg shadow-primary-500/20">
        <Icon className="w-7 h-7 text-white" />
      </div>
      <h3 className="text-xl font-semibold text-gray-900 mb-3">{title}</h3>
      <p className="text-gray-600 leading-relaxed">{description}</p>
    </div>
  );
}

/* ---------- Step Card ---------- */
function StepCard({
  step,
  icon: Icon,
  title,
  description,
}: {
  step: number;
  icon: React.ElementType;
  title: string;
  description: string;
}) {
  return (
    <div className="relative flex flex-col items-center text-center group">
      <div className="relative mb-6">
        <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-primary-500 to-indigo-600 flex items-center justify-center shadow-xl shadow-primary-500/25 group-hover:scale-110 transition-transform duration-300">
          <Icon className="w-10 h-10 text-white" />
        </div>
        <div className="absolute -top-3 -right-3 w-8 h-8 rounded-full gradient-bg-accent flex items-center justify-center text-white text-sm font-bold shadow-md">
          {step}
        </div>
      </div>
      <h3 className="text-lg font-semibold text-gray-900 mb-2">{title}</h3>
      <p className="text-gray-600 text-sm leading-relaxed max-w-[220px]">
        {description}
      </p>
    </div>
  );
}

/* ---------- Landing Page ---------- */
export default function LandingPage() {
  return (
    <div className="overflow-hidden">
      {/* ========== HERO ========== */}
      <section className="relative min-h-[90vh] flex items-center">
        {/* Background decorations */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute -top-40 -right-40 w-[600px] h-[600px] rounded-full bg-primary-400/10 blur-3xl" />
          <div className="absolute -bottom-40 -left-40 w-[500px] h-[500px] rounded-full bg-accent-400/10 blur-3xl" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] rounded-full bg-indigo-400/5 blur-3xl" />
        </div>

        <div className="container mx-auto px-4 py-20 relative z-10">
          <div className="max-w-4xl mx-auto text-center">
            {/* Badge */}
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary-50 border border-primary-200 text-primary-700 text-sm font-medium mb-8 animate-fade-in">
              <Zap className="w-4 h-4" />
              <span>Now in open beta</span>
              <ChevronRight className="w-4 h-4" />
            </div>

            {/* Headline */}
            <h1 className="text-5xl md:text-7xl font-extrabold tracking-tight mb-6 animate-fade-in">
              The Future of{' '}
              <span className="gradient-text">Digital Tokens</span>
            </h1>

            <p className="text-xl md:text-2xl text-gray-600 mb-10 max-w-2xl mx-auto leading-relaxed animate-fade-in">
              Buy, trade, and cash out KalCoins instantly. A modern platform
              built for speed, security, and global access.
            </p>

            {/* CTAs */}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 animate-fade-in">
              <Link
                href="/sign-up"
                className="group inline-flex items-center gap-2 px-8 py-4 text-lg font-semibold text-white gradient-bg rounded-xl hover:opacity-90 transition-all shadow-xl shadow-primary-500/25 hover:shadow-primary-500/40"
              >
                Get Started Free
                <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </Link>
              <a
                href="#features"
                className="inline-flex items-center gap-2 px-8 py-4 text-lg font-semibold text-gray-700 bg-white rounded-xl border border-gray-200 hover:border-primary-300 hover:bg-primary-50 transition-all shadow-sm"
              >
                Learn More
              </a>
            </div>

            {/* Hero visual: floating token */}
            <div className="mt-16 flex justify-center">
              <div className="relative">
                <div className="w-32 h-32 md:w-40 md:h-40 rounded-full bg-gradient-to-br from-primary-400 via-indigo-500 to-accent-500 flex items-center justify-center shadow-2xl shadow-primary-500/30 animate-[bounce_3s_ease-in-out_infinite]">
                  <div className="w-28 h-28 md:w-36 md:h-36 rounded-full bg-white/20 backdrop-blur flex items-center justify-center">
                    <span className="text-4xl md:text-5xl font-extrabold text-white">
                      KC
                    </span>
                  </div>
                </div>
                <div className="absolute -top-2 -right-2 w-10 h-10 rounded-full bg-accent-400 flex items-center justify-center shadow-lg shadow-accent-500/30 animate-pulse">
                  <TrendingUp className="w-5 h-5 text-white" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ========== FEATURES ========== */}
      <section id="features" className="py-24 bg-gray-50/50">
        <div className="container mx-auto px-4">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-4">
              Everything you need in one platform
            </h2>
            <p className="text-lg text-gray-600 max-w-2xl mx-auto">
              KalCoins combines the best of fintech with token-based
              transactions, giving you complete control.
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6 max-w-6xl mx-auto">
            <FeatureCard
              icon={Zap}
              title="Instant Trading"
              description="Send tokens to anyone on the platform in seconds. Zero delays, minimal fees, maximum speed."
            />
            <FeatureCard
              icon={Globe}
              title="Global Access"
              description="Available in multiple countries with local currency support and real-time FX conversion."
            />
            <FeatureCard
              icon={Shield}
              title="Secure Ledger"
              description="Every transaction is recorded on our immutable ledger with enterprise-grade encryption."
            />
            <FeatureCard
              icon={MessageCircle}
              title="Real-time Chat"
              description="Communicate with trading partners directly. Initiate trades from conversations seamlessly."
            />
          </div>
        </div>
      </section>

      {/* ========== HOW IT WORKS ========== */}
      <section className="py-24 bg-white">
        <div className="container mx-auto px-4">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-4">
              How It Works
            </h2>
            <p className="text-lg text-gray-600 max-w-xl mx-auto">
              Get started in four simple steps and join thousands of users
              trading KalCoins daily.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-10 max-w-5xl mx-auto relative">
            {/* Connector line (desktop) */}
            <div className="hidden lg:block absolute top-10 left-[12%] right-[12%] h-0.5 bg-gradient-to-r from-primary-300 via-indigo-300 to-accent-300" />

            <StepCard
              step={1}
              icon={UserPlus}
              title="Register"
              description="Create your free account in under a minute with just an email."
            />
            <StepCard
              step={2}
              icon={Coins}
              title="Buy Tokens"
              description="Purchase KalCoins with your local currency using secure Stripe payments."
            />
            <StepCard
              step={3}
              icon={ArrowLeftRight}
              title="Trade"
              description="Send tokens to friends, family, or business partners globally."
            />
            <StepCard
              step={4}
              icon={Banknote}
              title="Cash Out"
              description="Convert your KalCoins back to local currency at competitive rates."
            />
          </div>
        </div>
      </section>

      {/* ========== STATS ========== */}
      <section className="py-24 relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-primary-600 via-indigo-600 to-primary-700" />
        <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHZpZXdCb3g9IjAgMCA2MCA2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxnIGZpbGw9IiNmZmYiIGZpbGwtb3BhY2l0eT0iLjA1Ij48cGF0aCBkPSJNMzYgMzRoLTJ2LTRoMnYtMmgtNHY2aDR2MmgtMnYyaDJ2LTRoMnYtMmgtMnYyem0wLTMwVjBoMnY2aC0yem0tNCA0SDI4di0yaDR2MnptLTQgMjhoLTJ2Mmgydi0yem0tMiA0di0yaDJ2MmgtMnoiLz48L2c+PC9nPjwvc3ZnPg==')] opacity-30" />

        <div className="container mx-auto px-4 relative z-10">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-10 max-w-5xl mx-auto text-center">
            <div>
              <AnimatedCounter target={15000} suffix="+" />
              <p className="mt-2 text-primary-100 text-lg font-medium">
                Active Users
              </p>
            </div>
            <div>
              <AnimatedCounter target={2500000} prefix="$" />
              <p className="mt-2 text-primary-100 text-lg font-medium">
                Tokens Traded
              </p>
            </div>
            <div>
              <AnimatedCounter target={45} suffix="+" />
              <p className="mt-2 text-primary-100 text-lg font-medium">
                Countries
              </p>
            </div>
            <div>
              <AnimatedCounter target={99} suffix="%" />
              <p className="mt-2 text-primary-100 text-lg font-medium">
                Uptime
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ========== CTA ========== */}
      <section className="py-24 bg-white">
        <div className="container mx-auto px-4">
          <div className="max-w-3xl mx-auto text-center">
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-4">
              Ready to get started?
            </h2>
            <p className="text-lg text-gray-600 mb-8 max-w-xl mx-auto">
              Join thousands of users who are already trading KalCoins. Create
              your free account today.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link
                href="/sign-up"
                className="group inline-flex items-center gap-2 px-8 py-4 text-lg font-semibold text-white gradient-bg rounded-xl hover:opacity-90 transition-all shadow-xl shadow-primary-500/25"
              >
                Create Free Account
                <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ========== FOOTER ========== */}
      <footer className="bg-gray-900 text-gray-400 py-16">
        <div className="container mx-auto px-4">
          <div className="grid md:grid-cols-4 gap-10 mb-12">
            {/* Brand */}
            <div className="md:col-span-1">
              <div className="flex items-center gap-2 mb-4">
                <div className="w-8 h-8 rounded-lg gradient-bg flex items-center justify-center">
                  <span className="text-white font-bold text-sm">KC</span>
                </div>
                <span className="text-xl font-bold text-white">KalCoins</span>
              </div>
              <p className="text-sm leading-relaxed">
                The modern platform for digital token trading. Fast, secure,
                and accessible worldwide.
              </p>
            </div>

            {/* Product */}
            <div>
              <h4 className="text-white font-semibold mb-4">Product</h4>
              <ul className="space-y-2 text-sm">
                <li>
                  <a href="#features" className="hover:text-white transition-colors">
                    Features
                  </a>
                </li>
                <li>
                  <Link href="/sign-up" className="hover:text-white transition-colors">
                    Pricing
                  </Link>
                </li>
                <li>
                  <a href="#" className="hover:text-white transition-colors">
                    API Docs
                  </a>
                </li>
                <li>
                  <a href="#" className="hover:text-white transition-colors">
                    Changelog
                  </a>
                </li>
              </ul>
            </div>

            {/* Company */}
            <div>
              <h4 className="text-white font-semibold mb-4">Company</h4>
              <ul className="space-y-2 text-sm">
                <li>
                  <a href="#" className="hover:text-white transition-colors">
                    About
                  </a>
                </li>
                <li>
                  <a href="#" className="hover:text-white transition-colors">
                    Blog
                  </a>
                </li>
                <li>
                  <a href="#" className="hover:text-white transition-colors">
                    Careers
                  </a>
                </li>
                <li>
                  <a href="#" className="hover:text-white transition-colors">
                    Contact
                  </a>
                </li>
              </ul>
            </div>

            {/* Legal */}
            <div>
              <h4 className="text-white font-semibold mb-4">Legal</h4>
              <ul className="space-y-2 text-sm">
                <li>
                  <a href="#" className="hover:text-white transition-colors">
                    Privacy Policy
                  </a>
                </li>
                <li>
                  <a href="#" className="hover:text-white transition-colors">
                    Terms of Service
                  </a>
                </li>
                <li>
                  <a href="#" className="hover:text-white transition-colors">
                    Cookie Policy
                  </a>
                </li>
                <li>
                  <a href="#" className="hover:text-white transition-colors">
                    Compliance
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="border-t border-gray-800 pt-8 flex flex-col md:flex-row items-center justify-between gap-4">
            <p className="text-sm">
              &copy; {new Date().getFullYear()} KalCoins. All rights reserved.
            </p>
            <div className="flex items-center gap-3 text-sm">
              <span className="flex items-center gap-1">
                <Lock className="w-3.5 h-3.5" />
                256-bit SSL
              </span>
              <span className="w-1 h-1 rounded-full bg-gray-600" />
              <span className="flex items-center gap-1">
                <Shield className="w-3.5 h-3.5" />
                SOC 2 Compliant
              </span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
