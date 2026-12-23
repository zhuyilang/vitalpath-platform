'use client';

import { memo, useEffect, useState } from 'react';
import { CheckCircle2, Clock, Loader2, ShieldCheck, X } from 'lucide-react';
import { PLAN_NAME_ZH } from '@/lib/i18n';
import type { PaywallPlan } from '@/lib/types';

type PaymentChannel = 'wechat' | 'alipay';

interface PaymentModalProps {
  open: boolean;
  plan: PaywallPlan;
  paying: boolean;
  error: string | null;
  onClose: () => void;
  onConfirmPaid: (channel: PaymentChannel) => Promise<void>;
}

// 21x21 纯视觉展示用二维码矩阵（不含真实支付信息，仅用于收银台界面演示）
const DECORATIVE_QR_MATRIX = [
  '111111101011001111111',
  '100000100100101000001',
  '101110101110101011101',
  '101110100011001011101',
  '101110101001101011101',
  '100000100110001000001',
  '111111101010101111111',
  '000000001101000000000',
  '101101110010110110101',
  '010010001101001001010',
  '110101100000011010110',
  '001010010000000101001',
  '101101100000010110101',
  '000000001011001001010',
  '111111100100110110110',
  '100000101011001001001',
  '101110101100101110101',
  '101110100010110011010',
  '101110101101001010111',
  '100000100110100101001',
  '111111101001011010110',
];

// 冻结静态二维码 SVG，避免倒计时导致每秒重绘 441 个 SVG 节点
const DecorativeQrSvg = memo(function DecorativeQrSvg({
  label,
}: {
  label: string;
}) {
  return (
    <svg
      viewBox="0 0 21 21"
      className="h-full w-full"
      shapeRendering="crispEdges"
      aria-label={label}
    >
      <rect width="21" height="21" fill="#ffffff" />
      {DECORATIVE_QR_MATRIX.map((row, r) =>
        row.split('').map((cell, c) =>
          cell === '1' ? (
            <rect
              key={`${r}-${c}`}
              x={c}
              y={r}
              width="1"
              height="1"
              fill="#0f172a"
            />
          ) : null,
        ),
      )}
    </svg>
  );
});

// 独立倒计时组件，隔离每秒状态更新
function CountdownBadge({ active }: { active: boolean }) {
  const [secondsLeft, setSecondsLeft] = useState(15 * 60);

  useEffect(() => {
    if (!active) return;
    setSecondsLeft(15 * 60);
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [active]);

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-medium text-slate-500 shadow-xs">
      <Clock className="h-3.5 w-3.5 text-amber-500" />
      <span>
        有效时间 {mins}:{secs}
      </span>
    </div>
  );
}

