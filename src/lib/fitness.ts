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

// ---------------------------------------------------------------------------
// Program generator
// ---------------------------------------------------------------------------
const SPLITS: Record<string, { name: string; days: { name: string; focus: string; muscles: string[]; compounds: number; total: number }[] }> = {
  fullbody: {
    name: 'Full-body',
    days: [],
  },
  upper_lower: {
    name: 'Upper / Lower',
    days: [],
  },
  ppl: { name: 'Push / Pull / Legs', days: [] },
};

function fullBodyDay(name: string, variant: number, p: Profile): ProgramDay {
  const all = ['quadriceps', 'gluteus_maximus', 'pectoralis_major', 'latissimus_dorsi', 'deltoid_lateral', 'rectus_abdominis'];
  const rotated = [...all.slice(variant % all.length), ...all.slice(0, variant % all.length)];
  const exercises = [
    ...pickExercises(['quadriceps', 'gluteus_maximus'], p, 1, { compoundFirst: true }),
    ...pickExercises(['pectoralis_major'], p, 1, { compoundFirst: true }),
    ...pickExercises(['latissimus_dorsi', 'rhomboid_major'], p, 1, { compoundFirst: true }),
    ...pickExercises([rotated[4]], p, 1, { compoundFirst: true }),
    ...pickExercises(['rectus_abdominis', 'external_oblique', 'transversus_abdominis'], p, 1),
  ];
  const limit = p.experience === 'never' ? 4 : p.sessionMinutes < 40 ? 4 : 6;
  return { id: `fb-${variant}`, name, focus: 'Full body', exercises: dedupe(exercises).slice(0, limit) };
}

function dedupe(list: ProgramExercise[]): ProgramExercise[] {
  const seen = new Set<string>();
  return list.filter((x) => (seen.has(x.exerciseId) ? false : (seen.add(x.exerciseId), true)));
}

export function generateProgram(p: Profile): Program {
  const days = Math.max(1, Math.min(7, p.daysPerWeek));
  const beginner = p.experience === 'never' || p.experience === 'under6m';
  const available = p.equipment.length > 0 ? p.equipment : ['bodyweight' as Equipment];
  const daysList: ProgramDay[] = [];

  // Choose split
  let split: 'fullbody' | 'upper_lower' | 'ppl' = 'fullbody';
  if (days >= 5 && !beginner) split = 'ppl';
  else if (days >= 4) split = 'upper_lower';
  else if (days === 3 && !beginner && p.sessionMinutes < 50) split = 'upper_lower';

  if (split === 'fullbody') {
    for (let i = 0; i < days; i++) daysList.push(fullBodyDay(beginner && days >= 5 ? `Full body ${i + 1} (lighter)` : `Full body ${String.fromCharCode(65 + i)}`, i, p));
  } else if (split === 'upper_lower') {
    const upperVariants: string[][] = [
      ['pectoralis_major', 'latissimus_dorsi', 'deltoid_lateral', 'biceps_brachii', 'triceps_brachii'],
      ['deltoid_anterior', 'rhomboid_major', 'trapezius', 'biceps_brachii', 'triceps_brachii'],
    ];
    const lowerVariants: string[][] = [
      ['quadriceps', 'gluteus_maximus', 'rectus_abdominis'],
      ['hamstrings', 'gluteus_maximus', 'hip_adductors', 'rectus_abdominis'],
    ];
    for (let i = 0; i < days; i++) {
      const isUpper = i % 2 === 0;
      const v = Math.floor(i / 2);
      if (isUpper) {
        const m = upperVariants[v % upperVariants.length];
        const exs = dedupe([
          ...pickExercises([m[0], m[1]], p, 2, { compoundFirst: true }),
          ...pickExercises([m[0]], p, 1, { compoundFirst: true }),
          ...pickExercises([m[2]], p, 1, { compoundFirst: true }),
          ...pickExercises([m[3]], p, 1),
          ...pickExercises([m[4]], p, 1),
        ]).slice(0, beginner ? 4 : 6);
        daysList.push({ id: `ul-${i}`, name: `Upper ${String.fromCharCode(65 + v)}`, focus: 'Chest, back, shoulders, arms', exercises: exs });
      } else {
        const m = lowerVariants[v % lowerVariants.length];
        const exs = dedupe([
          ...pickExercises([m[0]], p, 2, { compoundFirst: true }),
          ...pickExercises([m[1]], p, 1, { compoundFirst: true }),
          ...pickExercises([m[2]], p, 1),
          ...(m[3] ? pickExercises([m[3]], p, 1) : []),
          ...pickExercises(['rectus_abdominis'], p, 1),
        ]).slice(0, beginner ? 4 : 5);
        daysList.push({ id: `ul-${i}`, name: `Lower ${String.fromCharCode(65 + v)}`, focus: 'Quads, hamstrings, glutes, core', exercises: exs });
      }
    }
  } else {
    const sessions = [
      { key: 'push', name: 'Push', focus: 'Chest, shoulders, triceps', groups: [['pectoralis_major'], ['deltoid_anterior', 'deltoid_lateral'], ['triceps_brachii']] },
      { key: 'pull', name: 'Pull', focus: 'Back, rear shoulders, biceps', groups: [['latissimus_dorsi', 'rhomboid_major'], ['trapezius', 'deltoid_posterior'], ['biceps_brachii']] },
      { key: 'legs', name: 'Legs & core', focus: 'Quads, hamstrings, glutes, core', groups: [['quadriceps', 'gluteus_maximus'], ['hamstrings', 'gluteus_maximus'], ['rectus_abdominis']] },
    ];
    for (let i = 0; i < days; i++) {
      const s = sessions[i % 3];
      const week = Math.floor(i / 3);
      const exs = dedupe([
        ...pickExercises(s.groups[0], p, 2, { compoundFirst: true }),
        ...pickExercises(s.groups[1], p, 2),
        ...pickExercises(s.groups[2], p, 2),
      ]).slice(0, p.sessionMinutes < 50 ? 5 : 6);
      daysList.push({ id: `ppl-${i}`, name: `${s.name}${week > 0 ? ` ${week + 1}` : ''}`, focus: s.focus, exercises: exs });
    }
  }

  // If a session has fewer than 3 exercises (for example, very limited home equipment), fill with core or cardio-friendly bodyweight moves.
  for (const d of daysList) {
    if (d.exercises.length < 3) {
      const fill = pickExercises(['rectus_abdominis', 'deltoid_anterior', 'gluteus_maximus'], p, 5, { allowFlagged: true });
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
    name: `${days}-day ${split === 'ppl' ? 'Push / Pull / Legs' : split === 'upper_lower' ? 'Upper / Lower' : 'Full-body'} program`,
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
