import type {
  Equipment, Exercise, Experience, Measurement, Profile, Program, ProgramDay, ProgramExercise, Exercise as Ex,
} from '../types';
import { EXERCISE_BY_ID, EXERCISES, LIMITATIONS, LIMITATION_MUSCLES, expandMuscle } from '../data/metadata';

// ---------------------------------------------------------------------------
// Units
// ---------------------------------------------------------------------------
export const kgToLb = (kg: number) => kg * 2.20462;
export const lbToKg = (lb: number) => lb / 2.20462;
export const cmToFeetIn = (cm: number) => {
  const totalIn = cm / 2.54;
  const ft = Math.floor(totalIn / 12);
  const inch = Math.round(totalIn - ft * 12);
  return { ft, inch };
};
export const feetInToCm = (ft: number, inch: number) => (ft * 12 + inch) * 2.54;

export function formatWeight(kg: number | undefined, units: 'metric' | 'imperial') {
  if (kg === undefined) return '—';
  return units === 'metric' ? `${Math.round(kg * 10) / 10} kg` : `${Math.round(kgToLb(kg) * 10) / 10} lb`;
}

export function formatHeight(cm: number | undefined, units: 'metric' | 'imperial') {
  if (cm === undefined) return '—';
  if (units === 'metric') return `${Math.round(cm)} cm`;
  const { ft, inch } = cmToFeetIn(cm);
  return `${ft}′ ${inch}″`;
}

// ---------------------------------------------------------------------------
// Body metrics
// ---------------------------------------------------------------------------
export interface BodyMetrics {
  bmi?: number;
  bmiCategory?: string;
  bmr?: number;
  tdee?: number;
  maintenance?: number;
  calorieRange?: [number, number];
  proteinRange?: [number, number];
  carbsRange?: [number, number];
  fatRange?: [number, number];
  waterLitres?: number;
  missing: string[];
}

export function calcMetrics(p: Profile): BodyMetrics {
  const missing: string[] = [];
  if (!p.weightKg) missing.push('weight');
  if (!p.heightCm) missing.push('height');
  if (!p.age) missing.push('age');
  if (!p.gender) missing.push('sex (needed for the BMR formula)');
  if (missing.length > 0) return { missing };

  const w = p.weightKg!, h = p.heightCm!, age = p.age!;
  const bmi = w / Math.pow(h / 100, 2);
  const bmiCategory = bmi < 18.5 ? 'Below the usual range' : bmi < 25 ? 'Inside the usual range' : bmi < 30 ? 'Above the usual range' : 'Well above the usual range';

  // Mifflin–St Jeor
  const sexConst = p.gender === 'male' ? 5 : p.gender === 'female' ? -161 : -78;
  const bmr = 10 * w + 6.25 * h - 5 * age + sexConst;

  // Activity factor from training days and session length
  const days = p.daysPerWeek;
  const base = days <= 2 ? 1.3 : days <= 3 ? 1.45 : days <= 4 ? 1.55 : days <= 5 ? 1.65 : 1.725;
  const lengthAdj = p.sessionMinutes > 75 ? 0.05 : p.sessionMinutes < 35 ? -0.05 : 0;
  const activity = Math.round((base + lengthAdj) * 100) / 100;
  const tdee = bmr * activity;

  const g = p.primaryGoal;
  let adj: [number, number] = [-0.1, 0];
  if (g === 'muscle-gain') adj = [0.08, 0.15];
  else if (g === 'lean-bulk' || g === 'recomposition') adj = [0.03, 0.08];
  else if (g === 'fat-loss') adj = [-0.2, -0.12];
  else if (g === 'weight-loss') adj = [-0.22, -0.15];
  else if (g === 'strength' || g === 'athletic') adj = [0.02, 0.1];

  const ageSafety = age < 18 ? 'STRIVE nutrition estimates are only for adults. Ask a doctor or dietitian for guidance if you are under 18.' : undefined;

  const proteinLo = Math.round(w * (g === 'muscle-gain' || g === 'strength' ? 1.6 : 1.4));
  const proteinHi = Math.round(w * (g === 'fat-loss' || g === 'weight-loss' ? 2.2 : 2.0));
  const calorieRange: [number, number] = [Math.round((tdee * (1 + adj[0])) / 10) * 10, Math.round((tdee * (1 + adj[1])) / 10) * 10];
  const fatLo = Math.round((w * 0.7));
  const fatHi = Math.round((w * 1.0));
  const carbLo = Math.max(0, Math.round((calorieRange[0] - proteinHi * 4 - fatHi * 9) / 4));
  const carbHi = Math.max(0, Math.round((calorieRange[1] - proteinLo * 4 - fatLo * 9) / 4));

  return {
    bmi: Math.round(bmi * 10) / 10,
    bmiCategory,
    bmr: Math.round(bmr),
    tdee: Math.round(tdee),
    maintenance: Math.round(tdee),
    calorieRange,
    proteinRange: [proteinLo, proteinHi],
    carbsRange: [carbLo, carbHi],
    fatRange: [fatLo, fatHi],
    waterLitres: Math.round(w * 0.033 * 2) / 2,
    missing: ageSafety ? [ageSafety] : [],
  };
}

