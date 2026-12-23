'use client';

interface BmiGaugeProps {
  bmi: number;
  category: string;
}

const CATEGORY_STYLES: Record<string, { badge: string; label: string }> = {
  UNDERWEIGHT: {
    badge: 'bg-sky-100 text-sky-800 border-sky-200',
    label: 'Underweight',
  },
  NORMAL: {
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    label: 'Healthy Range',
  },
  OVERWEIGHT: {
    badge: 'bg-amber-100 text-amber-800 border-amber-200',
    label: 'Overweight',
  },
  OBESE: {
    badge: 'bg-rose-100 text-rose-800 border-rose-200',
    label: 'High Risk',
  },
};

export function BmiGauge({ bmi, category }: BmiGaugeProps) {
  // Map BMI 15..38 onto 0..100% track
  const clampedPercent = Math.min(98, Math.max(2, ((bmi - 15) / 23) * 100));
  const style = CATEGORY_STYLES[category] || CATEGORY_STYLES.NORMAL;

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
            Body Mass Index (BMI)
          </p>
          <div className="mt-1 flex items-baseline gap-2.5">
            <span className="text-4xl font-bold tracking-tight text-slate-900">
              {bmi.toFixed(1)}
            </span>
            <span className="text-sm text-slate-500">kg/m²</span>
          </div>
        </div>
        <span
          className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${style.badge}`}
        >
          {style.label}
        </span>
      </div>

      <div className="relative mt-6">
        <div className="flex h-3 w-full overflow-hidden rounded-full">
          <div className="w-[15%] bg-sky-400" />
          <div className="w-[28%] bg-emerald-500" />
          <div className="w-[22%] bg-amber-400" />
          <div className="w-[35%] bg-rose-400" />
        </div>
        <div
          className="absolute -top-1.5 -translate-x-1/2 transition-all duration-500"
          style={{ left: `${clampedPercent}%` }}
        >
          <div className="h-6 w-2.5 rounded-full border-2 border-white bg-slate-900 shadow-md" />
        </div>
        <div className="mt-2.5 flex justify-between text-[11px] font-medium text-slate-400">
          <span>15</span>
          <span>18.5</span>
          <span>25</span>
          <span>30</span>
          <span>38+</span>
        </div>
      </div>
    </div>
  );
}
