import type { Equipment, Exercise, Experience, Limitation } from '../types';
import { EXERCISES_A } from './exercisesA';
import { EXERCISES_B } from './exercisesB';
import { EXERCISES_C } from './exercisesC';
import { EXERCISES_D } from './exercisesD';
import { enrichExercises } from './exerciseEnrichment';
import { MUSCLES, MUSCLE_BY_ID } from './muscles';

export const EXERCISES: Exercise[] = enrichExercises([...EXERCISES_A, ...EXERCISES_B, ...EXERCISES_C, ...EXERCISES_D]);
export const EXERCISE_BY_ID: Record<string, Exercise> = Object.fromEntries(EXERCISES.map((e) => [e.id, e]));

export const GROUP_ALIASES: Record<string, string[]> = {
  quadriceps: ['rectus_femoris', 'vastus_lateralis', 'vastus_medialis', 'vastus_intermedius'],
  hamstrings: ['biceps_femoris', 'semitendinosus', 'semimembranosus'],
  calves: ['gastrocnemius_medial', 'gastrocnemius_lateral', 'soleus'],
  glutes: ['gluteus_maximus', 'gluteus_medius', 'gluteus_minimus'],
};

// Region names used by the Train library chips (chest, back, ...) expand to every muscle in that region.
const REGION_MUSCLE_IDS: Record<string, string[]> = {};
for (const m of MUSCLES) (REGION_MUSCLE_IDS[m.region] ??= []).push(m.id);

export function expandMuscle(id: string): string[] {
  return GROUP_ALIASES[id] ?? REGION_MUSCLE_IDS[id] ?? [id];
}

export type MuscleRole = 'primary' | 'secondary' | 'stabilizer';

export function exercisesForMuscle(muscleId: string): { exercise: Exercise; role: MuscleRole }[] {
  const targets = new Set(expandMuscle(muscleId));
  const matches = (list: string[] | undefined) => !!list?.some((m) => expandMuscle(m).some((id) => targets.has(id)));
  const out: { exercise: Exercise; role: MuscleRole }[] = [];
  for (const ex of EXERCISES) {
    if (matches(ex.primary)) out.push({ exercise: ex, role: 'primary' });
    else if (matches(ex.secondary)) out.push({ exercise: ex, role: 'secondary' });
    else if (matches(ex.stabilizers)) out.push({ exercise: ex, role: 'stabilizer' });
  }
  return out;
}

export interface ExerciseFilter {
  q?: string;
  muscle?: string;
  region?: string;
  equipment?: Equipment[];
  difficulty?: number;
  goal?: string;
  category?: string;
  saved?: boolean;
  savedIds?: string[];
}

export function filterExercises(f: ExerciseFilter): Exercise[] {
  const q = f.q?.trim().toLowerCase();
  return EXERCISES.filter((e) => {
    if (q && !e.name.toLowerCase().includes(q) && !e.aliases?.some((a) => a.includes(q) || a.includes(q.replace(/s$/, '')))) return false;
    if (f.muscle && !exercisesForMuscle(f.muscle).some((x) => x.exercise.id === e.id)) return false;
    if (f.equipment && f.equipment.length > 0 && !e.equipment.some((eq) => f.equipment!.includes(eq)) && !e.equipment.includes('bodyweight')) return false;
    if (f.difficulty && e.difficulty > f.difficulty) return false;
    if (f.category && e.category !== f.category) return false;
    if (f.saved && !(f.savedIds ?? []).includes(e.id)) return false;
    return true;
  });
}

/** Validate that every muscle reference points to a known muscle or group alias. */
export function validateCatalogue(): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  for (const ex of EXERCISES) {
    if (ids.has(ex.id)) problems.push(`Duplicate exercise id: ${ex.id}`);
    ids.add(ex.id);
    for (const m of [...ex.primary, ...ex.secondary, ...(ex.stabilizers ?? [])]) {
      if (!MUSCLE_BY_ID[m] && !GROUP_ALIASES[m]) problems.push(`${ex.id}: unknown muscle "${m}"`);
    }
    if (!ex.phases || ex.phases.length < 3) problems.push(`${ex.id}: phases missing`);
  }
  return problems;
}

