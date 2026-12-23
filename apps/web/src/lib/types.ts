export type SubscriptionStatus = 'FREE' | 'ACTIVE' | 'EXPIRED' | 'CANCELED';
export type Gender = 'FEMALE' | 'MALE' | 'NON_BINARY';
export type FitnessGoal =
  | 'LOSE_WEIGHT'
  | 'BUILD_MUSCLE'
  | 'IMPROVE_FITNESS'
  | 'MAINTAIN_HEALTH';
export type ExerciseFrequency =
  | 'SEDENTARY'
  | 'LIGHT'
  | 'MODERATE'
  | 'ACTIVE'
  | 'ATHLETE';

export interface ApiSuccessEnvelope<T> {
  success: true;
  data: T;
  meta: { timestamp: string };
}

export interface ApiErrorEnvelope {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
    timestamp: string;
    path: string;
  };
}

export interface SessionState {
  sessionId: string;
  userId: string;
  anonymousToken: string;
  email: string | null;
  status: 'IN_PROGRESS' | 'COMPLETED';
  subscriptionStatus: SubscriptionStatus;
  currentStep: string;
  nextStep: string;
  completedSteps: string[];
  missingRequiredSteps: string[];
  progressPercent: number;
  version: number;
  hasResult: boolean;
  resumed?: boolean;
  answers: {
    gender: Gender | null;
    goal: FitnessGoal | null;
    age: number | null;
    heightCm: number | null;
    weightKg: number | null;
    targetWeightKg: number | null;
    exerciseFrequency: ExerciseFrequency | null;
    extraMetadata: Record<string, unknown> | null;
  };
  stepRevisions: Record<string, number>;
  startedAt: string;
  completedAt: string | null;
  updatedAt: string;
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

export interface PaywallPlan {
  code: string;
  name: string;
  amountCents: number;
  durationDays: number;
}

export interface RedactedAssessmentResult {
  sessionId: string;
  subscriptionStatus: SubscriptionStatus;
  isLocked: true;
  calculatedAt: string;
  summary: {
    bmi: number;
    bmiCategory: string;
    recommendedCaloriesRange: { min: number; max: number };
    estimatedWeeksPreview: string;
    currentWeightKg: number | null;
    targetWeightKg: number | null;
  };
  warnings: string[];
  paywall: {
    title: string;
    message: string;
    lockedFeatures: string[];
    plans: PaywallPlan[];
  };
}

export interface FullAssessmentResult {
  sessionId: string;
  subscriptionStatus: 'ACTIVE';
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
  | RedactedAssessmentResult
  | FullAssessmentResult;

export interface PayResponse {
  transactionId: string;
  sessionId: string;
  userId: string;
  planCode: string;
  amountCents: number;
  currency: string;
  paymentStatus: string;
  subscriptionStatus: SubscriptionStatus;
  expiresAt: string | null;
  paidAt: string;
  idempotentReplay: boolean;
}
