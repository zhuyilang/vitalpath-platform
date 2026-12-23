import {
  AssessmentResult,
  BmiCategory,
  SubscriptionStatus,
} from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { ResultPresenterService } from '../../src/assessment/result-presenter.service';

describe('ResultPresenterService (Unit)', () => {
  const presenter = new ResultPresenterService();

  const mockResult: AssessmentResult = {
    id: 'res_001',
    sessionId: 'sess_001',
    userId: 'user_001',
    algorithmVersion: '1.0.0',
    bmi: 25.0,
    bmiCategory: BmiCategory.OVERWEIGHT,
    bmrKcal: 1410,
    tdeeKcal: 2186,
    recommendedCalories: 1749,
    dailyCalorieDelta: -437,
    weeklyWeightChangeKg: -0.4,
    estimatedWeeks: 25,
    targetDate: new Date('2027-06-15T00:00:00.000Z'),
    forecastCurve: [
      { week: 0, date: '2026-12-22', projectedWeightKg: 68, milestone: 'Start' },
      { week: 25, date: '2027-06-15', projectedWeightKg: 58, milestone: 'Goal' },
    ],
    macroPlan: {
      proteinGrams: 131,
      carbsGrams: 184,
      fatGrams: 54,
      waterLiters: 2.2,
    },
    actionPlan: {
      weeklyWorkouts: 4,
      focusAreas: ['Pilates'],
      nutritionTips: ['Protein'],
      recoveryTips: ['Sleep'],
    },
    warnings: [],
    calculatedAt: new Date('2026-12-22T00:00:00.000Z'),
    updatedAt: new Date('2026-12-22T00:00:00.000Z'),
  };

  const mockSession = {
    id: 'sess_001',
    weightKg: 68,
    targetWeightKg: 58,
  };

  it.each([
    SubscriptionStatus.FREE,
    SubscriptionStatus.EXPIRED,
    SubscriptionStatus.CANCELED,
  ])(
    'strictly redacts protected fields for non-ACTIVE status: %s',
    (status) => {
      const view = presenter.present(mockResult, mockSession, status);

      expect(view.isLocked).toBe(true);
      expect(view.subscriptionStatus).toBe(status);
      expect(view.summary.bmi).toBe(25.0);
      expect('paywall' in view).toBe(true);

      // Strictly verify zero leakage of protected keys
      const rawJson = JSON.stringify(view);
      expect('forecastCurve' in view).toBe(false);
      expect('macroPlan' in view).toBe(false);
      expect('actionPlan' in view).toBe(false);
      expect('bmrKcal' in view.summary).toBe(false);
      expect('tdeeKcal' in view.summary).toBe(false);
      expect('recommendedCalories' in view.summary).toBe(false);
      expect('targetDate' in view.summary).toBe(false);
      expect(rawJson).not.toContain('forecastCurve');
      expect(rawJson).not.toContain('macroPlan');
      expect(rawJson).not.toContain('actionPlan');
      expect(rawJson).not.toContain('2027-06-15');
    },
  );

  it('returns complete assessment data for ACTIVE subscriber', () => {
    const view = presenter.present(
      mockResult,
      mockSession,
      SubscriptionStatus.ACTIVE,
    );

    expect(view.isLocked).toBe(false);
    expect(view.subscriptionStatus).toBe(SubscriptionStatus.ACTIVE);
    if (!view.isLocked) {
      expect(view.summary.recommendedCalories).toBe(1749);
      expect(view.summary.targetDate).toBe('2027-06-15');
      expect(view.forecastCurve).toHaveLength(2);
      expect(view.macroPlan.proteinGrams).toBe(131);
      expect(view.actionPlan.weeklyWorkouts).toBe(4);
    }
  });
});
