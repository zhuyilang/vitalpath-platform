'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, PlayCircle } from 'lucide-react';
import { STORAGE_SESSION_KEY } from '@/lib/api';

export function HomeQuizEntry() {
  const [hasSavedSession, setHasSavedSession] = useState(false);

  useEffect(() => {
    setHasSavedSession(Boolean(window.localStorage.getItem(STORAGE_SESSION_KEY)));
  }, []);

  return (
    <div className="mx-auto mt-9 max-w-xl space-y-5">
      {hasSavedSession && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4 text-left shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-emerald-950">
                检测到您有已保存的测评进度
              </p>
              <p className="mt-0.5 text-xs text-emerald-800">
                您之前填写的选项与身体数据均已保留，点击即可无缝继续。
              </p>
            </div>
            <Link
              href="/quiz"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-colors transition-transform duration-150 hover:bg-emerald-700 active:scale-[0.98]"
            >
              <PlayCircle className="h-4 w-4" />
              <span>继续上次测评</span>
            </Link>
          </div>
        </div>
      )}

      <div>
        <p className="mb-3 text-xs font-semibold tracking-wider text-slate-500">
          {hasSavedSession
            ? '或选择您的生理特征，重新开启一次全新测评'
            : '选择您的生理特征，立即开启免费测评'}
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
              className="group flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-5 py-4 text-left font-bold text-slate-900 shadow-sm transition-colors transition-transform duration-150 hover:border-emerald-500 hover:bg-emerald-50/50 hover:shadow-md active:scale-[0.98]"
            >
              <span>{item.label}</span>
              <ArrowRight className="h-4 w-4 text-emerald-600 transition group-hover:translate-x-1" />
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
