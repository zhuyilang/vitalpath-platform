import type {
  ApiErrorEnvelope,
  ApiSuccessEnvelope,
  AssessmentResultView,
  PayResponse,
  SessionState,
} from './types';

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL === 'same-origin'
    ? ''
    : process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, '') ||
      'http://localhost:4000';

export const STORAGE_SESSION_KEY = 'vitalpath_session_id';
export const STORAGE_TOKEN_KEY = 'vitalpath_anon_token';

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

function getClientAuthHeaders(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  const token = window.localStorage.getItem(STORAGE_TOKEN_KEY);
  return token ? { 'x-anonymous-token': token } : {};
}

async function requestJson<T>(
  url: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await fetch(url, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...getClientAuthHeaders(),
      ...(init.headers || {}),
    },
    cache: 'no-store',
  });

  const body = (await response.json().catch(() => null)) as
    | ApiSuccessEnvelope<T>
    | ApiErrorEnvelope
    | null;

  if (!response.ok || !body || !body.success) {
    const err = body && !body.success ? body.error : null;
    throw new ApiClientError(
      response.status,
      err?.code || 'REQUEST_FAILED',
      err?.message || `请求失败（状态码 ${response.status}）`,
      err?.details,
    );
  }

  return body.data;
}

export function createOrResumeSession(params: {
  anonymousToken?: string;
  resumeLatest?: boolean;
  extraMetadata?: Record<string, unknown>;
}): Promise<SessionState> {
  return requestJson<SessionState>(
    `${API_BASE_URL}/api/v1/assessments/sessions`,
    {
      method: 'POST',
      body: JSON.stringify(params),
    },
  );
}

export function getSession(sessionId: string): Promise<SessionState> {
  return requestJson<SessionState>(
    `${API_BASE_URL}/api/v1/assessments/sessions/${encodeURIComponent(sessionId)}`,
  );
}

export function saveStep(
  sessionId: string,
  stepKey: string,
  payload: Record<string, unknown>,
  expectedVersion?: number,
): Promise<SessionState> {
  return requestJson<SessionState>(
    `${API_BASE_URL}/api/v1/assessments/sessions/${encodeURIComponent(sessionId)}/steps/${encodeURIComponent(stepKey)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        payload,
        ...(expectedVersion !== undefined ? { expectedVersion } : {}),
      }),
    },
  );
}

export function calculateAssessment(
  sessionId: string,
): Promise<AssessmentResultView> {
  return requestJson<AssessmentResultView>(
    `${API_BASE_URL}/api/v1/assessments/sessions/${encodeURIComponent(sessionId)}/calculate`,
    {
      method: 'POST',
    },
  );
}

export function getResult(sessionId: string): Promise<AssessmentResultView> {
  return requestJson<AssessmentResultView>(
    `${API_BASE_URL}/api/v1/assessments/sessions/${encodeURIComponent(sessionId)}/result`,
  );
}

export function simulatePay(params: {
  sessionId: string;
  planCode?: string;
  email?: string;
  idempotencyKey?: string;
}): Promise<PayResponse> {
  // Calls Next.js server-side route which verifies ownership and signs HMAC-SHA256 before invoking /api/v1/pay
  return requestJson<PayResponse>('/checkout/simulate', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}
