import { ExerciseFrequency, Gender } from '@prisma/client';

export const REQUIRED_ASSESSMENT_STEPS = [
  'gender',
  'goal',
  'body_metrics',
  'exercise_frequency',
] as const;

export const ALL_ASSESSMENT_STEPS = [
  ...REQUIRED_ASSESSMENT_STEPS,
  'lifestyle',
] as const;

export type RequiredAssessmentStep = (typeof REQUIRED_ASSESSMENT_STEPS)[number];
export type AssessmentStepKey = (typeof ALL_ASSESSMENT_STEPS)[number];

export const METRIC_BOUNDS = {
  AGE_MIN: 14,
  AGE_MAX: 100,
  HEIGHT_CM_MIN: 100,
  HEIGHT_CM_MAX: 250,
  WEIGHT_KG_MIN: 30,
  WEIGHT_KG_MAX: 300,
  TARGET_WEIGHT_KG_MIN: 30,
  TARGET_WEIGHT_KG_MAX: 250,
  MIN_SAFE_TARGET_BMI: 16.5,
  MAX_SAFE_TARGET_BMI: 40,
  MAX_SAFE_CALORIES: 4500,
  MAX_PROJECTION_WEEKS: 104,
} as const;

export const ACTIVITY_MULTIPLIERS: Record<ExerciseFrequency, number> = {
  SEDENTARY: 1.2,
  LIGHT: 1.375,
  MODERATE: 1.55,
  ACTIVE: 1.725,
  ATHLETE: 1.9,
};

export const MIN_SAFE_CALORIES: Record<Gender, number> = {
  FEMALE: 1200,
  MALE: 1500,
  NON_BINARY: 1350,
};

export const SUBSCRIPTION_PLANS: Record<
  string,
  { code: string; name: string; amountCents: number; durationDays: number }
> = {
  monthly_pro: {
    code: 'monthly_pro',
    name: 'VitalPath Pro Monthly',
    amountCents: 1999,
    durationDays: 30,
  },
  quarterly_pro: {
    code: 'quarterly_pro',
    name: 'VitalPath Pro Quarterly',
    amountCents: 3999,
    durationDays: 90,
  },
  annual_pro: {
    code: 'annual_pro',
    name: 'VitalPath Pro Annual',
    amountCents: 7999,
    durationDays: 365,
  },
};
