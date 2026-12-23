'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Cloud,
  Dumbbell,
  Flame,
  HeartPulse,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Target,
} from 'lucide-react';
import {
  ApiClientError,
  calculateAssessment,
  createOrResumeSession,
  getSession,
  saveStep,
} from '@/lib/api';
import type {
  ExerciseFrequency,
  FitnessGoal,
  Gender,
  SessionState,
} from '@/lib/types';
import { BodyMetricsStep } from './BodyMetricsStep';

const STORAGE_SESSION_KEY = 'vitalpath_session_id';
const STORAGE_TOKEN_KEY = 'vitalpath_anon_token';

type FunnelScreen =
  | 'gender'
  | 'goal'
  | 'interstitial'
  | 'body_metrics'
  | 'exercise_frequency'
  | 'lifestyle'
  | 'calculating';

const SCREEN_ORDER: FunnelScreen[] = [
  'gender',
  'goal',
  'interstitial',
  'body_metrics',
  'exercise_frequency',
  'lifestyle',
];

export function QuizFunnel() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const forceNew = searchParams.get('new') === '1';
  const presetGender = searchParams.get('gender') as Gender | null;

  const [session, setSession] = useState<SessionState | null>(null);
  const [screen, setScreen] = useState<FunnelScreen>('gender');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [restoredBanner, setRestoredBanner] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Lifestyle optional fields
  const [sleepHours, setSleepHours] = useState<string>('7');
  const [stressLevel, setStressLevel] = useState<'LOW' | 'MODERATE' | 'HIGH'>(
    'MODERATE',
  );
  const [email, setEmail] = useState<string>('');

  const hydrateScreenFromSession = useCallback((s: SessionState) => {
    if (s.status === 'COMPLETED' && s.hasResult) {
      router.replace(`/result/${s.sessionId}`);
      return;
    }
    if (s.nextStep === 'gender') setScreen('gender');
    else if (s.nextStep === 'goal') setScreen('goal');
    else if (s.nextStep === 'body_metrics') setScreen('body_metrics');
    else if (s.nextStep === 'exercise_frequency') setScreen('exercise_frequency');
    else setScreen('lifestyle');
  }, [router]);

  useEffect(() => {
    let active = true;

    async function bootstrapSession() {
      setLoading(true);
      setError(null);
      try {
        let token = localStorage.getItem(STORAGE_TOKEN_KEY) || undefined;
        const savedSessionId = forceNew
          ? null
          : localStorage.getItem(STORAGE_SESSION_KEY);

        let current: SessionState | null = null;

        if (savedSessionId) {
          try {
            current = await getSession(savedSessionId);
            if (current.completedSteps.length > 0 && current.status === 'IN_PROGRESS') {
              setRestoredBanner(true);
            }
          } catch {
            localStorage.removeItem(STORAGE_SESSION_KEY);
          }
        }

        if (!current) {
          current = await createOrResumeSession({
            anonymousToken: token,
            resumeLatest: !forceNew,
            extraMetadata: { flow: '2117', source: 'vitalpath_web' },
          });
          if (current.resumed && current.completedSteps.length > 0) {
            setRestoredBanner(true);
          }
        }

        if (!active) return;

        localStorage.setItem(STORAGE_SESSION_KEY, current.sessionId);
        localStorage.setItem(STORAGE_TOKEN_KEY, current.anonymousToken);

        // If user clicked a gender card directly on the landing page, persist step 1 immediately
        if (
          presetGender &&
          ['FEMALE', 'MALE', 'NON_BINARY'].includes(presetGender) &&
          !current.answers.gender
        ) {
          current = await saveStep(
            current.sessionId,
            'gender',
            { gender: presetGender },
            current.version,
          );
        }

        if (!active) return;
        setSession(current);
        hydrateScreenFromSession(current);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to reach VitalPath API. Please ensure the NestJS backend is running.',
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    bootstrapSession();
    return () => {
      active = false;
    };
  }, [forceNew, presetGender, hydrateScreenFromSession]);

  const handleSaveStep = async (
    stepKey: string,
    payload: Record<string, unknown>,
    nextScreen: FunnelScreen,
  ) => {
    if (!session) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await saveStep(
        session.sessionId,
        stepKey,
        payload,
        session.version,
      );
      setSession(updated);
      setScreen(nextScreen);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'VERSION_CONFLICT') {
        const refreshed = await getSession(session.sessionId);
        setSession(refreshed);
        setError(
          'Your session was updated in another tab. We synced the latest version—please submit again.',
        );
      } else {
        setError(err instanceof Error ? err.message : 'Failed to save step');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCalculate = async (saveLifestyleFirst: boolean) => {
    if (!session) return;
    setSaving(true);
    setError(null);
    try {
      let latest = session;
      if (saveLifestyleFirst) {
        const payload: Record<string, unknown> = {
          sleepHours: Number(sleepHours) || 7,
          stressLevel,
        };
        if (email.trim()) payload.email = email.trim();
        latest = await saveStep(
          session.sessionId,
          'lifestyle',
          payload,
          session.version,
        );
        setSession(latest);
      }

      setScreen('calculating');
      await Promise.all([
        calculateAssessment(latest.sessionId),
        new Promise((resolve) => setTimeout(resolve, 900)),
      ]);
      router.push(`/result/${latest.sessionId}`);
    } catch (err) {
      setScreen('lifestyle');
      setError(
        err instanceof Error ? err.message : 'Failed to calculate assessment',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleBack = () => {
    const idx = SCREEN_ORDER.indexOf(screen);
    if (idx > 0) setScreen(SCREEN_ORDER[idx - 1]);
  };

  const handleStartFresh = async () => {
    localStorage.removeItem(STORAGE_SESSION_KEY);
    setRestoredBanner(false);
    const created = await createOrResumeSession({
      anonymousToken: localStorage.getItem(STORAGE_TOKEN_KEY) || undefined,
      resumeLatest: false,
      extraMetadata: { flow: '2117', source: 'vitalpath_web_restart' },
    });
    localStorage.setItem(STORAGE_SESSION_KEY, created.sessionId);
    setSession(created);
    setScreen('gender');
  };

  const visualProgress =
    screen === 'calculating'
      ? 100
      : Math.max(
          session?.progressPercent ?? 0,
          Math.round(
            ((SCREEN_ORDER.indexOf(screen) + 1) / SCREEN_ORDER.length) * 100,
          ),
        );

  if (loading) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-4 text-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-200 border-t-emerald-600" />
        <p className="mt-4 text-sm font-medium text-slate-600">
          Syncing your assessment session...
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-8 sm:py-12">
      {/* Top navigation & progress */}
      <div className="mb-6">
        <div className="flex items-center justify-between text-xs font-medium text-slate-500">
          <button
            type="button"
            onClick={handleBack}
            disabled={screen === 'gender' || screen === 'calculating'}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-slate-100 disabled:opacity-0"
          >
            <ArrowLeft className="h-4 w-4" /> Back
          </button>

          <span className="font-bold tracking-tight text-slate-900">
            VitalPath
          </span>

          {session && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
              <Cloud className="h-3.5 w-3.5" />
              Saved · v{session.version}
            </span>
          )}
        </div>

        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-200">
          <div
            className="h-full rounded-full bg-emerald-600 transition-all duration-500"
            style={{ width: `${visualProgress}%` }}
          />
        </div>
      </div>

      {/* Session recovery banner */}
      {restoredBanner && session && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>
              <strong>Progress restored!</strong> Resuming your saved session (
              {session.completedSteps.length} steps already synced).
            </span>
          </div>
          <button
            type="button"
            onClick={handleStartFresh}
            className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
          >
            <RefreshCw className="h-3 w-3" /> Start over
          </button>
        </div>
      )}

      {error && (
        <div className="mb-5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* Step 1: Gender */}
      {screen === 'gender' && (
        <div className="space-y-6">
          <div>
            <p className="text-xs font-semibold tracking-wider text-emerald-700 uppercase">
              Step 1 of 5 · Metabolic Baseline
            </p>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Select your biological profile
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Used strictly for the Mifflin-St Jeor metabolic rate equation to
              personalize your daily energy target.
            </p>
          </div>

          <div className="grid gap-3">
            {(
              [
                {
                  value: 'FEMALE',
                  title: 'Female',
                  subtitle: 'Tailored metabolic floor & Pilates focus',
                },
                {
                  value: 'MALE',
                  title: 'Male',
                  subtitle: 'Calibrated BMR & lean mass retention',
                },
                {
                  value: 'NON_BINARY',
                  title: 'Non-binary / Prefer balanced baseline',
                  subtitle: 'Neutral metabolic midpoint calibration',
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                disabled={saving}
                onClick={() =>
                  handleSaveStep('gender', { gender: opt.value }, 'goal')
                }
                className={`flex items-center justify-between rounded-2xl border p-5 text-left transition ${
                  session?.answers.gender === opt.value
                    ? 'border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-200'
                    : 'border-slate-200 bg-white hover:border-emerald-300 hover:shadow-sm'
                }`}
              >
                <div>
                  <p className="text-base font-bold text-slate-900">
                    {opt.title}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {opt.subtitle}
                  </p>
                </div>
                <ArrowRight className="h-5 w-5 text-slate-400" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Step 2: Goal */}
      {screen === 'goal' && (
        <div className="space-y-6">
          <div>
            <p className="text-xs font-semibold tracking-wider text-emerald-700 uppercase">
              Step 2 of 5 · Primary Objective
            </p>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              What is your #1 goal right now?
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Your target calorie delta, protein ratio, and weekly plan adapt
              automatically.
            </p>
          </div>

          <div className="grid gap-3">
            {(
              [
                {
                  value: 'LOSE_WEIGHT' as FitnessGoal,
                  title: 'Lose Weight Sustainably',
                  subtitle: 'Gentle deficit without crash dieting or rebound',
                  icon: Flame,
                },
                {
                  value: 'BUILD_MUSCLE' as FitnessGoal,
                  title: 'Tone & Build Lean Muscle',
                  subtitle: 'High-protein fueling + progressive resistance',
                  icon: Dumbbell,
                },
                {
                  value: 'IMPROVE_FITNESS' as FitnessGoal,
                  title: 'Boost Stamina & Energy',
                  subtitle: 'Balanced macros + low-impact Pilates conditioning',
                  icon: Activity,
                },
                {
                  value: 'MAINTAIN_HEALTH' as FitnessGoal,
                  title: 'Maintain Weight & Feel Stronger',
                  subtitle: 'Sustainable daily habits & posture longevity',
                  icon: HeartPulse,
                },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    handleSaveStep('goal', { goal: opt.value }, 'interstitial')
                  }
                  className={`flex items-center gap-4 rounded-2xl border p-5 text-left transition ${
                    session?.answers.goal === opt.value
                      ? 'border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-200'
                      : 'border-slate-200 bg-white hover:border-emerald-300 hover:shadow-sm'
                  }`}
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="flex-1">
                    <p className="text-base font-bold text-slate-900">
                      {opt.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {opt.subtitle}
                    </p>
                  </div>
                  <ArrowRight className="h-5 w-5 text-slate-400" />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Mid-funnel trust interstitial (BetterMe pattern) */}
      {screen === 'interstitial' && (
        <div className="rounded-3xl border border-emerald-200/80 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
            <Sparkles className="h-7 w-7" />
          </div>
          <h2 className="mt-5 text-2xl font-bold text-slate-900">
            84% of members stay consistent past week 4
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            Unlike generic calorie calculators, VitalPath protects your
            metabolic floor and models a realistic week-by-week weight curve
            built around your exact body metrics and schedule.
          </p>
          <div className="mt-6 grid grid-cols-3 gap-3 rounded-2xl bg-slate-50 p-4 text-center">
            <div>
              <p className="text-lg font-bold text-emerald-700">Mifflin</p>
              <p className="text-[11px] text-slate-500">Clinical BMR</p>
            </div>
            <div>
              <p className="text-lg font-bold text-emerald-700">100%</p>
              <p className="text-[11px] text-slate-500">Auto-saved</p>
            </div>
            <div>
              <p className="text-lg font-bold text-emerald-700">60 sec</p>
              <p className="text-[11px] text-slate-500">To blueprint</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setScreen('body_metrics')}
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-6 py-4 text-base font-semibold text-white transition hover:bg-emerald-700"
          >
            <span>Enter My Body Metrics</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Step 3: Body Metrics */}
      {screen === 'body_metrics' && (
        <div className="space-y-6">
          <div>
            <p className="text-xs font-semibold tracking-wider text-emerald-700 uppercase">
              Step 3 of 5 · Body Composition
            </p>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Tell us about your current & target numbers
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Every field is validated on both client and server to keep your
              projected plan safe and realistic.
            </p>
          </div>

          <BodyMetricsStep
            initialAge={session?.answers.age ?? null}
            initialHeightCm={session?.answers.heightCm ?? null}
            initialWeightKg={session?.answers.weightKg ?? null}
            initialTargetWeightKg={session?.answers.targetWeightKg ?? null}
            goal={session?.answers.goal ?? null}
            submitting={saving}
            onSubmit={(data) =>
              handleSaveStep('body_metrics', data, 'exercise_frequency')
            }
          />
        </div>
      )}

      {/* Step 4: Exercise Frequency */}
      {screen === 'exercise_frequency' && (
        <div className="space-y-6">
          <div>
            <p className="text-xs font-semibold tracking-wider text-emerald-700 uppercase">
              Step 4 of 5 · Weekly Movement
            </p>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              How active are you in a typical week?
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Be honest—overestimating activity leads to inaccurate calorie
              targets.
            </p>
          </div>

          <div className="grid gap-3">
            {(
              [
                {
                  value: 'SEDENTARY' as ExerciseFrequency,
                  title: 'Mostly Sedentary',
                  subtitle: 'Desk work, little to no structured workouts',
                },
                {
                  value: 'LIGHT' as ExerciseFrequency,
                  title: 'Lightly Active (1–2 days/week)',
                  subtitle: 'Occasional walks, light stretching or yoga',
                },
                {
                  value: 'MODERATE' as ExerciseFrequency,
                  title: 'Moderately Active (3–4 days/week)',
                  subtitle: 'Regular Pilates, gym, or cardio sessions',
                },
                {
                  value: 'ACTIVE' as ExerciseFrequency,
                  title: 'Very Active (5–6 days/week)',
                  subtitle: 'Consistent structured training most days',
                },
                {
                  value: 'ATHLETE' as ExerciseFrequency,
                  title: 'Athlete / High Volume (Daily+)',
                  subtitle: 'Intense daily training or physical occupation',
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                disabled={saving}
                onClick={() =>
                  handleSaveStep(
                    'exercise_frequency',
                    { exerciseFrequency: opt.value },
                    'lifestyle',
                  )
                }
                className={`flex items-center justify-between rounded-2xl border p-4 text-left transition ${
                  session?.answers.exerciseFrequency === opt.value
                    ? 'border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-200'
                    : 'border-slate-200 bg-white hover:border-emerald-300 hover:shadow-sm'
                }`}
              >
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    {opt.title}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {opt.subtitle}
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Step 5: Optional Lifestyle & Email + Final Calculation */}
      {screen === 'lifestyle' && (
        <div className="space-y-6">
          <div>
            <p className="text-xs font-semibold tracking-wider text-emerald-700 uppercase">
              Step 5 of 5 · Final Personalization
            </p>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Almost ready! Fine-tune your recovery profile
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Optional context saved to your profile metadata before we generate
              your metabolic forecast.
            </p>
          </div>

          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
            <label className="block">
              <span className="text-xs font-semibold text-slate-600">
                Average nightly sleep: <strong>{sleepHours} hours</strong>
              </span>
              <input
                type="range"
                min={4}
                max={11}
                step={0.5}
                value={sleepHours}
                onChange={(e) => setSleepHours(e.target.value)}
                className="mt-2 w-full accent-emerald-600"
              />
            </label>

            <div>
              <span className="text-xs font-semibold text-slate-600">
                Daily stress level
              </span>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {(['LOW', 'MODERATE', 'HIGH'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setStressLevel(lvl)}
                    className={`rounded-xl border py-2.5 text-xs font-semibold transition ${
                      stressLevel === lvl
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            <label className="block">
              <span className="text-xs font-semibold text-slate-600">
                Email (optional — to save your blueprint)
              </span>
              <input
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
              />
            </label>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleCalculate(true)}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-6 py-4 text-base font-bold text-white shadow-md transition hover:bg-emerald-700 disabled:opacity-60"
            >
              <Target className="h-5 w-5" />
              <span>Generate My Personalized Plan</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleCalculate(false)}
              className="w-full py-2 text-xs font-medium text-slate-500 hover:text-slate-800"
            >
              Skip optional step & calculate immediately
            </button>
          </div>

          <p className="flex items-center justify-center gap-1.5 text-center text-xs text-slate-400">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            Refresh or close anytime — your progress is safely persisted in
            PostgreSQL.
          </p>
        </div>
      )}

      {/* Calculating Transition Screen */}
      {screen === 'calculating' && (
        <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center shadow-sm">
          <div className="mx-auto h-14 w-14 animate-spin rounded-full border-4 border-emerald-100 border-t-emerald-600" />
          <h2 className="mt-6 text-xl font-bold text-slate-900">
            Calculating your personalized metabolic blueprint...
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            Computing BMI, Mifflin-St Jeor BMR/TDEE, safe daily calorie target,
            and projected goal curve on the server.
          </p>
        </div>
      )}
    </div>
  );
}
