import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, TestContext } from '../helpers/test-db';

describe('Subscription Gating & Simulated /pay End-to-End Flow (Integration)', () => {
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

  async function completeSampleFunnel(): Promise<string> {
    const createRes = await request(ctx.app.getHttpServer())
      .post('/api/v1/assessments/sessions')
      .send({ anonymousToken: `anon_${Date.now()}_${Math.random()}` })
      .expect(201);
    const sessionId: string = createRes.body.data.sessionId;

    await request(ctx.app.getHttpServer())
      .patch(`/api/v1/assessments/sessions/${sessionId}/steps/gender`)
      .send({ payload: { gender: 'FEMALE' } })
      .expect(200);
    await request(ctx.app.getHttpServer())
      .patch(`/api/v1/assessments/sessions/${sessionId}/steps/goal`)
      .send({ payload: { goal: 'LOSE_WEIGHT' } })
      .expect(200);
    await request(ctx.app.getHttpServer())
      .patch(`/api/v1/assessments/sessions/${sessionId}/steps/body_metrics`)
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
      .send({ payload: { exerciseFrequency: 'MODERATE' } })
      .expect(200);

    await request(ctx.app.getHttpServer())
      .post(`/api/v1/assessments/sessions/${sessionId}/calculate`)
      .expect(200);

    return sessionId;
  }

  it('transitions result payload from redacted (FREE) to full (ACTIVE) after POST /api/v1/pay with idempotency', async () => {
    const sessionId = await completeSampleFunnel();

    // 1. Non-member fetches result (even with spoofed client headers/query)
    const freeRes = await request(ctx.app.getHttpServer())
      .get(
        `/api/v1/assessments/sessions/${sessionId}/result?subscription_status=ACTIVE`,
      )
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

    // 2. Call simulated payment callback POST /api/v1/pay
    const payRes = await request(ctx.app.getHttpServer())
      .post('/api/v1/pay')
      .send({
        sessionId,
        planCode: 'quarterly_pro',
        idempotencyKey: 'idem_e2e_001',
        email: 'vip@example.com',
      })
      .expect(200);

    expect(payRes.body.data.subscriptionStatus).toBe('ACTIVE');
    expect(payRes.body.data.paymentStatus).toBe('SUCCEEDED');
    expect(payRes.body.data.idempotentReplay).toBe(false);
    expect(payRes.body.data.expiresAt).toBeTruthy();

    // 3. Replay identical payment callback -> idempotent, no duplicate transaction
    const replayRes = await request(ctx.app.getHttpServer())
      .post('/api/v1/pay')
      .send({
        sessionId,
        planCode: 'quarterly_pro',
        idempotencyKey: 'idem_e2e_001',
      })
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
      .expect(200);
    expect(subRes.body.data.subscriptionStatus).toBe('ACTIVE');
    expect(subRes.body.data.payments).toHaveLength(1);
  });

  it('supports direct POST /pay alias endpoint', async () => {
    const sessionId = await completeSampleFunnel();

    const payRes = await request(ctx.app.getHttpServer())
      .post('/pay')
      .send({ sessionId, planCode: 'monthly_pro' })
      .expect(200);

    expect(payRes.body.data.subscriptionStatus).toBe('ACTIVE');

    const resultRes = await request(ctx.app.getHttpServer())
      .get(`/api/v1/assessments/sessions/${sessionId}/result`)
      .expect(200);
    expect(resultRes.body.data.isLocked).toBe(false);
  });

  it('automatically re-locks protected data when subscription expires', async () => {
    const sessionId = await completeSampleFunnel();

    await request(ctx.app.getHttpServer())
      .post('/api/v1/pay')
      .send({ sessionId, planCode: 'monthly_pro' })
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
      .expect(200);

    expect(expiredRes.body.data.subscriptionStatus).toBe('EXPIRED');
    expect(expiredRes.body.data.isLocked).toBe(true);
    expect(expiredRes.body.data.forecastCurve).toBeUndefined();
  });
});
