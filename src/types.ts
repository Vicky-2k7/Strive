// ---------------------------------------------------------------------------
// Anatomy and exercise reference data types
// ---------------------------------------------------------------------------
export type Region =
  | 'head-neck' | 'chest' | 'back' | 'shoulders' | 'upper-arms'
  | 'forearms' | 'core' | 'hips-glutes' | 'quadriceps' | 'hamstrings' | 'lower-legs';

export type Layer = 'superficial' | 'deep';
export type Shape = 'ellipsoid' | 'capsule' | 'box';

export interface MusclePart {
  shape: Shape;
  pos: [number, number, number];
  scale: [number, number, number];
  rot?: [number, number, number];
  side?: 'left' | 'right' | 'both';
}

export interface Muscle {
  id: string;
  name: string;
  common: string;
  region: Region;
  group: string;
  layer: Layer;
  bilateral: boolean;
  part?: 'head' | 'region' | 'tendon';
  simple: string;
  origin: string;
  insertion: string;
  actions: string[];
  joints: string[];
  innervation?: string;
  synergists: string[];
  antagonists: string[];
  everyday: string;
  mistakes: string[];
  parts3d: MusclePart[];
  femaleAdjust?: { yScale?: number; chest?: boolean };
}

export type Equipment =
  | 'dumbbell' | 'barbell' | 'ez-bar' | 'plates' | 'bench' | 'cable' | 'machine'
  | 'smith' | 'band' | 'pullup-bar' | 'kettlebell' | 'leg-press' | 'bodyweight' | 'treadmill' | 'bike';

export type Difficulty = 1 | 2 | 3;

export type Pattern =
  | 'press_flat' | 'press_incline' | 'press_decline' | 'press_oh' | 'press_machine' | 'fly' | 'cable_fly'
  | 'pushup' | 'dip' | 'pullover' | 'curl' | 'hammer_curl' | 'preacher_curl'
  | 'pullup' | 'pulldown' | 'straight_arm_pulldown' | 'row_barbell' | 'row_db' | 'row_cable'
  | 'face_pull' | 'reverse_fly' | 'shrug' | 'deadlift' | 'rdl' | 'back_extension'
  | 'lateral_raise' | 'front_raise' | 'squat_barbell' | 'squat_goblet' | 'leg_press' | 'leg_extension'
  | 'leg_curl_seated' | 'leg_curl_lying' | 'lunge' | 'bulgarian' | 'step_up'
  | 'hip_thrust' | 'glute_bridge' | 'abduction' | 'adduction' | 'kickback'
  | 'calf_raise_standing' | 'calf_raise_seated' | 'tibialis_raise'
  | 'crunch' | 'reverse_crunch' | 'leg_raise_hanging' | 'leg_raise_lying' | 'plank' | 'side_plank'
  | 'dead_bug' | 'ab_wheel' | 'pallof' | 'woodchop' | 'mountain_climber' | 'carry'
  | 'pushdown' | 'overhead_triceps' | 'skullcrusher' | 'kickback_triceps'
  | 'wrist_curl' | 'reverse_wrist_curl' | 'hang' | 'kettlebell_swing' | 'burpee' | 'sled_push'
  | 'external_rotation' | 'wall_slide' | 'standing_leg_curl' | 'nordic' | 'glute_ham_raise' | 'sled_pull'
  | 'cardio' | 'mobility' | 'jump' | 'agility' | 'shadowbox' | 'bag' | 'medicine_ball';

export interface Exercise {
  id: string;
  name: string;
  alt?: string[];
  equipment: Equipment[];
  difficulty: Difficulty;
  category: 'compound' | 'isolation' | 'cardio' | 'mobility';
  pattern: Pattern;
  primary: string[];
  secondary: string[];
  stabilizers?: string[];
  location: ('gym' | 'home' | 'outdoor')[];
  description: string;
  setup: string;
  execution: string;
  breathing: string;
  mistakes: string[];
  safety: string;
  setsReps: string;
  rest: string;
  beginnerAlt?: string;
  advancedAlt?: string;
  substitution?: string;
  phases: string[];
  /** Search aliases and common names. */
  aliases?: string[];
  /** How the exercise is logged. */
  loggingType?: 'weight_reps' | 'reps' | 'duration' | 'distance_duration';
  unilateral?: boolean;
  objectives?: string[];
  methodologies?: string[];
  progressionIds?: string[];
  regressionIds?: string[];
  alternativeIds?: string[];
  commonMistakes?: string[];
  safetyNotes?: string;
  progressionNote?: string;
  regressionNote?: string;
}

