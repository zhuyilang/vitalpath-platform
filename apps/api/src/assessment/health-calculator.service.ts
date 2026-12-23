import { BadRequestException, Injectable } from '@nestjs/common';
import {
  BmiCategory,
  ExerciseFrequency,
  FitnessGoal,
  Gender,
} from '@prisma/client';
import {
  ACTIVITY_MULTIPLIERS,
  METRIC_BOUNDS,
  MIN_SAFE_CALORIES,
} from './assessment.constants';

export interface HealthCalculationInput {
  gender: Gender;
  goal: FitnessGoal;
  age: number;
  heightCm: number;
  weightKg: number;
  targetWeightKg: number;
  exerciseFrequency: ExerciseFrequency;
}

export interface ForecastPoint {
  week: number;
  date: string;
  projectedWeightKg: number;
  milestone?: string;
}

export interface MacroPlan {
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  waterLiters: number;
}

export interface ActionPlan {
  weeklyWorkouts: number;
  focusAreas: string[];
  nutritionTips: string[];
  recoveryTips: string[];
}

export interface HealthCalculationOutput {
  algorithmVersion: string;
  bmi: number;
  bmiCategory: BmiCategory;
  bmrKcal: number;
  tdeeKcal: number;
  recommendedCalories: number;
  dailyCalorieDelta: number;
  weeklyWeightChangeKg: number;
  estimatedWeeks: number;
  targetDate: Date;
  forecastCurve: ForecastPoint[];
  macroPlan: MacroPlan;
  actionPlan: ActionPlan;
  warnings: string[];
}

const KCAL_PER_KG = 7700;
const ALGORITHM_VERSION = '1.0.0';

