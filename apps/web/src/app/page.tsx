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
      {/* 顶部导航 */}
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
            Swagger 接口文档 <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <Link
            href="/quiz"
            className="rounded-full bg-slate-900 px-4 py-2 text-white transition hover:bg-slate-800"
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
          用贴合你自身代谢节律的方案，{' '}
          <span className="text-emerald-600">科学塑造理想体态</span>
        </h1>

        <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
          只需回答 4 个核心问题，服务端立即为你精准测算 BMI、安全每日热量区间与目标达成周期。每一步均实时云端保存，中途退出随时恢复进度。
        </p>

        {/* 性别直达卡片 */}
        <div className="mx-auto mt-9 max-w-xl">
          <p className="mb-3 text-xs font-semibold tracking-wider text-slate-500">
            选择你的生理特征，立即开启免费测评
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              { label: '女性', gender: 'FEMALE' },
              { label: '男性', gender: 'MALE' },
              { label: '其他 / 均衡基准', gender: 'NON_BINARY' },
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
            Mifflin-St Jeor 临床代谢公式
          </span>
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            分步云端持久化 · 刷新无损恢复
          </span>
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            一键体验模拟支付实时解锁
          </span>
        </div>
      </section>

      {/* 面试官快速对比面板 */}
      <section className="mx-auto max-w-4xl px-4 pb-20 sm:px-6">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold tracking-wider text-emerald-700">
                评审快速体验入口
              </p>
              <h2 className="mt-1 text-lg font-bold text-slate-900">
                一键对比「未支付脱敏」与「已支付完整」预置会话
              </h2>
            </div>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
              已预置在 PostgreSQL
            </span>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Link
              href="/result/demo-free-session-001"
              className="group rounded-2xl border border-amber-200 bg-amber-50/50 p-5 transition hover:border-amber-400 hover:shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-800">
                  <Lock className="h-3.5 w-3.5" /> 非会员 · 服务端脱敏返回
                </span>
                <ArrowRight className="h-4 w-4 text-amber-700 transition group-hover:translate-x-1" />
              </div>
              <p className="mt-2 font-mono text-xs text-slate-700">
                demo-free-session-001
              </p>
              <p className="mt-1 text-xs text-slate-600">
                仅展示 BMI 与近似区间，隐藏核心预测曲线；页面内可直接点击按钮触发模拟{' '}
                <code>/pay</code> 回调实时解锁。
              </p>
            </Link>

            <Link
              href="/result/demo-paid-session-001"
              className="group rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5 transition hover:border-emerald-400 hover:shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                  <Unlock className="h-3.5 w-3.5" /> Pro 会员 · 完整数据返回
                </span>
                <ArrowRight className="h-4 w-4 text-emerald-700 transition group-hover:translate-x-1" />
              </div>
              <p className="mt-2 font-mono text-xs text-slate-700">
                demo-paid-session-001
              </p>
              <p className="mt-1 text-xs text-slate-600">
                已支付预置会话，完整展示逐周体重预测曲线、精确目标日期、BMR/TDEE、宏量营养配比与行动计划。
              </p>
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