// ---------------------------------------------------------------------------
// User profile and settings
// ---------------------------------------------------------------------------
export type Experience = 'never' | 'under6m' | '6to12m' | '1to2y' | '2to5y' | '5plus';

export interface Limitation {
  id: string;
  label: string;
  region: Region;
}

export interface Profile {
  name: string;
  age?: number | null;
  gender?: 'male' | 'female' | 'other' | null;
  anatomyModel: 'male' | 'female';
  heightCm?: number | null;
  weightKg?: number | null;
  targetWeightKg?: number | null;
  units: 'metric' | 'imperial';
  experience: Experience;
  primaryGoal: string;
  secondaryGoals: string[];
  environment: string;
  equipment: Equipment[];
  daysPerWeek: number;
  sessionMinutes: number;
  preferredDays: number[];
  preferredTime: string;
  limitations: string[];
  dietPreference: string;
  foodRestrictions: string[];
  nutritionBudgetInr?: number | null;
  cookingEquipment: string;
  hostelMeals: boolean;
  gymPreference: string;
  onboarded?: boolean;
  /** Fitness objective (separate from training methodology). */
  objectiveId?: string;
  secondaryObjectiveIds?: string[];
  /** Selected training methodology id from the programme catalogue. */
  methodologyId?: string;
  priorityMuscles?: string[];
  dislikedExercises?: string[];
  activityLevel?: string;
  livingArrangement?: string;
  allergies?: string[];
}

export interface PrivacySettings {
  shareActivity: boolean;
  profileVisible: boolean;
  shareWeight: false;
  sharePhotos: false;
}

export interface NotificationSettings {
  buddy: boolean;
  challenges: boolean;
  billing: boolean;
  records: boolean;
  reports: boolean;
  reminders: boolean;
}

export interface UserSettings {
  theme: 'dark' | 'light';
  privacy: PrivacySettings;
  notifications: NotificationSettings;
}

// ---------------------------------------------------------------------------
// Plan, workout and tracking records
// ---------------------------------------------------------------------------
export interface ProgramExercise {
  exerciseId: string;
  sets: number;
  reps: string;
  restSec: number;
  flagged?: boolean;
  /** Target effort, for example RPE 7 or 2 reps in reserve. */
  intensity?: string;
  /** What the reps number counts: repetitions, minutes or metres. */
  measure?: 'reps' | 'minutes' | 'metres';
  /** Alternative exercise ids for this slot. */
  alternatives?: string[];
  /** How to add load over weeks. */
  progression?: string;
}

export interface ProgramDay {
  id: string;
  name: string;
  focus: string;
  exercises: ProgramExercise[];
  /** Session warm-up checklist. */
  warmup?: string[];
  /** Session cool-down checklist. */
  cooldown?: string[];
}

export interface Program {
  id: string;
  name: string;
  split: string;
  goal: string;
  days: ProgramDay[];
  createdAt: string;
  /** Weekday indices (0 = Monday ... 6 = Sunday) that hold training days, in order. */
  schedule: number[];
  restDays?: number[];
  updatedAt?: string;
  methodologyId?: string;
  objectiveId?: string;
  /** Active week variant. */
  week?: 'A' | 'B';
  /** Both weekly variations. days always mirrors the active week. */
  weeks?: { A: ProgramDay[]; B: ProgramDay[] };
}

export interface SetLog {
  id: string;
  setIndex: number;
  weightKg: number;
  reps: number;
  rpe?: number | null;
  done: boolean;
}