// ---------------------------------------------------------------------------
// Exercise selection helpers
// ---------------------------------------------------------------------------
export function hasEquipment(ex: Exercise, equipment: Equipment[]): boolean {
  if (ex.equipment.includes('bodyweight')) return true;
  return ex.equipment.every((eq) => equipment.includes(eq));
}

export function flaggedMuscles(limitations: string[]): Set<string> {
  const set = new Set<string>();
  for (const l of limitations) {
    for (const m of LIMITATION_MUSCLES[l] ?? []) expandMuscle(m).forEach((x) => set.add(x));
  }
  return set;
}

export function isFlagged(ex: Exercise, limitations: string[]): boolean {
  if (limitations.length === 0) return false;
  const fm = flaggedMuscles(limitations);
  const involved = [...ex.primary, ...ex.secondary, ...(ex.stabilizers ?? [])];
  return involved.some((m) => expandMuscle(m).some((x) => fm.has(x)));
}

function pickExercises(
  targetMuscles: string[],
  p: Profile,
  count: number,
  opts: { compoundFirst?: boolean; allowFlagged?: boolean; patternExclude?: string[] } = {},
): ProgramExercise[] {
  const maxDiff = p.experience === 'never' || p.experience === 'under6m' ? 1 : p.experience === '6to12m' ? 2 : 3;
  const flagged = new Set(limitationsToFlag(p));
  const candidates = EXERCISES.filter((ex) => {
    if (ex.category === 'cardio' || ex.category === 'mobility') return false;
    if (!hasEquipment(ex, p.equipment)) return false;
    if (ex.difficulty > maxDiff) return false;
    if (opts.patternExclude?.includes(ex.pattern)) return false;
    const hasTarget = targetMuscles.some((t) =>
      ex.primary.some((m) => expandMuscle(m).includes(t) || t === m) ||
      ex.secondary.some((m) => expandMuscle(m).includes(t) || t === m),
    );
    if (!hasTarget) return false;
    if (!opts.allowFlagged && ex.primary.some((m) => expandMuscle(m).some((x) => flagged.has(x)))) return false;
    return true;
  });
  candidates.sort((a, b) => {
    const aPrimary = a.primary.some((m) => targetMuscles.some((t) => expandMuscle(m).includes(t))) ? 0 : 1;
    const bPrimary = b.primary.some((m) => targetMuscles.some((t) => expandMuscle(m).includes(t))) ? 0 : 1;
    if (aPrimary !== bPrimary) return aPrimary - bPrimary;
    if (opts.compoundFirst && a.category !== b.category) return a.category === 'compound' ? -1 : 1;
    const aFavorite = p.experience === 'never' || p.experience === 'under6m' ? a.difficulty : 0;
    const bFavorite = p.experience === 'never' || p.experience === 'under6m' ? b.difficulty : 0;
    return aFavorite - bFavorite || a.name.localeCompare(b.name);
  });
  const used = new Set<string>();
  const out: ProgramExercise[] = [];
  for (const ex of candidates) {
    if (used.has(ex.id)) continue;
    used.add(ex.id);
    const reps = repScheme(p, ex);
    out.push({
      exerciseId: ex.id,
      sets: setsFor(p, ex),
      reps: reps,
      restSec: restFor(p, ex),
      flagged: isFlagged(ex, p.limitations) ? true : undefined,
    });
    if (out.length >= count) break;
  }
  return out;
}

function limitationsToFlag(p: Profile): string[] {
  const out: string[] = [];
  const fm = flaggedMuscles(p.limitations);
  fm.forEach((x) => out.push(x));
  return out;
}

function setsFor(p: Profile, ex: Exercise): number {
  const beginner = p.experience === 'never' || p.experience === 'under6m';
  const base = ex.category === 'compound' ? (beginner ? 2 : 3) : (beginner ? 2 : 3);
  const highDays = p.daysPerWeek >= 5 && beginner && p.sessionMinutes < 45;
  return highDays ? Math.max(2, base - 1) : base;
}

