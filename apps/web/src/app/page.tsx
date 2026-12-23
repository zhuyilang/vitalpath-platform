import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Lock,
  ShieldCheck,
  Sparkles,
  Unlock,
} from 'lucide-react';
import { API_BASE_URL } from '@/lib/api';

export default function HomePage() {
  return (
    <main className="min-h-screen bg-[#FAF9F6]">
      {/* Header */}
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-6 sm:px-6">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
            <Sparkles className="h-5 w-5" />
          </div>
          <span className="text-lg font-bold tracking-tight text-slate-900">
            VitalPath
          </span>
        </div>
        <div className="flex items-center gap-3 text-xs font-semibold">
          <a
            href={`${API_BASE_URL}/api/docs`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-slate-600 transition hover:border-slate-300 hover:text-slate-900"
          >
            Swagger API Docs <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <Link
            href="/quiz"
            className="rounded-full bg-slate-900 px-4 py-2 text-white transition hover:bg-slate-800"
          >
            Resume Quiz
          </Link>
        </div>
      </header>

      {/* Hero Funnel Entry */}
      <section className="mx-auto max-w-4xl px-4 pt-8 pb-16 text-center sm:px-6 sm:pt-14">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-semibold text-emerald-800">
          <ShieldCheck className="h-4 w-4 text-emerald-600" />
          Science-backed 60-second metabolic & Pilates assessment
        </div>

        <h1 className="mx-auto mt-6 max-w-3xl text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
          Build a healthier body with a plan calibrated to{' '}
          <span className="text-emerald-600">your exact metabolism</span>
        </h1>

        <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
          Answer 4 quick questions to calculate your BMI, safe daily calorie
          range, and projected goal timeline. Progress auto-saves at every step
          so you can pick up anytime.
        </p>

        {/* Direct gender entry cards (BetterMe high-conversion pattern) */}
        <div className="mx-auto mt-9 max-w-xl">
          <p className="mb-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
            Start your free assessment by selecting your profile
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              { label: 'Female', gender: 'FEMALE' },
              { label: 'Male', gender: 'MALE' },
              { label: 'Non-Binary', gender: 'NON_BINARY' },
            ].map((item) => (
              <Link
                key={item.gender}
                href={`/quiz?new=1&gender=${item.gender}`}
                className="group flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-5 py-4 text-left font-bold text-slate-900 shadow-sm transition hover:border-emerald-500 hover:bg-emerald-50/50 hover:shadow-md"
              >
                <span>{item.label}</span>
                <ArrowRight className="h-4 w-4 text-emerald-600 transition group-hover:translate-x-1" />
              </Link>
            ))}
          </div>
        </div>

        <div className="mx-auto mt-10 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-xs font-medium text-slate-500">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            Mifflin-St Jeor Clinical Formula
          </span>
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            Real-time Progress Persistence
          </span>
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            Instant Simulated Pro Unlock
          </span>
        </div>
      </section>

      {/* Reviewer / Interviewer Quick Comparison Panel */}
      <section className="mx-auto max-w-4xl px-4 pb-20 sm:px-6">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold tracking-wider text-emerald-700 uppercase">
                Reviewer Quick-Inspect
              </p>
              <h2 className="mt-1 text-lg font-bold text-slate-900">
                Compare Free (Redacted) vs Paid (Full) Pre-Seeded Sessions
              </h2>
            </div>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
              Seeded in PostgreSQL
            </span>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Link
              href="/result/demo-free-session-001"
              className="group rounded-2xl border border-amber-200 bg-amber-50/50 p-5 transition hover:border-amber-400 hover:shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-800">
                  <Lock className="h-3.5 w-3.5" /> FREE · Redacted API
                </span>
                <ArrowRight className="h-4 w-4 text-amber-700 transition group-hover:translate-x-1" />
              </div>
              <p className="mt-2 font-mono text-xs text-slate-700">
                demo-free-session-001
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Shows BMI teaser & locked paywall. Click simulated{' '}
                <code>/pay</code> inside to watch it unlock live.
              </p>
            </Link>

            <Link
              href="/result/demo-paid-session-001"
              className="group rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5 transition hover:border-emerald-400 hover:shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                  <Unlock className="h-3.5 w-3.5" /> ACTIVE · Full Pro API
                </span>
                <ArrowRight className="h-4 w-4 text-emerald-700 transition group-hover:translate-x-1" />
              </div>
              <p className="mt-2 font-mono text-xs text-slate-700">
                demo-paid-session-001
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Pre-paid session returning full forecast curve, exact goal date,
                BMR/TDEE, macros, and action plan.
              </p>
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
