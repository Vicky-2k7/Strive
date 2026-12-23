export type Region =
  | 'head-neck' | 'chest' | 'back' | 'shoulders' | 'upper-arms'
  | 'forearms' | 'core' | 'hips-glutes' | 'quadriceps' | 'hamstrings' | 'lower-legs';

export type Layer = 'superficial' | 'deep';

export type Shape = 'ellipsoid' | 'capsule' | 'box';

export interface MusclePart {
  shape: Shape;
  pos: [number, number, number]; // x is mirrored for bilateral parts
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

export type Difficulty = 1 | 2 | 3; // beginner, intermediate, advanced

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
  | 'external_rotation' | 'wall_slide' | 'standing_leg_curl' | 'nordic' | 'glute_ham_raise' | 'sled_pull';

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
}

export type Experience = 'never' | 'under6m' | '6to12m' | '1to2y' | '2to5y' | '5plus';

export interface Limitation {
  id: string;
  label: string;
  region: Region;
}

export interface Profile {
  name: string;
  age?: number;
  gender?: 'male' | 'female' | 'other';
  anatomyModel: 'male' | 'female';
  heightCm?: number;
  weightKg?: number;
  units: 'metric' | 'imperial';
  experience: Experience;
  primaryGoal: string;
  secondaryGoals: string[];
  environment: 'commercial-gym' | 'home-gym' | 'home-nothing' | 'outdoor' | 'mixed';
  equipment: Equipment[];
  daysPerWeek: number;
  sessionMinutes: number;
  preferredTime: 'morning' | 'afternoon' | 'evening' | 'night';
  cardioPreference: string;
  limitations: string[];
  skipFrequency: 'rarely' | 'sometimes' | 'often';
  skipCauses: string[];
  motivationStyle: 'calm' | 'firm' | 'intense';
  preferredSplit: string;
}

export interface ProgramExercise {
  exerciseId: string;
  sets: number;
  reps: string;
  restSec: number;
  flagged?: boolean;
}

export interface ProgramDay {
  id: string;
  name: string;
  focus: string;
  exercises: ProgramExercise[];
}

export interface Program {
  id: string;
  name: string;
  split: string;
  goal: string;
  days: ProgramDay[];
  createdAt: string;
  restDays: number[];
}

export interface SetLog {
  weightKg: number;
  reps: number;
  done: boolean;
}

export interface SessionExercise {
  exerciseId: string;
  sets: SetLog[];
  skipped?: boolean;
  note?: string;
}

export interface WorkoutSession {
  id: string;
  programDayId?: string;
  name: string;
  startedAt: string;
  finishedAt?: string;
  exercises: SessionExercise[];
  notes?: string;
  rpe?: number;
}

export interface ActiveSession extends WorkoutSession {
  restEndsAt?: number;
  restSec?: number;
}

export interface CardioSession {
  id: string;
  type: 'treadmill-walk' | 'treadmill-jog' | 'treadmill-run' | 'incline-walk' | 'cycling' | 'outdoor-walk' | 'outdoor-run';
  minutes: number;
  distanceKm?: number;
  speed?: number;
  incline?: number;
  resistance?: number;
  effort?: number;
  heartRate?: number;
  notes?: string;
  date: string;
}

export interface Measurement {
  id: string;
  date: string;
  weightKg?: number;
  chest?: number;
  waist?: number;
  hips?: number;
  arm?: number;
  thigh?: number;
  calf?: number;
}

export interface CheckIn {
  date: string;
  trainingToday: boolean;
  energy: number;
  motivation: number;
  timeAvailable: boolean;
  discomfort: boolean;
  modifyWorkout: boolean;
}

export interface SkipEvent {
  id: string;
  date: string;
  reason: string;
}

export interface CustomWorkout {
  id: string;
  name: string;
  exercises: { exerciseId: string; sets: number; reps: string; restSec?: number }[];
}

export interface Account {
  email: string;
  name: string;
  passHash: string;
  salt: string;
}

export interface AppState {
  version: number;
  user: { name: string; email?: string; kind: 'guest' | 'account' } | null;
  profile: Profile | null;
  onboardStep: number;
  onboardDone: boolean;
  program: Program | null;
  activeSession: ActiveSession | null;
  history: WorkoutSession[];
  cardio: CardioSession[];
  measurements: Measurement[];
  checkins: CheckIn[];
  skips: SkipEvent[];
  customWorkouts: CustomWorkout[];
  savedExercises: string[];
  accounts: Account[];
  selectedDayId: string | null;
  settings: {
    depth: 'beginner' | 'advanced';
    reminderTime: string | null;
    quietHours: boolean;
    pro: boolean;
  };
}
