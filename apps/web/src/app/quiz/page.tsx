import { Suspense } from 'react';
import { QuizFunnel } from '@/components/QuizFunnel';

export default function QuizPage() {
  return (
    <main className="min-h-screen bg-[#FAF9F6]">
      <Suspense
        fallback={
          <div className="flex min-h-[60vh] items-center justify-center text-sm text-slate-500">
            正在加载健康测评问卷...
          </div>
        }
      >
        <QuizFunnel />
      </Suspense>
    </main>
  );
}