@Injectable()
export class HealthCalculatorService {
  calculate(
    input: HealthCalculationInput,
    referenceDate: Date = new Date(),
  ): HealthCalculationOutput {
    this.validateInput(input);

    const warnings: string[] = [];
    const heightMeters = input.heightCm / 100;
    const rawBmi = input.weightKg / (heightMeters * heightMeters);
    const bmi = this.roundTo(rawBmi, 1);
    const bmiCategory = this.classifyBmi(bmi);

    const targetBmi = this.roundTo(
      input.targetWeightKg / (heightMeters * heightMeters),
      1,
    );

    if (targetBmi < METRIC_BOUNDS.MIN_SAFE_TARGET_BMI) {
      throw new BadRequestException({
        code: 'UNSAFE_TARGET_WEIGHT',
        message: `Target weight (${input.targetWeightKg} kg) results in an unsafe BMI (${targetBmi}). Minimum supported target BMI is ${METRIC_BOUNDS.MIN_SAFE_TARGET_BMI}.`,
      });
    }

    if (targetBmi > METRIC_BOUNDS.MAX_SAFE_TARGET_BMI && input.targetWeightKg > input.weightKg) {
      throw new BadRequestException({
        code: 'UNSAFE_TARGET_WEIGHT',
        message: `Target weight (${input.targetWeightKg} kg) results in an excessively high BMI (${targetBmi}).`,
      });
    }

    // Validate directional coherence between declared goal and target weight
    const weightDeltaKg = this.roundTo(input.targetWeightKg - input.weightKg, 2);
    if (input.goal === FitnessGoal.LOSE_WEIGHT && weightDeltaKg > 0.5) {
      throw new BadRequestException({
        code: 'TARGET_WEIGHT_CONFLICTS_WITH_GOAL',
        message:
          'Target weight cannot be higher than current weight when goal is LOSE_WEIGHT.',
      });
    }

    if (input.goal === FitnessGoal.BUILD_MUSCLE && weightDeltaKg < -10) {
      warnings.push(
        'Your target weight is significantly lower than current weight while selecting BUILD_MUSCLE; plan prioritizes fat-loss recomposition first.',
      );
    }

    if (targetBmi < 18.5) {
      warnings.push(
        'Your target weight falls slightly below the standard healthy BMI threshold (18.5). Consider consulting a healthcare professional.',
      );
    }

    // Mifflin-St Jeor Equation
    const genderOffset =
      input.gender === Gender.MALE
        ? 5
        : input.gender === Gender.FEMALE
          ? -161
          : -78;
    const bmrKcal = Math.round(
      10 * input.weightKg + 6.25 * input.heightCm - 5 * input.age + genderOffset,
    );
    const activityMultiplier = ACTIVITY_MULTIPLIERS[input.exerciseFrequency];
    const tdeeKcal = Math.round(bmrKcal * activityMultiplier);

    const minSafeCalories = MIN_SAFE_CALORIES[input.gender];
    let recommendedCalories = tdeeKcal;
    let dailyCalorieDelta = 0;

    if (weightDeltaKg < -0.5) {
      // Safe fat loss deficit: 15-22% of TDEE, bounded between 350 and 700 kcal/day
      const desiredDeficit = Math.min(
        700,
        Math.max(350, Math.round(tdeeKcal * 0.2)),
      );
      const rawCalories = tdeeKcal - desiredDeficit;
      if (rawCalories < minSafeCalories) {
        recommendedCalories = minSafeCalories;
        warnings.push(
          `Daily calorie intake was floored at ${minSafeCalories} kcal to protect metabolic health.`,
        );
      } else {
        recommendedCalories = rawCalories;
      }
      dailyCalorieDelta = recommendedCalories - tdeeKcal;
    } else if (weightDeltaKg > 0.5) {
      // Lean gain surplus: +250 to +350 kcal/day
      const desiredSurplus =
        input.goal === FitnessGoal.BUILD_MUSCLE ? 300 : 250;
      const rawCalories = tdeeKcal + desiredSurplus;
      if (rawCalories > METRIC_BOUNDS.MAX_SAFE_CALORIES) {
        recommendedCalories = METRIC_BOUNDS.MAX_SAFE_CALORIES;
        warnings.push(
          `Daily calorie intake was capped at ${METRIC_BOUNDS.MAX_SAFE_CALORIES} kcal.`,
        );
      } else {
        recommendedCalories = rawCalories;
      }
      dailyCalorieDelta = recommendedCalories - tdeeKcal;
    } else {
      recommendedCalories = Math.max(minSafeCalories, tdeeKcal);
      dailyCalorieDelta = 0;
    }

    // Calculate weekly rate and projected weeks
    let weeklyWeightChangeKg = 0;
    let estimatedWeeks = 4; // Baseline 4-week conditioning cycle for maintenance

    if (Math.abs(weightDeltaKg) > 0.5) {
      const effectiveDailyDelta =
        dailyCalorieDelta === 0
          ? weightDeltaKg < 0
            ? -220 // activity-driven gentle deficit if TDEE already equals floor
            : 220
          : dailyCalorieDelta;

      if (dailyCalorieDelta === 0 && weightDeltaKg < 0) {
        warnings.push(
          'Your baseline expenditure is close to the minimum safe calorie floor; progress relies on sustainable daily movement.',
        );
      }

      weeklyWeightChangeKg = this.roundTo(
        (effectiveDailyDelta * 7) / KCAL_PER_KG,
        2,
      );

      // Guard against division by zero or wrong sign
      const safeWeeklyMagnitude = Math.max(0.15, Math.abs(weeklyWeightChangeKg));
      weeklyWeightChangeKg =
        weightDeltaKg < 0 ? -safeWeeklyMagnitude : safeWeeklyMagnitude;

      const rawWeeks = Math.ceil(Math.abs(weightDeltaKg) / safeWeeklyMagnitude);
      if (rawWeeks > METRIC_BOUNDS.MAX_PROJECTION_WEEKS) {
        estimatedWeeks = METRIC_BOUNDS.MAX_PROJECTION_WEEKS;
        warnings.push(
          `Projected timeline exceeds ${METRIC_BOUNDS.MAX_PROJECTION_WEEKS} weeks and has been capped at a 2-year horizon.`,
        );
      } else {
        estimatedWeeks = Math.max(1, rawWeeks);
      }
    }

    const baseTime = new Date(referenceDate.getTime());
    baseTime.setUTCHours(0, 0, 0, 0);

    const targetDate = new Date(
      baseTime.getTime() + estimatedWeeks * 7 * 24 * 60 * 60 * 1000,
    );

    const forecastCurve = this.buildForecastCurve(
      input.weightKg,
      input.targetWeightKg,
      estimatedWeeks,
      baseTime,
    );

    const macroPlan = this.buildMacroPlan(
      recommendedCalories,
      input.weightKg,
      input.goal,
    );

    const actionPlan = this.buildActionPlan(
      input.goal,
      input.exerciseFrequency,
      bmiCategory,
    );

    return {
      algorithmVersion: ALGORITHM_VERSION,
      bmi,
      bmiCategory,
      bmrKcal,
      tdeeKcal,
      recommendedCalories,
      dailyCalorieDelta,
      weeklyWeightChangeKg,
      estimatedWeeks,
      targetDate,
      forecastCurve,
      macroPlan,
      actionPlan,
      warnings,
    };
  }