function repScheme(p: Profile, ex: Exercise): string {
  const g = p.primaryGoal;
  if (ex.category === 'isolation') return p.experience === 'never' ? '10–15' : g === 'strength' ? '8–10' : '10–15';
  if (g === 'strength') return '5–8';
  if (g === 'endurance') return '12–15';
  if (g === 'muscle-gain' || g === 'lean-bulk') return p.experience === 'never' ? '8–10' : '8–12';
  return '8–12';
}

function restFor(p: Profile, ex: Exercise): number {
  if (p.primaryGoal === 'strength') return ex.category === 'compound' ? 150 : 90;
  return ex.category === 'compound' ? 90 : 60;
}
import { generateCatalogueProgram } from './programEngine';

/** Generate a complete two-week programme from the catalogue for the user's chosen methodology. */
export function generateProgram(p: Profile): Program {
  return generateCatalogueProgram(p);
}

// ---------------------------------------------------------------------------
// Legacy generator helpers (kept for the catalogue builders below)
// ---------------------------------------------------------------------------
const SPLITS: Record<string, { name: string }> = {
  fullbody: { name: 'Full-body' },
  upper_lower: { name: 'Upper / Lower' },
  ppl: { name: 'Push / Pull / Legs' },
};

function maxLift(p: Profile): { diff: number; count: number; flagged: Set<string> } {
  const diff = p.experience === 'never' || p.experience === 'under6m' ? 1 : p.experience === '6to12m' ? 2 : 3;
  const mins = p.sessionMinutes || 45;
  const count = mins < 35 ? 5 : mins < 50 ? 6 : 7;
  return { diff, count, flagged: flaggedMuscles(p.limitations) };
}
function setsForGoal(p: Profile, ex: Exercise): number {
  const beginner = p.experience === 'never' || p.experience === 'under6m';
  let sets = ex.category === 'compound' ? (beginner ? 2 : p.experience === '2to5y' || p.experience === '5plus' ? 4 : 3) : (beginner ? 2 : 3);
  if ((p.sessionMinutes || 45) < 40) sets = Math.max(2, sets - 1);
  if (p.primaryGoal === 'endurance') sets = Math.max(2, sets - 0);
  if (p.primaryGoal === 'fat-loss' || p.primaryGoal === 'weight-loss') sets = Math.min(sets, p.experience === 'never' ? 2 : 3);
  return sets;
}
function repsForGoal(p: Profile, ex: Exercise): string {
  const g = p.primaryGoal;
  if (ex.category === 'isolation') {
    if (g === 'strength') return '8–10';
    if (g === 'endurance' || g === 'fat-loss' || g === 'weight-loss') return '12–15';
    return p.experience === 'never' ? '10–15' : '10–15';
  }
  if (g === 'strength') return p.experience === 'never' ? '6–8' : '5–8';
  if (g === 'endurance') return '12–15';
  if (g === 'muscle-gain' || g === 'lean-bulk' || g === 'recomposition') return p.experience === 'never' ? '8–10' : '8–12';
  if (g === 'fat-loss' || g === 'weight-loss') return '10–12';
  return '8–12';
}
function restForGoal(p: Profile, ex: Exercise): number {
  const g = p.primaryGoal;
  if (g === 'strength') return ex.category === 'compound' ? 150 : 90;
  if (g === 'endurance' || g === 'fat-loss' || g === 'weight-loss') return ex.category === 'compound' ? 75 : 45;
  return ex.category === 'compound' ? 90 : 60;
}
interface PickSpec { patterns: string[]; label: string }
interface PickCtx { usedWeek: Set<string>; flagged: Set<string>; diff: number; variant: number; preferred: string[] }

