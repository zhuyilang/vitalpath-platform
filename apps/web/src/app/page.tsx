import Link from 'next/link';
import {
  Activity,
  CalendarCheck,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  Target,
} from 'lucide-react';
import { HomeQuizEntry } from '@/components/HomeQuizEntry';

export default function HomePage() {
  return (
    <main className="min-h-screen bg-[#FAF9F6]">
      {/* 顶部导航 */}
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-6 sm:px-6">
        <Link href="/" className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
            <Sparkles className="h-5 w-5" />
          </div>
          <span className="text-lg font-bold tracking-tight text-slate-900">
            VitalPath
          </span>
        </Link>
        <div className="flex items-center gap-3 text-xs font-semibold">
          <Link
            href="/quiz"
            className="rounded-full bg-slate-900 px-4 py-2 text-white transition-colors transition-transform duration-150 hover:bg-slate-800 active:scale-[0.98]"
          >
            继续上次测评
          </Link>
        </div>
      </header>

      {/* 首屏转化入口 */}
      <section className="mx-auto max-w-4xl px-4 pt-8 pb-16 text-center sm:px-6 sm:pt-14">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-semibold text-emerald-800">
          <ShieldCheck className="h-4 w-4 text-emerald-600" />
          60 秒科学代谢评估 · 个性化体态与饮食蓝图
        </div>

        <h1 className="mx-auto mt-6 max-w-3xl text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
          用贴合您自身代谢节律的方案，{' '}
          <span className="text-emerald-600">科学塑造理想体态</span>
        </h1>

        <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
          只需回答几个简单问题，立即获得专属于您的 BMI 分析、安全每日热量目标与理想体重预测周期。填写进度自动保存，随时回来都能继续。
        </p>

        {/* 智能续填提示 + 性别直达卡片 */}
        <HomeQuizEntry />

        <div className="mx-auto mt-10 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-xs font-medium text-slate-500">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            Mifflin-St Jeor 临床代谢公式
          </span>
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            进度自动保存 · 随时续填
          </span>
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            隐私数据全程加密保护
          </span>
        </div>
      </section>

      {/* 面向真实用户的产品价值说明 */}
      <section className="mx-auto max-w-4xl px-4 pb-20 sm:px-6">
        <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-8">
          <div className="text-center">
            <p className="text-xs font-semibold tracking-wider text-emerald-700">
              科学 · 可持续 · 不节食
            </p>
            <h2 className="mt-1.5 text-xl font-bold text-slate-900 sm:text-2xl">
              3 步定制您的专属体态与饮食计划
            </h2>
          </div>

          <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                <Activity className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-sm font-bold text-slate-900">
                1. 精准代谢画像
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                结合年龄、身高、体重与日常运动频率，测算真实基础代谢率与每日总消耗。
              </p>
            </div>

            <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                <Target className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-sm font-bold text-slate-900">
                2. 安全热量与营养配比
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                严格守住健康代谢底线，为您定制蛋白质、碳水、优质脂肪与每日饮水目标。
              </p>
            </div>

            <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                <CalendarCheck className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-sm font-bold text-slate-900">
                3. 逐周进度预测
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                可视化呈现逐周体重变化轨迹与达成日期，搭配可落地的每周训练与恢复节奏。
              </p>
            </div>
          </div>

          <div className="mt-7 grid grid-cols-3 gap-3 border-t border-slate-100 pt-6 text-center">
            <div>
              <p className="text-xl font-extrabold text-slate-900 sm:text-2xl">
                120,000+
              </p>
              <p className="mt-0.5 text-xs text-slate-500">累计完成健康测评</p>
            </div>
            <div>
              <p className="text-xl font-extrabold text-emerald-600 sm:text-2xl">
                84%
              </p>
              <p className="mt-0.5 text-xs text-slate-500">坚持超过第 4 周</p>
            </div>
            <div>
              <p className="text-xl font-extrabold text-slate-900 sm:text-2xl">
                4.9 / 5.0
              </p>
              <p className="mt-0.5 text-xs text-slate-500">用户方案满意度</p>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
