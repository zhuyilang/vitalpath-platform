import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'VitalPath — Personalized Health & Pilates Assessment',
  description:
    'Science-backed metabolic assessment, personalized calorie & macro plan, and interactive weight projection tailored to your body.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#FAF9F6] text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