function pickPattern(spec: PickSpec, p: Profile, ctx: PickCtx, dayUsed: Set<string>): ProgramExercise | null {
  const candidates = EXERCISES.filter((ex) => {
    if (ex.category === 'cardio' || ex.category === 'mobility') return false;
    if (!spec.patterns.includes(ex.pattern)) return false;
    if (!hasEquipment(ex, p.equipment.length ? p.equipment : ['bodyweight'])) return false;
    if (ex.difficulty > ctx.diff) return false;
    if (ex.primary.some((m) => expandMuscle(m).some((x) => ctx.flagged.has(x)))) return false;
    return true;
  });
  if (candidates.length === 0) return null;
  const beginner = p.experience === 'never' || p.experience === 'under6m';
  // Deterministic ranking: preferred exercises, then unused this week, then beginner-friendly,
  // then rotation so repeated sessions use different variations.
  const scored = candidates.map((ex) => {
    const prefIdx = ctx.preferred.indexOf(ex.id);
    const week = ctx.usedWeek.has(ex.id) ? 1 : 0;
    const day = dayUsed.has(ex.id) ? 1 : 0;
    const diffScore = beginner ? ex.difficulty : Math.abs(ex.difficulty - 2);
    const rot = ((candidates.indexOf(ex) + ctx.variant) % candidates.length) / Math.max(1, candidates.length);
    return { ex, score: (prefIdx >= 0 ? -100 + prefIdx : 0) + day * 50 + week * 10 + diffScore * 2 + rot };
  }).sort((a, b) => a.score - b.score || a.ex.id.localeCompare(b.ex.id));
  const chosen = scored[0].ex;
  return {
    exerciseId: chosen.id, sets: setsForGoal(p, chosen), reps: repsForGoal(p, chosen), restSec: restForGoal(p, chosen),
    flagged: isFlagged(chosen, p.limitations) ? true : undefined,
  };
}

function buildDay(id: string, name: string, focus: string, specs: PickSpec[], targetMuscles: string[], p: Profile, ctx: PickCtx): ProgramDay {
  const limit = maxLift(p).count;
  const dayUsed = new Set<string>();
  const exercises: ProgramExercise[] = [];
  for (const spec of specs) {
    if (exercises.length >= limit) break;
    const pick = pickPattern(spec, p, ctx, dayUsed);
    if (!pick) continue;
    dayUsed.add(pick.exerciseId); exercises.push(pick);
  }
  // Fallback when equipment is limited: fill from any exercise for the day's target muscles.
  if (exercises.length < 3) {
    const fallback = pickExercises(targetMuscles, p, 8, { allowFlagged: false });
    for (const f of fallback) {
      if (exercises.length >= Math.min(3, limit)) break;
      if (!dayUsed.has(f.exerciseId)) { dayUsed.add(f.exerciseId); exercises.push(f); }
    }
  }
  for (const pe of exercises) ctx.usedWeek.add(pe.exerciseId);
  return { id, name, focus, exercises };
}

/** Validate a generated or edited program: coverage, duplicates, redundant patterns. */
export function validateProgram(program: Program): { valid: boolean; warnings: string[] } {
  const warnings: string[] = [];
  const allPrimary = new Set<string>();
  const lightOnly = ['cardio', 'mobility', 'active_recovery', 'liss', 'running', 'hiit', 'cardiovascular_training', 'mobility_flexibility'].includes(program.methodologyId ?? '');
  for (const day of program.days) {
    if (!lightOnly && day.exercises.length < 3) warnings.push(`${day.name} has fewer than 3 exercises. Add more work for a complete session.`);
    if (lightOnly && day.exercises.length < 1) warnings.push(`${day.name} has no exercises. Add a movement to complete the session.`);
    const seen = new Set<string>();
    const patternCount: Record<string, number> = {};
    let compound = 0;
    for (const pe of day.exercises) {
      const def = EXERCISE_BY_ID[pe.exerciseId];
      if (!def) { warnings.push(`${day.name} has an unknown exercise (${pe.exerciseId}).`); continue; }
      if (seen.has(pe.exerciseId)) warnings.push(`${day.name} repeats ${def.name}.`);
      seen.add(pe.exerciseId);
      if (def.category === 'compound') compound++;
      patternCount[def.pattern] = (patternCount[def.pattern] ?? 0) + 1;
      for (const m of def.primary) { allPrimary.add(m); expandMuscle(m).forEach((x) => allPrimary.add(x)); }
    }
    if (day.exercises.length >= 4 && compound === 0) warnings.push(`${day.name} has no compound movement.`);
    for (const [pat, n] of Object.entries(patternCount)) if (n > 2) warnings.push(`${day.name} repeats the ${pat.replace(/_/g, ' ')} pattern ${n} times. Consider a different movement.`);
  }
  const must: { id: string; label: string }[] = [
    { id: 'pectoralis_major', label: 'chest' }, { id: 'latissimus_dorsi', label: 'back (lats)' },
    { id: 'quadriceps', label: 'quadriceps' }, { id: 'hamstrings', label: 'hamstrings' },
    { id: 'gluteus_maximus', label: 'glutes' }, { id: 'deltoid_lateral', label: 'side shoulders' },
  ];
  // Muscle groups such as hamstrings and quadriceps expand to several muscle ids; any one of them counts as direct work.
  if (!lightOnly) {
    const missing = must.filter((m) => !expandMuscle(m.id).some((id) => allPrimary.has(id)));
    if (missing.length > 0) warnings.push(`Program has no direct primary work for: ${missing.map((m) => m.label).join(', ')}.`);
    if (program.days.length >= 4 && !allPrimary.has('rectus_abdominis') && program.days.some((d) => d.exercises.some((e) => EXERCISE_BY_ID[e.exerciseId]?.category !== 'cardio' && EXERCISE_BY_ID[e.exerciseId]?.category !== 'mobility'))) warnings.push('No direct core work in the program.');
  }
  return { valid: warnings.length === 0, warnings };
}