// ---------------------------------------------------------------------------
export const EXPERIENCE_LABELS: Record<Experience, string> = {
  never: 'Never trained before',
  under6m: 'Less than 6 months',
  '6to12m': '6–12 months',
  '1to2y': '1–2 years',
  '2to5y': '2–5 years',
  '5plus': 'More than 5 years',
};

export const GOALS: { id: string; label: string; why: string }[] = [
  { id: 'muscle-gain', label: 'Muscle gain', why: 'Build muscle size with moderate-to-high volume and progressive overload, plus a small calorie surplus.' },
  { id: 'lean-bulk', label: 'Lean bulking', why: 'Build muscle slowly with a small surplus to limit fat gain.' },
  { id: 'fat-loss', label: 'Fat loss', why: 'Keep muscle while losing fat with resistance training, a small calorie deficit and daily movement.' },
  { id: 'weight-loss', label: 'Weight loss', why: 'Reduce body weight steadily with sustainable habits, strength work and cardio.' },
  { id: 'recomposition', label: 'Body recomposition', why: 'Build muscle and lose fat at the same time. Progress is slower but visible over months.' },
  { id: 'strength', label: 'Strength development', why: 'Get stronger in key lifts with heavier sets, lower reps and longer rests.' },
  { id: 'general-fitness', label: 'General fitness', why: 'Improve strength, stamina and mobility with balanced training.' },
  { id: 'athletic', label: 'Athletic performance', why: 'Train power, speed and overall strength for sport.' },
  { id: 'endurance', label: 'Endurance improvement', why: 'Improve stamina with cardio and higher-rep resistance work.' },
  { id: 'mobility', label: 'Improved mobility', why: 'Improve joint range and control with mobility drills and full-range strength work.' },
  { id: 'core', label: 'Core strength', why: 'Build steady, strong abs and trunk control.' },
  { id: 'abs', label: 'Visible abdominal definition', why: 'Train the abs and lower body fat. The number of visible ab segments depends partly on genetics, the shape of your rectus abdominis and where your body stores fat. No program can guarantee a specific number of segments.' },
  { id: 'maintenance', label: 'Maintenance', why: 'Keep your current strength and body composition with steady training.' },
];

export const EXPERIENCE_ORDER: Experience[] = ['never', 'under6m', '6to12m', '1to2y', '2to5y', '5plus'];

export const EQUIPMENT_OPTIONS: { id: Equipment; label: string; home?: boolean }[] = [
  { id: 'bodyweight', label: 'Body weight only', home: true },
  { id: 'dumbbell', label: 'Dumbbells', home: true },
  { id: 'barbell', label: 'Barbells' },
  { id: 'ez-bar', label: 'EZ bar' },
  { id: 'plates', label: 'Weight plates' },
  { id: 'bench', label: 'Adjustable bench', home: true },
  { id: 'cable', label: 'Cable machine' },
  { id: 'machine', label: 'Gym machines' },
  { id: 'smith', label: 'Smith machine' },
  { id: 'leg-press', label: 'Leg press machine' },
  { id: 'band', label: 'Resistance bands', home: true },
  { id: 'pullup-bar', label: 'Pull-up bar', home: true },
  { id: 'kettlebell', label: 'Kettlebells', home: true },
];

export const LIMITATIONS: Limitation[] = [
  { id: 'shoulder', label: 'Shoulder discomfort', region: 'shoulders' },
  { id: 'elbow', label: 'Elbow discomfort', region: 'upper-arms' },
  { id: 'wrist', label: 'Wrist discomfort', region: 'forearms' },
  { id: 'neck', label: 'Neck discomfort', region: 'head-neck' },
  { id: 'upper-back', label: 'Upper-back discomfort', region: 'back' },
  { id: 'lower-back', label: 'Lower-back discomfort', region: 'core' },
  { id: 'hip', label: 'Hip discomfort', region: 'hips-glutes' },
  { id: 'knee', label: 'Knee discomfort', region: 'quadriceps' },
  { id: 'ankle', label: 'Ankle discomfort', region: 'lower-legs' },
];

