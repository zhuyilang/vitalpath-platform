import {
  AssessmentStatus,
  ExerciseFrequency,
  FitnessGoal,
  Gender,
  PaymentStatus,
  Prisma,
  PrismaClient,
  SubscriptionStatus,
} from '@prisma/client';
import { HealthCalculatorService } from '../src/assessment/health-calculator.service';

const prisma = new PrismaClient();
const calculator = new HealthCalculatorService();

async function seedDemoSession(params: {
  sessionId: string;
  anonymousToken: string;
  email: string;
  paid: boolean;
}) {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);

  const user = await prisma.user.upsert({
    where: { anonymousToken: params.anonymousToken },
    create: {
      anonymousToken: params.anonymousToken,
      email: params.email,
      subscriptionStatus: params.paid
        ? SubscriptionStatus.ACTIVE
        : SubscriptionStatus.FREE,
    },
    update: {
      subscriptionStatus: params.paid
        ? SubscriptionStatus.ACTIVE
        : SubscriptionStatus.FREE,
    },
  });

  await prisma.subscription.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      status: params.paid ? SubscriptionStatus.ACTIVE : SubscriptionStatus.FREE,
      planCode: params.paid ? 'quarterly_pro' : null,
      startedAt: params.paid ? now : null,
      expiresAt: params.paid ? expiresAt : null,
    },
    update: {
      status: params.paid ? SubscriptionStatus.ACTIVE : SubscriptionStatus.FREE,
      planCode: params.paid ? 'quarterly_pro' : null,
      startedAt: params.paid ? now : null,
      expiresAt: params.paid ? expiresAt : null,
    },
  });

  const input = {
    gender: Gender.FEMALE,
    goal: FitnessGoal.LOSE_WEIGHT,
    age: 28,
    heightCm: 165,
    weightKg: 68,
    targetWeightKg: 58,
    exerciseFrequency: ExerciseFrequency.MODERATE,
  };

  await prisma.assessmentSession.upsert({
    where: { id: params.sessionId },
    create: {
      id: params.sessionId,
      userId: user.id,
      status: AssessmentStatus.COMPLETED,
      currentStep: 'complete',
      completedSteps: [
        'gender',
        'goal',
        'body_metrics',
        'exercise_frequency',
        'lifestyle',
      ],
      ...input,
      extraMetadata: {
        flow: '2117',
        preferredUnit: 'metric',
        sleepHours: 7,
        stressLevel: 'MODERATE',
      },
      version: 5,
      completedAt: now,
    },
    update: {
      status: AssessmentStatus.COMPLETED,
      currentStep: 'complete',
      ...input,
      completedAt: now,
    },
  });

  const stepEntries: Array<[string, Record<string, unknown>]> = [
    ['gender', { gender: input.gender }],
    ['goal', { goal: input.goal }],
    [
      'body_metrics',
      {
        age: input.age,
        heightCm: input.heightCm,
        weightKg: input.weightKg,
        targetWeightKg: input.targetWeightKg,
        preferredUnit: 'metric',
      },
    ],
    ['exercise_frequency', { exerciseFrequency: input.exerciseFrequency }],
    ['lifestyle', { sleepHours: 7, stressLevel: 'MODERATE', email: params.email }],
  ];

  for (const [stepKey, payload] of stepEntries) {
    await prisma.assessmentStepAnswer.upsert({
      where: {
        sessionId_stepKey: {
          sessionId: params.sessionId,
          stepKey,
        },
      },
      create: {
        sessionId: params.sessionId,
        stepKey,
        payload: payload as Prisma.InputJsonValue,
        revision: 1,
      },
      update: {
        payload: payload as Prisma.InputJsonValue,
      },
    });
  }

  const calc = calculator.calculate(input, now);

  await prisma.assessmentResult.upsert({
    where: { sessionId: params.sessionId },
    create: {
      sessionId: params.sessionId,
      userId: user.id,
      algorithmVersion: calc.algorithmVersion,
      bmi: calc.bmi,
      bmiCategory: calc.bmiCategory,
      bmrKcal: calc.bmrKcal,
      tdeeKcal: calc.tdeeKcal,
      recommendedCalories: calc.recommendedCalories,
      dailyCalorieDelta: calc.dailyCalorieDelta,
      weeklyWeightChangeKg: calc.weeklyWeightChangeKg,
      estimatedWeeks: calc.estimatedWeeks,
      targetDate: calc.targetDate,
      forecastCurve: calc.forecastCurve as unknown as Prisma.InputJsonValue,
      macroPlan: calc.macroPlan as unknown as Prisma.InputJsonValue,
      actionPlan: calc.actionPlan as unknown as Prisma.InputJsonValue,
      warnings: calc.warnings,
      calculatedAt: now,
    },
    update: {
      bmi: calc.bmi,
      bmiCategory: calc.bmiCategory,
      bmrKcal: calc.bmrKcal,
      tdeeKcal: calc.tdeeKcal,
      recommendedCalories: calc.recommendedCalories,
      dailyCalorieDelta: calc.dailyCalorieDelta,
      weeklyWeightChangeKg: calc.weeklyWeightChangeKg,
      estimatedWeeks: calc.estimatedWeeks,
      targetDate: calc.targetDate,
      forecastCurve: calc.forecastCurve as unknown as Prisma.InputJsonValue,
      macroPlan: calc.macroPlan as unknown as Prisma.InputJsonValue,
      actionPlan: calc.actionPlan as unknown as Prisma.InputJsonValue,
      warnings: calc.warnings,
      calculatedAt: now,
    },
  });

  if (params.paid) {
    await prisma.paymentTransaction.upsert({
      where: { idempotencyKey: `seed_pay_${params.sessionId}` },
      create: {
        userId: user.id,
        sessionId: params.sessionId,
        idempotencyKey: `seed_pay_${params.sessionId}`,
        amountCents: 3999,
        currency: 'USD',
        planCode: 'quarterly_pro',
        provider: 'mock_gateway',
        status: PaymentStatus.SUCCEEDED,
        paidAt: now,
        rawPayload: { seeded: true },
      },
      update: {},
    });
  }
}

async function main() {
  await seedDemoSession({
    sessionId: 'demo-paid-session-001',
    anonymousToken: 'anon_demo_paid_001',
    email: 'paid.reviewer@vitalpath.demo',
    paid: true,
  });

  await seedDemoSession({
    sessionId: 'demo-free-session-001',
    anonymousToken: 'anon_demo_free_001',
    email: 'free.reviewer@vitalpath.demo',
    paid: false,
  });

  console.log(
    'Seeded demo sessions:\n - Paid (ACTIVE): demo-paid-session-001\n - Unpaid (FREE): demo-free-session-001',
  );
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