const PPL_SESSIONS: { key: string; name: string; focus: string; targets: string[]; specs: PickSpec[] }[] = [
  {
    key: 'push', name: 'Push', focus: 'Chest, shoulders, triceps',
    targets: ['pectoralis_major', 'deltoid_anterior', 'deltoid_lateral', 'triceps_brachii'],
    specs: [
      { patterns: ['press_flat', 'pushup'], label: 'horizontal press' },
      { patterns: ['press_incline'], label: 'incline press' },
      { patterns: ['press_oh', 'press_machine'], label: 'overhead press' },
      { patterns: ['lateral_raise'], label: 'lateral raise' },
      { patterns: ['pushdown', 'overhead_triceps', 'skullcrusher', 'kickback_triceps', 'dip'], label: 'triceps' },
      { patterns: ['fly', 'cable_fly', 'pushup'], label: 'chest isolation' },
      { patterns: ['crunch', 'plank', 'dead_bug'], label: 'core' },
    ],
  },
  {
    key: 'pull', name: 'Pull', focus: 'Back, rear shoulders, biceps, forearms',
    targets: ['latissimus_dorsi', 'rhomboid_major', 'trapezius', 'deltoid_posterior', 'biceps_brachii', 'forearm_flexors'],
    specs: [
      { patterns: ['pullup', 'pulldown'], label: 'vertical pull' },
      { patterns: ['row_barbell', 'row_db', 'row_cable'], label: 'horizontal row' },
      { patterns: ['face_pull', 'reverse_fly'], label: 'rear delt' },
      { patterns: ['shrug', 'straight_arm_pulldown', 'pullover'], label: 'upper back' },
      { patterns: ['curl', 'hammer_curl', 'preacher_curl'], label: 'biceps' },
      { patterns: ['wrist_curl', 'reverse_wrist_curl', 'hammer_curl', 'hang'], label: 'forearms' },
      { patterns: ['crunch', 'dead_bug', 'plank'], label: 'core' },
    ],
  },
  {
    key: 'legs', name: 'Legs & core', focus: 'Quads, hamstrings, glutes, calves, core',
    targets: ['quadriceps', 'gluteus_maximus', 'biceps_femoris', 'gastrocnemius_medial', 'rectus_abdominis'],
    specs: [
      { patterns: ['squat_barbell', 'squat_goblet', 'leg_press', 'bulgarian', 'lunge'], label: 'knee-dominant' },
      { patterns: ['rdl', 'deadlift', 'good_morning'], label: 'hip-dominant' },
      { patterns: ['leg_curl_seated', 'leg_curl_lying', 'standing_leg_curl', 'nordic'], label: 'hamstrings' },
      { patterns: ['hip_thrust', 'glute_bridge', 'kickback', 'abduction'], label: 'glutes' },
      { patterns: ['calf_raise_standing', 'calf_raise_seated'], label: 'calves' },
      { patterns: ['plank', 'crunch', 'leg_raise_hanging', 'dead_bug', 'side_plank'], label: 'core' },
      { patterns: ['lunge', 'bulgarian', 'leg_extension'], label: 'quad accessory' },
    ],
  },
];

function fullBodyDay(name: string, variant: number, p: Profile, ctx: PickCtx): ProgramDay {
  const beginner = p.experience === 'never' || p.experience === 'under6m';
  const specs: PickSpec[] = [
    { patterns: ['squat_barbell', 'squat_goblet', 'leg_press', 'lunge'], label: 'squat' },
    { patterns: ['rdl', 'hip_thrust', 'glute_bridge', 'deadlift'], label: 'hinge' },
    { patterns: ['press_flat', 'pushup', 'press_incline'], label: 'press' },
    { patterns: ['row_barbell', 'row_db', 'row_cable'], label: 'row' },
    { patterns: ['pulldown', 'pullup'], label: 'vertical pull' },
    { patterns: ['lateral_raise', 'press_oh', 'press_machine'], label: 'shoulders' },
    { patterns: ['curl', 'hammer_curl'], label: 'biceps' },
    { patterns: ['pushdown', 'overhead_triceps'], label: 'triceps' },
    { patterns: ['plank', 'crunch', 'dead_bug'], label: 'core' },
  ];
  // Beginners and short sessions get the core movement patterns only; the rotation still varies the picks.
  const chosenSpecs = beginner || (p.sessionMinutes || 45) < 45 ? specs.slice(0, 5) : specs.slice(0, 7);
  const day = buildDay(`fb-${variant}`, name, 'Full body', chosenSpecs, ['quadriceps', 'gluteus_maximus', 'pectoralis_major', 'latissimus_dorsi', 'deltoid_lateral', 'rectus_abdominis'], p, ctx);
  if (beginner && p.daysPerWeek >= 5) day.name = `${name} (lighter)`;
  return day;
}

