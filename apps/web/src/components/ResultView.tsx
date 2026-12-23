'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Droplets,
  Flame,
  Home,
  Lock,
  ShieldAlert,
  Sparkles,
  Unlock,
  Utensils,
} from 'lucide-react';
import { BmiGauge } from '@/components/BmiGauge';
import { ForecastChart } from '@/components/ForecastChart';
import { PaywallCard } from '@/components/PaywallCard';
import { ApiClientError, getResult } from '@/lib/api';
import {
  ACTION_TEXT_ZH,
  formatWeeksPreviewZh,
  translateWarningZh,
} from '@/lib/i18n';
import type { AssessmentResultView, PayResponse } from '@/lib/types';

export function ResultView({ sessionId }: { sessionId: string }) {
  const [result, setResult] = useState<AssessmentResultView | null>(null);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<PayResponse | null>(null);

  const loadResult = useCallback(async () => {
    setLoading(true);
    setError(null);
    setForbidden(false);
    try {
      const data = await getResult(sessionId);
      setResult(data);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 403) {
        setForbidden(true);
        setError('你无权查看该隐私健康评估报告，请通过本人测评会话进入。');
      } else {
        setError(
          err instanceof Error ? err.message : '无法加载该会话的测评报告',
        );
      }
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
          正在核验权限并加载专属健康报告...
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors transition-transform duration-150 hover:bg-slate-50 active:scale-[0.98]"
        >
          <Home className="h-3.5 w-3.5 text-emerald-600" />
          返回首页
        </Link>
      </main>
    );
  }

  if (error || !result) {
    return (
      <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center px-4 text-center">
        <div className="rounded-3xl border border-rose-200 bg-white p-8 shadow-sm">
          {forbidden ? (
            <ShieldAlert className="mx-auto h-10 w-10 text-amber-500" />
          ) : (
            <AlertTriangle className="mx-auto h-10 w-10 text-rose-500" />
          )}
          <h1 className="mt-3 text-xl font-bold text-slate-900">
            {forbidden ? '隐私保护 · 访问受限' : '暂无法查看测评结果'}
          </h1>
          <p className="mt-2 text-sm text-slate-600">{error}</p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              href="/quiz"
              className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
            >
              开始我的测评
            </Link>
            <Link
              href="/"
              className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
            >
              返回首页
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const statusLabelZh: Record<string, string> = {
    FREE: '基础版报告',
    EXPIRED: '会员已到期',
    CANCELED: '基础版报告',
    ACTIVE: 'Pro 专属会员',
  };

  return (
    <main className="min-h-screen bg-[#FAF9F6] pb-20">
      <header className="border-b border-slate-200/80 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors transition-transform duration-150 hover:border-slate-300 hover:bg-slate-50 active:scale-[0.97]"
            >
              <Home className="h-3.5 w-3.5 text-emerald-600" />
              返回首页
            </Link>
            <span className="text-sm font-bold text-slate-900">VitalPath</span>
          </div>

          <div className="flex items-center gap-2.5 text-xs">
            {result.isLocked ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 font-bold text-amber-900">
                <Lock className="h-3.5 w-3.5" />
                {statusLabelZh[result.subscriptionStatus] ?? '基础版报告'}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 font-bold text-emerald-900">
                <Unlock className="h-3.5 w-3.5" />
                {statusLabelZh.ACTIVE}
              </span>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-5xl space-y-6 px-4 pt-8 sm:px-6">
        {receipt && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 px-5 py-4 text-sm text-emerald-950">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
              <div>
                <strong>欢迎加入 VitalPath Pro！</strong>
                你的完整专属代谢报告、逐周预测曲线与每周行动计划已全部解锁。
              </div>
            </div>
          </div>
        )}

        {result.warnings.length > 0 && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <p className="flex items-center gap-2 font-bold">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              健康安全提示
            </p>
            <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs">
              {result.warnings.map((w) => (
                <li key={w}>{translateWarningZh(w)}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <BmiGauge
            bmi={result.summary.bmi}
            category={result.summary.bmiCategory}
          />

          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-slate-500">
              <Flame className="h-3.5 w-3.5 text-orange-500" />
              每日建议热量摄入
            </p>
            {result.isLocked ? (
              <>
                <p className="mt-2 text-3xl font-bold text-slate-900">
                  {result.summary.recommendedCaloriesRange.min} –{' '}
                  {result.summary.recommendedCaloriesRange.max}
                  <span className="ml-1 text-sm font-normal text-slate-500">
                    千卡
                  </span>
                </p>
                <p className="mt-2 text-xs text-amber-700">
                  当前为基础版估算区间 · 开通 Pro 解锁精确 BMR/TDEE 与每日目标
                </p>
              </>
            ) : (
              <>
                <p className="mt-2 text-4xl font-bold text-slate-900">
                  {result.summary.recommendedCalories}
                  <span className="ml-1 text-sm font-normal text-slate-500">
                    千卡/天
                  </span>
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  基础代谢 BMR：<strong>{result.summary.bmrKcal}</strong> · 总消耗
                  TDEE：<strong>{result.summary.tdeeKcal}</strong> · 热量差：
                  <strong>
                    {result.summary.dailyCalorieDelta >= 0 ? '+' : ''}
                    {result.summary.dailyCalorieDelta} 千卡
                  </strong>
                </p>
              </>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-slate-500">
              <Calendar className="h-3.5 w-3.5 text-emerald-600" />
              预计目标达成时间
            </p>
            {result.isLocked ? (
              <>
                <p className="mt-2 text-3xl font-bold text-slate-900">
                  {formatWeeksPreviewZh(result.summary.estimatedWeeksPreview)}
                </p>
                <p className="mt-2 text-xs text-amber-700">
                  开通 Pro 查看精确目标达成日期与每周建议变化速率
                </p>
              </>
            ) : (
              <>
                <p className="mt-2 text-3xl font-bold text-emerald-700">
                  {result.summary.targetDate}
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  预计约 <strong>{result.summary.estimatedWeeks} 周</strong>
                  （每周变化 {result.summary.weeklyWeightChangeKg} kg 安全节奏）
                </p>
              </>
            )}
          </div>
        </div>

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
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
              <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Utensils className="h-4 w-4 text-emerald-600" />
                每日营养素与饮水建议
              </h3>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-emerald-50 p-4">
                  <p className="text-xs font-medium text-emerald-700">蛋白质</p>
                  <p className="mt-1 text-2xl font-bold text-emerald-950">
                    {result.macroPlan.proteinGrams}g
                  </p>
                </div>
                <div className="rounded-xl bg-sky-50 p-4">
                  <p className="text-xs font-medium text-sky-700">碳水化合物</p>
                  <p className="mt-1 text-2xl font-bold text-sky-950">
                    {result.macroPlan.carbsGrams}g
                  </p>
                </div>
                <div className="rounded-xl bg-amber-50 p-4">
                  <p className="text-xs font-medium text-amber-700">优质脂肪</p>
                  <p className="mt-1 text-2xl font-bold text-amber-950">
                    {result.macroPlan.fatGrams}g
                  </p>
                </div>
                <div className="rounded-xl bg-indigo-50 p-4">
                  <p className="flex items-center gap-1 text-xs font-medium text-indigo-700">
                    <Droplets className="h-3.5 w-3.5" /> 每日饮水
                  </p>
                  <p className="mt-1 text-2xl font-bold text-indigo-950">
                    {result.macroPlan.waterLiters}L
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <Sparkles className="h-4 w-4 text-emerald-600" />
                  每周定制行动计划
                </h3>
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                  建议每周训练 {result.actionPlan.weeklyWorkouts} 次
                </span>
              </div>

              <div className="mt-4 space-y-3 text-sm">
                <div>
                  <p className="text-xs font-semibold tracking-wider text-slate-400">
                    核心训练与塑形重点
                  </p>
                  <ul className="mt-1.5 space-y-1.5 text-slate-700">
                    {result.actionPlan.focusAreas.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                        <span>{ACTION_TEXT_ZH[item] ?? item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <p className="text-xs font-semibold tracking-wider text-slate-400">
                    饮食与恢复建议
                  </p>
                  <ul className="mt-1.5 space-y-1 text-xs text-slate-600">
                    {[
                      ...result.actionPlan.nutritionTips,
                      ...result.actionPlan.recoveryTips,
                    ].map((tip) => (
                      <li key={tip}>• {ACTION_TEXT_ZH[tip] ?? tip}</li>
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