export function PaymentModal({
  open,
  plan,
  paying,
  error,
  onClose,
  onConfirmPaid,
}: PaymentModalProps) {
  const [channel, setChannel] = useState<PaymentChannel>('wechat');

  if (!open) return null;

  const isWechat = channel === 'wechat';
  const priceDisplay = (plan.amountCents / 100).toFixed(2);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="收银台扫码支付"
      onClick={() => !paying && onClose()}
    >
      <div
        className="relative w-full max-w-md overflow-hidden rounded-3xl bg-white text-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶部订单栏 */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              收银台 · 扫码开通会员
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              {PLAN_NAME_ZH[plan.code] ?? plan.name} · 有效期 {plan.durationDays}{' '}
              天
            </p>
          </div>
          <button
            type="button"
            disabled={paying}
            onClick={onClose}
            aria-label="关闭支付弹窗"
            className="rounded-full p-1.5 text-slate-400 transition-colors transition-transform duration-150 hover:bg-slate-100 hover:text-slate-700 active:scale-90 disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6">
          {/* 支付金额与倒计时 */}
          <div className="flex items-end justify-between rounded-2xl bg-slate-50 px-4 py-3">
            <div>
              <p className="text-xs text-slate-500">应付金额</p>
              <p className="mt-0.5 text-3xl font-extrabold tracking-tight text-slate-900">
                <span className="mr-0.5 text-lg font-bold">¥</span>
                {priceDisplay}
              </p>
            </div>
            <CountdownBadge active={open} />
          </div>

          {/* 微信 / 支付宝切换 */}
          <div className="mt-4 grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={paying}
              onClick={() => setChannel('wechat')}
              className={`flex items-center justify-center gap-2 rounded-2xl border-2 px-4 py-3 text-sm font-bold transition-colors transition-transform duration-150 active:scale-[0.97] disabled:opacity-50 ${
                isWechat
                  ? 'border-[#07C160] bg-[#07C160]/10 text-[#059449] shadow-xs'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#07C160] text-xs font-black text-white">
                微
              </span>
              <span>微信支付</span>
            </button>

            <button
              type="button"
              disabled={paying}
              onClick={() => setChannel('alipay')}
              className={`flex items-center justify-center gap-2 rounded-2xl border-2 px-4 py-3 text-sm font-bold transition-colors transition-transform duration-150 active:scale-[0.97] disabled:opacity-50 ${
                !isWechat
                  ? 'border-[#1677FF] bg-[#1677FF]/10 text-[#0F5AD1] shadow-xs'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#1677FF] text-xs font-black text-white">
                支
              </span>
              <span>支付宝</span>
            </button>
          </div>

          {/* 二维码展示区 */}
          <div className="mt-5 flex flex-col items-center">
            <div
              className={`relative rounded-3xl border-2 p-4 shadow-sm transition-colors duration-150 ${
                isWechat
                  ? 'border-[#07C160]/40 bg-[#07C160]/[0.03]'
                  : 'border-[#1677FF]/40 bg-[#1677FF]/[0.03]'
              }`}
            >
              <div className="relative flex h-48 w-48 items-center justify-center rounded-2xl bg-white p-3 shadow-inner">
                <DecorativeQrSvg
                  label={isWechat ? '微信支付二维码' : '支付宝支付二维码'}
                />

                {/* 居中品牌徽标 */}
                <div
                  className={`absolute flex h-10 w-10 items-center justify-center rounded-xl border-2 border-white text-sm font-black text-white shadow-md transition-colors duration-150 ${
                    isWechat ? 'bg-[#07C160]' : 'bg-[#1677FF]'
                  }`}
                >
                  {isWechat ? '微' : '支'}
                </div>
              </div>
            </div>

            <p className="mt-3 text-sm font-semibold text-slate-800">
              {isWechat
                ? '请打开手机「微信」扫一扫完成支付'
                : '请打开手机「支付宝」扫一扫完成支付'}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              扫码后点击下方按钮即可立即解锁完整健康评估报告
            </p>
          </div>

          {error && (
            <p className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-700">
              {error}
            </p>
          )}

          {/* 确认支付按钮 */}
          <div className="mt-5 space-y-2.5">
            <button
              type="button"
              disabled={paying}
              onClick={() => onConfirmPaid(channel)}
              className={`flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-bold text-white shadow-md transition-colors transition-transform duration-150 active:scale-[0.98] disabled:opacity-60 ${
                isWechat
                  ? 'bg-[#07C160] hover:bg-[#06ad56]'
                  : 'bg-[#1677FF] hover:bg-[#0d66e8]'
              }`}
            >
              {paying ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              <span>
                {paying
                  ? '正在核验支付状态并解锁...'
                  : '我已完成支付，立即解锁完整报告'}
              </span>
            </button>

            <button
              type="button"
              disabled={paying}
              onClick={onClose}
              className="w-full rounded-xl py-2 text-xs font-medium text-slate-500 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-700 active:scale-[0.98] disabled:opacity-40"
            >
              暂不支付，稍后再说
            </button>
          </div>

          <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
            支付环境安全加密 · 支付成功后立即自动解锁全部会员权益
          </p>
        </div>
      </div>
    </div>
  );
}
