'use client';

import { use } from 'react';
import { ResultView } from '@/components/ResultView';

export default function ResultByIdPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = use(params);
  return <ResultView sessionId={sessionId} />;
}
