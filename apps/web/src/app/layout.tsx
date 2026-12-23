import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'VitalPath — 个性化健康代谢与普拉提体态测评',
  description:
    '基于科学代谢模型的健康测评系统，精准计算 BMI、安全每日热量、宏量营养配比与个性化体重预测曲线。',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen bg-[#FAF9F6] text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
