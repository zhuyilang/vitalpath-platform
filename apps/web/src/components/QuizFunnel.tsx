'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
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
  Home,
  Loader2,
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

const STRESS_LABELS: Record<'LOW' | 'MODERATE' | 'HIGH', string> = {
  LOW: '较轻松',
  MODERATE: '适中',
  HIGH: '偏高',
};

const minDelay = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, ms));

export function QuizFunnel() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const forceNew = searchParams.get('new') === '1';
  const presetGender = searchParams.get('gender') as Gender | null;

  const [session, setSession] = useState<SessionState | null>(null);
  const [screen, setScreen] = useState<FunnelScreen>('gender');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pendingOption, setPendingOption] = useState<string | null>(null);
  const [transitionText, setTransitionText] = useState<string | null>(null);
  const [restoredBanner, setRestoredBanner] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 可选生活方式字段
  const [sleepHours, setSleepHours] = useState<string>('7');
  const [stressLevel, setStressLevel] = useState<'LOW' | 'MODERATE' | 'HIGH'>(
    'MODERATE',
  );
  const [email, setEmail] = useState<string>('');
  const [lifestyleHydrated, setLifestyleHydrated] = useState(false);

  const isBusy = saving || transitionText !== null || screen === 'calculating';

  const hydrateScreenFromSession = useCallback(
    (s: SessionState) => {
      if (s.status === 'COMPLETED' && s.hasResult) {
        router.replace('/result');
        return;
      }

      // 优先恢复用户离开前停留的有效页面（例如返回首页前正在编辑的某一步）
      try {
        const savedScreen = window.localStorage.getItem(
          `vitalpath_last_screen_${s.sessionId}`,
        ) as FunnelScreen | null;
        if (
          savedScreen &&
          SCREEN_ORDER.includes(savedScreen) &&
          s.completedSteps.length > 0
        ) {
          setScreen(savedScreen);
          return;
        }
      } catch {
        // ignore storage errors
      }

      if (s.nextStep === 'gender') setScreen('gender');
      else if (s.nextStep === 'goal') setScreen('goal');
      else if (s.nextStep === 'body_metrics') setScreen('body_metrics');
      else if (s.nextStep === 'exercise_frequency')
        setScreen('exercise_frequency');
      else setScreen('lifestyle');
    },
    [router],
  );

  // 实时记住当前所在步骤（便于返回首页后再点继续测评精准回到原位）
  useEffect(() => {
    if (!session?.sessionId || loading || screen === 'calculating') return;
    try {
      window.localStorage.setItem(
        `vitalpath_last_screen_${session.sessionId}`,
        screen,
      );
    } catch {
      // ignore
    }
  }, [session?.sessionId, screen, loading]);

  // 实时保存第 5 步草稿（睡眠/压力/邮箱）
  useEffect(() => {
    if (!session?.sessionId || !lifestyleHydrated) return;
    try {
      window.localStorage.setItem(
        `vitalpath_draft_lifestyle_${session.sessionId}`,
        JSON.stringify({ sleepHours, stressLevel, email }),
      );
    } catch {
      // ignore
    }
  }, [session?.sessionId, lifestyleHydrated, sleepHours, stressLevel, email]);

  useEffect(() => {
    let active = true;

    async function bootstrapSession() {
      setLoading(true);
      setError(null);
      try {
        const token = localStorage.getItem(STORAGE_TOKEN_KEY) || undefined;
        const savedSessionId = forceNew
          ? null
          : localStorage.getItem(STORAGE_SESSION_KEY);

        let current: SessionState | null = null;

        if (savedSessionId) {
          try {
            current = await getSession(savedSessionId);
            if (
              current.completedSteps.length > 0 &&
              current.status === 'IN_PROGRESS'
            ) {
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

        // 从首页直接点击性别卡片进入时，立刻持久化第一步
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

        // 回填第 5 步服务端数据或本地草稿
        const meta = (current.answers.extraMetadata || {}) as Record<
          string,
          unknown
        >;
        if (meta.sleepHours !== undefined) {
          setSleepHours(String(meta.sleepHours));
        }
        if (
          meta.stressLevel === 'LOW' ||
          meta.stressLevel === 'MODERATE' ||
          meta.stressLevel === 'HIGH'
        ) {
          setStressLevel(meta.stressLevel);
        }
        if (current.email) {
          setEmail(current.email);
        }
        try {
          const rawDraft = window.localStorage.getItem(
            `vitalpath_draft_lifestyle_${current.sessionId}`,
          );
          if (rawDraft) {
            const draft = JSON.parse(rawDraft) as Record<string, string>;
            if (draft.sleepHours) setSleepHours(draft.sleepHours);
            if (
              draft.stressLevel === 'LOW' ||
              draft.stressLevel === 'MODERATE' ||
              draft.stressLevel === 'HIGH'
            ) {
              setStressLevel(draft.stressLevel);
            }
            if (typeof draft.email === 'string') setEmail(draft.email);
          }
        } catch {
          // ignore
        }
        setLifestyleHydrated(true);

        hydrateScreenFromSession(current);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : '无法连接到 VitalPath 服务，请稍后重试。',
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
    selectedId?: string,
    loadingLabel = '正在保存您的选择并进入下一步...',
  ) => {
    if (!session || isBusy) return;
    setSaving(true);
    setPendingOption(selectedId ?? null);
    setTransitionText(loadingLabel);
    setError(null);
    try {
      const [updated] = await Promise.all([
        saveStep(session.sessionId, stepKey, payload, session.version),
        minDelay(260),
      ]);
      setSession(updated);
      setScreen(nextScreen);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'VERSION_CONFLICT') {
        const refreshed = await getSession(session.sessionId);
        setSession(refreshed);
        setError(
          '检测到您在其他标签页更新了测评进度，已自动同步最新版本，请重新提交本步。',
        );
      } else {
        setError(err instanceof Error ? err.message : '保存当前步骤失败');
      }
    } finally {
      setSaving(false);
      setPendingOption(null);
      setTransitionText(null);
    }
  };

  const handleTransitionOnly = async (
    nextScreen: FunnelScreen,
    loadingLabel = '正在进入下一步...',
  ) => {
    if (isBusy) return;
    setSaving(true);
    setTransitionText(loadingLabel);
    await minDelay(240);
    setScreen(nextScreen);
    setSaving(false);
    setTransitionText(null);
  };

  const handleCalculate = async (saveLifestyleFirst: boolean) => {
    if (!session || isBusy) return;
    setSaving(true);
    setPendingOption(saveLifestyleFirst ? 'submit' : 'skip');
    setTransitionText('正在生成您的专属健康评估报告...');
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
        minDelay(450),
      ]);
      router.push('/result');
    } catch (err) {
      setScreen('lifestyle');
      setError(
        err instanceof Error ? err.message : '健康评估计算失败，请检查输入数据',
      );
      setSaving(false);
      setPendingOption(null);
      setTransitionText(null);
    }
  };

  const handleBack = () => {
    if (isBusy) return;
    const idx = SCREEN_ORDER.indexOf(screen);
    if (idx > 0) setScreen(SCREEN_ORDER[idx - 1]);
  };

  const handleStartFresh = async () => {
    if (isBusy) return;
    setSaving(true);
    setTransitionText('正在重置测评进度...');
    try {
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
    } finally {
      setSaving(false);
      setTransitionText(null);
    }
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
          正在加载您的测评进度...
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors transition-transform duration-150 hover:bg-slate-50 active:scale-[0.98]"
        >
          <Home className="h-3.5 w-3.5 text-emerald-600" />
          返回首页
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-8 sm:py-12" aria-busy={isBusy}>
      {/* 顶部返回首页、上一步与进度条 */}
      <div className="mb-6">
        <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500">
          <div className="flex items-center gap-1.5">
            <Link
              href="/"
              aria-disabled={isBusy}
              onClick={(e) => {
                if (isBusy) e.preventDefault();
              }}
              className={`inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-700 transition-colors transition-transform duration-150 hover:border-slate-300 hover:bg-slate-50 active:scale-[0.97] ${
                isBusy ? 'pointer-events-none opacity-40' : ''
              }`}
            >
              <Home className="h-3.5 w-3.5 text-emerald-600" />
              返回首页
            </Link>
            {screen !== 'gender' && screen !== 'calculating' && (
              <button
                type="button"
                onClick={handleBack}
                disabled={isBusy}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 transition-colors duration-150 hover:bg-slate-100 active:scale-[0.97] disabled:opacity-30"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> 上一步
              </button>
            )}
          </div>

          {session && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
              {saving ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  正在保存...
                </>
              ) : (
                <>
                  <Cloud className="h-3.5 w-3.5" />
                  进度已自动保存
                </>
              )}
            </span>
          )}
        </div>

        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-200">
          <div
            className="h-full rounded-full bg-emerald-600 transition-[width] duration-300"
            style={{ width: `${visualProgress}%` }}
          />
        </div>
      </div>

      {/* 步骤切换全局加载提示条（切换期间所有按钮均不可点击） */}
      {transitionText && screen !== 'calculating' && (
        <div
          role="status"
          className="mb-5 flex items-center justify-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/90 px-4 py-3 text-sm font-semibold text-emerald-900 shadow-xs"
        >
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          <span>{transitionText}</span>
        </div>
      )}

      {/* 进度恢复提示横幅 */}
      {restoredBanner && session && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>
              <strong>欢迎回来！</strong>已自动恢复您上次填写的进度（已保存{' '}
              {session.completedSteps.length} 个步骤）。
            </span>
          </div>
          <button
            type="button"
            disabled={isBusy}
            onClick={handleStartFresh}
            className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline disabled:opacity-40"
          >
            <RefreshCw className="h-3 w-3" /> 重新开始
          </button>
        </div>
      )}

      {error && (
        <div className="mb-5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* 主内容区：切换加载时统一降低非选中项透明度并阻止交互 */}
      <div className={isBusy && screen !== 'calculating' ? 'pointer-events-none select-none' : ''}>
        {/* 第 1 步：性别 */}
        {screen === 'gender' && (
          <div className="space-y-6">
            <div>
              <p className="text-xs font-semibold tracking-wider text-emerald-700">
                第 1 步 / 共 5 步 · 代谢基准
              </p>
              <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                请选择您的生理特征
              </h1>
              <p className="mt-2 text-sm text-slate-600">
                仅用于 Mifflin-St Jeor 临床基础代谢率公式，帮助您精准计算安全每日热量目标。
              </p>
            </div>

            <div className="grid gap-3">
              {(
                [
                  {
                    value: 'FEMALE',
                    title: '女性',
                    subtitle: '匹配女性安全代谢底线与低冲击普拉提塑形方案',
                  },
                  {
                    value: 'MALE',
                    title: '男性',
                    subtitle: '匹配男性基础代谢率与瘦体重保持方案',
                  },
                  {
                    value: 'NON_BINARY',
                    title: '其他 / 均衡基准',
                    subtitle: '采用中性平衡代谢基准进行测算',
                  },
                ] as const
              ).map((opt) => {
                const isPendingThis = pendingOption === opt.value;
                const isSelected =
                  isPendingThis || session?.answers.gender === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      handleSaveStep(
                        'gender',
                        { gender: opt.value },
                        'goal',
                        opt.value,
                        '正在保存生理特征并进入第 2 步...',
                      )
                    }
                    className={`flex items-center justify-between rounded-2xl border p-5 text-left transition-colors transition-transform duration-150 active:scale-[0.98] ${
                      isSelected
                        ? 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-200'
                        : 'border-slate-200 bg-white hover:border-emerald-400 hover:bg-emerald-50/30 hover:shadow-sm'
                    } ${isBusy && !isPendingThis ? 'opacity-50' : ''}`}
                  >
                    <div>
                      <p className="text-base font-bold text-slate-900">
                        {opt.title}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {opt.subtitle}
                      </p>
                    </div>
                    {isPendingThis ? (
                      <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
                    ) : (
                      <ArrowRight className="h-5 w-5 text-slate-400" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 第 2 步：目标 */}
        {screen === 'goal' && (
          <div className="space-y-6">
            <div>
              <p className="text-xs font-semibold tracking-wider text-emerald-700">
                第 2 步 / 共 5 步 · 核心目标
              </p>
              <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                您现阶段最想实现的目标是什么？
              </h1>
              <p className="mt-2 text-sm text-slate-600">
                系统将根据您的核心目标自动调整热量差、蛋白质比例与每周运动节奏。
              </p>
            </div>

            <div className="grid gap-3">
              {(
                [
                  {
                    value: 'LOSE_WEIGHT' as FitnessGoal,
                    title: '科学减脂瘦身',
                    subtitle: '温和热量缺口，拒绝极端节食与代谢反弹',
                    icon: Flame,
                  },
                  {
                    value: 'BUILD_MUSCLE' as FitnessGoal,
                    title: '增肌塑形紧致',
                    subtitle: '高蛋白营养补给 + 渐进式力量与核心训练',
                    icon: Dumbbell,
                  },
                  {
                    value: 'IMPROVE_FITNESS' as FitnessGoal,
                    title: '提升体能与精力',
                    subtitle: '均衡宏量营养 + 普拉提与心肺耐力进阶',
                    icon: Activity,
                  },
                  {
                    value: 'MAINTAIN_HEALTH' as FitnessGoal,
                    title: '维持体重与体态健康',
                    subtitle: '建立可持续的日常运动与均衡饮食习惯',
                    icon: HeartPulse,
                  },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const isPendingThis = pendingOption === opt.value;
                const isSelected =
                  isPendingThis || session?.answers.goal === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      handleSaveStep(
                        'goal',
                        { goal: opt.value },
                        'interstitial',
                        opt.value,
                        '正在保存您的目标并匹配专属节奏...',
                      )
                    }
                    className={`flex items-center gap-4 rounded-2xl border p-5 text-left transition-colors transition-transform duration-150 active:scale-[0.98] ${
                      isSelected
                        ? 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-200'
                        : 'border-slate-200 bg-white hover:border-emerald-400 hover:bg-emerald-50/30 hover:shadow-sm'
                    } ${isBusy && !isPendingThis ? 'opacity-50' : ''}`}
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
                    {isPendingThis ? (
                      <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
                    ) : (
                      <ArrowRight className="h-5 w-5 text-slate-400" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 中段信任背书插页 */}
        {screen === 'interstitial' && (
          <div className="rounded-3xl border border-emerald-200/80 bg-white p-8 text-center shadow-sm">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <Sparkles className="h-7 w-7" />
            </div>
            <h2 className="mt-5 text-2xl font-bold text-slate-900">
              84% 的用户能够稳定坚持超过第 4 周
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              不同于简单粗暴的节食计算器，VitalPath 会自动守住您的安全代谢底线，结合您的真实身体数据与作息节奏，为您推演可落地的逐周体重预测曲线。
            </p>
            <div className="mt-6 grid grid-cols-3 gap-3 rounded-2xl bg-slate-50 p-4 text-center">
              <div>
                <p className="text-lg font-bold text-emerald-700">临床公式</p>
                <p className="text-[11px] text-slate-500">Mifflin-St Jeor</p>
              </div>
              <div>
                <p className="text-lg font-bold text-emerald-700">实时保存</p>
                <p className="text-[11px] text-slate-500">刷新随时续填</p>
              </div>
              <div>
                <p className="text-lg font-bold text-emerald-700">60 秒</p>
                <p className="text-[11px] text-slate-500">生成专属报告</p>
              </div>
            </div>
            <button
              type="button"
              disabled={isBusy}
              onClick={() =>
                handleTransitionOnly(
                  'body_metrics',
                  '正在进入第 3 步：身体数据...',
                )
              }
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-6 py-4 text-base font-semibold text-white transition-colors transition-transform duration-150 hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-60"
            >
              {isBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>正在加载下一步...</span>
                </>
              ) : (
                <>
                  <span>继续填写身体数据</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </div>
        )}

        {/* 第 3 步：身体指标 */}
        {screen === 'body_metrics' && (
          <div className="space-y-6">
            <div>
              <p className="text-xs font-semibold tracking-wider text-emerald-700">
                第 3 步 / 共 5 步 · 身体数据
              </p>
              <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                填写您当前的体征与目标体重
              </h1>
              <p className="mt-2 text-sm text-slate-600">
                结合您的真实体征数据，为您制定科学、安全且可持续的阶段目标。
              </p>
            </div>

            <BodyMetricsStep
              sessionId={session?.sessionId ?? null}
              initialAge={session?.answers.age ?? null}
              initialHeightCm={session?.answers.heightCm ?? null}
              initialWeightKg={session?.answers.weightKg ?? null}
              initialTargetWeightKg={session?.answers.targetWeightKg ?? null}
              goal={session?.answers.goal ?? null}
              submitting={isBusy}
              onSubmit={(data) =>
                handleSaveStep(
                  'body_metrics',
                  data,
                  'exercise_frequency',
                  'body_metrics',
                  '正在保存身体数据并进入第 4 步...',
                )
              }
            />
          </div>
        )}

        {/* 第 4 步：运动频率 */}
        {screen === 'exercise_frequency' && (
          <div className="space-y-6">
            <div>
              <p className="text-xs font-semibold tracking-wider text-emerald-700">
                第 4 步 / 共 5 步 · 运动频率
              </p>
              <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                您平时每周的运动频率大概是多少？
              </h1>
              <p className="mt-2 text-sm text-slate-600">
                请按实际情况选择——高估活动量会导致推荐热量偏高，影响预测准确度。
              </p>
            </div>

            <div className="grid gap-3">
              {(
                [
                  {
                    value: 'SEDENTARY' as ExerciseFrequency,
                    title: '久坐为主',
                    subtitle: '以办公室/居家坐姿为主，几乎没有规律运动',
                  },
                  {
                    value: 'LIGHT' as ExerciseFrequency,
                    title: '轻度活动（每周 1–2 次）',
                    subtitle: '偶尔散步、轻度拉伸或温和瑜伽',
                  },
                  {
                    value: 'MODERATE' as ExerciseFrequency,
                    title: '中度活跃（每周 3–4 次）',
                    subtitle: '规律进行普拉提、健身房或有氧训练',
                  },
                  {
                    value: 'ACTIVE' as ExerciseFrequency,
                    title: '高度活跃（每周 5–6 次）',
                    subtitle: '几乎每天保持结构化中高强度训练',
                  },
                  {
                    value: 'ATHLETE' as ExerciseFrequency,
                    title: '高强度运动 / 体力工作（每日多次）',
                    subtitle: '高容量竞技训练或重体力职业消耗',
                  },
                ] as const
              ).map((opt) => {
                const isPendingThis = pendingOption === opt.value;
                const isSelected =
                  isPendingThis ||
                  session?.answers.exerciseFrequency === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      handleSaveStep(
                        'exercise_frequency',
                        { exerciseFrequency: opt.value },
                        'lifestyle',
                        opt.value,
                        '正在保存运动频率并进入最后一步...',
                      )
                    }
                    className={`flex items-center justify-between rounded-2xl border p-4 text-left transition-colors transition-transform duration-150 active:scale-[0.98] ${
                      isSelected
                        ? 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-200'
                        : 'border-slate-200 bg-white hover:border-emerald-400 hover:bg-emerald-50/30 hover:shadow-sm'
                    } ${isBusy && !isPendingThis ? 'opacity-50' : ''}`}
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {opt.title}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {opt.subtitle}
                      </p>
                    </div>
                    {isPendingThis ? (
                      <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
                    ) : (
                      <ArrowRight className="h-4 w-4 text-slate-400" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 第 5 步：可选作息信息与生成评估 */}
        {screen === 'lifestyle' && (
          <div className="space-y-6">
            <div>
              <p className="text-xs font-semibold tracking-wider text-emerald-700">
                第 5 步 / 共 5 步 · 作息微调（可选）
              </p>
              <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                马上完成！补充您的睡眠与恢复状态
              </h1>
              <p className="mt-2 text-sm text-slate-600">
                这些可选信息将帮助您获得更贴合日常作息的恢复建议。
              </p>
            </div>

            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
              <label className="block">
                <span className="text-xs font-semibold text-slate-600">
                  平均每晚睡眠时长：<strong>{sleepHours} 小时</strong>
                </span>
                <input
                  type="range"
                  min={4}
                  max={11}
                  step={0.5}
                  disabled={isBusy}
                  value={sleepHours}
                  onChange={(e) => setSleepHours(e.target.value)}
                  className="mt-2 w-full accent-emerald-600 disabled:opacity-50"
                />
              </label>

              <div>
                <span className="text-xs font-semibold text-slate-600">
                  日常工作 / 生活压力水平
                </span>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {(['LOW', 'MODERATE', 'HIGH'] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      disabled={isBusy}
                      onClick={() => setStressLevel(lvl)}
                      className={`rounded-xl border py-2.5 text-xs font-semibold transition-colors transition-transform duration-150 active:scale-[0.97] disabled:opacity-50 ${
                        stressLevel === lvl
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                          : 'border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {STRESS_LABELS[lvl]}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block">
                <span className="text-xs font-semibold text-slate-600">
                  接收报告邮箱（选填）
                </span>
                <input
                  type="email"
                  disabled={isBusy}
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 disabled:opacity-50"
                />
              </label>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleCalculate(true)}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-6 py-4 text-base font-bold text-white shadow-md transition-colors transition-transform duration-150 hover:bg-emerald-700 active:scale-[0.98] disabled:bg-emerald-400"
              >
                {pendingOption === 'submit' ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    <span>正在生成评估报告...</span>
                  </>
                ) : (
                  <>
                    <Target className="h-5 w-5" />
                    <span>生成我的专属健康评估报告</span>
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleCalculate(false)}
                className="w-full rounded-xl py-2.5 text-xs font-medium text-slate-500 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-800 active:scale-[0.98] disabled:opacity-40"
              >
                {pendingOption === 'skip'
                  ? '正在跳过并生成报告...'
                  : '跳过此步，直接计算报告'}
              </button>
            </div>

            <p className="flex items-center justify-center gap-1.5 text-center text-xs text-slate-400">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              您的填写进度已加密自动保存，中途退出随时回来都能继续。
            </p>
          </div>
        )}
      </div>

      {/* 计算过渡屏 */}
      {screen === 'calculating' && (
        <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center shadow-sm">
          <div className="mx-auto h-14 w-14 animate-spin rounded-full border-4 border-emerald-100 border-t-emerald-600" />
          <h2 className="mt-6 text-xl font-bold text-slate-900">
            正在为您量身生成专属代谢与体态报告...
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            正在计算 BMI、Mifflin-St Jeor 基础代谢与总消耗、安全热量摄入及目标达成预测曲线。
          </p>
        </div>
      )}
    </div>
  );
}
