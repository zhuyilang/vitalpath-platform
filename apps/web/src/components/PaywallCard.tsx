'use client';

import { useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  ShieldCheck,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { API_BASE_URL, simulatePay } from '@/lib/api';
import type { PayResponse, PaywallPlan } from '@/lib/types';

interface PaywallCardProps {
  sessionId: string;
  title: string;
  message: string;
  lockedFeatures: string[];
  plans: PaywallPlan[];
  onUnlocked: (receipt: PayResponse) => Promise<void>;
}

export function PaywallCard({
  sessionId,
  title,
  message,
  lockedFeatures,
  plans,
  onUnlocked,
}: PaywallCardProps) {
  const [selectedPlan, setSelectedPlan] = useState<string>(
    plans.find((p) => p.code === 'quarterly_pro')?.code ||
      plans[0]?.code ||
      'quarterly_pro',
  );
  const [email, setEmail] = useState<string>('');
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCurl, setShowCurl] = useState(false);

  const handlePay = async () => {
    setPaying(true);
    setError(null);
    try {
      const receipt = await simulatePay({
        sessionId,
        planCode: selectedPlan,
        ...(email.trim() ? { email: email.trim() } : {}),
        idempotencyKey: `web_checkout:${sessionId}:${selectedPlan}`,
      });
      await onUnlocked(receipt);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment simulation failed');
    } finally {
      setPaying(false);
    }
  };

  const resolvedBaseUrl =
    API_BASE_URL ||
    (typeof window !== 'undefined' ? window.location.origin : '');
  const curlSnippet = `curl -X POST "${resolvedBaseUrl}/api/v1/pay" \\
  -H "Content-Type: application/json" \\
  -d '{"sessionId":"${sessionId}","planCode":"${selectedPlan}"}'`;

  return (
    <div
      id="paywall-section"
      className="rounded-3xl border-2 border-emerald-500/30 bg-gradient-to-br from-emerald-950 via-slate-900 to-slate-900 p-6 text-white shadow-xl sm:p-8"
    >
      <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300">
        <Sparkles className="h-3.5 w-3.5" />
        VitalPath Pro Blueprint
      </div>
      <h2 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
        {title}
      </h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300">
        {message}
      </p>

      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {lockedFeatures.map((feature) => (
          <div
            key={feature}
            className="flex items-start gap-2.5 rounded-xl bg-white/5 px-3.5 py-2.5 text-sm text-slate-200"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <span>{feature}</span>
          </div>
        ))}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {plans.map((plan) => {
          const isSelected = selectedPlan === plan.code;
          const isPopular = plan.code === 'quarterly_pro';
          const priceDollars = (plan.amountCents / 100).toFixed(2);
          const perDay = (plan.amountCents / 100 / plan.durationDays).toFixed(2);

          return (
            <button
              key={plan.code}
              type="button"
              onClick={() => setSelectedPlan(plan.code)}
              className={`relative rounded-2xl border p-4 text-left transition ${
                isSelected
                  ? 'border-emerald-400 bg-emerald-500/15 ring-2 ring-emerald-400/50'
                  : 'border-white/15 bg-white/5 hover:border-white/30'
              }`}
            >
              {isPopular && (
                <span className="absolute -top-2.5 right-3 rounded-full bg-amber-400 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-slate-950 uppercase">
                  Most Popular
                </span>
              )}
              <p className="text-xs font-semibold text-slate-300">
                {plan.name.replace('VitalPath Pro ', '')}
              </p>
              <p className="mt-1 text-2xl font-bold text-white">
                ${priceDollars}
              </p>
              <p className="mt-0.5 text-xs text-emerald-300">
                ${perDay} / day · {plan.durationDays} days
              </p>
            </button>
          );
        })}
      </div>

      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        <input
          type="email"
          placeholder="Optional email for plan receipt (e.g. you@example.com)"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="flex-1 rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-sm text-white placeholder:text-slate-400 focus:border-emerald-400 focus:outline-none"
        />
        <button
          type="button"
          disabled={paying}
          onClick={handlePay}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 py-3.5 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:opacity-60"
        >
          <CreditCard className="h-4 w-4" />
          <span>
            {paying
              ? 'Processing /pay callback...'
              : 'Simulate Payment & Unlock Now'}
          </span>
        </button>
      </div>

      {error && (
        <p className="mt-3 rounded-xl bg-rose-500/20 px-4 py-2 text-sm text-rose-200">
          {error}
        </p>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4 text-xs text-slate-400">
        <span className="flex items-center gap-1.5">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          Simulated checkout calls <code className="text-slate-200">POST /api/v1/pay</code>{' '}
          and updates PostgreSQL atomically.
        </span>
        <button
          type="button"
          onClick={() => setShowCurl((s) => !s)}
          className="inline-flex items-center gap-1 text-emerald-300 hover:underline"
        >
          <Terminal className="h-3.5 w-3.5" />
          {showCurl ? 'Hide cURL' : 'Replay via cURL'}
        </button>
      </div>

      {showCurl && (
        <pre className="mt-3 overflow-x-auto rounded-xl bg-black/50 p-3.5 text-xs text-emerald-300">
          {curlSnippet}
        </pre>
      )}
    </div>
  );
}
