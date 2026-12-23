import { Injectable } from '@nestjs/common';
import {
  AssessmentResult,
  AssessmentSession,
  SubscriptionStatus,
} from '@prisma/client';
import { SUBSCRIPTION_PLANS } from './assessment.constants';
import type {
  ActionPlan,
  ForecastPoint,
  MacroPlan,
} from './health-calculator.service';

export interface RedactedAssessmentResultView {
  sessionId: string;
  subscriptionStatus: SubscriptionStatus;
  isLocked: true;
  calculatedAt: string;
  summary: {
    bmi: number;
    bmiCategory: string;
    recommendedCaloriesRange: {
      min: number;
      max: number;
    };
    estimatedWeeksPreview: string;
    currentWeightKg: number | null;
    targetWeightKg: number | null;
  };
  warnings: string[];
  paywall: {
    title: string;
    message: string;
    lockedFeatures: string[];
    plans: Array<{
      code: string;
      name: string;
      amountCents: number;
      durationDays: number;
    }>;
  };
}

export interface FullAssessmentResultView {
  sessionId: string;
  subscriptionStatus: SubscriptionStatus;
  isLocked: false;
  calculatedAt: string;
  algorithmVersion: string;
  summary: {
    bmi: number;
    bmiCategory: string;
    bmrKcal: number;
    tdeeKcal: number;
    recommendedCalories: number;
    dailyCalorieDelta: number;
    weeklyWeightChangeKg: number;
    estimatedWeeks: number;
    targetDate: string;
    currentWeightKg: number | null;
    targetWeightKg: number | null;
  };
  forecastCurve: ForecastPoint[];
  macroPlan: MacroPlan;
  actionPlan: ActionPlan;
  warnings: string[];
}

export type AssessmentResultView =
  | RedactedAssessmentResultView
  | FullAssessmentResultView;

@Injectable()
export class ResultPresenterService {
  /**
   * Explicitly constructs an allow-listed DTO based on verified subscription status.
   * Non-ACTIVE users NEVER receive forecastCurve, exact targetDate, bmrKcal, tdeeKcal,
   * exact recommendedCalories, macroPlan, or actionPlan in the serialized payload.
   */
  present(
    result: AssessmentResult,
    session: Pick<AssessmentSession, 'id' | 'weightKg' | 'targetWeightKg'>,
    effectiveSubscriptionStatus: SubscriptionStatus,
  ): AssessmentResultView {
    if (effectiveSubscriptionStatus !== SubscriptionStatus.ACTIVE) {
      const rangeMin = Math.floor((result.recommendedCalories - 100) / 50) * 50;
      const rangeMax = Math.ceil((result.recommendedCalories + 100) / 50) * 50;

      return {
        sessionId: session.id,
        subscriptionStatus: effectiveSubscriptionStatus,
        isLocked: true,
        calculatedAt: result.calculatedAt.toISOString(),
        summary: {
          bmi: result.bmi,
          bmiCategory: result.bmiCategory,
          recommendedCaloriesRange: {
            min: rangeMin,
            max: rangeMax,
          },
          estimatedWeeksPreview:
            result.estimatedWeeks <= 8
              ? '4–8 weeks'
              : result.estimatedWeeks <= 16
                ? '8–16 weeks'
                : '16+ weeks',
          currentWeightKg: session.weightKg,
          targetWeightKg: session.targetWeightKg,
        },
        warnings: result.warnings,
        paywall: {
          title: 'Unlock Your Full Personalized VitalPath Blueprint',
          message:
            'Upgrade to VitalPath Pro to reveal your exact goal date, week-by-week weight forecast curve, personalized macro targets, and tailored weekly workout plan.',
          lockedFeatures: [
            'Week-by-week weight projection curve & milestones',
            'Exact target goal date & daily calorie/macro breakdown',
            'Personalized BMR/TDEE metabolic analysis',
            'Structured weekly Pilates & nutrition action plan',
          ],
          plans: Object.values(SUBSCRIPTION_PLANS),
        },
      };
    }

    return {
      sessionId: session.id,
      subscriptionStatus: SubscriptionStatus.ACTIVE,
      isLocked: false,
      calculatedAt: result.calculatedAt.toISOString(),
      algorithmVersion: result.algorithmVersion,
      summary: {
        bmi: result.bmi,
        bmiCategory: result.bmiCategory,
        bmrKcal: result.bmrKcal,
        tdeeKcal: result.tdeeKcal,
        recommendedCalories: result.recommendedCalories,
        dailyCalorieDelta: result.dailyCalorieDelta,
        weeklyWeightChangeKg: result.weeklyWeightChangeKg,
        estimatedWeeks: result.estimatedWeeks,
        targetDate: result.targetDate.toISOString().slice(0, 10),
        currentWeightKg: session.weightKg,
        targetWeightKg: session.targetWeightKg,
      },
      forecastCurve: result.forecastCurve as unknown as ForecastPoint[],
      macroPlan: result.macroPlan as unknown as MacroPlan,
      actionPlan: result.actionPlan as unknown as ActionPlan,
      warnings: result.warnings,
    };
  }
}