  private validateInput(input: HealthCalculationInput): void {
    if (!input || typeof input !== 'object') {
      throw new BadRequestException({
        code: 'INVALID_ASSESSMENT_INPUT',
        message: 'Assessment input payload is required.',
      });
    }

    if (!Object.values(Gender).includes(input.gender)) {
      throw new BadRequestException({
        code: 'INVALID_GENDER',
        message: 'Invalid or missing gender value.',
      });
    }

    if (!Object.values(FitnessGoal).includes(input.goal)) {
      throw new BadRequestException({
        code: 'INVALID_GOAL',
        message: 'Invalid or missing fitness goal value.',
      });
    }

    if (!Object.values(ExerciseFrequency).includes(input.exerciseFrequency)) {
      throw new BadRequestException({
        code: 'INVALID_EXERCISE_FREQUENCY',
        message: 'Invalid or missing exercise frequency value.',
      });
    }

    this.assertFiniteInRange(
      input.age,
      METRIC_BOUNDS.AGE_MIN,
      METRIC_BOUNDS.AGE_MAX,
      'age',
      true,
    );
    this.assertFiniteInRange(
      input.heightCm,
      METRIC_BOUNDS.HEIGHT_CM_MIN,
      METRIC_BOUNDS.HEIGHT_CM_MAX,
      'heightCm',
    );
    this.assertFiniteInRange(
      input.weightKg,
      METRIC_BOUNDS.WEIGHT_KG_MIN,
      METRIC_BOUNDS.WEIGHT_KG_MAX,
      'weightKg',
    );
    this.assertFiniteInRange(
      input.targetWeightKg,
      METRIC_BOUNDS.TARGET_WEIGHT_KG_MIN,
      METRIC_BOUNDS.TARGET_WEIGHT_KG_MAX,
      'targetWeightKg',
    );
  }

