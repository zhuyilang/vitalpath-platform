import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, TestContext } from '../helpers/test-db';

describe('Assessment Funnel & Persistence (Integration)', () => {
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

  it('persists step-by-step progress, sets HttpOnly ownership cookie, and recovers exact state after simulated page close', async () => {
    // Step 0: Start session with anonymousToken
    const createRes = await request(ctx.app.getHttpServer())
      .post('/api/v1/assessments/sessions')
      .send({
        anonymousToken: 'anon_resume_test_001',
        extraMetadata: { flow: '2117' },
      })
      .expect(201);

    const sessionId: string = createRes.body.data.sessionId;
    const ownerCookies = createRes.headers['set-cookie'] as unknown as string[];
    expect(ownerCookies?.some((c) => c.includes('vp_owner=') && c.includes('HttpOnly'))).toBe(true);
    expect(createRes.body.data.resumed).toBe(false);
    expect(createRes.body.data.progressPercent).toBe(0);
    expect(createRes.body.data.nextStep).toBe('gender');

    // Step 1: Save gender using signed HttpOnly cookie
    const step1 = await request(ctx.app.getHttpServer())
      .patch(`/api/v1/assessments/sessions/${sessionId}/steps/gender`)
      .set('Cookie', ownerCookies)
      .send({ payload: { gender: 'FEMALE' } })
      .expect(200);
    expect(step1.body.data.completedSteps).toEqual(['gender']);
    expect(step1.body.data.progressPercent).toBe(25);
    expect(step1.body.data.nextStep).toBe('goal');

    // Step 2: Save goal
    await request(ctx.app.getHttpServer())
      .patch(`/api/v1/assessments/sessions/${sessionId}/steps/goal`)
      .set('Cookie', ownerCookies)
      .send({ payload: { goal: 'LOSE_WEIGHT' } })
      .expect(200);

    // Simulate user closing browser and returning via anonymousToken
    const resumedViaToken = await request(ctx.app.getHttpServer())
      .post('/api/v1/assessments/sessions')
      .send({
        anonymousToken: 'anon_resume_test_001',
        resumeLatest: true,
      })
      .expect(201);

    expect(resumedViaToken.body.data.resumed).toBe(true);
    expect(resumedViaToken.body.data.sessionId).toBe(sessionId);
    expect(resumedViaToken.body.data.completedSteps).toEqual(['gender', 'goal']);
    expect(resumedViaToken.body.data.nextStep).toBe('body_metrics');
    expect(resumedViaToken.body.data.answers.gender).toBe('FEMALE');
    expect(resumedViaToken.body.data.answers.goal).toBe('LOSE_WEIGHT');

    // Also verify direct GET recovery endpoint with owner token
    const directRecover = await request(ctx.app.getHttpServer())
      .get(`/api/v1/assessments/sessions/${sessionId}`)
      .set('x-anonymous-token', 'anon_resume_test_001')
      .expect(200);

    expect(directRecover.body.data.progressPercent).toBe(50);
    expect(directRecover.body.data.answers.goal).toBe('LOSE_WEIGHT');
  });

  it('supports out-of-order step submissions and duplicate/idempotent re-submissions', async () => {
    const createRes = await request(ctx.app.getHttpServer())
      .post('/api/v1/assessments/sessions')
      .send({})
      .expect(201);
    const sessionId: string = createRes.body.data.sessionId;
    const token: string = createRes.body.data.anonymousToken;

    // Submit steps completely out of order
    await request(ctx.app.getHttpServer())
      .patch(
        `/api/v1/assessments/sessions/${sessionId}/steps/exercise_frequency`,
      )
      .set('x-anonymous-token', token)
      .send({ payload: { exerciseFrequency: 'ACTIVE' } })
      .expect(200);

    await request(ctx.app.getHttpServer())
      .patch(`/api/v1/assessments/sessions/${sessionId}/steps/body_metrics`)
      .set('x-anonymous-token', token)
      .send({
        payload: {
          age: 29,
          heightCm: 172,
          weightKg: 74,
          targetWeightKg: 66,
        },
      })
      .expect(200);

    // Duplicate & edited re-submission of body_metrics
    const updatedMetrics = await request(ctx.app.getHttpServer())
      .patch(`/api/v1/assessments/sessions/${sessionId}/steps/body_metrics`)
      .set('x-anonymous-token', token)
      .send({
        payload: {
          age: 29,
          heightCm: 172,
          weightKg: 73,
          targetWeightKg: 65,
        },
      })
      .expect(200);

    expect(updatedMetrics.body.data.stepRevisions.body_metrics).toBe(2);
    expect(updatedMetrics.body.data.answers.weightKg).toBe(73);
    expect(updatedMetrics.body.data.nextStep).toBe('gender');

    // Finish remaining steps
    await request(ctx.app.getHttpServer())
      .patch(`/api/v1/assessments/sessions/${sessionId}/steps/goal`)
      .set('x-anonymous-token', token)
      .send({ payload: { goal: 'LOSE_WEIGHT' } })
      .expect(200);

    const finalStep = await request(ctx.app.getHttpServer())
      .patch(`/api/v1/assessments/sessions/${sessionId}/steps/gender`)
      .set('x-anonymous-token', token)
      .send({ payload: { gender: 'MALE' } })
      .expect(200);

    expect(finalStep.body.data.progressPercent).toBe(100);
    expect(finalStep.body.data.nextStep).toBe('complete');

    // Verify calculation succeeds cleanly
    const calcRes = await request(ctx.app.getHttpServer())
      .post(`/api/v1/assessments/sessions/${sessionId}/calculate`)
      .set('x-anonymous-token', token)
      .expect(200);
    expect(calcRes.body.data.summary.bmi).toBe(24.7);
  });

  it('enforces optimistic locking on concurrent updates sharing the same expectedVersion', async () => {
    const createRes = await request(ctx.app.getHttpServer())
      .post('/api/v1/assessments/sessions')
      .send({})
      .expect(201);
    const sessionId: string = createRes.body.data.sessionId;
    const token: string = createRes.body.data.anonymousToken;
    const initialVersion: number = createRes.body.data.version;

    // Two concurrent requests claiming the same expectedVersion
    const [resA, resB] = await Promise.all([
      request(ctx.app.getHttpServer())
        .patch(`/api/v1/assessments/sessions/${sessionId}/steps/gender`)
        .set('x-anonymous-token', token)
        .send({ payload: { gender: 'FEMALE' }, expectedVersion: initialVersion }),
      request(ctx.app.getHttpServer())
        .patch(`/api/v1/assessments/sessions/${sessionId}/steps/goal`)
        .set('x-anonymous-token', token)
        .send({
          payload: { goal: 'LOSE_WEIGHT' },
          expectedVersion: initialVersion,
        }),
    ]);

    const statuses = [resA.status, resB.status].sort();
    expect(statuses).toEqual([200, 409]);

    const conflictRes = resA.status === 409 ? resA : resB;
    expect(conflictRes.body.error.code).toBe('VERSION_CONFLICT');
    expect(conflictRes.body.error.details.expectedVersion).toBe(initialVersion);
  });

  it('preserves all step answers under concurrent multi-step updates without lost updates', async () => {
    const createRes = await request(ctx.app.getHttpServer())
      .post('/api/v1/assessments/sessions')
      .send({})
      .expect(201);
    const sessionId: string = createRes.body.data.sessionId;
    const token: string = createRes.body.data.anonymousToken;

    // Fire 3 independent step updates concurrently without expectedVersion
    const results = await Promise.all([
      request(ctx.app.getHttpServer())
        .patch(`/api/v1/assessments/sessions/${sessionId}/steps/gender`)
        .set('x-anonymous-token', token)
        .send({ payload: { gender: 'FEMALE' } }),
      request(ctx.app.getHttpServer())
        .patch(`/api/v1/assessments/sessions/${sessionId}/steps/goal`)
        .set('x-anonymous-token', token)
        .send({ payload: { goal: 'IMPROVE_FITNESS' } }),
      request(ctx.app.getHttpServer())
        .patch(
          `/api/v1/assessments/sessions/${sessionId}/steps/exercise_frequency`,
        )
        .set('x-anonymous-token', token)
        .send({ payload: { exerciseFrequency: 'MODERATE' } }),
    ]);

    for (const r of results) {
      expect(r.status).toBe(200);
    }

    // Verify zero lost updates after concurrent execution
    const recovered = await request(ctx.app.getHttpServer())
      .get(`/api/v1/assessments/sessions/${sessionId}`)
      .set('x-anonymous-token', token)
      .expect(200);

    expect(recovered.body.data.completedSteps).toEqual([
      'gender',
      'goal',
      'exercise_frequency',
    ]);
    expect(recovered.body.data.answers.gender).toBe('FEMALE');
    expect(recovered.body.data.answers.goal).toBe('IMPROVE_FITNESS');
    expect(recovered.body.data.answers.exerciseFrequency).toBe('MODERATE');
  });

  it('rejects calculation with 422 and lists missingSteps when assessment is incomplete', async () => {
    const createRes = await request(ctx.app.getHttpServer())
      .post('/api/v1/assessments/sessions')
      .send({})
      .expect(201);
    const sessionId: string = createRes.body.data.sessionId;
    const token: string = createRes.body.data.anonymousToken;

    await request(ctx.app.getHttpServer())
      .patch(`/api/v1/assessments/sessions/${sessionId}/steps/gender`)
      .set('x-anonymous-token', token)
      .send({ payload: { gender: 'MALE' } })
      .expect(200);

    const calcRes = await request(ctx.app.getHttpServer())
      .post(`/api/v1/assessments/sessions/${sessionId}/calculate`)
      .set('x-anonymous-token', token)
      .expect(422);

    expect(calcRes.body.error.code).toBe('INCOMPLETE_ASSESSMENT');
    expect(calcRes.body.error.details.missingSteps).toEqual([
      'goal',
      'body_metrics',
      'exercise_frequency',
    ]);
  });
});