export type ExerciseStatus = 'completed' | 'partial' | 'skipped' | 'replaced' | 'pending';

export interface SessionExerciseDoc {
  id: string;
  exerciseId: string;
  position: number;
  status: ExerciseStatus;
  skipReason?: string;
  replacedFrom?: string;
  note?: string;
  sets: SetLog[];
}

export interface SessionDoc {
  id: string;
  programDayId?: string;
  name: string;
  startedAt: string;
  finishedAt?: string;
  durationMin?: number;
  notes?: string;
  sessionRpe?: number;
  status: 'completed' | 'partial' | 'abandoned';
  exercises: SessionExerciseDoc[];
}

export interface BodyWeightLog { id: string; date: string; weightKg: number; note?: string }
export interface Measurement { id: string; date: string; chest?: number; waist?: number; hips?: number; arm?: number; thigh?: number; calf?: number; shoulders?: number; notes?: string }
export interface PhotoMeta { id: string; date: string; label?: string; mime: string }
export type MealKey = 'breakfast' | 'lunch' | 'snack' | 'preworkout' | 'postworkout' | 'dinner' | 'other';
export interface NutritionLog {
  id: string; date: string; meal: string; foodId?: string; name: string; qty: number; calories: number; proteinG: number; carbsG: number; fatG: number; costInr?: number;
  servingLabel?: string; servingQty?: number; grams?: number; fiberG?: number | null; sugarG?: number | null; satFatG?: number | null; sodiumMg?: number | null;
  source?: string; manual?: boolean; macrosKnown?: boolean; mealTime?: string; note?: string;
}
export interface FoodServing { label: string; unit: string; grams: number }
export interface FoodNutrients { kcal: number; proteinG: number; carbsG: number; fatG: number; fiberG?: number | null; sugarG?: number | null; satFatG?: number | null; sodiumMg?: number | null }
export interface FoodItem {
  id: string; name: string; category: string; brand?: string; veg: boolean; vegan: boolean; egg?: boolean;
  servings: FoodServing[]; per100: FoodNutrients; pricePer100g: number; tags: string[]; source: string;
  custom?: boolean; createdAt?: string;
  aliases?: string[];
  common?: boolean;
}
export interface CustomFood {
  id: string; name: string; brand?: string; category: string; servingLabel: string; servingGrams: number; per100: FoodNutrients; createdAt?: string;
}
export interface RecipeIngredient {
  foodId?: string; name: string; qty: number; unit: string; grams: number; calories: number; proteinG: number; carbsG: number; fatG: number; fiberG?: number | null; sugarG?: number | null; satFatG?: number | null; sodiumMg?: number | null;
}
export interface Recipe { id: string; name: string; servings: number; ingredients: RecipeIngredient[]; createdAt?: string; updatedAt?: string }
export interface SavedMeal { id: string; name: string; meal: string; items: Partial<NutritionLog>[]; createdAt?: string }
export interface NutritionTargets { calories?: number | null; proteinG?: number | null; carbsG?: number | null; fatG?: number | null; fiberG?: number | null; waterMl?: number | null }
export interface FoodFavorite { key: string; name: string }
export interface RecoveryLog { id: string; date: string; sleepHours?: number; sleepQuality?: number; soreness?: number; fatigue?: number; notes?: string }

