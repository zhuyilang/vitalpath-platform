import { createHmac, timingSafeEqual } from 'crypto';

export const OWNER_COOKIE_NAME = 'vp_owner';
export const PUBLIC_DEMO_SESSION_IDS = new Set([
  'demo-paid-session-001',
  'demo-free-session-001',
]);

const PAYMENT_TIMESTAMP_WINDOW_MS = 5 * 60 * 1000;

export function getSessionSigningSecret(): string {
  return (
    process.env.SESSION_SIGNING_SECRET ||
    'vitalpath-dev-session-signing-secret-change-in-prod'
  );
}

export function getPaymentWebhookSecret(): string {
  return (
    process.env.PAYMENT_WEBHOOK_SECRET ||
    'vitalpath-sandbox-webhook-secret-change-in-prod'
  );
}

export function signOwnerCookieValue(userId: string): string {
  const sig = createHmac('sha256', getSessionSigningSecret())
    .update(userId)
    .digest('hex');
  return `${userId}.${sig}`;
}

export function verifyOwnerCookieValue(cookieValue: string): string | null {
  const idx = cookieValue.lastIndexOf('.');
  if (idx <= 0) return null;

  const userId = cookieValue.slice(0, idx);
  const providedSig = cookieValue.slice(idx + 1);
  if (!userId || !providedSig) return null;

  const expectedSig = createHmac('sha256', getSessionSigningSecret())
    .update(userId)
    .digest('hex');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length) return null;

  return timingSafeEqual(a, b) ? userId : null;
}

export function parseCookieHeader(
  cookieHeader: string | undefined,
): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (key) {
      result[key] = decodeURIComponent(val);
    }
  }
  return result;
}

export function signPaymentPayload(params: {
  timestamp: string;
  sessionId: string;
  planCode?: string;
  amountCents?: number;
  idempotencyKey?: string;
}): string {
  const canonical = [
    params.timestamp,
    params.sessionId,
    params.planCode ?? 'quarterly_pro',
    params.amountCents !== undefined ? String(params.amountCents) : '',
    params.idempotencyKey ?? '',
  ].join('.');

  return createHmac('sha256', getPaymentWebhookSecret())
    .update(canonical)
    .digest('hex');
}

export function verifyPaymentSignature(params: {
  signature: string | undefined;
  timestamp: string | undefined;
  sessionId: string;
  planCode?: string;
  amountCents?: number;
  idempotencyKey?: string;
  nowMs?: number;
}): { valid: boolean; reason?: string } {
  if (!params.signature || !params.timestamp) {
    return {
      valid: false,
      reason: 'Missing X-Payment-Signature or X-Payment-Timestamp header.',
    };
  }

  const tsNum = Number(params.timestamp);
  if (!Number.isFinite(tsNum)) {
    return { valid: false, reason: 'Invalid X-Payment-Timestamp format.' };
  }

  const nowMs = params.nowMs ?? Date.now();
  if (Math.abs(nowMs - tsNum) > PAYMENT_TIMESTAMP_WINDOW_MS) {
    return {
      valid: false,
      reason: 'Payment signature timestamp expired or outside allowed window.',
    };
  }

  const expected = signPaymentPayload({
    timestamp: params.timestamp,
    sessionId: params.sessionId,
    planCode: params.planCode,
    amountCents: params.amountCents,
    idempotencyKey: params.idempotencyKey,
  });

  const providedBuf = Buffer.from(params.signature, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (providedBuf.length !== expectedBuf.length) {
    return { valid: false, reason: 'Invalid payment webhook signature.' };
  }

  if (!timingSafeEqual(providedBuf, expectedBuf)) {
    return { valid: false, reason: 'Invalid payment webhook signature.' };
  }

  return { valid: true };
}