function upperLowerDay(i: number, p: Profile, ctx: PickCtx): ProgramDay {
  const isUpper = i % 2 === 0;
  const v = Math.floor(i / 2) % 2;
  const upper: PickSpec[][] = [
    [
      { patterns: ['press_flat', 'pushup'], label: 'horizontal press' },
      { patterns: ['row_barbell', 'row_db', 'row_cable'], label: 'row' },
      { patterns: ['press_oh', 'press_machine'], label: 'overhead press' },
      { patterns: ['pulldown', 'pullup'], label: 'vertical pull' },
      { patterns: ['lateral_raise'], label: 'lateral raise' },
      { patterns: ['curl', 'hammer_curl'], label: 'biceps' },
      { patterns: ['pushdown', 'overhead_triceps'], label: 'triceps' },
    ],
    [
      { patterns: ['press_incline'], label: 'incline press' },
      { patterns: ['pulldown', 'pullup'], label: 'vertical pull' },
      { patterns: ['row_db', 'row_cable', 'row_barbell'], label: 'row' },
      { patterns: ['reverse_fly', 'face_pull'], label: 'rear delt' },
      { patterns: ['lateral_raise', 'press_oh'], label: 'shoulders' },
      { patterns: ['hammer_curl', 'preacher_curl', 'curl'], label: 'biceps' },
      { patterns: ['overhead_triceps', 'skullcrusher', 'pushdown'], label: 'triceps' },
    ],
  ];
  const lower: PickSpec[][] = [
    [
      { patterns: ['squat_barbell', 'squat_goblet', 'leg_press'], label: 'squat' },
      { patterns: ['rdl', 'deadlift', 'good_morning'], label: 'hinge' },
      { patterns: ['lunge', 'bulgarian', 'step_up'], label: 'single leg' },
      { patterns: ['leg_curl_seated', 'leg_curl_lying', 'nordic'], label: 'hamstrings' },
      { patterns: ['calf_raise_standing', 'calf_raise_seated'], label: 'calves' },
      { patterns: ['plank', 'crunch', 'dead_bug'], label: 'core' },
    ],
    [
      { patterns: ['hip_thrust', 'glute_bridge', 'kickback'], label: 'glutes' },
      { patterns: ['leg_curl_seated', 'leg_curl_lying'], label: 'hamstrings' },
      { patterns: ['leg_press', 'squat_goblet', 'bulgarian', 'lunge'], label: 'quads' },
      { patterns: ['abduction', 'lunge'], label: 'glute accessory' },
      { patterns: ['calf_raise_standing', 'calf_raise_seated'], label: 'calves' },
      { patterns: ['side_plank', 'leg_raise_hanging', 'crunch', 'dead_bug'], label: 'core' },
    ],
  ];
  const beginner = p.experience === 'never' || p.experience === 'under6m';
  if (isUpper) {
    const specs = upper[v];
    return buildDay(`ul-${i}`, `Upper ${String.fromCharCode(65 + v)}`, 'Chest, back, shoulders, arms', beginner ? specs.slice(0, 5) : specs, ['pectoralis_major', 'latissimus_dorsi', 'deltoid_lateral', 'biceps_brachii', 'triceps_brachii'], p, ctx);
  }
  const specs = lower[v];
  return buildDay(`ul-${i}`, `Lower ${String.fromCharCode(65 + v)}`, 'Quads, hamstrings, glutes, core', beginner ? specs.slice(0, 5) : specs, ['quadriceps', 'gluteus_maximus', 'biceps_femoris', 'rectus_abdominis', 'gastrocnemius_medial'], p, ctx);
}