export interface AppUser { id: string; email: string | null; username: string; name: string; isGuest: boolean; isOwner?: boolean; createdAt?: string }
export interface PersonLite { id: string; username: string; name: string }
export interface ActivityItem { id: string; userId: string; username: string; name: string; type: string; text: string; createdAt: string }
export interface Challenge {
  id: string;
  ownerId: string;
  name: string;
  type: 'consistency' | 'workouts' | 'strength_pct' | 'muscle_coverage' | 'routine';
  description?: string;
  startDate: string;
  endDate: string;
  rules: { targetWorkouts?: number; routine?: string[]; description?: string };
  isPrivate: boolean;
  createdAt?: string;
  participants: string[];
}
export interface ChallengeRankRow { userId: string; username: string; name: string; isMe: boolean; score: number; workouts: number; consistencyPct: number; improvementPct: number; coveragePct: number }
export interface NotificationItem { id: string; type: string; title: string; body: string; readAt?: string | null; createdAt: string }
export type AccessMode = 'open' | 'freemium' | 'testing';
export interface Entitlement {
  plan: 'free' | 'pro'; active: boolean; source?: string | null; currentPeriodEnd?: string | null;
  mode?: AccessMode; simulated?: boolean; features?: Record<string, boolean>; adsEnabled?: boolean; trialDays?: number; isOwner?: boolean;
  limits?: { buddies: number | null; routines: number | null };
}
export interface Pricing { currency: string; monthlyInr: number; yearlyInr: number; note: string; trialDays?: number }
export interface FeatureDef { key: string; label: string; tier: 'free' | 'pro' }
export interface AccessInfo {
  mode: AccessMode; configuredMode: AccessMode; monetizationEnabled: boolean; adsEnabled: boolean; trialDays: number; announcement: string; features: FeatureDef[];
}
export interface AdminOverview {
  config: { accessMode: AccessMode; effectiveMode: AccessMode; monetizationEnabled: boolean; adsEnabled: boolean; trialDays: number; featureTiers: Record<string, 'free' | 'pro'>; announcement: string; simulation: Record<string, string>; features: { key: string; label: string }[]; pricing: { monthlyInr: number; yearlyInr: number; trialDays: number; currency: string } };
  stats: { usersTotal: number; guests: number; registered: number; newUsers30d: number; activeUsers7d: number; activeUsers30d: number; workoutsTotal: number; workouts7d: number; workoutsPerActiveUser7d: number; returningPct: number | null; proSubscribers: number; mode: AccessMode };
  usage: { feature: string; uses: number; users: number }[];
  ai: { requests: number; costInr: number; note: string };
  feedback: { total: number; open: number; recent: { id: string; user_id: string | null; name: string | null; contact: string | null; category: string; message: string; status: string; created_at: string; username?: string | null }[] };
  promos: { id: string; code: string; plan: string; days: number; maxUses: number; uses: number; active: boolean; createdAt: string }[];
  users: { id: string; username: string; name: string; email: string | null; role: string; isGuest: boolean; createdAt: string }[];
}
export interface LeaderRow { id: string; username: string; name: string; isMe: boolean; score: number; workouts: number; expected: number; consistencyPct: number; improvementPct: number; coveragePct: number }

export interface MealPlanItem { name: string; qty: number; unit: string; grams: number; calories: number; proteinG: number; carbsG: number; fatG: number; costInr: number; label?: string }
export interface MealPlanMeal { slot: MealKey | string; provided: boolean; note?: string; items: MealPlanItem[]; calories: number; proteinG: number; costInr: number }
export interface MealPlanDay { day: number; meals: MealPlanMeal[] }
export interface MealPlanResult {
  days: number;
  dailyBudgetInr: number;
  monthlyBudgetInr: number;
  targets: { calories: number; proteinG: number; carbsG: number; fatG: number; fiberG?: number; waterMl?: number | null };
  coverage: { proteinG: number; calories: number; carbsG?: number; fatG?: number };
  shortfall: { proteinGapG: number; note: string } | null;
  items: { id: string; name: string; unit: string; qtyPerDay: number; proteinG: number; calories: number; costPerDay: number; monthlyCost: number; veg: boolean; category?: string }[];
  monthlyCost: number;
  withinBudget: boolean;
  mealIdeas: string[];
  note: string;
  estimates?: { bmr: number | null; tdee: number | null; completeProfile: boolean };
  diet?: string; hostelMeals?: boolean; mealsProvided?: string[]; cooking?: string;
  schedule?: MealPlanDay[];
  groceryList?: { name: string; qty: number; unit: string; weeklyGrams: number; weeklyCostInr: number; category?: string }[];
  swaps?: { from: string; to: string; nutritionNote: string; estimatedCostNote: string }[];
}
