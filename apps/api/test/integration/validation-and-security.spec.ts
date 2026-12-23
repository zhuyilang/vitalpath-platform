import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, TestContext } from '../helpers/test-db';

describe('Input Validation, Bounds & Injection Defense (Integration)', () => {
  let ctx: TestContext;
  let sessionId: string;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    await ctx.resetDb();
    const res = await request(ctx.app.getHttpServer())
      .post('/api/v1/assessments/sessions')
      .send({})
      .expect(201);
    sessionId = res.body.data.sessionId;
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('blocks SQL injection payloads safely and keeps DB intact', async () => {
    await request(ctx.app.getHttpServer())
      .patch(`/api/v1/assessments/sessions/${sessionId}/steps/gender`)
      .send({ payload: { gender: "FEMALE'; DROP TABLE users;--" } })
      .expect(400);

    await request(ctx.app.getHttpServer())
      .get("/api/v1/assessments/sessions/' OR 1=1--")
      .expect(404);

    await request(ctx.app.getHttpServer())
      .post('/api/v1/pay')
      .send({ sessionId: "'; DROP TABLE subscriptions;--" })
      .expect(404);

    // Verify DB is completely intact
    const userCount = await ctx.prisma.user.count();
    expect(userCount).toBe(1);
  });

  it('rejects numeric string injection, negative, zero, and out-of-bounds body metrics', async () => {
    const invalidPayloads = [
      { age: '28', heightCm: 165, weightKg: 68, targetWeightKg: 58 }, // string injection
      { age: -5, heightCm: 165, weightKg: 68, targetWeightKg: 58 }, // negative age
      { age: 150, heightCm: 165, weightKg: 68, targetWeightKg: 58 }, // extreme age
      { age: 28.5, heightCm: 165, weightKg: 68, targetWeightKg: 58 }, // float age
      { age: 28, heightCm: 0, weightKg: 68, targetWeightKg: 58 }, // zero height
      { age: 28, heightCm: 999, weightKg: 68, targetWeightKg: 58 }, // extreme height
      { age: 28, heightCm: 165, weightKg: -10, targetWeightKg: 58 }, // negative weight
      { age: 28, heightCm: 165, weightKg: 500, targetWeightKg: 58 }, // extreme weight
      { age: 28, heightCm: 165, weightKg: 68, targetWeightKg: 10 }, // unsafe target weight
    ];

    for (const payload of invalidPayloads) {
      const res = await request(ctx.app.getHttpServer())
        .patch(`/api/v1/assessments/sessions/${sessionId}/steps/body_metrics`)
        .send({ payload })
        .expect(400);
      expect(res.body.success).toBe(false);
    }
  });

  it('rejects unknown/extra fields (mass-assignment / privilege escalation defense)', async () => {
    // Top-level unknown field rejected by ValidationPipe(forbidNonWhitelisted)
    await request(ctx.app.getHttpServer())
      .patch(`/api/v1/assessments/sessions/${sessionId}/steps/gender`)
      .send({
        payload: { gender: 'FEMALE' },
        subscriptionStatus: 'ACTIVE',
      })
      .expect(400);

    // Step payload unknown field rejected by allow-list guard
    const stepRes = await request(ctx.app.getHttpServer())
      .patch(`/api/v1/assessments/sessions/${sessionId}/steps/gender`)
      .send({
        payload: { gender: 'FEMALE', subscriptionStatus: 'ACTIVE' },
      })
      .expect(400);
    expect(stepRes.body.error.code).toBe('UNKNOWN_STEP_FIELDS');
  });

  it('rejects XSS payloads in lifestyle free-text fields and malformed email', async () => {
    await request(ctx.app.getHttpServer())
      .patch(`/api/v1/assessments/sessions/${sessionId}/steps/lifestyle`)
      .send({
        payload: { dietaryPreference: '<script>alert(1)</script>' },
      })
      .expect(400);

    await request(ctx.app.getHttpServer())
      .patch(`/api/v1/assessments/sessions/${sessionId}/steps/lifestyle`)
      .send({
        payload: { email: 'not-an-email' },
      })
      .expect(400);
  });

  it('returns structured 404 when fetching result before calculation or for unknown session', async () => {
    const notReady = await request(ctx.app.getHttpServer())
      .get(`/api/v1/assessments/sessions/${sessionId}/result`)
      .expect(404);
    expect(notReady.body.error.code).toBe('RESULT_NOT_READY');

    const unknown = await request(ctx.app.getHttpServer())
      .get('/api/v1/assessments/sessions/non-existent-session-xyz')
      .expect(404);
    expect(unknown.body.error.code).toBe('SESSION_NOT_FOUND');

    const invalidStep = await request(ctx.app.getHttpServer())
      .patch(`/api/v1/assessments/sessions/${sessionId}/steps/hack_step`)
      .send({ payload: {} })
      .expect(400);
    expect(invalidStep.body.error.code).toBe('INVALID_STEP_KEY');
  });

  it('serves healthy DB check on GET /api/v1/health', async () => {
    const res = await request(ctx.app.getHttpServer())
      .get('/api/v1/health')
      .expect(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.database).toBe('connected');
  });
});
