import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { signPaymentPayload } from '../../src/common/security/security.util';
import { createTestApp, TestContext } from '../helpers/test-db';

describe('Subscription Gating & Signed /pay End-to-End Flow (Integration)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    await ctx.resetDb();
  });

  afterAll(async () => {
    await ctx.close();
  });

  function buildPayHeaders(payload: {
    sessionId: string;
    planCode?: string;
    amountCents?: number;
    idempotencyKey?: string;
    timestamp?: string;
  }) {
    const timestamp = payload.timestamp ?? String(Date.now());
    const signature = signPaymentPayload({
      timestamp,
      sessionId: payload.sessionId,
      planCode: payload.planCode,
      amountCents: payload.amountCents,
      idempotencyKey: payload.idempotencyKey,
    });
    return {
      'X-Payment-Timestamp': timestamp,
      'X-Payment-Signature': signature,
    };
  }

  async function completeSampleFunnel(): Promise<{
    sessionId: string;
    token: string;
  }> {
    const createRes = await request(ctx.app.getHttpServer())
      .post('/api/v1/assessments/sessions')
      .send({ anonymousToken: `anon_${Date.now()}_${Math.random()}` })
      .expect(201);
    const sessionId: string = createRes.body.data.sessionId;
    const token: string = createRes.body.data.anonymousToken;

    await request(ctx.app.getHttpServer())
      .patch(`/api/v1/assessments/sessions/${sessionId}/steps/gender`)
      .set('x-anonymous-token', token)
      .send({ payload: { gender: 'FEMALE' } })
      .expect(200);
    await request(ctx.app.getHttpServer())
      .patch(`/api/v1/assessments/sessions/${sessionId}/steps/goal`)
      .set('x-anonymous-token', token)
      .send({ payload: { goal: 'LOSE_WEIGHT' } })
      .expect(200);
    await request(ctx.app.getHttpServer())
      .patch(`/api/v1/assessments/sessions/${sessionId}/steps/body_metrics`)
      .set('x-anonymous-token', token)
      .send({
        payload: {
          age: 28,
          heightCm: 165,
          weightKg: 68,
          targetWeightKg: 58,
        },
      })
      .expect(200);
    await request(ctx.app.getHttpServer())
      .patch(
        `/api/v1/assessments/sessions/${sessionId}/steps/exercise_frequency`,
      )
      .set('x-anonymous-token', token)
      .send({ payload: { exerciseFrequency: 'MODERATE' } })
      .expect(200);

    await request(ctx.app.getHttpServer())
      .post(`/api/v1/assessments/sessions/${sessionId}/calculate`)
      .set('x-anonymous-token', token)
      .expect(200);

    return { sessionId, token };
  }

  it('transitions result payload from redacted (FREE) to full (ACTIVE) after signed POST /api/v1/pay with idempotency', async () => {
    const { sessionId, token } = await completeSampleFunnel();

    // 1. Non-member fetches result (even with spoofed client headers/query)
    const freeRes = await request(ctx.app.getHttpServer())
      .get(
        `/api/v1/assessments/sessions/${sessionId}/result?subscription_status=ACTIVE`,
      )
      .set('x-anonymous-token', token)
      .set('x-subscription-status', 'ACTIVE')
      .expect(200);

    const freeData = freeRes.body.data;
    expect(freeData.subscriptionStatus).toBe('FREE');
    expect(freeData.isLocked).toBe(true);
    expect(freeData.summary.bmi).toBe(25);
    expect(freeData.paywall).toBeDefined();
    expect(freeData.paywall.plans.length).toBeGreaterThan(0);

    // Strictly verify NO protected fields leak to FREE users
    const serializedFree = JSON.stringify(freeRes.body);
    expect(freeData.forecastCurve).toBeUndefined();
    expect(freeData.macroPlan).toBeUndefined();
    expect(freeData.actionPlan).toBeUndefined();
    expect(freeData.summary.targetDate).toBeUndefined();
    expect(freeData.summary.recommendedCalories).toBeUndefined();
    expect(serializedFree).not.toContain('forecastCurve');
    expect(serializedFree).not.toContain('macroPlan');
    expect(serializedFree).not.toContain('actionPlan');
    expect(serializedFree).not.toContain('bmrKcal');
    expect(serializedFree).not.toContain('tdeeKcal');

    // 2. Call signed payment callback POST /api/v1/pay
    const payPayload = {
      sessionId,
      planCode: 'quarterly_pro',
      idempotencyKey: 'idem_e2e_001',
      email: 'vip@example.com',
    };
    const payRes = await request(ctx.app.getHttpServer())
      .post('/api/v1/pay')
      .set(buildPayHeaders(payPayload))
      .send(payPayload)
      .expect(200);

    expect(payRes.body.data.subscriptionStatus).toBe('ACTIVE');
    expect(payRes.body.data.paymentStatus).toBe('SUCCEEDED');
    expect(payRes.body.data.idempotentReplay).toBe(false);
    expect(payRes.body.data.expiresAt).toBeTruthy();

    // 3. Replay identical payment callback -> idempotent, no duplicate transaction
    const replayPayload = {
      sessionId,
      planCode: 'quarterly_pro',
      idempotencyKey: 'idem_e2e_001',
    };
    const replayRes = await request(ctx.app.getHttpServer())
      .post('/api/v1/pay')
      .set(buildPayHeaders(replayPayload))
      .send(replayPayload)
      .expect(200);

    expect(replayRes.body.data.idempotentReplay).toBe(true);
    expect(replayRes.body.data.transactionId).toBe(
      payRes.body.data.transactionId,
    );

    const txCount = await ctx.prisma.paymentTransaction.count({
      where: { sessionId },
    });
    expect(txCount).toBe(1);

    // 4. Member re-fetches result -> full unlocked data!
    const paidRes = await request(ctx.app.getHttpServer())
      .get(`/api/v1/assessments/sessions/${sessionId}/result`)
      .set('x-anonymous-token', token)
      .expect(200);

    const paidData = paidRes.body.data;
    expect(paidData.subscriptionStatus).toBe('ACTIVE');
    expect(paidData.isLocked).toBe(false);
    expect(paidData.paywall).toBeUndefined();
    expect(paidData.summary.recommendedCalories).toBeGreaterThanOrEqual(1200);
    expect(paidData.summary.targetDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(Array.isArray(paidData.forecastCurve)).toBe(true);
    expect(paidData.forecastCurve.length).toBeGreaterThanOrEqual(2);
    expect(paidData.macroPlan.proteinGrams).toBeGreaterThan(0);
    expect(paidData.actionPlan.focusAreas.length).toBeGreaterThan(0);

    // 5. Inspect subscription audit endpoint
    const subRes = await request(ctx.app.getHttpServer())
      .get(`/api/v1/subscriptions/${sessionId}`)
      .set('x-anonymous-token', token)
      .expect(200);
    expect(subRes.body.data.subscriptionStatus).toBe('ACTIVE');
    expect(subRes.body.data.payments).toHaveLength(1);
  });

  it('supports direct signed POST /pay alias endpoint', async () => {
    const { sessionId, token } = await completeSampleFunnel();

    const payPayload = { sessionId, planCode: 'monthly_pro' };
    const payRes = await request(ctx.app.getHttpServer())
      .post('/pay')
      .set(buildPayHeaders(payPayload))
      .send(payPayload)
      .expect(200);

    expect(payRes.body.data.subscriptionStatus).toBe('ACTIVE');

    const resultRes = await request(ctx.app.getHttpServer())
      .get(`/api/v1/assessments/sessions/${sessionId}/result`)
      .set('x-anonymous-token', token)
      .expect(200);
    expect(resultRes.body.data.isLocked).toBe(false);
  });

  it('automatically re-locks protected data when subscription expires', async () => {
    const { sessionId, token } = await completeSampleFunnel();

    const payPayload = { sessionId, planCode: 'monthly_pro' };
    await request(ctx.app.getHttpServer())
      .post('/api/v1/pay')
      .set(buildPayHeaders(payPayload))
      .send(payPayload)
      .expect(200);

    // Force subscription expiration in DB
    const session = await ctx.prisma.assessmentSession.findUniqueOrThrow({
      where: { id: sessionId },
    });
    await ctx.prisma.subscription.update({
      where: { userId: session.userId },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    const expiredRes = await request(ctx.app.getHttpServer())
      .get(`/api/v1/assessments/sessions/${sessionId}/result`)
      .set('x-anonymous-token', token)
      .expect(200);

    expect(expiredRes.body.data.subscriptionStatus).toBe('EXPIRED');
    expect(expiredRes.body.data.isLocked).toBe(true);
    expect(expiredRes.body.data.forecastCurve).toBeUndefined();
  });

  it('blocks unauthorized direct POST /api/v1/pay calls (missing, forged, tampered, or expired HMAC signature)', async () => {
    const { sessionId } = await completeSampleFunnel();

    // 1. Missing signature (e.g. raw F12 console fetch)
    const unsigned = await request(ctx.app.getHttpServer())
      .post('/api/v1/pay')
      .send({ sessionId, planCode: 'quarterly_pro' })
      .expect(401);
    expect(unsigned.body.error.code).toBe('INVALID_PAYMENT_SIGNATURE');

    // 2. Forged signature
    await request(ctx.app.getHttpServer())
      .post('/api/v1/pay')
      .set({
        'X-Payment-Timestamp': String(Date.now()),
        'X-Payment-Signature': 'deadbeef00000000000000000000000000000000000000000000000000000000',
      })
      .send({ sessionId, planCode: 'quarterly_pro' })
      .expect(401);

    // 3. Tampered amountCents after signing
    const validHeaders = buildPayHeaders({
      sessionId,
      planCode: 'quarterly_pro',
      amountCents: 3999,
    });
    await request(ctx.app.getHttpServer())
      .post('/api/v1/pay')
      .set(validHeaders)
      .send({ sessionId, planCode: 'quarterly_pro', amountCents: 100 })
      .expect(401);

    // 4. Expired timestamp (> 5 minutes old replay attempt)
    const staleTs = String(Date.now() - 10 * 60 * 1000);
    await request(ctx.app.getHttpServer())
      .post('/api/v1/pay')
      .set(buildPayHeaders({ sessionId, planCode: 'quarterly_pro', timestamp: staleTs }))
      .send({ sessionId, planCode: 'quarterly_pro' })
      .expect(401);
  });

  it('prevents cross-user IDOR access to another user paid session via URL/API', async () => {
    const { sessionId, token } = await completeSampleFunnel();

    // Upgrade owner to ACTIVE
    const payPayload = { sessionId, planCode: 'quarterly_pro' };
    await request(ctx.app.getHttpServer())
      .post('/api/v1/pay')
      .set(buildPayHeaders(payPayload))
      .send(payPayload)
      .expect(200);

    // Attacker without cookie/token tries to view User A's paid result
    const noAuthRes = await request(ctx.app.getHttpServer())
      .get(`/api/v1/assessments/sessions/${sessionId}/result`)
      .expect(403);
    expect(noAuthRes.body.error.code).toBe('SESSION_OWNERSHIP_REQUIRED');

    // Attacker with a forged vp_owner cookie tries to view User A's paid result
    await request(ctx.app.getHttpServer())
      .get(`/api/v1/assessments/sessions/${sessionId}/result`)
      .set('Cookie', ['vp_owner=fake_user_id.0000000000000000'])
      .expect(403);

    // Attacker with another user's anonymousToken tries to read or mutate User A's session
    await request(ctx.app.getHttpServer())
      .get(`/api/v1/assessments/sessions/${sessionId}`)
      .set('x-anonymous-token', 'anon_attacker_other_user')
      .expect(403);

    await request(ctx.app.getHttpServer())
      .patch(`/api/v1/assessments/sessions/${sessionId}/steps/gender`)
      .set('x-anonymous-token', 'anon_attacker_other_user')
      .send({ payload: { gender: 'MALE' } })
      .expect(403);

    // Legitimate owner still succeeds
    const ownerRes = await request(ctx.app.getHttpServer())
      .get(`/api/v1/assessments/sessions/${sessionId}/result`)
      .set('x-anonymous-token', token)
      .expect(200);
    expect(ownerRes.body.data.isLocked).toBe(false);
  });
});
