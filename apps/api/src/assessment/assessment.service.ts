import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  AssessmentStatus,
  ExerciseFrequency,
  FitnessGoal,
  Gender,
  Prisma,
  SubscriptionStatus,
} from '@prisma/client';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { SubscriptionService } from '../subscription/subscription.service';
import {
  ALL_ASSESSMENT_STEPS,
  AssessmentStepKey,
  METRIC_BOUNDS,
  REQUIRED_ASSESSMENT_STEPS,
} from './assessment.constants';
import { CreateSessionDto } from './dto/create-session.dto';
import { SaveStepDto } from './dto/save-step.dto';
import { HealthCalculatorService } from './health-calculator.service';
import {
  AssessmentResultView,
  ResultPresenterService,
} from './result-presenter.service';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

@Injectable()
export class AssessmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly calculator: HealthCalculatorService,
    private readonly presenter: ResultPresenterService,
    private readonly subscriptionService: SubscriptionService,
  ) {}

  async createOrResumeSession(dto: CreateSessionDto) {
    const anonymousToken =
      dto.anonymousToken?.trim() || `anon_${randomBytes(12).toString('hex')}`;
    const resumeLatest = dto.resumeLatest ?? true;

    let user = await this.prisma.user.findUnique({
      where: { anonymousToken },
      include: { subscription: true },
    });

    if (!user) {
      let safeEmail: string | undefined;
      if (dto.email) {
        const existingEmail = await this.prisma.user.findUnique({
          where: { email: dto.email },
          select: { id: true },
        });
        if (!existingEmail) safeEmail = dto.email;
      }

      user = await this.prisma.user.create({
        data: {
          anonymousToken,
          ...(safeEmail ? { email: safeEmail } : {}),
          subscriptionStatus: SubscriptionStatus.FREE,
          subscription: {
            create: {
              status: SubscriptionStatus.FREE,
            },
          },
        },
        include: { subscription: true },
      });
    }

    if (resumeLatest) {
      const existingInProgress = await this.prisma.assessmentSession.findFirst({
        where: {
          userId: user.id,
          status: AssessmentStatus.IN_PROGRESS,
        },
        orderBy: { updatedAt: 'desc' },
      });

      if (existingInProgress) {
        const recovered = await this.getSession(existingInProgress.id);
        return {
          ...recovered,
          resumed: true,
        };
      }
    }

    const session = await this.prisma.assessmentSession.create({
      data: {
        userId: user.id,
        status: AssessmentStatus.IN_PROGRESS,
        currentStep: REQUIRED_ASSESSMENT_STEPS[0],
        completedSteps: [],
        ...(dto.extraMetadata
          ? { extraMetadata: dto.extraMetadata as Prisma.InputJsonValue }
          : {}),
      },
    });

    const full = await this.getSession(session.id);
    return {
      ...full,
      resumed: false,
    };
  }

  async getSession(sessionId: string) {
    const session = await this.prisma.assessmentSession.findUnique({
      where: { id: sessionId },
      include: {
        user: {
          select: {
            id: true,
            anonymousToken: true,
            email: true,
            subscriptionStatus: true,
            subscription: {
              select: {
                status: true,
                expiresAt: true,
              },
            },
          },
        },
        stepAnswers: {
          orderBy: { answeredAt: 'asc' },
        },
        result: {
          select: { id: true, calculatedAt: true },
        },
      },
    });

    if (!session) {
      throw new NotFoundException({
        code: 'SESSION_NOT_FOUND',
        message: `Assessment session '${sessionId}' not found.`,
      });
    }

    // Derive authoritative completedSteps from normalized step_answers + session snapshot
    const stepSet = new Set<string>([
      ...session.completedSteps,
      ...session.stepAnswers.map((a) => a.stepKey),
    ]);
    const orderedCompletedSteps = ALL_ASSESSMENT_STEPS.filter((step) =>
      stepSet.has(step),
    );
    const missingRequiredSteps = REQUIRED_ASSESSMENT_STEPS.filter(
      (step) => !stepSet.has(step),
    );
    const nextStep = missingRequiredSteps[0] ?? 'complete';
    const requiredDoneCount =
      REQUIRED_ASSESSMENT_STEPS.length - missingRequiredSteps.length;
    const progressPercent = Math.round(
      (requiredDoneCount / REQUIRED_ASSESSMENT_STEPS.length) * 100,
    );

    const sub = session.user.subscription;
    let effectiveSubStatus: SubscriptionStatus =
      sub?.status ?? session.user.subscriptionStatus ?? SubscriptionStatus.FREE;
    if (
      effectiveSubStatus === SubscriptionStatus.ACTIVE &&
      sub?.expiresAt &&
      sub.expiresAt.getTime() <= Date.now()
    ) {
      effectiveSubStatus = SubscriptionStatus.EXPIRED;
    }

    return {
      sessionId: session.id,
      userId: session.userId,
      anonymousToken: session.user.anonymousToken,
      email: session.user.email,
      status: session.status,
      subscriptionStatus: effectiveSubStatus,
      currentStep: session.currentStep,
      nextStep,
      completedSteps: orderedCompletedSteps,
      missingRequiredSteps,
      progressPercent,
      version: session.version,
      hasResult: Boolean(session.result),
      answers: {
        gender: session.gender,
        goal: session.goal,
        age: session.age,
        heightCm: session.heightCm,
        weightKg: session.weightKg,
        targetWeightKg: session.targetWeightKg,
        exerciseFrequency: session.exerciseFrequency,
        extraMetadata: session.extraMetadata,
      },
      stepRevisions: Object.fromEntries(
        session.stepAnswers.map((a) => [a.stepKey, a.revision]),
      ),
      startedAt: session.startedAt.toISOString(),
      completedAt: session.completedAt?.toISOString() ?? null,
      updatedAt: session.updatedAt.toISOString(),
    };
  }

  async saveStep(sessionId: string, rawStepKey: string, dto: SaveStepDto) {
    if (!ALL_ASSESSMENT_STEPS.includes(rawStepKey as AssessmentStepKey)) {
      throw new BadRequestException({
        code: 'INVALID_STEP_KEY',
        message: `Unsupported stepKey '${rawStepKey}'. Allowed steps: ${ALL_ASSESSMENT_STEPS.join(', ')}.`,
      });
    }
    const stepKey = rawStepKey as AssessmentStepKey;
    const parsed = this.validateAndExtractStepData(stepKey, dto.payload);

    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.assessmentSession.findUnique({
        where: { id: sessionId },
        select: {
          id: true,
          userId: true,
          version: true,
          extraMetadata: true,
          completedSteps: true,
        },
      });

      if (!existing) {
        throw new NotFoundException({
          code: 'SESSION_NOT_FOUND',
          message: `Assessment session '${sessionId}' not found.`,
        });
      }

      const mergedExtra = parsed.extraMetadataPatch
        ? ({
            ...(typeof existing.extraMetadata === 'object' &&
            existing.extraMetadata !== null &&
            !Array.isArray(existing.extraMetadata)
              ? (existing.extraMetadata as Record<string, unknown>)
              : {}),
            ...parsed.extraMetadataPatch,
          } as Prisma.InputJsonValue)
        : undefined;

      // Persist step answer audit log (idempotent upsert per (sessionId, stepKey))
      await tx.assessmentStepAnswer.upsert({
        where: {
          sessionId_stepKey: {
            sessionId,
            stepKey,
          },
        },
        create: {
          sessionId,
          stepKey,
          payload: parsed.sanitizedPayload as Prisma.InputJsonValue,
          revision: 1,
        },
        update: {
          payload: parsed.sanitizedPayload as Prisma.InputJsonValue,
          revision: { increment: 1 },
        },
      });

      // Recompute completedSteps from all persisted step answers to prevent lost updates
      const allAnswers = await tx.assessmentStepAnswer.findMany({
        where: { sessionId },
        select: { stepKey: true },
      });
      const stepSet = new Set(allAnswers.map((a) => a.stepKey));
      const completedSteps = ALL_ASSESSMENT_STEPS.filter((s) => stepSet.has(s));
      const nextStep =
        REQUIRED_ASSESSMENT_STEPS.find((s) => !stepSet.has(s)) ?? 'complete';

      const sessionUpdateData: Prisma.AssessmentSessionUpdateManyMutationInput =
        {
          ...parsed.sessionFields,
          ...(mergedExtra !== undefined ? { extraMetadata: mergedExtra } : {}),
          completedSteps,
          currentStep: nextStep,
          version: { increment: 1 },
        };

      if (dto.expectedVersion !== undefined) {
        const result = await tx.assessmentSession.updateMany({
          where: {
            id: sessionId,
            version: dto.expectedVersion,
          },
          data: sessionUpdateData,
        });

        if (result.count === 0) {
          const latest = await tx.assessmentSession.findUnique({
            where: { id: sessionId },
            select: { version: true },
          });
          throw new ConflictException({
            code: 'VERSION_CONFLICT',
            message:
              'Session was modified concurrently. Please refresh and retry with the latest version.',
            details: {
              expectedVersion: dto.expectedVersion,
              currentVersion: latest?.version ?? existing.version,
            },
          });
        }
      } else {
        await tx.assessmentSession.update({
          where: { id: sessionId },
          data: sessionUpdateData,
        });
      }

      if (parsed.email) {
        const emailOwner = await tx.user.findUnique({
          where: { email: parsed.email },
          select: { id: true },
        });
        if (!emailOwner) {
          await tx.user.update({
            where: { id: existing.userId },
            data: { email: parsed.email },
          });
        }
      }
    });

    return this.getSession(sessionId);
  }

  async calculateAndPersist(sessionId: string): Promise<AssessmentResultView> {
    const session = await this.prisma.assessmentSession.findUnique({
      where: { id: sessionId },
    });

    if (!session) {
      throw new NotFoundException({
        code: 'SESSION_NOT_FOUND',
        message: `Assessment session '${sessionId}' not found.`,
      });
    }

    const missingSteps: string[] = [];
    if (!session.gender) missingSteps.push('gender');
    if (!session.goal) missingSteps.push('goal');
    if (
      session.age === null ||
      session.heightCm === null ||
      session.weightKg === null ||
      session.targetWeightKg === null
    ) {
      missingSteps.push('body_metrics');
    }
    if (!session.exerciseFrequency) missingSteps.push('exercise_frequency');

    if (missingSteps.length > 0) {
      throw new UnprocessableEntityException({
        code: 'INCOMPLETE_ASSESSMENT',
        message:
          'Cannot calculate assessment result because required steps are incomplete.',
        details: { missingSteps },
      });
    }

    const calculated = this.calculator.calculate({
      gender: session.gender!,
      goal: session.goal!,
      age: session.age!,
      heightCm: session.heightCm!,
      weightKg: session.weightKg!,
      targetWeightKg: session.targetWeightKg!,
      exerciseFrequency: session.exerciseFrequency!,
    });

    const now = new Date();
    const persisted = await this.prisma.$transaction(async (tx) => {
      const result = await tx.assessmentResult.upsert({
        where: { sessionId: session.id },
        create: {
          sessionId: session.id,
          userId: session.userId,
          algorithmVersion: calculated.algorithmVersion,
          bmi: calculated.bmi,
          bmiCategory: calculated.bmiCategory,
          bmrKcal: calculated.bmrKcal,
          tdeeKcal: calculated.tdeeKcal,
          recommendedCalories: calculated.recommendedCalories,
          dailyCalorieDelta: calculated.dailyCalorieDelta,
          weeklyWeightChangeKg: calculated.weeklyWeightChangeKg,
          estimatedWeeks: calculated.estimatedWeeks,
          targetDate: calculated.targetDate,
          forecastCurve:
            calculated.forecastCurve as unknown as Prisma.InputJsonValue,
          macroPlan: calculated.macroPlan as unknown as Prisma.InputJsonValue,
          actionPlan: calculated.actionPlan as unknown as Prisma.InputJsonValue,
          warnings: calculated.warnings,
          calculatedAt: now,
        },
        update: {
          algorithmVersion: calculated.algorithmVersion,
          bmi: calculated.bmi,
          bmiCategory: calculated.bmiCategory,
          bmrKcal: calculated.bmrKcal,
          tdeeKcal: calculated.tdeeKcal,
          recommendedCalories: calculated.recommendedCalories,
          dailyCalorieDelta: calculated.dailyCalorieDelta,
          weeklyWeightChangeKg: calculated.weeklyWeightChangeKg,
          estimatedWeeks: calculated.estimatedWeeks,
          targetDate: calculated.targetDate,
          forecastCurve:
            calculated.forecastCurve as unknown as Prisma.InputJsonValue,
          macroPlan: calculated.macroPlan as unknown as Prisma.InputJsonValue,
          actionPlan: calculated.actionPlan as unknown as Prisma.InputJsonValue,
          warnings: calculated.warnings,
          calculatedAt: now,
        },
      });

      await tx.assessmentSession.update({
        where: { id: session.id },
        data: {
          status: AssessmentStatus.COMPLETED,
          currentStep: 'complete',
          completedAt: now,
          version: { increment: 1 },
        },
      });

      return result;
    });

    const subCtx = await this.subscriptionService.resolveBySessionId(
      session.id,
    );
    return this.presenter.present(persisted, session, subCtx.status);
  }

  async getResult(
    sessionId: string,
    verifiedSubscriptionStatus: SubscriptionStatus,
  ): Promise<AssessmentResultView> {
    const session = await this.prisma.assessmentSession.findUnique({
      where: { id: sessionId },
      include: { result: true },
    });

    if (!session) {
      throw new NotFoundException({
        code: 'SESSION_NOT_FOUND',
        message: `Assessment session '${sessionId}' not found.`,
      });
    }

    if (!session.result) {
      throw new NotFoundException({
        code: 'RESULT_NOT_READY',
        message:
          'Assessment result has not been calculated yet. Call POST /api/v1/assessments/sessions/:sessionId/calculate first.',
      });
    }

    return this.presenter.present(
      session.result,
      session,
      verifiedSubscriptionStatus,
    );
  }

  private validateAndExtractStepData(
    stepKey: AssessmentStepKey,
    payload: Record<string, unknown>,
  ): {
    sessionFields: Prisma.AssessmentSessionUpdateManyMutationInput;
    sanitizedPayload: Record<string, unknown>;
    extraMetadataPatch?: Record<string, unknown>;
    email?: string;
  } {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new BadRequestException({
        code: 'INVALID_STEP_PAYLOAD',
        message: 'Step payload must be a JSON object.',
      });
    }

    switch (stepKey) {
      case 'gender': {
        this.assertAllowedKeys(payload, ['gender']);
        const gender = payload.gender;
        if (
          typeof gender !== 'string' ||
          !Object.values(Gender).includes(gender as Gender)
        ) {
          throw new BadRequestException({
            code: 'INVALID_GENDER',
            message: `gender must be one of: ${Object.values(Gender).join(', ')}`,
          });
        }
        return {
          sessionFields: { gender: gender as Gender },
          sanitizedPayload: { gender },
        };
      }

      case 'goal': {
        this.assertAllowedKeys(payload, ['goal']);
        const goal = payload.goal;
        if (
          typeof goal !== 'string' ||
          !Object.values(FitnessGoal).includes(goal as FitnessGoal)
        ) {
          throw new BadRequestException({
            code: 'INVALID_GOAL',
            message: `goal must be one of: ${Object.values(FitnessGoal).join(', ')}`,
          });
        }
        return {
          sessionFields: { goal: goal as FitnessGoal },
          sanitizedPayload: { goal },
        };
      }

      case 'body_metrics': {
        this.assertAllowedKeys(payload, [
          'age',
          'heightCm',
          'weightKg',
          'targetWeightKg',
          'preferredUnit',
        ]);
        const age = this.parseStrictNumber(
          payload.age,
          'age',
          METRIC_BOUNDS.AGE_MIN,
          METRIC_BOUNDS.AGE_MAX,
          true,
        );
        const heightCm = this.parseStrictNumber(
          payload.heightCm,
          'heightCm',
          METRIC_BOUNDS.HEIGHT_CM_MIN,
          METRIC_BOUNDS.HEIGHT_CM_MAX,
        );
        const weightKg = this.parseStrictNumber(
          payload.weightKg,
          'weightKg',
          METRIC_BOUNDS.WEIGHT_KG_MIN,
          METRIC_BOUNDS.WEIGHT_KG_MAX,
        );
        const targetWeightKg = this.parseStrictNumber(
          payload.targetWeightKg,
          'targetWeightKg',
          METRIC_BOUNDS.TARGET_WEIGHT_KG_MIN,
          METRIC_BOUNDS.TARGET_WEIGHT_KG_MAX,
        );

        let preferredUnit: 'metric' | 'imperial' | undefined;
        if (payload.preferredUnit !== undefined) {
          if (
            payload.preferredUnit !== 'metric' &&
            payload.preferredUnit !== 'imperial'
          ) {
            throw new BadRequestException({
              code: 'INVALID_UNIT',
              message: "preferredUnit must be 'metric' or 'imperial'.",
            });
          }
          preferredUnit = payload.preferredUnit;
        }

        return {
          sessionFields: {
            age,
            heightCm,
            weightKg,
            targetWeightKg,
          },
          sanitizedPayload: {
            age,
            heightCm,
            weightKg,
            targetWeightKg,
            ...(preferredUnit ? { preferredUnit } : {}),
          },
          ...(preferredUnit
            ? { extraMetadataPatch: { preferredUnit } }
            : {}),
        };
      }

      case 'exercise_frequency': {
        this.assertAllowedKeys(payload, ['exerciseFrequency']);
        const exerciseFrequency = payload.exerciseFrequency;
        if (
          typeof exerciseFrequency !== 'string' ||
          !Object.values(ExerciseFrequency).includes(
            exerciseFrequency as ExerciseFrequency,
          )
        ) {
          throw new BadRequestException({
            code: 'INVALID_EXERCISE_FREQUENCY',
            message: `exerciseFrequency must be one of: ${Object.values(ExerciseFrequency).join(', ')}`,
          });
        }
        return {
          sessionFields: {
            exerciseFrequency: exerciseFrequency as ExerciseFrequency,
          },
          sanitizedPayload: { exerciseFrequency },
        };
      }

      case 'lifestyle': {
        this.assertAllowedKeys(payload, [
          'sleepHours',
          'stressLevel',
          'dietaryPreference',
          'email',
        ]);
        const patch: Record<string, unknown> = {};
        let email: string | undefined;

        if (payload.sleepHours !== undefined) {
          patch.sleepHours = this.parseStrictNumber(
            payload.sleepHours,
            'sleepHours',
            3,
            14,
          );
        }
        if (payload.stressLevel !== undefined) {
          if (
            typeof payload.stressLevel !== 'string' ||
            !['LOW', 'MODERATE', 'HIGH'].includes(payload.stressLevel)
          ) {
            throw new BadRequestException({
              code: 'INVALID_STRESS_LEVEL',
              message: 'stressLevel must be LOW, MODERATE, or HIGH.',
            });
          }
          patch.stressLevel = payload.stressLevel;
        }
        if (payload.dietaryPreference !== undefined) {
          if (
            typeof payload.dietaryPreference !== 'string' ||
            payload.dietaryPreference.length > 64 ||
            !/^[a-zA-Z0-9_\-\s]+$/.test(payload.dietaryPreference)
          ) {
            throw new BadRequestException({
              code: 'INVALID_DIETARY_PREFERENCE',
              message: 'dietaryPreference contains invalid characters.',
            });
          }
          patch.dietaryPreference = payload.dietaryPreference.trim();
        }
        if (payload.email !== undefined) {
          if (
            typeof payload.email !== 'string' ||
            payload.email.length > 160 ||
            !EMAIL_REGEX.test(payload.email)
          ) {
            throw new BadRequestException({
              code: 'INVALID_EMAIL',
              message: 'email must be a valid email address.',
            });
          }
          email = payload.email.trim().toLowerCase();
          patch.email = email;
        }

        if (Object.keys(patch).length === 0) {
          throw new BadRequestException({
            code: 'EMPTY_STEP_PAYLOAD',
            message: 'lifestyle step requires at least one valid field.',
          });
        }

        return {
          sessionFields: {},
          sanitizedPayload: patch,
          extraMetadataPatch: patch,
          email,
        };
      }
    }
  }

  private assertAllowedKeys(
    payload: Record<string, unknown>,
    allowedKeys: string[],
  ): void {
    const unknownKeys = Object.keys(payload).filter(
      (key) => !allowedKeys.includes(key),
    );
    if (unknownKeys.length > 0) {
      throw new BadRequestException({
        code: 'UNKNOWN_STEP_FIELDS',
        message: `Unexpected fields in step payload: ${unknownKeys.join(', ')}`,
      });
    }
  }

  private parseStrictNumber(
    raw: unknown,
    field: string,
    min: number,
    max: number,
    mustBeInteger = false,
  ): number {
    if (typeof raw !== 'number' || !Number.isFinite(raw)) {
      throw new BadRequestException({
        code: 'INVALID_METRIC_VALUE',
        message: `Field '${field}' must be a valid finite number (numeric strings/NaN/null are rejected).`,
      });
    }
    if (mustBeInteger && !Number.isInteger(raw)) {
      throw new BadRequestException({
        code: 'INVALID_METRIC_VALUE',
        message: `Field '${field}' must be an integer.`,
      });
    }
    if (raw < min || raw > max) {
      throw new BadRequestException({
        code: 'METRIC_OUT_OF_RANGE',
        message: `Field '${field}' must be between ${min} and ${max}. Received: ${raw}.`,
      });
    }
    return raw;
  }
}
