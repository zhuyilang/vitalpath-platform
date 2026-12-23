'use client';

import { useEffect, useState } from 'react';
import { ArrowRight, Loader2, Ruler, Scale } from 'lucide-react';
import type { FitnessGoal } from '@/lib/types';

interface BodyMetricsStepProps {
  sessionId: string | null;
  initialAge: number | null;
  initialHeightCm: number | null;
  initialWeightKg: number | null;
  initialTargetWeightKg: number | null;
  goal: FitnessGoal | null;
  submitting: boolean;
  onSubmit: (data: {
    age: number;
    heightCm: number;
    weightKg: number;
    targetWeightKg: number;
    preferredUnit: 'metric' | 'imperial';
  }) => Promise<void>;
}

export function BodyMetricsStep({
  sessionId,
  initialAge,
  initialHeightCm,
  initialWeightKg,
  initialTargetWeightKg,
  goal,
  submitting,
  onSubmit,
}: BodyMetricsStepProps) {
  const draftKey = sessionId ? `vitalpath_draft_metrics_${sessionId}` : null;
  const [hydrated, setHydrated] = useState(false);
  const [unit, setUnit] = useState<'metric' | 'imperial'>('metric');
  const [age, setAge] = useState<string>(String(initialAge ?? 28));
  const [heightCm, setHeightCm] = useState<string>(
    String(initialHeightCm ?? 168),
  );
  const [weightKg, setWeightKg] = useState<string>(
    String(initialWeightKg ?? 68),
  );
  const [targetWeightKg, setTargetWeightKg] = useState<string>(
    String(
      initialTargetWeightKg ??
        (goal === 'BUILD_MUSCLE' ? 74 : goal === 'MAINTAIN_HEALTH' ? 68 : 60),
    ),
  );

  // 英制展示字段
  const [feet, setFeet] = useState<string>('5');
  const [inches, setInches] = useState<string>('6');
  const [weightLbs, setWeightLbs] = useState<string>('150');
  const [targetLbs, setTargetLbs] = useState<string>('132');
  const [localError, setLocalError] = useState<string | null>(null);

  // 恢复未提交的本地草稿（防止填写中途点返回首页后丢失输入）
  useEffect(() => {
    if (!draftKey) {
      setHydrated(true);
      return;
    }
    try {
      const raw = window.localStorage.getItem(draftKey);
      if (raw) {
        const draft = JSON.parse(raw) as Record<string, string>;
        if (draft.unit === 'metric' || draft.unit === 'imperial')
          setUnit(draft.unit);
        if (draft.age) setAge(draft.age);
        if (draft.heightCm) setHeightCm(draft.heightCm);
        if (draft.weightKg) setWeightKg(draft.weightKg);
        if (draft.targetWeightKg) setTargetWeightKg(draft.targetWeightKg);
        if (draft.feet) setFeet(draft.feet);
        if (draft.inches) setInches(draft.inches);
        if (draft.weightLbs) setWeightLbs(draft.weightLbs);
        if (draft.targetLbs) setTargetLbs(draft.targetLbs);
      }
    } catch {
      // ignore corrupted draft
    } finally {
      setHydrated(true);
    }
  }, [draftKey]);

  // 实时保存草稿到本地
  useEffect(() => {
    if (!draftKey || !hydrated) return;
    try {
      window.localStorage.setItem(
        draftKey,
        JSON.stringify({
          unit,
          age,
          heightCm,
          weightKg,
          targetWeightKg,
          feet,
          inches,
          weightLbs,
          targetLbs,
        }),
      );
    } catch {
      // ignore storage quota errors
    }
  }, [
    draftKey,
    hydrated,
    unit,
    age,
    heightCm,
    weightKg,
    targetWeightKg,
    feet,
    inches,
    weightLbs,
    targetLbs,
  ]);

  const switchUnit = (nextUnit: 'metric' | 'imperial') => {
    if (submitting || nextUnit === unit) return;
    if (nextUnit === 'imperial') {
      const totalInches = (Number(heightCm) || 168) / 2.54;
      setFeet(String(Math.floor(totalInches / 12)));
      setInches(String(Math.round(totalInches % 12)));
      setWeightLbs(String(Math.round((Number(weightKg) || 68) * 2.20462)));
      setTargetLbs(
        String(Math.round((Number(targetWeightKg) || 60) * 2.20462)),
      );
    } else {
      const cm = Math.round(
        ((Number(feet) || 5) * 12 + (Number(inches) || 6)) * 2.54,
      );
      const kg = Number(((Number(weightLbs) || 150) / 2.20462).toFixed(1));
      const tKg = Number(((Number(targetLbs) || 132) / 2.20462).toFixed(1));
      setHeightCm(String(cm));
      setWeightKg(String(kg));
      setTargetWeightKg(String(tKg));
    }
    setUnit(nextUnit);
    setLocalError(null);
  };

  const getCanonicalValues = () => {
    const parsedAge = Number(age);
    if (unit === 'metric') {
      return {
        age: parsedAge,
        heightCm: Number(heightCm),
        weightKg: Number(weightKg),
        targetWeightKg: Number(targetWeightKg),
      };
    }
    const cm = Number(
      (((Number(feet) || 0) * 12 + (Number(inches) || 0)) * 2.54).toFixed(1),
    );
    const kg = Number(((Number(weightLbs) || 0) / 2.20462).toFixed(1));
    const tKg = Number(((Number(targetLbs) || 0) / 2.20462).toFixed(1));
    return { age: parsedAge, heightCm: cm, weightKg: kg, targetWeightKg: tKg };
  };

  const canonical = getCanonicalValues();
  const previewBmi =
    canonical.heightCm >= 100 && canonical.weightKg >= 30
      ? (canonical.weightKg / Math.pow(canonical.heightCm / 100, 2)).toFixed(1)
      : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setLocalError(null);

    if (
      !Number.isInteger(canonical.age) ||
      canonical.age < 14 ||
      canonical.age > 100
    ) {
      setLocalError('请输入 14 至 100 之间的整数年龄。');
      return;
    }
    if (canonical.heightCm < 100 || canonical.heightCm > 250) {
      setLocalError('身高需在 100 cm 至 250 cm 之间。');
      return;
    }
    if (canonical.weightKg < 30 || canonical.weightKg > 300) {
      setLocalError('当前体重需在 30 kg 至 300 kg 之间。');
      return;
    }
    if (canonical.targetWeightKg < 30 || canonical.targetWeightKg > 250) {
      setLocalError('目标体重需在 30 kg 至 250 kg 之间。');
      return;
    }
    if (
      goal === 'LOSE_WEIGHT' &&
      canonical.targetWeightKg > canonical.weightKg + 0.5
    ) {
      setLocalError(
        '您选择的目标是「科学减脂」，目标体重应低于或等于当前体重。',
      );
      return;
    }

    await onSubmit({ ...canonical, preferredUnit: unit });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold tracking-wider text-slate-500">
          计量单位
        </span>
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1">
          <button
            type="button"
            disabled={submitting}
            onClick={() => switchUnit('metric')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors transition-transform duration-150 active:scale-[0.97] disabled:opacity-50 ${
              unit === 'metric'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            公制（cm / kg）
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => switchUnit('imperial')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors transition-transform duration-150 active:scale-[0.97] disabled:opacity-50 ${
              unit === 'imperial'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            英制（ft / lbs）
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="block rounded-2xl border border-slate-200 bg-white p-4 focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-100">
          <span className="text-xs font-semibold text-slate-500">
            年龄（岁）
          </span>
          <input
            type="number"
            min={14}
            max={100}
            step={1}
            required
            disabled={submitting}
            value={age}
            onChange={(e) => setAge(e.target.value)}
            className="mt-1.5 w-full text-2xl font-bold text-slate-900 outline-none disabled:opacity-60"
          />
        </label>

        {unit === 'metric' ? (
          <label className="block rounded-2xl border border-slate-200 bg-white p-4 focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-100">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <Ruler className="h-3.5 w-3.5" /> 身高（cm）
            </span>
            <input
              type="number"
              min={100}
              max={250}
              step="0.5"
              required
              disabled={submitting}
              value={heightCm}
              onChange={(e) => setHeightCm(e.target.value)}
              className="mt-1.5 w-full text-2xl font-bold text-slate-900 outline-none disabled:opacity-60"
            />
          </label>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-100">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <Ruler className="h-3.5 w-3.5" /> 身高（英尺 / 英寸）
            </span>
            <div className="mt-1.5 flex items-center gap-3">
              <input
                type="number"
                min={3}
                max={8}
                required
                disabled={submitting}
                value={feet}
                onChange={(e) => setFeet(e.target.value)}
                className="w-16 text-2xl font-bold text-slate-900 outline-none disabled:opacity-60"
              />
              <span className="text-sm text-slate-400">ft</span>
              <input
                type="number"
                min={0}
                max={11}
                required
                disabled={submitting}
                value={inches}
                onChange={(e) => setInches(e.target.value)}
                className="w-16 text-2xl font-bold text-slate-900 outline-none disabled:opacity-60"
              />
              <span className="text-sm text-slate-400">in</span>
            </div>
          </div>
        )}

        <label className="block rounded-2xl border border-slate-200 bg-white p-4 focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-100">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <Scale className="h-3.5 w-3.5" /> 当前体重（
            {unit === 'metric' ? 'kg' : 'lbs'}）
          </span>
          <input
            type="number"
            step="0.5"
            required
            disabled={submitting}
            value={unit === 'metric' ? weightKg : weightLbs}
            onChange={(e) =>
              unit === 'metric'
                ? setWeightKg(e.target.value)
                : setWeightLbs(e.target.value)
            }
            className="mt-1.5 w-full text-2xl font-bold text-slate-900 outline-none disabled:opacity-60"
          />
        </label>

        <label className="block rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-100">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
            <Scale className="h-3.5 w-3.5" /> 目标体重（
            {unit === 'metric' ? 'kg' : 'lbs'}）
          </span>
          <input
            type="number"
            step="0.5"
            required
            disabled={submitting}
            value={unit === 'metric' ? targetWeightKg : targetLbs}
            onChange={(e) =>
              unit === 'metric'
                ? setTargetWeightKg(e.target.value)
                : setTargetLbs(e.target.value)
            }
            className="mt-1.5 w-full bg-transparent text-2xl font-bold text-emerald-950 outline-none disabled:opacity-60"
          />
        </label>
      </div>

      {previewBmi && (
        <div className="flex items-center justify-between rounded-xl bg-slate-100/80 px-4 py-2.5 text-xs text-slate-600">
          <span>实时估算当前 BMI</span>
          <span className="font-bold text-slate-900">{previewBmi} kg/m²</span>
        </div>
      )}

      {localError && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-700">
          {localError}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 px-6 py-4 text-base font-semibold text-white shadow-sm transition-colors transition-transform duration-150 hover:bg-slate-800 active:scale-[0.98] disabled:bg-slate-400 disabled:opacity-80"
      >
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>正在保存并进入下一步...</span>
          </>
        ) : (
          <>
            <span>保存并继续</span>
            <ArrowRight className="h-4 w-4" />
          </>
        )}
      </button>
    </form>
  );
}
