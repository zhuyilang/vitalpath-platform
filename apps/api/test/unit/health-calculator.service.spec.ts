import { BadRequestException } from '@nestjs/common';
import {
  BmiCategory,
  ExerciseFrequency,
  FitnessGoal,
  Gender,
} from '@prisma/client';
import { describe, expect, it } from 'vitest';
import {
  HealthCalculationInput,
  HealthCalculatorService,
} from '../../src/assessment/health-calculator.service';

describe('HealthCalculatorService (Unit)', () => {
  const service = new HealthCalculatorService();
  const fixedDate = new Date('2026-12-22T00:00:00.000Z');

  const baseInput: HealthCalculationInput = {
    gender: Gender.FEMALE,
    goal: FitnessGoal.LOSE_WEIGHT,
    age: 28,
    heightCm: 165,
    weightKg: 68,
    targetWeightKg: 58,
    exerciseFrequency: ExerciseFrequency.MODERATE,
  };

  describe('Core happy-path calculations', () => {
    it('calculates BMI, BMR, TDEE, safe calorie deficit, target date, and forecast curve for weight loss', () => {
      const result = service.calculate(baseInput, fixedDate);

      expect(result.bmi).toBe(25.0);
      expect(result.bmiCategory).toBe(BmiCategory.OVERWEIGHT);
      // Female BMR: 10*68 + 6.25*165 - 5*28 - 161 = 1410.25 -> 1410
      expect(result.bmrKcal).toBe(1410);
      // TDEE: round(1410 * 1.55) = 2186
      expect(result.tdeeKcal).toBe(2186);
      expect(result.recommendedCalories).toBeGreaterThanOrEqual(1200);
      expect(result.recommendedCalories).toBeLessThan(result.tdeeKcal);
      expect(result.dailyCalorieDelta).toBeLessThan(0);
      expect(result.weeklyWeightChangeKg).toBeLessThan(0);
      expect(result.estimatedWeeks).toBeGreaterThan(0);
      expect(result.targetDate.getTime()).toBeGreaterThan(fixedDate.getTime());

      // Forecast curve starts at current weight and ends at target weight
      expect(result.forecastCurve.length).toBeGreaterThanOrEqual(2);
      expect(result.forecastCurve[0].projectedWeightKg).toBe(68);
      expect(
        result.forecastCurve[result.forecastCurve.length - 1].projectedWeightKg,
      ).toBe(58);
      // Monotonically non-increasing for weight loss
      for (let i = 1; i < result.forecastCurve.length; i++) {
        expect(result.forecastCurve[i].projectedWeightKg).toBeLessThanOrEqual(
          result.forecastCurve[i - 1].projectedWeightKg,
        );
      }

      // Macro & action plans populated
      expect(result.macroPlan.proteinGrams).toBeGreaterThan(50);
      expect(result.macroPlan.waterLiters).toBeGreaterThanOrEqual(1.8);
      expect(result.actionPlan.weeklyWorkouts).toBe(4);
      expect(result.actionPlan.focusAreas.length).toBeGreaterThan(0);
    });

    it('calculates lean muscle gain surplus and upward forecast curve for male user', () => {
      const result = service.calculate(
        {
          gender: Gender.MALE,
          goal: FitnessGoal.BUILD_MUSCLE,
          age: 30,
          heightCm: 180,
          weightKg: 72,
          targetWeightKg: 78,
          exerciseFrequency: ExerciseFrequency.ACTIVE,
        },
        fixedDate,
      );

      expect(result.bmi).toBe(22.2);
      expect(result.bmiCategory).toBe(BmiCategory.NORMAL);
      expect(result.dailyCalorieDelta).toBe(300);
      expect(result.recommendedCalories).toBe(result.tdeeKcal + 300);
      expect(result.weeklyWeightChangeKg).toBeGreaterThan(0);
      expect(result.forecastCurve[0].projectedWeightKg).toBe(72);
      expect(
        result.forecastCurve[result.forecastCurve.length - 1].projectedWeightKg,
      ).toBe(78);
    });

    it('handles maintenance goal when target weight equals current weight', () => {
      const result = service.calculate(
        {
          gender: Gender.NON_BINARY,
          goal: FitnessGoal.MAINTAIN_HEALTH,
          age: 32,
          heightCm: 170,
          weightKg: 64,
          targetWeightKg: 64,
          exerciseFrequency: ExerciseFrequency.LIGHT,
        },
        fixedDate,
      );

      expect(result.dailyCalorieDelta).toBe(0);
      expect(result.weeklyWeightChangeKg).toBe(0);
      expect(result.estimatedWeeks).toBe(4);
      expect(result.targetDate.toISOString().slice(0, 10)).toBe('2027-01-19');
    });
  });

  describe('Clinical safety & boundary clamping', () => {
    it('floors daily calories at 1200 kcal for petite sedentary female and emits safety warning', () => {
      const result = service.calculate(
        {
          gender: Gender.FEMALE,
          goal: FitnessGoal.LOSE_WEIGHT,
          age: 45,
          heightCm: 152,
          weightKg: 54,
          targetWeightKg: 48,
          exerciseFrequency: ExerciseFrequency.SEDENTARY,
        },
        fixedDate,
      );

      expect(result.recommendedCalories).toBe(1200);
      expect(result.warnings.some((w) => w.includes('1200 kcal'))).toBe(true);
    });

    it('caps extreme long-horizon weight loss timeline at 104 weeks with advisory warning', () => {
      const result = service.calculate(
        {
          gender: Gender.MALE,
          goal: FitnessGoal.LOSE_WEIGHT,
          age: 40,
          heightCm: 175,
          weightKg: 210,
          targetWeightKg: 75,
          exerciseFrequency: ExerciseFrequency.SEDENTARY,
        },
        fixedDate,
      );

      expect(result.bmiCategory).toBe(BmiCategory.OBESE);
      expect(result.estimatedWeeks).toBeLessThanOrEqual(104);
      expect(result.warnings.some((w) => w.includes('104 weeks'))).toBe(true);
    });

    it('accepts exact valid boundary metrics (min and max bounds)', () => {
      const minBoundary = service.calculate(
        {
          gender: Gender.FEMALE,
          goal: FitnessGoal.MAINTAIN_HEALTH,
          age: 14,
          heightCm: 100,
          weightKg: 30,
          targetWeightKg: 30,
          exerciseFrequency: ExerciseFrequency.SEDENTARY,
        },
        fixedDate,
      );
      expect(minBoundary.bmi).toBe(30);

      const maxBoundary = service.calculate(
        {
          gender: Gender.MALE,
          goal: FitnessGoal.LOSE_WEIGHT,
          age: 100,
          heightCm: 250,
          weightKg: 300,
          targetWeightKg: 200,
          exerciseFrequency: ExerciseFrequency.ATHLETE,
        },
        fixedDate,
      );
      expect(maxBoundary.bmi).toBe(48);
    });

    it('emits advisory warning when target BMI is between 16.5 and 18.5', () => {
      const result = service.calculate(
        {
          gender: Gender.FEMALE,
          goal: FitnessGoal.LOSE_WEIGHT,
          age: 25,
          heightCm: 170,
          weightKg: 60,
          targetWeightKg: 51, // target BMI = 17.6
          exerciseFrequency: ExerciseFrequency.MODERATE,
        },
        fixedDate,
      );

      expect(result.warnings.some((w) => w.includes('18.5'))).toBe(true);
    });
  });

  describe('Invalid, missing, extreme, and illogical inputs', () => {
    it.each([
      ['negative height', { heightCm: -170 }],
      ['zero height', { heightCm: 0 }],
      ['too short height', { heightCm: 99 }],
      ['too tall height', { heightCm: 251 }],
      ['negative weight', { weightKg: -60 }],
      ['zero weight', { weightKg: 0 }],
      ['under-min weight', { weightKg: 29.9 }],
      ['over-max weight', { weightKg: 300.1 }],
      ['under-min age', { age: 13 }],
      ['over-max age', { age: 101 }],
      ['fractional age', { age: 28.5 }],
      ['NaN height', { heightCm: Number.NaN }],
      ['Infinity weight', { weightKg: Number.POSITIVE_INFINITY }],
      ['-Infinity targetWeight', { targetWeightKg: Number.NEGATIVE_INFINITY }],
    ])('rejects %s', (_label, override) => {
      expect(() =>
        service.calculate({ ...baseInput, ...override }, fixedDate),
      ).toThrow(BadRequestException);
    });

    it('rejects missing or invalid enum values', () => {
      expect(() =>
        service.calculate(
          { ...baseInput, gender: 'ALIEN' as unknown as Gender },
          fixedDate,
        ),
      ).toThrow(BadRequestException);

      expect(() =>
        service.calculate(
          { ...baseInput, goal: '' as unknown as FitnessGoal },
          fixedDate,
        ),
      ).toThrow(BadRequestException);

      expect(() =>
        service.calculate(
          {
            ...baseInput,
            exerciseFrequency: undefined as unknown as ExerciseFrequency,
          },
          fixedDate,
        ),
      ).toThrow(BadRequestException);
    });

    it('rejects dangerously low target weight (target BMI < 16.5)', () => {
      expect(() =>
        service.calculate(
          {
            ...baseInput,
            heightCm: 175,
            weightKg: 65,
            targetWeightKg: 42, // target BMI = 13.7
          },
          fixedDate,
        ),
      ).toThrow(/unsafe BMI/i);
    });

    it('rejects contradictory target weight higher than current weight when goal is LOSE_WEIGHT', () => {
      expect(() =>
        service.calculate(
          {
            ...baseInput,
            goal: FitnessGoal.LOSE_WEIGHT,
            weightKg: 65,
            targetWeightKg: 75,
          },
          fixedDate,
        ),
      ).toThrow(/LOSE_WEIGHT/);
    });

    it('rejects dangerously high target weight when gaining (target BMI > 40)', () => {
      expect(() =>
        service.calculate(
          {
            ...baseInput,
            goal: FitnessGoal.BUILD_MUSCLE,
            heightCm: 165,
            weightKg: 95,
            targetWeightKg: 120, // target BMI = 44.1
          },
          fixedDate,
        ),
      ).toThrow(/excessively high BMI/i);
    });
  });
});