function generateLegacyProgram(p: Profile): Program {
  const days = Math.max(1, Math.min(7, p.daysPerWeek));
  const beginner = p.experience === 'never' || p.experience === 'under6m';
  const daysList: ProgramDay[] = [];
  let split: 'fullbody' | 'upper_lower' | 'ppl' = 'fullbody';
  if (days >= 5 && !beginner && days !== 7) split = 'ppl';
  else if (days >= 4) split = 'upper_lower';
  else if (days === 3 && !beginner && p.sessionMinutes < 50) split = 'upper_lower';
  if (days === 7 && !beginner) split = 'ppl';

  const baseCtx = { usedWeek: new Set<string>(), flagged: flaggedMuscles(p.limitations), diff: maxLift(p).diff, variant: 0, preferred: (p as Profile & { preferredExercises?: string[] }).preferredExercises ?? [] };

  if (split === 'fullbody') {
    // For 4+ days, rotate priorities so the repeated full-body days are not identical.
    for (let i = 0; i < days; i++) {
      const ctx: PickCtx = { ...baseCtx, variant: i + (beginner && days >= 5 ? 1 : 0) };
      daysList.push(fullBodyDay(`Full body ${String.fromCharCode(65 + i)}`, i, p, ctx));
    }
  } else if (split === 'upper_lower') {
    for (let i = 0; i < days; i++) {
      const ctx: PickCtx = { ...baseCtx, variant: Math.floor(i / 2) };
      daysList.push(upperLowerDay(i, p, ctx));
    }
  } else {
    for (let i = 0; i < days; i++) {
      const s = PPL_SESSIONS[i % 3];
      const week = Math.floor(i / 3);
      const ctx: PickCtx = { ...baseCtx, variant: week + Math.floor(i / 3) };
      // Second PPL round starts from a different movement variation and avoids repeating the same exercise when possible.
      const rotated = week % 2 === 0 ? s.specs : [...s.specs.slice(1), s.specs[0]];
      daysList.push(buildDay(`ppl-${i}`, `${s.name}${week > 0 ? ` ${week + 1}` : ''}`, s.focus, rotated, s.targets, p, ctx));
    }
  }

  // Keep session size realistic for short sessions and beginners.
  const cap = maxLift(p).count;
  for (const d of daysList) {
    if (d.exercises.length > cap) d.exercises = d.exercises.slice(0, cap);
    if (d.exercises.length < 3) {
      const fill = pickExercises(['rectus_abdominis', 'deltoid_anterior', 'gluteus_maximus'], p, 6, { allowFlagged: true });
      for (const f of fill) {
        if (d.exercises.length >= 3) break;
        if (!d.exercises.some((x) => x.exerciseId === f.exerciseId)) d.exercises.push(f);
      }
    }
  }

  // Training weekdays (0 = Monday ... 6 = Sunday). Use the user's preferred days when enough are selected.
  const preferred = [...new Set((p.preferredDays ?? []).filter((d) => d >= 0 && d <= 6))].sort((a, b) => a - b);
  const defaults: Record<number, number[]> = { 1: [0], 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5], 7: [0, 1, 2, 3, 4, 5, 6] };
  let schedule = preferred.length >= days ? preferred.slice(0, days) : defaults[days];
  if (daysList.length !== days) daysList.length = Math.min(daysList.length, days);
  schedule = schedule.slice(0, daysList.length);
  const restDays = [0, 1, 2, 3, 4, 5, 6].filter((d) => !schedule.includes(d));

  return {
    id: `prog-${Date.now()}`,
    name: `${days}-day ${SPLITS[split].name} program`,
    split,
    goal: p.primaryGoal,
    days: daysList,
    createdAt: new Date().toISOString(),
    schedule,
    restDays,
  };
}


// ---------------------------------------------------------------------------
// Warm-up / cooldown
// ---------------------------------------------------------------------------
export interface WarmupItem { name: string; how: string; minutes?: number }

