'use client';

import { Lock, Sparkles, TrendingDown, TrendingUp } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ForecastPoint } from '@/lib/types';

interface ForecastChartProps {
  isLocked: boolean;
  currentWeightKg: number | null;
  targetWeightKg: number | null;
  forecastCurve?: ForecastPoint[];
  targetDate?: string;
  onUnlockClick?: () => void;
}

export function ForecastChart({
  isLocked,
  currentWeightKg,
  targetWeightKg,
  forecastCurve,
  targetDate,
  onUnlockClick,
}: ForecastChartProps) {
  const startW = currentWeightKg ?? 70;
  const endW = targetWeightKg ?? 62;
  const isLoss = endW <= startW;

  // Placeholder silhouette for FREE view (backend strictly omits real forecastCurve)
  const displayData: Array<{ label: string; weight: number; milestone?: string }> =
    !isLocked && forecastCurve && forecastCurve.length > 0
      ? forecastCurve.map((pt) => ({
          label: pt.week === 0 ? 'Today' : `W${pt.week}`,
          weight: pt.projectedWeightKg,
          milestone: pt.milestone,
        }))
      : [
          { label: 'Today', weight: startW },
          { label: 'Phase 1', weight: Number((startW + (endW - startW) * 0.3).toFixed(1)) },
          { label: 'Phase 2', weight: Number((startW + (endW - startW) * 0.65).toFixed(1)) },
          { label: 'Goal', weight: endW },
        ];

  const minWeight = Math.floor(Math.min(...displayData.map((d) => d.weight)) - 2);
  const maxWeight = Math.ceil(Math.max(...displayData.map((d) => d.weight)) + 2);

  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
            Personalized Weight Trajectory
          </p>
          <h3 className="mt-0.5 flex items-center gap-2 text-lg font-bold text-slate-900">
            {isLoss ? (
              <TrendingDown className="h-5 w-5 text-emerald-600" />
            ) : (
              <TrendingUp className="h-5 w-5 text-emerald-600" />
            )}
            <span>
              {startW} kg → {endW} kg
            </span>
          </h3>
        </div>
        {!isLocked && targetDate ? (
          <div className="rounded-xl bg-emerald-50 px-3.5 py-1.5 text-right">
            <p className="text-[11px] font-medium text-emerald-700">
              Projected Goal Date
            </p>
            <p className="text-sm font-bold text-emerald-900">{targetDate}</p>
          </div>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
            <Lock className="h-3.5 w-3.5" />
            Pro Forecast Locked
          </span>
        )}
      </div>

      <div
        className={`h-64 w-full transition-all duration-500 ${
          isLocked ? 'pointer-events-none select-none blur-[6px] opacity-65' : ''
        }`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={displayData}
            margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
          >
            <defs>
              <linearGradient id="weightGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#059669" stopOpacity={0.32} />
                <stop offset="95%" stopColor="#059669" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 12, fill: '#64748b' }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              domain={[minWeight, maxWeight]}
              tick={{ fontSize: 12, fill: '#64748b' }}
              axisLine={false}
              tickLine={false}
              unit="kg"
            />
            {!isLocked && (
              <Tooltip
                contentStyle={{
                  borderRadius: '12px',
                  border: '1px solid #e2e8f0',
                  boxShadow: '0 10px 25px -5px rgb(0 0 0 / 0.08)',
                }}
                formatter={(value: number) => [`${value} kg`, 'Projected Weight']}
              />
            )}
            <Area
              type="monotone"
              dataKey="weight"
              stroke="#059669"
              strokeWidth={3}
              fill="url(#weightGradient)"
              activeDot={{ r: 6, fill: '#059669' }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {isLocked && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/45 p-6 text-center backdrop-blur-[2px]">
          <div className="max-w-sm rounded-2xl border border-slate-200 bg-white/95 p-6 shadow-xl">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <Sparkles className="h-5 w-5" />
            </div>
            <h4 className="mt-3 text-base font-bold text-slate-900">
              Exact Forecast Curve & Goal Date Hidden
            </h4>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Our backend redacted your week-by-week weight curve, exact target
              date, and metabolic breakdown for free sessions. Unlock Pro to
              reveal your full blueprint.
            </p>
            {onUnlockClick && (
              <button
                type="button"
                onClick={onUnlockClick}
                className="mt-4 w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700"
              >
                Unlock My Full Forecast
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