  private assertFiniteInRange(
    value: number,
    min: number,
    max: number,
    field: string,
    mustBeInteger = false,
  ): void {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new BadRequestException({
        code: 'INVALID_METRIC_VALUE',
        message: `Field '${field}' must be a valid finite number.`,
      });
    }
    if (mustBeInteger && !Number.isInteger(value)) {
      throw new BadRequestException({
        code: 'INVALID_METRIC_VALUE',
        message: `Field '${field}' must be an integer.`,
      });
    }
    if (value < min || value > max) {
      throw new BadRequestException({
        code: 'METRIC_OUT_OF_RANGE',
        message: `Field '${field}' must be between ${min} and ${max}. Received: ${value}.`,
      });
    }
  }

  private classifyBmi(bmi: number): BmiCategory {
    if (bmi < 18.5) return BmiCategory.UNDERWEIGHT;
    if (bmi < 25) return BmiCategory.NORMAL;
    if (bmi < 30) return BmiCategory.OVERWEIGHT;
    return BmiCategory.OBESE;
  }

  private buildForecastCurve(
    startWeightKg: number,
    targetWeightKg: number,
    totalWeeks: number,
    baseDate: Date,
  ): ForecastPoint[] {
    const points: ForecastPoint[] = [];
    const totalDelta = targetWeightKg - startWeightKg;

    // Sample weekly up to 16 points, or evenly spaced checkpoints for longer journeys
    const step = totalWeeks <= 16 ? 1 : Math.ceil(totalWeeks / 16);
    const weeks = new Set<number>([0, totalWeeks]);
    for (let w = step; w < totalWeeks; w += step) {
      weeks.add(w);
    }

    const sortedWeeks = Array.from(weeks).sort((a, b) => a - b);
    const midpointWeek = sortedWeeks[Math.floor(sortedWeeks.length / 2)];

    for (const week of sortedWeeks) {
      const progress = totalWeeks === 0 ? 1 : week / totalWeeks;
      // Mild physiological ease-out curve (slightly faster initial adaptation)
      const eased = 1 - Math.pow(1 - progress, 1.15);
      const projectedWeightKg =
        week === 0
          ? this.roundTo(startWeightKg, 1)
          : week === totalWeeks
            ? this.roundTo(targetWeightKg, 1)
            : this.roundTo(startWeightKg + totalDelta * eased, 1);

      const pointDate = new Date(
        baseDate.getTime() + week * 7 * 24 * 60 * 60 * 1000,
      );

      let milestone: string | undefined;
      if (week === 0) milestone = 'Starting Baseline';
      else if (week === totalWeeks) milestone = 'Target Goal Reached';
      else if (week === midpointWeek && totalWeeks >= 4)
        milestone = 'Halfway Momentum';

      points.push({
        week,
        date: pointDate.toISOString().slice(0, 10),
        projectedWeightKg,
        ...(milestone ? { milestone } : {}),
      });
    }

    return points;
  }

  private buildMacroPlan(
    calories: number,
    weightKg: number,
    goal: FitnessGoal,
  ): MacroPlan {
    const proteinRatio =
      goal === FitnessGoal.BUILD_MUSCLE
        ? 0.32
        : goal === FitnessGoal.LOSE_WEIGHT
          ? 0.3
          : 0.25;
    const fatRatio = 0.28;
    const carbsRatio = 1 - proteinRatio - fatRatio;

    const proteinGrams = Math.round((calories * proteinRatio) / 4);
    const fatGrams = Math.round((calories * fatRatio) / 9);
    const carbsGrams = Math.round((calories * carbsRatio) / 4);
    const waterLiters = this.roundTo(Math.max(1.8, Math.min(4.0, weightKg * 0.033)), 1);

    return {
      proteinGrams,
      carbsGrams,
      fatGrams,
      waterLiters,
    };
  }

  private buildActionPlan(
    goal: FitnessGoal,
    exerciseFrequency: ExerciseFrequency,
    bmiCategory: BmiCategory,
  ): ActionPlan {
    const workoutMap: Record<ExerciseFrequency, number> = {
      SEDENTARY: 3,
      LIGHT: 3,
      MODERATE: 4,
      ACTIVE: 5,
      ATHLETE: 5,
    };

    const focusByGoal: Record<FitnessGoal, string[]> = {
      LOSE_WEIGHT: [
        'Low-impact Pilates & Zone-2 metabolic conditioning',
        'High-protein satiety-focused meal timing',
        'Daily NEAT step target (7,500–9,000 steps)',
      ],
      BUILD_MUSCLE: [
        'Progressive resistance training (45 min sessions)',
        'Post-workout protein & complex carb replenishment',
        'Core stability & mobility priming',
      ],
      IMPROVE_FITNESS: [
        'Cardiovascular endurance + functional Pilates flow',
        'Balanced energy fueling around training windows',
        'Weekly stamina & flexibility progression',
      ],
      MAINTAIN_HEALTH: [
        'Consistent 30-min movement & posture routines',
        'Whole-food Mediterranean-style macro balance',
        'Stress regulation & sleep hygiene tracking',
      ],
    };

    const nutritionTips = [
      'Anchor every meal with 25–35g lean protein to stabilize hunger.',
      'Hydrate with 300ml water 15 minutes before main meals.',
      bmiCategory === BmiCategory.UNDERWEIGHT
        ? 'Add nutrient-dense calorie boosters like nuts, avocado, and olive oil.'
        : 'Prioritize fiber-rich vegetables to keep energy steady in a deficit.',
    ];

    const recoveryTips = [
      'Aim for 7.5–8 hours of consistent sleep to optimize cortisol and recovery.',
      'Schedule 1–2 active recovery mobility sessions every week.',
    ];

    return {
      weeklyWorkouts: workoutMap[exerciseFrequency],
      focusAreas: focusByGoal[goal],
      nutritionTips,
      recoveryTips,
    };
  }

  private roundTo(value: number, decimals: number): number {
    const factor = Math.pow(10, decimals);
    return Math.round(value * factor) / factor;
  }
}