export function generateWarmup(day: ProgramDay | null, p: Profile | null): WarmupItem[] {
  const items: WarmupItem[] = [
    { name: 'General warm-up', how: 'Easy march in place or brisk walk. Raise your heart rate and body temperature.', minutes: 4 },
  ];
  const muscles = new Set<string>();
  day?.exercises.forEach((pe) => {
    const ex = EXERCISE_BY_ID[pe.exerciseId];
    ex?.primary.forEach((m) => expandMuscle(m).forEach((x) => muscles.add(x)));
  });
  const regions = new Set<string>();
  muscles.forEach((m) => {
    if (['quadriceps', 'gluteus_maximus', 'biceps_femoris', 'semitendinosus', 'semimembranosus', 'gluteus_medius', 'hip_adductors'].includes(m)) regions.add('lower');
    if (['pectoralis_major', 'deltoid_anterior', 'deltoid_lateral', 'triceps_brachii'].includes(m)) regions.add('push');
    if (['latissimus_dorsi', 'rhomboid_major', 'trapezius', 'deltoid_posterior', 'biceps_brachii'].includes(m)) regions.add('pull');
    if (['rectus_abdominis', 'external_oblique', 'transversus_abdominis'].includes(m)) regions.add('core');
  });
  if (regions.has('lower')) {
    items.push({ name: 'Leg swings and hip circles', how: '10 gentle swings per leg in each direction. Move into a comfortable range.' });
    items.push({ name: 'Bodyweight squat warm-up', how: '8 slow squats to prepare the hips and knees.' });
  }
  if (regions.has('push') || regions.has('pull')) {
    items.push({ name: 'Shoulder rolls and band pull-aparts', how: '10 slow shoulder rolls and 10 light band pull-aparts, or wall slides if you have no band.' });
  }
  if (regions.has('core')) {
    items.push({ name: 'Cat-cow and dead bug', how: '6 slow cat-cow reps, then 6 dead bugs per side.' });
  }
  items.push({ name: 'First-set rehearsal', how: 'Do the first exercise with a light load for 8–10 easy reps before your working sets.' });
  items.push({ name: 'Shoulder or hip care', how: p?.limitations.length ? 'Spend extra time on gentle movement around your reported area, within a pain-free range.' : 'Move each joint gently for 1–2 minutes.' });
  return items;
}

export function generateCooldown(day: ProgramDay | null): WarmupItem[] {
  return [
    { name: 'Slow down gradually', how: 'Walk slowly for 2–3 minutes until your breathing feels normal.', minutes: 3 },
    { name: 'Chest doorway stretch', how: 'Place a forearm on a doorway and lean gently for 20–30 seconds per side.' },
    { name: 'Hip flexor stretch', how: 'Half-kneel and gently shift the hips forward for 20–30 seconds per side.' },
    { name: 'Hamstring stretch', how: 'Sit or stand with one leg straight and hinge gently forward for 20–30 seconds per side.' },
    { name: 'Slow breathing', how: 'Breathe in for 4 seconds, out for 6 seconds, for 5 rounds. A cooldown can help you feel relaxed. It does not guarantee less soreness or no injury.' },
  ];
}

// ---------------------------------------------------------------------------
// Progress analytics
// ---------------------------------------------------------------------------
export function weekStart(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  const day = (x.getDay() + 6) % 7; // Monday = 0
  x.setDate(x.getDate() - day);
  return x;
}

export function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function daysBetween(a: Date, b: Date) {
  return Math.floor((new Date(b).setHours(0, 0, 0, 0) - new Date(a).setHours(0, 0, 0, 0)) / 86400000);
}

export function e1rm(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  return Math.round(weightKg * (1 + reps / 30) * 10) / 10;
}

export function sessionVolume(exs: { exerciseId: string; sets: { weightKg: number; reps: number; done: boolean }[] }[]): number {
  return exs.reduce((total, ex) => total + ex.sets.filter((s) => s.done).reduce((t, s) => t + s.weightKg * s.reps, 0), 0);
}

export function estimateCardioCalories(type: string, minutes: number, weightKg?: number): number | null {
  if (!weightKg) return null;
  const MET: Record<string, number> = {
    'treadmill-walk': 3.5, 'treadmill-jog': 7, 'treadmill-run': 9.8, 'incline-walk': 5.3,
    cycling: 7, 'outdoor-walk': 3.5, 'outdoor-run': 9.8,
  };
  return Math.round((MET[type] ?? 5) * 3.5 * weightKg / 200 * minutes);
}

export function latestMeasurement(ms: Measurement[]): Measurement | null {
  if (ms.length === 0) return null;
  return [...ms].sort((a, b) => b.date.localeCompare(a.date))[0];
}

export function muscleDistribution(history: { exercises: { exerciseId: string; sets: { reps: number; done: boolean }[] }[] }[], since: Date): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of history) {
    // history carries no date here; caller filters
    for (const ex of s.exercises) {
      const def: Ex | undefined = EXERCISE_BY_ID[ex.exerciseId];
      if (!def) continue;
      const doneSets = ex.sets.filter((x) => x.done).length;
      if (doneSets === 0) continue;
      for (const m of def.primary) {
        for (const id of expandMuscle(m)) out[id] = (out[id] ?? 0) + doneSets;
      }
      for (const m of def.secondary) {
        for (const id of expandMuscle(m)) out[id] = (out[id] ?? 0) + doneSets * 0.5;
      }
    }
  }
  return out;
}

export const LIMITATION_IDS = LIMITATIONS.map((l) => l.id);
