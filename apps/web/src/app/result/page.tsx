'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ResultView } from '@/components/ResultView';
import { STORAGE_SESSION_KEY } from '@/lib/api';

export default function PrivateResultPage() {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    const saved = window.localStorage.getItem(STORAGE_SESSION_KEY);
    setSessionId(saved);
    setChecked(true);
  }, []);

  if (!checked) {
    return (
      <main className="mx-auto flex min-h-screen max-w-4xl flex-col items-center justify-center px-4">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-200 border-t-emerald-600" />
        <p className="mt-4 text-sm text-slate-600">正在加载您的健康评估报告...</p>
      </main>
    );
  }

  if (!sessionId) {
    return (
      <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center px-4 text-center">
        <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
          <h1 className="text-xl font-bold text-slate-900">
            尚未找到您的测评报告
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            完成 60 秒健康测评后，即可查看专属于您的代谢与体态报告。
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/quiz"
              className="rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white transition-colors transition-transform duration-150 hover:bg-emerald-700 active:scale-[0.98]"
            >
              立即开始健康测评
            </Link>
            <Link
              href="/"
              className="rounded-xl border border-slate-200 bg-white px-6 py-3 text-sm font-semibold text-slate-700 transition-colors transition-transform duration-150 hover:bg-slate-50 active:scale-[0.98]"
            >
              返回首页
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return <ResultView sessionId={sessionId} />;
}