/** Muscles linked to each limitation. Used to flag exercises that may need extra care. */
export const LIMITATION_MUSCLES: Record<string, string[]> = {
  shoulder: ['deltoid_anterior', 'deltoid_lateral', 'deltoid_posterior', 'supraspinatus', 'infraspinatus', 'pectoralis_major'],
  elbow: ['biceps_brachii', 'brachialis', 'triceps_brachii', 'brachioradialis'],
  wrist: ['forearm_flexors', 'forearm_extensors', 'brachioradialis'],
  neck: ['sternocleidomastoid', 'levator_scapulae', 'trapezius'],
  'upper-back': ['rhomboid_major', 'trapezius', 'latissimus_dorsi'],
  'lower-back': ['erector_spinae', 'quadratus_lumborum', 'gluteus_maximus', 'biceps_femoris'],
  hip: ['iliopsoas', 'gluteus_medius', 'gluteus_maximus', 'hip_adductors', 'piriformis'],
  knee: ['quadriceps', 'hamstrings', 'gastrocnemius_medial', 'rectus_femoris'],
  ankle: ['gastrocnemius_medial', 'gastrocnemius_lateral', 'soleus', 'tibialis_anterior'],
};

export const SAFE_ALTERNATIVES: Record<string, string[]> = {
  shoulder: ['cable_external_rotation', 'band_external_rotation', 'wall_slide', 'pec_deck', 'machine_chest_press'],
  elbow: ['machine_preacher_curl', 'hammer_curl', 'cable_pushdown'],
  wrist: ['band_external_rotation', 'machine_chest_press', 'plank'],
  neck: ['machine_chest_press', 'seated_cable_row', 'face_pull'],
  'upper-back': ['face_pull', 'chest_supported_row', 'reverse_pec_deck'],
  'lower-back': ['chest_supported_row', 'leg_press', 'glute_bridge', 'machine_row'],
  hip: ['glute_bridge', 'hip_abduction_machine', 'leg_extension'],
  knee: ['leg_curl_lying', 'glute_bridge', 'hip_abduction_machine', 'leg_extension'],
  ankle: ['tibialis_raise', 'seated_calf_raise', 'plank'],
};

export const SKIP_REASONS: { id: string; label: string }[] = [
  { id: 'time', label: 'Not enough time' },
  { id: 'motivation', label: 'Low motivation' },
  { id: 'fatigue', label: 'Tired or fatigued' },
  { id: 'sleep', label: 'Poor sleep' },
  { id: 'injury', label: 'Injury or discomfort' },
  { id: 'study', label: 'Study or school work' },
  { id: 'work', label: 'Work commitments' },
  { id: 'travel', label: 'Travel' },
  { id: 'equipment', label: 'Equipment not available' },
  { id: 'anxiety', label: 'Gym anxiety' },
  { id: 'personal', label: 'Personal commitments' },
  { id: 'recovery', label: 'Planned recovery' },
  { id: 'other', label: 'Another reason' },
];

export const MOTIVATION: Record<string, string[]> = {
  calm: [
    'Consistency builds what motivation starts.',
    'A difficult day does not erase your progress.',
    'Discipline includes knowing when to recover.',
    'Small steps done often beat big steps done rarely.',
  ],
  firm: [
    'Show up. Do the work. Recover. Repeat.',
    'Progress is earned through repetition.',
    'You do not need to feel ready. You need to begin.',
    'Do the set you planned. Then do the next one.',
  ],
  intense: [
    'No more excuses.',
    'The work you skip does not disappear. It waits.',
    'Discipline is a decision you make again today.',
    'Comfort is the enemy of change. Move.',
  ],
};

export const SET_TIPS = [
  'A repetition (rep) is one complete performance of an exercise. Example: one push-up.',
  'A set is a group of reps done without a long rest. Example: 10 reps is one set.',
  'Rest time is the pause between sets. It lets your muscles recover for the next set.',
  'A compound exercise moves more than one joint. Example: a squat moves the hip, knee and ankle.',
  'An isolation exercise mainly moves one joint. Example: a biceps curl moves the elbow.',
  'Progressive overload means slowly asking more of your body over weeks. Example: add one rep or a little weight when your form stays good.',
];
