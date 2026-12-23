'use client';

import { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Droplets,
  Flame,
  Home,
  Lock,
  Sparkles,
  Unlock,
  Utensils,
} from 'lucide-react';
import { BmiGauge } from '@/components/BmiGauge';
import { ForecastChart } from '@/components/ForecastChart';
import { PaywallCard } from '@/components/PaywallCard';
import { getResult } from '@/lib/api';
import type { AssessmentResultView, PayResponse } from '@/lib/types';

export default function ResultPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = use(params);
  const [result, setResult] = useState<AssessmentResultView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<PayResponse | null>(null);

  const loadResult = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getResult(sessionId);
      setResult(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load assessment result',
      );
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    loadResult();
  }, [loadResult]);

  const handleUnlocked = async (payReceipt: PayResponse) => {
    setReceipt(payReceipt);
    const upgraded = await getResult(sessionId);
    setResult(upgraded);
  };

  if (loading) {
    return (
      <main className="mx-auto flex min-h-screen max-w-4xl flex-col items-center justify-center px-4">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-200 border-t-emerald-600" />
        <p className="mt-4 text-sm text-slate-600">
          Verifying subscription & loading assessment...
        </p>
      </main>
    );
  }

  if (error || !result) {
    return (
      <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center px-4 text-center">
        <div className="rounded-3xl border border-rose-200 bg-white p-8 shadow-sm">
          <AlertTriangle className="mx-auto h-10 w-10 text-rose-500" />
          <h1 className="mt-3 text-xl font-bold text-slate-900">
            Result Not Available
          </h1>
          <p className="mt-2 text-sm text-slate-600">{error}</p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              href="/quiz"
              className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              Go to Assessment
            </Link>
            <Link
              href="/"
              className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Home
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#FAF9F6] pb-20">
      <header className="border-b border-slate-200/80 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-bold text-slate-900"
          >
            <Home className="h-4 w-4 text-emerald-600" />
            VitalPath
          </Link>

          <div className="flex items-center gap-2.5 text-xs">
            <span className="hidden rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-slate-600 sm:inline">
              session: {sessionId}
            </span>
            {result.isLocked ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 font-bold text-amber-900">
                <Lock className="h-3.5 w-3.5" />
                {result.subscriptionStatus} (Redacted)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 font-bold text-emerald-900">
                <Unlock className="h-3.5 w-3.5" />
                ACTIVE PRO (Full Access)
              </span>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-5xl space-y-6 px-4 pt-8 sm:px-6">
        {/* Payment success banner */}
        {receipt && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 px-5 py-4 text-sm text-emerald-950">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              <div>
                <strong>Pro Subscription Activated!</strong> Transaction{' '}
                <code className="rounded bg-emerald-100 px-1.5 py-0.5 text-xs">
                  {receipt.transactionId}
                </code>{' '}
                succeeded. All protected fields are now unlocked from the API.
              </div>
            </div>
          </div>
        )}

        {/* Safety warnings */}
        {result.warnings.length > 0 && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <p className="flex items-center gap-2 font-bold">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              Clinical Safety Advisories
            </p>
            <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs">
              {result.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Top KPI Grid */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <BmiGauge
            bmi={result.summary.bmi}
            category={result.summary.bmiCategory}
          />

          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-slate-500 uppercase">
              <Flame className="h-3.5 w-3.5 text-orange-500" />
              Daily Calorie Target
            </p>
            {result.isLocked ? (
              <>
                <p className="mt-2 text-3xl font-bold text-slate-900">
                  {result.summary.recommendedCaloriesRange.min} –{' '}
                  {result.summary.recommendedCaloriesRange.max}
                  <span className="ml-1 text-sm font-normal text-slate-500">
                    kcal
                  </span>
                </p>
                <p className="mt-2 text-xs text-amber-700">
                  Approximate range shown · Exact BMR/TDEE & daily target locked
                </p>
              </>
            ) : (
              <>
                <p className="mt-2 text-4xl font-bold text-slate-900">
                  {result.summary.recommendedCalories}
                  <span className="ml-1 text-sm font-normal text-slate-500">
                    kcal/day
                  </span>
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  BMR: <strong>{result.summary.bmrKcal}</strong> · TDEE:{' '}
                  <strong>{result.summary.tdeeKcal}</strong> · Delta:{' '}
                  <strong>
                    {result.summary.dailyCalorieDelta >= 0 ? '+' : ''}
                    {result.summary.dailyCalorieDelta} kcal
                  </strong>
                </p>
              </>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-slate-500 uppercase">
              <Calendar className="h-3.5 w-3.5 text-emerald-600" />
              Goal Timeline
            </p>
            {result.isLocked ? (
              <>
                <p className="mt-2 text-3xl font-bold text-slate-900">
                  {result.summary.estimatedWeeksPreview}
                </p>
                <p className="mt-2 text-xs text-amber-700">
                  Exact target date & weekly pace hidden for FREE tier
                </p>
              </>
            ) : (
              <>
                <p className="mt-2 text-3xl font-bold text-emerald-700">
                  {result.summary.targetDate}
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  Estimated <strong>{result.summary.estimatedWeeks} weeks</strong>{' '}
                  ({result.summary.weeklyWeightChangeKg} kg/week safe pace)
                </p>
              </>
            )}
          </div>
        </div>

        {/* Forecast Trajectory Chart */}
        <ForecastChart
          isLocked={result.isLocked}
          currentWeightKg={result.summary.currentWeightKg}
          targetWeightKg={result.summary.targetWeightKg}
          forecastCurve={result.isLocked ? undefined : result.forecastCurve}
          targetDate={result.isLocked ? undefined : result.summary.targetDate}
          onUnlockClick={() => {
            document
              .getElementById('paywall-section')
              ?.scrollIntoView({ behavior: 'smooth' });
          }}
        />

        {/* Conditional Branch: Paywall for FREE vs Full Macro & Action Plan for ACTIVE */}
        {result.isLocked ? (
          <PaywallCard
            sessionId={sessionId}
            title={result.paywall.title}
            message={result.paywall.message}
            lockedFeatures={result.paywall.lockedFeatures}
            plans={result.paywall.plans}
            onUnlocked={handleUnlocked}
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {/* Macro Breakdown */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
              <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Utensils className="h-4 w-4 text-emerald-600" />
                Daily Macro & Hydration Plan
              </h3>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-emerald-50 p-4">
                  <p className="text-xs font-medium text-emerald-700">Protein</p>
                  <p className="mt-1 text-2xl font-bold text-emerald-950">
                    {result.macroPlan.proteinGrams}g
                  </p>
                </div>
                <div className="rounded-xl bg-sky-50 p-4">
                  <p className="text-xs font-medium text-sky-700">Carbs</p>
                  <p className="mt-1 text-2xl font-bold text-sky-950">
                    {result.macroPlan.carbsGrams}g
                  </p>
                </div>
                <div className="rounded-xl bg-amber-50 p-4">
                  <p className="text-xs font-medium text-amber-700">
                    Healthy Fats
                  </p>
                  <p className="mt-1 text-2xl font-bold text-amber-950">
                    {result.macroPlan.fatGrams}g
                  </p>
                </div>
                <div className="rounded-xl bg-indigo-50 p-4">
                  <p className="flex items-center gap-1 text-xs font-medium text-indigo-700">
                    <Droplets className="h-3.5 w-3.5" /> Water
                  </p>
                  <p className="mt-1 text-2xl font-bold text-indigo-950">
                    {result.macroPlan.waterLiters}L
                  </p>
                </div>
              </div>
            </div>

            {/* Action Plan */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <Sparkles className="h-4 w-4 text-emerald-600" />
                  Weekly Action Plan
                </h3>
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                  {result.actionPlan.weeklyWorkouts} workouts / week
                </span>
              </div>

              <div className="mt-4 space-y-3 text-sm">
                <div>
                  <p className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
                    Focus Areas
                  </p>
                  <ul className="mt-1.5 space-y-1 text-slate-700">
                    {result.actionPlan.focusAreas.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <p className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
                    Nutrition & Recovery
                  </p>
                  <ul className="mt-1.5 space-y-1 text-xs text-slate-600">
                    {[
                      ...result.actionPlan.nutritionTips,
                      ...result.actionPlan.recoveryTips,
                    ].map((tip) => (
                      <li key={tip}>• {tip}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
