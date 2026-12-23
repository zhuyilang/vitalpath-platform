import { createHmac } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';

function getPaymentWebhookSecret(): string {
  return (
    process.env.PAYMENT_WEBHOOK_SECRET ||
    'vitalpath-sandbox-webhook-secret-change-in-prod'
  );
}

function resolveApiBaseUrl(req: NextRequest): string {
  if (process.env.INTERNAL_API_URL) {
    return process.env.INTERNAL_API_URL.replace(/\/$/, '');
  }
  const pub = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (pub && pub !== 'same-origin') {
    return pub.replace(/\/$/, '');
  }
  return new URL(req.url).origin;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      sessionId?: string;
      planCode?: string;
      email?: string;
      idempotencyKey?: string;
    };

    const sessionId = typeof body.sessionId === 'string' ? body.sessionId : '';
    const planCode =
      typeof body.planCode === 'string' ? body.planCode : 'quarterly_pro';
    const email = typeof body.email === 'string' ? body.email : undefined;
    const idempotencyKey =
      typeof body.idempotencyKey === 'string' ? body.idempotencyKey : undefined;

    if (!sessionId) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'INVALID_SESSION_ID',
            message: '缺少有效的测评会话标识。',
          },
        },
        { status: 400 },
      );
    }

    const apiBase = resolveApiBaseUrl(req);
    const cookieHeader = req.headers.get('cookie') || '';
    const anonToken = req.headers.get('x-anonymous-token') || '';

    // 1. Verify caller owns this session (or it is the public demo session) before signing webhook
    const ownershipCheck = await fetch(
      `${apiBase}/api/v1/assessments/sessions/${encodeURIComponent(sessionId)}`,
      {
        method: 'GET',
        headers: {
          ...(cookieHeader ? { cookie: cookieHeader } : {}),
          ...(anonToken ? { 'x-anonymous-token': anonToken } : {}),
        },
        cache: 'no-store',
      },
    );

    if (!ownershipCheck.ok) {
      const errBody = await ownershipCheck.json().catch(() => null);
      return NextResponse.json(
        errBody || {
          success: false,
          error: {
            code: 'SESSION_OWNERSHIP_REQUIRED',
            message: '无权为该会话发起支付。',
          },
        },
        { status: ownershipCheck.status },
      );
    }

    // 2. Sign HMAC-SHA256 payment webhook strictly on the server (secret never exposed to browser)
    const timestamp = String(Date.now());
    const canonical = [
      timestamp,
      sessionId,
      planCode,
      '',
      idempotencyKey ?? '',
    ].join('.');
    const signature = createHmac('sha256', getPaymentWebhookSecret())
      .update(canonical)
      .digest('hex');

    const payRes = await fetch(`${apiBase}/api/v1/pay`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Payment-Timestamp': timestamp,
        'X-Payment-Signature': signature,
      },
      body: JSON.stringify({
        sessionId,
        planCode,
        ...(email ? { email } : {}),
        ...(idempotencyKey ? { idempotencyKey } : {}),
      }),
      cache: 'no-store',
    });

    const data = await payRes.json().catch(() => null);
    return NextResponse.json(
      data || {
        success: false,
        error: { code: 'PAYMENT_FAILED', message: '支付服务暂不可用' },
      },
      { status: payRes.status },
    );
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'CHECKOUT_ERROR',
          message:
            error instanceof Error ? error.message : '支付处理异常，请重试',
        },
      },
      { status: 500 },
    );
  }
}
