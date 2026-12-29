// STRIVE central fitness analytics engine: deterministic, pure functions over recorded data.
// All "targets" and "recovery" values are estimates from the user's own plan and logs.
import type {
  BodyWeightLog, ExerciseStatus, NutritionLog, Profile, Program, RecoveryLog, SessionDoc, SessionExerciseDoc,
} from '../types';
import { MUSCLES, MUSCLE_BY_ID } from '../data/muscles';
import { EXERCISE_BY_ID, EXERCISES, expandMuscle, GOALS } from '../data/metadata';
import { e1rm } from './fitness';

// ---------------------------------------------------------------------------
// Dates (local time, Monday-first weeks)
// ---------------------------------------------------------------------------
export function dayKey(d: Date | string): string {
  const x = typeof d === 'string' ? new Date(d) : d;
  const y = x.getFullYear();
  const m = String(x.getMonth() + 1).padStart(2, '0');
  const day = String(x.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
export function parseDay(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}
export function addDays(d: Date, n: number): Date {
  const x = new Date(d); x.setDate(x.getDate() + n); return x;
}
export function startOfWeek(d: Date): Date {
  const x = new Date(d); x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}
/** Weekday index with Monday = 0 ... Sunday = 6. */
export function weekdayIndex(d: Date): number { return (d.getDay() + 6) % 7; }
export const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export function sessionDay(s: SessionDoc): Date { return new Date(s.startedAt); }
export function sessionKey(s: SessionDoc): string { return dayKey(s.startedAt); }
export function daysBetweenKeys(a: string, b: string): number { return Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / 86400000); }

// ---------------------------------------------------------------------------
// Exercise set helpers
// ---------------------------------------------------------------------------
export function doneSets(ex: SessionExerciseDoc) {
  if (ex.status === 'skipped') return [];
  return ex.sets.filter((s) => s.done && s.reps > 0);
}
export function exerciseStatusOf(ex: SessionExerciseDoc): ExerciseStatus {
  if (ex.status === 'skipped' || ex.status === 'replaced') return ex.status;
  const done = ex.sets.filter((s) => s.done && s.reps > 0).length;
  if (done === 0) return 'pending';
  if (ex.sets.length > 0 && ex.sets.every((s) => s.done && s.reps > 0)) return 'completed';
  return 'partial';
}
export function normalizeStatus(s: SessionDoc): SessionDoc {
  return { ...s, exercises: s.exercises.map((ex) => ({ ...ex, status: exerciseStatusOf(ex) })) };
}
export function sessionVolume(s: SessionDoc): number {
  return s.exercises.reduce((t, ex) => t + doneSets(ex).reduce((a, set) => a + set.weightKg * set.reps, 0), 0);
}
export function sessionSets(s: SessionDoc): number {
  return s.exercises.reduce((t, ex) => t + doneSets(ex).length, 0);
}
export function sessionsInRange(sessions: SessionDoc[], from: Date, toExclusive: Date): SessionDoc[] {
  const a = from.getTime(); const b = toExclusive.getTime();
  return sessions.filter((s) => { const t = sessionDay(s).getTime(); return t >= a && t < b && s.status !== 'abandoned'; });
}
export function completedInRange(sessions: SessionDoc[], from: Date, toExclusive: Date) {
  return sessionsInRange(sessions, from, toExclusive);
}

// ---------------------------------------------------------------------------
// Muscle contributions and targets
// ---------------------------------------------------------------------------
/** Effective working sets per muscle id for one session. Primary muscles count 1.0 per done set, secondary 0.5, stabilizers 0.25. */
export function sessionMuscleSets(session: SessionDoc): Record<string, { direct: number; indirect: number; effective: number; volume: number }> {
  const out: Record<string, { direct: number; indirect: number; effective: number; volume: number }> = {};
  for (const ex of session.exercises) {
    const def = EXERCISE_BY_ID[ex.exerciseId];
    if (!def) continue;
    const sets = doneSets(ex);
    if (sets.length === 0) continue;
    const vol = sets.reduce((t, s) => t + s.weightKg * s.reps, 0);
    for (const m of def.primary) for (const id of expandMuscle(m)) {
      const r = (out[id] ??= { direct: 0, indirect: 0, effective: 0, volume: 0 });
      r.direct += sets.length; r.effective += sets.length; r.volume += vol;
    }
    for (const m of def.secondary) for (const id of expandMuscle(m)) {
      const r = (out[id] ??= { direct: 0, indirect: 0, effective: 0, volume: 0 });
      r.indirect += sets.length * 0.5; r.effective += sets.length * 0.5; r.volume += vol * 0.5;
    }
    for (const m of def.stabilizers ?? []) for (const id of expandMuscle(m)) {
      const r = (out[id] ??= { direct: 0, indirect: 0, effective: 0, volume: 0 });
      r.indirect += sets.length * 0.25; r.effective += sets.length * 0.25;
    }
  }
  return out;
}

/** Weekly effective-set targets. Rules: base volume by experience, multiplier by goal, size factor by muscle region. */
export function weeklyTargets(p: Profile | null): Record<string, number> {
  const exp = p?.experience ?? 'never';
  const base = exp === 'never' ? 5 : exp === 'under6m' ? 7 : exp === '6to12m' ? 9 : exp === '1to2y' ? 11 : exp === '2to5y' ? 13 : 14;
  const goal = p?.primaryGoal ?? 'muscle-gain';
  const goalMul = goal === 'muscle-gain' || goal === 'lean-bulk' ? 1.1 : goal === 'strength' ? 1.0 : goal === 'fat-loss' || goal === 'weight-loss' ? 1.0 : 0.95;
  const out: Record<string, number> = {};
  for (const m of MUSCLES) {
    let size = 1;
    if (m.region === 'forearms' || m.region === 'lower-legs' || m.region === 'head-neck' || m.region === 'hips-glutes' && m.group !== 'glutes') size = 0.5;
    if (m.region === 'core' && m.id !== 'rectus_abdominis' && m.id !== 'external_oblique') size = 0.6;
    if (m.region === 'back' && (m.id.includes('rhomboid') || m.id.includes('teres') || m.id.includes('quadratus'))) size = 0.7;
    if (m.region === 'shoulders' && !m.id.startsWith('deltoid')) size = 0.4;
    if (m.id === 'trapezius') size = 0.8;
    if (m.region === 'back' && m.id === 'erector_spinae') size = 0.6;
    const raw = base * goalMul * size;
    out[m.id] = Math.max(2, Math.round(raw * 2) / 2);
  }
  return out;
}

/** Muscles the current program plans to train (direct exercises), plus the weekly planned sets for each. */
export function plannedMuscleWork(program: Program | null): Record<string, number> {
  const out: Record<string, number> = {};
  if (!program) return out;
  for (const day of program.days) for (const pe of day.exercises) {
    const def = EXERCISE_BY_ID[pe.exerciseId];
    if (!def) continue;
    for (const m of def.primary) for (const id of expandMuscle(m)) out[id] = (out[id] ?? 0) + pe.sets;
    for (const m of def.secondary) for (const id of expandMuscle(m)) out[id] = (out[id] ?? 0) + pe.sets * 0.5;
  }
  return out;
}
export function programHasMuscle(program: Program | null, muscleId: string): boolean {
  if (!program) return false;
  const targets = new Set(expandMuscle(muscleId));
  return program.days.some((d) => d.exercises.some((pe) => {
    const def = EXERCISE_BY_ID[pe.exerciseId];
    return !!def && [...def.primary, ...def.secondary].some((m) => expandMuscle(m).some((id) => targets.has(id)));
  }));
}

// ---------------------------------------------------------------------------
// Heatmap palette
// ---------------------------------------------------------------------------
export const HEAT_COLORS = {
  none: '#6b7280',
  neglected: '#dc4c4c',
  below: '#d7a531',
  onTarget: '#3fae6a',
  above: '#9b6ee0',
} as const;
export type HeatStatus = keyof typeof HEAT_COLORS;
export const HEAT_STATUS_LABEL: Record<HeatStatus, string> = {
  none: 'No recorded training',
  neglected: 'Repeatedly neglected',
  below: 'Below target',
  onTarget: 'On target',
  above: 'Above planned workload',
};
export const HEAT_LEGEND: { status: HeatStatus; label: string }[] = [
  { status: 'none', label: 'No recorded training' },
  { status: 'neglected', label: 'Repeatedly neglected (in your plan, little or no recent work)' },
  { status: 'below', label: 'Below your training target' },
  { status: 'onTarget', label: 'Within your training target' },
  { status: 'above', label: 'Above your planned workload' },
];

export type HeatmapMode = 'explore' | 'weekly' | 'monthly' | 'frequency' | 'volume' | 'neglected' | 'strength' | 'recovery';
export const HEATMAP_MODES: { id: HeatmapMode; label: string; hint: string }[] = [
  { id: 'explore', label: 'Explore', hint: 'Natural muscle colours. Select a muscle for details.' },
  { id: 'weekly', label: 'Weekly coverage', hint: 'This week versus your weekly target for each muscle.' },
  { id: 'monthly', label: 'Monthly coverage', hint: 'Last 30 days versus a 30-day target (weekly target × 4.3).' },
  { id: 'frequency', label: 'Frequency', hint: 'Number of different days each muscle was trained in the last 7 days.' },
  { id: 'volume', label: 'Volume', hint: 'Total load lifted (kg × reps) for each muscle in the last 7 days.' },
  { id: 'neglected', label: 'Neglected', hint: 'Muscles in your plan with little or no work in the last 7 days.' },
  { id: 'strength', label: 'Strength trend', hint: 'Change in estimated 1-rep max on your exercises for each muscle (last 28 days vs the 28 days before).' },
  { id: 'recovery', label: 'Recovery (estimate)', hint: 'Estimated recovery from time since last trained and the sets done. Not a medical measurement.' },
];

// ---------------------------------------------------------------------------
// Strength analytics
// ---------------------------------------------------------------------------
export type ExerciseLoadType = 'weighted' | 'bodyweight' | 'band' | 'timed' | 'cardio';
/** How an exercise should be tracked. Missing weight on bodyweight, band or timed exercises is not zero performance. */
export function exerciseLoadType(exerciseId: string): ExerciseLoadType {
  const def = EXERCISE_BY_ID[exerciseId];
  if (!def) return 'weighted';
  const timed = ['plank', 'side_plank', 'carry', 'wall_slide', 'mountain_climber', 'burpee'].includes(def.pattern);
  if (timed) return 'timed';
  if (def.category === 'cardio') return 'cardio';
  const hasExternalLoad = def.equipment.some((eq) => !['bodyweight', 'band', 'pullup-bar', 'bench'].includes(eq));
  if (hasExternalLoad) return 'weighted';
  if (def.equipment.includes('band')) return 'band';
  return 'bodyweight';
}
export interface StrengthPoint {
  date: string; sessionId: string; topWeightKg: number; topReps: number; bestE1rm: number; volume: number; sets: number; avgReps: number;
}
export interface ExerciseStrength {
  exerciseId: string;
  points: StrengthPoint[];
  loadType: ExerciseLoadType;
  firstWeightKg: number | null;
  currentWeightKg: number | null;
  highestWeightKg: number | null;
  bestE1rm: number | null;
  firstE1rm: number | null;
  changePct: number | null;
  totalReps: number;
  bestReps: number;
  firstReps: number | null;
  repsChangePct: number | null;
  prsReps: { date: string; reps: number }[];
  e1rmChangePct28: number | null;
  totalSets: number;
  totalVolume: number;
  sessionCount: number;
  lastDate: string | null;
  plateau: boolean;
  prs: { date: string; weightKg: number; reps: number; e1rm: number }[];
  recent: { date: string; note?: string; sessionId: string; sets: { weightKg: number; reps: number }[] }[];
}
export function buildStrength(sessions: SessionDoc[]): Record<string, ExerciseStrength> {
  const byEx: Record<string, StrengthPoint[]> = {};
  const notes: Record<string, { date: string; note?: string; sessionId: string; sets: { weightKg: number; reps: number }[] }[]> = {};
  const sorted = [...sessions].filter((s) => s.status !== 'abandoned').sort((a, b) => +new Date(a.startedAt) - +new Date(b.startedAt));
  for (const s of sorted) for (const ex of s.exercises) {
    const sets = doneSets(ex);
    if (sets.length === 0) continue;
    const best = sets.reduce((a, b) => (e1rm(b.weightKg, b.reps) > e1rm(a.weightKg, a.reps) ? b : a), sets[0]);
    const topW = Math.max(...sets.map((x) => x.weightKg));
    const topSet = sets.filter((x) => x.weightKg === topW).sort((a, b) => b.reps - a.reps)[0];
    (byEx[ex.exerciseId] ??= []).push({
      date: sessionKey(s), sessionId: s.id, topWeightKg: topSet.weightKg, topReps: topSet.reps,
      bestE1rm: Math.max(...sets.map((x) => e1rm(x.weightKg, x.reps))),
      volume: sets.reduce((t, x) => t + x.weightKg * x.reps, 0), sets: sets.length,
      avgReps: Math.round((sets.reduce((t, x) => t + x.reps, 0) / sets.length) * 10) / 10,
    });
    (notes[ex.exerciseId] ??= []).push({ date: sessionKey(s), note: (ex.note || s.notes) ?? undefined, sessionId: s.id, sets: sets.map((x) => ({ weightKg: x.weightKg, reps: x.reps })) });
  }
  const out: Record<string, ExerciseStrength> = {};
  for (const [id, points] of Object.entries(byEx)) {
    points.sort((a, b) => a.date.localeCompare(b.date));
    const first = points[0]; const last = points[points.length - 1];
    const loadType = exerciseLoadType(id);
    const bestE1rm = Math.max(...points.map((p) => p.bestE1rm));
    const bestReps = Math.max(...points.map((p) => p.topReps));
    const firstReps = points[0]?.topReps ?? null;
    const repsChangePct = firstReps && firstReps > 0 ? Math.round(((bestReps - firstReps) / firstReps) * 1000) / 10 : null;
    const prsReps: { date: string; reps: number }[] = [];
    let runningReps = 0;
    for (const p of points) if (p.topReps > runningReps) { runningReps = p.topReps; prsReps.push({ date: p.date, reps: p.topReps }); }
    let bestE1rmPoint = points[0];
    for (const p of points) if (p.bestE1rm >= bestE1rmPoint.bestE1rm) bestE1rmPoint = p;
    // PR timeline: a point is a PR when its best e1rm exceeds every earlier point.
    const prs: ExerciseStrength['prs'] = [];
    let running = 0;
    for (const p of points) if (p.bestE1rm > running + 0.05) { running = p.bestE1rm; prs.push({ date: p.date, weightKg: p.topWeightKg, reps: p.topReps, e1rm: p.bestE1rm }); }
    const latestDateKey = last.date;
    const cut28 = dayKey(addDays(parseDay(latestDateKey), -27));
    const cut56 = dayKey(addDays(parseDay(latestDateKey), -55));
    const recentPts = points.filter((p) => p.date >= cut28);
    const prevPts = points.filter((p) => p.date >= cut56 && p.date < cut28);
    const recentBest = recentPts.length ? Math.max(...recentPts.map((p) => p.bestE1rm)) : null;
    const prevBest = prevPts.length ? Math.max(...prevPts.map((p) => p.bestE1rm)) : null;
    const e1rmChangePct28 = recentBest !== null && prevBest !== null && prevBest > 0 ? Math.round(((recentBest - prevBest) / prevBest) * 1000) / 10 : null;
    const plateau = points.length >= 4 && prs.length > 0 && (() => {
      const lastPr = prs[prs.length - 1];
      const sessionsSince = points.filter((p) => p.date > lastPr.date).length;
      const daysSince = daysBetweenKeys(lastPr.date, latestDateKey);
      return sessionsSince >= 3 && daysSince >= 14;
    })();
    out[id] = {
      exerciseId: id, points, loadType,
      firstWeightKg: first.topWeightKg, currentWeightKg: last.topWeightKg, highestWeightKg: Math.max(...points.map((p) => p.topWeightKg)),
      bestE1rm: loadType === 'weighted' || bestE1rm > 0 ? bestE1rm : null, firstE1rm: loadType === 'weighted' || first.bestE1rm > 0 ? first.bestE1rm : null,
      changePct: first.bestE1rm > 0 ? Math.round(((bestE1rm - first.bestE1rm) / first.bestE1rm) * 1000) / 10 : null,
      totalReps: points.reduce((t, p) => t + p.topReps * p.sets, 0), bestReps, firstReps, repsChangePct, prsReps,
      e1rmChangePct28, totalSets: points.reduce((t, p) => t + p.sets, 0), totalVolume: points.reduce((t, p) => t + p.volume, 0),
      sessionCount: points.length, lastDate: last.date, plateau, prs, recent: (notes[id] ?? []).slice(-5).reverse(),
    };
  }
  return out;
}
export function latestPerformance(sessions: SessionDoc[], exerciseId: string, beforeSessionId?: string): StrengthPoint | null {
  const st = buildStrength(sessions.filter((s) => s.id !== beforeSessionId));
  const pts = st[exerciseId]?.points;
  return pts && pts.length ? pts[pts.length - 1] : null;
}
export function weeklyBestSeries(st: ExerciseStrength, now = new Date()) {
  // last 12 weeks
  const out: { label: string; e1rm: number | null; volume: number; topWeightKg: number | null }[] = [];
  const thisWeek = startOfWeek(now);
  for (let i = 11; i >= 0; i--) {
    const ws = addDays(thisWeek, -7 * i); const we = addDays(ws, 7);
    const pts = st.points.filter((p) => parseDay(p.date) >= ws && parseDay(p.date) < we);
    out.push({ label: dayKey(ws).slice(5), e1rm: pts.length ? Math.max(...pts.map((p) => p.bestE1rm)) : null, volume: pts.reduce((t, p) => t + p.volume, 0), topWeightKg: pts.length ? Math.max(...pts.map((p) => p.topWeightKg)) : null });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Muscle stats
// ---------------------------------------------------------------------------
export interface MuscleStat {
  id: string; name: string; common: string; region: string;
  effective: number; direct: number; indirect: number; target: number; volume: number; frequency: number;
  status: HeatStatus; lastTrained: string | null; hoursSince: number | null;
  recoveryPct: number; prevEffective: number; trendPct: number | null;
  planned: boolean; reason: string;
}
export interface MuscleOptions { now?: Date; rangeDays?: number }

function muscleStrengthTrend(id: string, strength: Record<string, ExerciseStrength>): number | null {
  const changes: number[] = [];
  for (const ex of EXERCISES) {
    const def = EXERCISE_BY_ID[ex.id];
    if (!def || !strength[ex.id]) continue;
    const hits = [...def.primary, ...def.secondary].some((m) => expandMuscle(m).includes(id));
    const c = strength[ex.id].e1rmChangePct28;
    if (hits && c !== null) changes.push(c);
  }
  if (changes.length === 0) return null;
  return Math.round((changes.reduce((a, b) => a + b, 0) / changes.length) * 10) / 10;
}

/** Day key when the current plan became active. Ignored when it is later than "now" (for example sample data). */
function planStartKey(program: Program | null, now: Date): string | null {
  if (!program?.createdAt) return null;
  const d = new Date(program.createdAt);
  if (Number.isNaN(d.getTime())) return null;
  const key = dayKey(d);
  return key <= dayKey(now) ? key : null;
}
/** Planned training dates for one muscle that have already passed since the plan started, split by whether a session was saved that day. */
function plannedDaysForMuscle(program: Program | null, muscleId: string, from: Date, now: Date, doneKeys: Set<string>): { missed: number; elapsed: number } {
  if (!program) return { missed: 0, elapsed: 0 };
  const todayKey = dayKey(now);
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const planStart = planStartKey(program, now);
  const targets = new Set(expandMuscle(muscleId));
  const scheduled = plannedDatesBetween(program, from, start);
  let missed = 0; let elapsed = 0;
  for (const p of scheduled) {
    const key = dayKey(p.date);
    if (key >= todayKey) continue;
    if (planStart && key < planStart) continue;
    const day = program.days.find((d) => d.id === p.programDayId) ?? program.days[scheduled.indexOf(p) % program.days.length];
    if (!day) continue;
    const trains = day.exercises.some((pe) => {
      const def = EXERCISE_BY_ID[pe.exerciseId];
      return !!def && [...def.primary, ...def.secondary].some((m) => expandMuscle(m).some((id) => targets.has(id)));
    });
    if (!trains) continue;
    elapsed += 1;
    if (!doneKeys.has(key)) missed += 1;
  }
  return { missed, elapsed };
}

export function muscleStats(sessions: SessionDoc[], profile: Profile | null, program: Program | null, opts: MuscleOptions = {}): { stats: MuscleStat[]; byId: Record<string, MuscleStat> } {
  const now = opts.now ?? new Date();
  const rangeDays = opts.rangeDays ?? 7;
  const from = addDays(now, -rangeDays); const to = addDays(now, 1);
  const prevFrom = addDays(from, -rangeDays);
  const inRange = sessionsInRange(sessions, from, to);
  const prev = sessionsInRange(sessions, prevFrom, from);
  const targets = weeklyTargets(profile);
  const planned = plannedMuscleWork(program);
  const scale = rangeDays / 7;
  const strength = buildStrength(sessions);
  const exp = profile?.experience ?? 'never';
  const recFactor = exp === 'never' || exp === 'under6m' ? 0.85 : 1;

  const eff: Record<string, number> = {}; const dir: Record<string, number> = {}; const ind: Record<string, number> = {}; const vol: Record<string, number> = {};
  const freqDays: Record<string, Set<string>> = {};
  const agg = (list: SessionDoc[], fn: (id: string, sets: number, direct: number, indirect: number, volume: number, key: string) => void) => {
    for (const s of list) {
      const per = sessionMuscleSets(s);
      for (const [id, r] of Object.entries(per)) fn(id, r.effective, r.direct, r.indirect, r.volume, sessionKey(s));
    }
  };
  agg(inRange, (id, sets, direct, indirect, volume, key) => {
    eff[id] = (eff[id] ?? 0) + sets; dir[id] = (dir[id] ?? 0) + direct; ind[id] = (ind[id] ?? 0) + indirect; vol[id] = (vol[id] ?? 0) + volume;
    (freqDays[id] ??= new Set()).add(key);
  });
  const prevEff: Record<string, number> = {};
  agg(prev, (id, sets) => { prevEff[id] = (prevEff[id] ?? 0) + sets; });

  const lastTrained: Record<string, string> = {};
  for (const s of sessions) {
    if (s.status === 'abandoned') continue;
    const defs = s.exercises.map((e) => EXERCISE_BY_ID[e.exerciseId]).filter(Boolean);
    for (const ex of s.exercises) {
      const def = EXERCISE_BY_ID[ex.exerciseId];
      if (!def || doneSets(ex).length === 0) continue;
      for (const m of [...def.primary, ...def.secondary]) for (const id of expandMuscle(m)) {
        if (!lastTrained[id] || s.startedAt > lastTrained[id]) lastTrained[id] = s.startedAt;
      }
    }
  }

  const stats: MuscleStat[] = MUSCLES.map((m) => {
    const e = Math.round((eff[m.id] ?? 0) * 10) / 10;
    const target = Math.round(targets[m.id] * scale * 2) / 2;
    const pEff = Math.round((prevEff[m.id] ?? 0) * 10) / 10;
    const isPlanned = (planned[m.id] ?? 0) > 0;
    const last = lastTrained[m.id] ?? null;
    const hoursSince = last ? Math.max(0, (now.getTime() - new Date(last).getTime()) / 3600000) : null;
    const doneKeys = new Set(sessions.filter((x) => x.status !== 'abandoned').map(sessionKey));
    const scheduled = isPlanned ? plannedDaysForMuscle(program, m.id, from, now, doneKeys) : { missed: 0, elapsed: 0 };
    const hasHistory = sessions.some((x) => x.status !== 'abandoned' && x.exercises.some((ex) => doneSets(ex).length > 0));
    let status: HeatStatus;
    if (e === 0) {
      // Neutral until the plan has actually reached a scheduled session for this muscle and that session passed without work.
      status = isPlanned && hasHistory && scheduled.missed >= 1 ? 'neglected' : 'none';
    } else if (isPlanned && e < target * 0.85) {
      const repeatedlyMissed = scheduled.missed >= 2 && e < target * 0.5;
      const bigDrop = pEff > 0 && e < pEff * 0.6 && e < target * 0.75 && scheduled.missed >= 1;
      status = repeatedlyMissed || bigDrop ? 'neglected' : 'below';
    } else if (e <= target * 1.15) {
      status = e >= target * 0.85 ? 'onTarget' : 'below';
    } else {
      status = 'above';
    }
    const totalPlannedSets = Math.round(planned[m.id] ?? 0);
    const repairHours = Math.min(96, Math.max(24, (36 + e * 2.2) * recFactor));
    const recoveryPct = hoursSince === null ? 100 : Math.round(Math.max(0, Math.min(100, 100 * (1 - hoursSince / repairHours))));
    const trendPct = pEff > 0 ? Math.round(((e - pEff) / pEff) * 1000) / 10 : null;
    // Reason line shown when the muscle is selected in a heatmap mode.
    let reason: string;
    const lastTxt = last ? `${Math.round((hoursSince ?? 0) / 24 * 10) / 10} day(s) ago` : 'never recorded';
    if (status === 'neglected') {
      reason = isPlanned
        ? (e === 0 ? `Your plan includes ${m.common} work (about ${totalPlannedSets} planned sets per week), but no working sets are recorded in the last ${rangeDays} days. ${scheduled.missed} scheduled ${m.common} session(s) passed without a saved workout.`
          : `You recorded ${totalPlannedSets} planned sets per week for ${m.common}, but only ${e} effective set(s) in the last ${rangeDays} days (target ${target}). ${scheduled.missed} scheduled session(s) that train ${m.common} were missed or partly skipped.`)
        : `No working sets recorded for ${m.common} in the last ${rangeDays} days (target ${target} effective sets).`;
    } else if (status === 'none') {
      reason = isPlanned
        ? `${m.common} is in your plan. No scheduled session for it has passed yet, or no training history exists, so it is not marked as neglected.`
        : `No training records exist for ${m.common}. It is not part of your current plan.`;
    } else if (status === 'below') reason = `${e} effective set(s) in the last ${rangeDays} days is below your target of ${target} (${Math.round((e / target) * 100)}% of target). Last trained: ${lastTxt}.`;
    else if (status === 'onTarget') reason = `${e} effective set(s) in the last ${rangeDays} days meets your target of ${target} (within 85–115% of target). Last trained: ${lastTxt}.`;
    else if (status === 'above') reason = `${e} effective set(s) in the last ${rangeDays} days is above your planned workload of ${target}. This is not automatically overtraining. Check effort, soreness and recovery.`;
    else reason = `No training records exist for ${m.common}. It is not part of your current plan.`;
    return {
      id: m.id, name: m.name, common: m.common, region: m.region,
      effective: e, direct: Math.round((dir[m.id] ?? 0) * 10) / 10, indirect: Math.round((ind[m.id] ?? 0) * 10) / 10,
      target, volume: Math.round(vol[m.id] ?? 0), frequency: freqDays[m.id]?.size ?? 0, status,
      lastTrained: last, hoursSince, recoveryPct, prevEffective: pEff, trendPct, planned: isPlanned, reason,
    };
  });
  const byId: Record<string, MuscleStat> = Object.fromEntries(stats.map((s) => [s.id, s]));
  // stash trend helper on demand (not serialised)
  void muscleStrengthTrend; void strength;
  return { stats, byId };
}

// ---------------------------------------------------------------------------
// Heatmap
// ---------------------------------------------------------------------------
export interface HeatmapResult {
  mode: HeatmapMode;
  colors: Record<string, HeatStatus>; // muscle id -> status (for palette)
  legend: { color: string; label: string }[];
  hint: string;
  unit?: string;
}
export function buildHeatmap(mode: HeatmapMode, sessions: SessionDoc[], profile: Profile | null, program: Program | null, now = new Date()): HeatmapResult {
  const meta = HEATMAP_MODES.find((x) => x.id === mode)!;
  const legend = HEAT_LEGEND.map((l) => ({ color: HEAT_COLORS[l.status], label: l.label }));
  if (mode === 'explore') return { mode, colors: {}, legend: [], hint: meta.hint };
  if (mode === 'weekly' || mode === 'monthly') {
    const days = mode === 'weekly' ? 7 : 30;
    const { stats } = muscleStats(sessions, profile, program, { now, rangeDays: days });
    return { mode, colors: Object.fromEntries(stats.map((s) => [s.id, s.status])), legend, hint: meta.hint };
  }
  if (mode === 'frequency' || mode === 'volume' || mode === 'neglected') {
    const { stats } = muscleStats(sessions, profile, program, { now, rangeDays: 7 });
    const colors: Record<string, HeatStatus> = {};
    for (const s of stats) {
      if (mode === 'neglected') {
        if (s.status === 'neglected') colors[s.id] = 'neglected';
        else if (s.effective > 0) colors[s.id] = 'onTarget';
        else colors[s.id] = 'none';
      } else if (mode === 'frequency') {
        colors[s.id] = s.frequency === 0 ? 'none' : s.frequency >= 4 ? 'above' : s.frequency >= 2 ? 'onTarget' : 'below';
      } else {
        colors[s.id] = s.volume === 0 ? 'none' : s.volume >= 3000 ? 'above' : s.volume >= 800 ? 'onTarget' : 'below';
      }
    }
    return {
      mode, colors, legend: mode === 'frequency'
        ? [{ color: HEAT_COLORS.none, label: '0 days' }, { color: HEAT_COLORS.below, label: '1 day this week' }, { color: HEAT_COLORS.onTarget, label: '2–3 days this week' }, { color: HEAT_COLORS.above, label: '4 or more days this week' }]
        : mode === 'volume'
          ? [{ color: HEAT_COLORS.none, label: 'No volume recorded (7 days)' }, { color: HEAT_COLORS.below, label: 'Under 800 kg' }, { color: HEAT_COLORS.onTarget, label: '800–3000 kg' }, { color: HEAT_COLORS.above, label: 'Above 3000 kg' }]
          : [{ color: HEAT_COLORS.none, label: 'Not in your plan and no recent training' }, { color: HEAT_COLORS.neglected, label: 'Neglected (in your plan, little or no work in 7 days)' }, { color: HEAT_COLORS.onTarget, label: 'Trained in the last 7 days' }],
      hint: meta.hint,
    };
  }
  if (mode === 'recovery') {
    const { stats } = muscleStats(sessions, profile, program, { now, rangeDays: 7 });
    const colors: Record<string, HeatStatus> = {};
    for (const s of stats) {
      if (s.effective === 0 && s.hoursSince === null) colors[s.id] = 'none';
      else {
        const remaining = s.effective === 0 ? 100 : (s.hoursSince !== null && s.hoursSince <= 96 ? s.recoveryPct : 100);
        colors[s.id] = remaining >= 80 ? 'onTarget' : remaining >= 45 ? 'below' : 'neglected';
      }
    }
    return {
      mode, colors,
      legend: [{ color: HEAT_COLORS.none, label: 'Not trained recently' }, { color: HEAT_COLORS.neglected, label: 'Estimated still recovering (under 45%)' }, { color: HEAT_COLORS.below, label: 'Estimated partly recovered (45–79%)' }, { color: HEAT_COLORS.onTarget, label: 'Estimated recovered (80%+)' }],
      hint: 'Recovery is an estimate from time since training and sets done. It is not a medical measurement.',
    };
  }
  // strength trend
  const strength = buildStrength(sessions);
  const colors: Record<string, HeatStatus> = {};
  for (const m of MUSCLES) {
    const trend = muscleStrengthTrend(m.id, strength);
    if (trend === null) colors[m.id] = 'none';
    else if (trend > 1.5) colors[m.id] = 'onTarget';
    else if (trend < -1.5) colors[m.id] = 'neglected';
    else if (Math.abs(trend) <= 1.5 && trend >= 0) colors[m.id] = 'below';
    else colors[m.id] = 'neglected';
  }
  return {
    mode, colors,
    legend: [{ color: HEAT_COLORS.none, label: 'No exercise with 28-day comparison data for this muscle' }, { color: HEAT_COLORS.below, label: 'Estimated 1RM steady (within ±1.5%)' }, { color: HEAT_COLORS.onTarget, label: 'Estimated 1RM up more than 1.5%' }, { color: HEAT_COLORS.neglected, label: 'Estimated 1RM down more than 1.5%' }],
    hint: meta.hint,
  };
}
export function heatStatusForStat(mode: HeatmapMode, stat: MuscleStat, sessions: SessionDoc[]): HeatStatus | null {
  if (mode === 'weekly' || mode === 'monthly' || mode === 'neglected') return stat.status;
  return buildHeatmap(mode, sessions, null, null).colors[stat.id] ?? null;
}

// ---------------------------------------------------------------------------
// Consistency, streaks and plan adherence
// ---------------------------------------------------------------------------
export function plannedDatesBetween(program: Program | null, from: Date, toExclusive: Date): { date: Date; programDayId: string; name: string; focus: string }[] {
  if (!program || program.days.length === 0) return [];
  const out: { date: Date; programDayId: string; name: string; focus: string }[] = [];
  const sched = program.schedule?.length ? program.schedule : program.days.map((_, i) => i % 7);
  let d = new Date(from); d.setHours(0, 0, 0, 0);
  while (d < toExclusive) {
    const wd = weekdayIndex(d);
    const idx = sched.indexOf(wd);
    if (idx >= 0) {
      // Map schedule slot to program day (cycle through days if schedule is longer than days).
      const day = program.days[idx % program.days.length];
      if (day) out.push({ date: new Date(d), programDayId: day.id, name: day.name, focus: day.focus });
    }
    d = addDays(d, 1);
  }
  return out;
}
export interface DayPlanInfo { date: Date; dateKey: string; programDayId: string; name: string; focus: string; isToday: boolean; isRest: boolean; done: boolean; sessionId?: string }
export function weekPlan(program: Program | null, sessions: SessionDoc[], now = new Date()): DayPlanInfo[] {
  const ws = startOfWeek(now);
  const planned = plannedDatesBetween(program, ws, addDays(ws, 7));
  const todayKey = dayKey(now);
  const out: DayPlanInfo[] = [];
  for (let i = 0; i < 7; i++) {
    const date = addDays(ws, i); const key = dayKey(date);
    const matches = planned.filter((p) => dayKey(p.date) === key);
    const doneSession = sessions.find((s) => sessionKey(s) === key && s.status !== 'abandoned');
    for (const p of matches) out.push({ date, dateKey: key, programDayId: p.programDayId, name: p.name, focus: p.focus, isToday: key === todayKey, isRest: false, done: !!doneSession, sessionId: doneSession?.id });
    if (matches.length === 0) out.push({ date, dateKey: key, programDayId: '', name: 'Rest day', focus: 'Recovery', isToday: key === todayKey, isRest: true, done: !!doneSession, sessionId: doneSession?.id });
  }
  return out;
}
export function todayPlan(program: Program | null, sessions: SessionDoc[], now = new Date()) {
  return weekPlan(program, sessions, now).find((d) => d.isToday) ?? null;
}
export interface ConsistencyInfo { elapsedPlanned: number; completed: number; remainingToday: boolean; consistencyPct: number; plannedTotal: number; missed: number }
export function weekConsistency(program: Program | null, sessions: SessionDoc[], now = new Date()): ConsistencyInfo {
  const info = weekPlan(program, sessions, now);
  const todayKey = dayKey(now);
  const plannedDays = info.filter((d) => !d.isRest);
  const elapsed = plannedDays.filter((d) => d.dateKey < todayKey);
  const completed = plannedDays.filter((d) => d.done).length;
  const todayPlanned = plannedDays.some((d) => d.dateKey === todayKey && !d.done);
  const elapsedPlanned = elapsed.length + completed + (todayPlanned ? 1 : 0);
  const consistencyPct = elapsedPlanned === 0 ? 100 : Math.round((completed / elapsedPlanned) * 100);
  return { elapsedPlanned, completed, remainingToday: todayPlanned, consistencyPct, plannedTotal: plannedDays.length, missed: Math.max(0, elapsed.length - elapsed.filter((d) => d.done).length) };
}
export function currentStreak(program: Program | null, sessions: SessionDoc[], now = new Date()): number {
  // Count consecutive days where a planned session was completed. Planned rest days do not break the streak. Today is pending until it ends.
  let streak = 0;
  const sched = new Set<number>();
  if (program) {
    const info = weekPlan(program, sessions, now);
    void info;
    for (const d of program.schedule ?? []) sched.add(d);
  }
  const doneKeys = new Set(sessions.filter((s) => s.status !== 'abandoned').map(sessionKey));
  const start = sched.size > 0 ? 0 : 26; // look back one month; without a plan, count calendar days
  for (let i = 0; i < 60; i++) {
    const d = addDays(now, -i);
    const key = dayKey(d);
    if (doneKeys.has(key)) { streak++; continue; }
    if (i === 0) continue; // today not done yet
    if (sched.size > 0) {
      if (sched.has(weekdayIndex(d))) break; // planned training day missed
      continue; // planned rest day
    }
    break;
  }
  void start;
  return streak;
}
export function consistencyOver(program: Program | null, sessions: SessionDoc[], days: number, now = new Date()): { planned: number; completed: number; pct: number } {
  const from = addDays(now, -days); const to = addDays(now, 1);
  const planned = plannedDatesBetween(program, from, to).filter((p) => p.date < new Date(now.getFullYear(), now.getMonth(), now.getDate()) || dayKey(p.date) === dayKey(now));
  const elapsed = planned.filter((p) => dayKey(p.date) < dayKey(now));
  const doneKeys = new Set(sessions.filter((s) => s.status !== 'abandoned').map(sessionKey));
  const completedOnPlan = planned.filter((p) => doneKeys.has(dayKey(p.date))).length;
  const denom = elapsed.length + (planned.some((p) => dayKey(p.date) === dayKey(now)) && doneKeys.has(dayKey(now)) ? 1 : 0);
  return { planned: planned.length, completed: completedOnPlan, pct: denom === 0 ? (completedOnPlan > 0 ? 100 : 0) : Math.min(100, Math.round((completedOnPlan / denom) * 100)) };
}

// ---------------------------------------------------------------------------
// Weekly / monthly reports and analysis
// ---------------------------------------------------------------------------
export interface AnalysisLine { kind: 'info' | 'warn' | 'good'; title: string; detail: string }
export interface PeriodReport {
  label: string; fromKey: string; toKey: string;
  planned: number; completed: number; missed: number; consistentPct: number; restDays: number;
  durationMin: number; volumeKg: number; totalSets: number;
  dayBreakdown: { planned: number; completed: number; missed: number; name: string; group: 'push' | 'pull' | 'legs' | 'upper' | 'lower' | 'full' | 'other' }[];
  topMuscles: { id: string; common: string; effective: number }[];
  neglected: MuscleStat[];
  prs: { exerciseId: string; name: string; weightKg: number; reps: number; date: string }[];
  progression: { exerciseId: string; name: string; changePct: number | null; first: number | null; current: number | null }[];
  weightChangeKg: number | null; weightStartKg: number | null; weightEndKg: number | null;
  nutrition: { daysLogged: number; avgCalories: number | null; targetCalories: number | null; adherencePct: number | null; avgProtein: number | null };
  recovery: { avgScore: number | null; avgSleep: number | null; entries: number };
  analysis: AnalysisLine[];
  comparison: { completed: number; volumeKg: number; consistentPct: number; durationMin: number; prevCompleted: number; prevVolumeKg: number; prevConsistentPct: number };
  records: SessionDoc[];
  heatmap: HeatmapResult;
}
export type DayGroup = 'push' | 'pull' | 'legs' | 'upper' | 'lower' | 'full' | 'other';
export function classifyDay(name: string, focus: string): DayGroup {
  const t = `${name} ${focus}`.toLowerCase();
  if (t.includes('push')) return 'push';
  if (t.includes('pull')) return 'pull';
  if (t.includes('upper')) return 'upper';
  if (t.includes('lower')) return 'lower';
  if (t.includes('leg') || t.includes('squat') || t.includes('quad') || t.includes('hamstring') || t.includes('glute')) return 'legs';
  if (t.includes('full')) return 'full';
  return 'other';
}
const GROUP_LABEL: Record<DayGroup, string> = { push: 'push', pull: 'pull', legs: 'legs', upper: 'upper body', lower: 'lower body', full: 'full body', other: 'other' };

export function recoveryScore(log: RecoveryLog): number | null {
  const parts: number[] = [];
  if (typeof log.sleepHours === 'number') parts.push(Math.min(100, (log.sleepHours / 8) * 100));
  if (typeof log.sleepQuality === 'number') parts.push(((log.sleepQuality - 1) / 4) * 100);
  if (typeof log.soreness === 'number') parts.push(((10 - log.soreness) / 10) * 100);
  if (typeof log.fatigue === 'number') parts.push(((10 - log.fatigue) / 10) * 100);
  if (parts.length === 0) return null;
  return Math.round(parts.reduce((a, b) => a + b, 0) / parts.length);
}

export function buildReport(sessions: SessionDoc[], profile: Profile | null, program: Program | null, opts: { weights?: BodyWeightLog[]; nutrition?: NutritionLog[]; recovery?: RecoveryLog[]; now?: Date; period: 'week' | 'month' }): PeriodReport {
  const now = opts.now ?? new Date();
  const weights = opts.weights ?? []; const nutrition = opts.nutrition ?? []; const recoveryLogs = opts.recovery ?? [];
  let from: Date; let toExclusive: Date; let prevFrom: Date; let label: string;
  if (opts.period === 'week') {
    from = startOfWeek(now); toExclusive = addDays(from, 7); prevFrom = addDays(from, -7); label = 'This week';
  } else {
    from = new Date(now.getFullYear(), now.getMonth(), 1); toExclusive = new Date(now.getFullYear(), now.getMonth() + 1, 1); prevFrom = new Date(now.getFullYear(), now.getMonth() - 1, 1); label = now.toLocaleString('en-IN', { month: 'long', year: 'numeric' });
  }
  const within = (d: Date) => d >= from && d < toExclusive;
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const inRange = sessions.filter((s) => within(sessionDay(s)) && s.status !== 'abandoned');
  const prevInRange = sessions.filter((s) => sessionDay(s) >= prevFrom && sessionDay(s) < from && s.status !== 'abandoned');
  const planned = plannedDatesBetween(program, from, toExclusive < addDays(todayStart, 1) ? toExclusive : addDays(todayStart, 1));
  const plannedAll = plannedDatesBetween(program, from, toExclusive);
  const doneKeys = new Set(inRange.map(sessionKey));
  const byDate = new Map<string, SessionDoc>(inRange.map((s) => [sessionKey(s), s]));
  // Day breakdown by group (push/pull/legs) across the whole period (includes future planned days for week).
  const groups: DayGroup[] = ['push', 'pull', 'legs', 'upper', 'lower', 'full', 'other'];
  const dayBreakdown = groups.map((g) => {
    const p = plannedAll.filter((x) => classifyDay(x.name, x.focus) === g);
    const elapsed = p.filter((x) => x.date <= todayStart || (x.date.getTime() === todayStart.getTime()));
    const completed = p.filter((x) => doneKeys.has(dayKey(x.date))).length;
    const missed = elapsed.filter((x) => x.date < todayStart && !doneKeys.has(dayKey(x.date))).length;
    const names = [...new Set(p.map((x) => x.name.split(' ')[0]))];
    return { planned: p.length, completed, missed, name: names.join(' / ') || GROUP_LABEL[g], group: g };
  }).filter((x) => x.planned > 0);
  // planned counts for elapsed days only
  const elapsedPlanned = planned.filter((p) => p.date <= todayStart);
  const missedItems = planned.filter((p) => p.date < todayStart && !doneKeys.has(dayKey(p.date)));
  const completedOnPlan = planned.filter((p) => doneKeys.has(dayKey(p.date))).length;
  const completedExtra = inRange.length - completedOnPlan;
  const completed = inRange.length;
  const missed = missedItems.length;
  const denom = elapsedPlanned.length + (inRange.length - planned.filter((p) => doneKeys.has(dayKey(p.date))).length > 0 ? Math.max(0, completedExtra) : 0);
  const consistentPct = denom === 0 ? (completed > 0 ? 100 : 0) : Math.min(100, Math.round((completed / Math.max(elapsedPlanned.length, 1)) * 100));

  const durationMin = inRange.reduce((t, s) => t + (s.durationMin ?? Math.max(0, Math.round(((s.finishedAt ? +new Date(s.finishedAt) : +new Date(s.startedAt)) - +new Date(s.startedAt)) / 60000))), 0);
  const volumeKg = inRange.reduce((t, s) => t + sessionVolume(s), 0);
  const totalSets = inRange.reduce((t, s) => t + sessionSets(s), 0);

  const rangeDays = Math.max(1, Math.min(7, Math.ceil((Math.min(todayStart.getTime(), toExclusive.getTime()) - from.getTime()) / 86400000)));
  const ms = muscleStats(sessions, profile, program, { now, rangeDays });
  const topMuscles = ms.stats.filter((s) => s.effective > 0).sort((a, b) => b.effective - a.effective).slice(0, 5).map((s) => ({ id: s.id, common: s.common, effective: s.effective }));
  const neglected = ms.stats.filter((s) => s.status === 'neglected' && s.planned);

  const strengthAll = buildStrength(sessions);
  const prs: PeriodReport['prs'] = [];
  const progression: PeriodReport['progression'] = [];
  for (const [id, st] of Object.entries(strengthAll)) {
    for (const pr of st.prs) if (parseDay(pr.date) >= from && parseDay(pr.date) < toExclusive) prs.push({ exerciseId: id, name: EXERCISE_BY_ID[id]?.name ?? id, weightKg: pr.weightKg, reps: pr.reps, date: pr.date });
    const ptsIn = st.points.filter((p) => within(parseDay(p.date)));
    if (ptsIn.length >= 2) {
      const first = ptsIn[0]; const last = ptsIn[ptsIn.length - 1];
      progression.push({ exerciseId: id, name: EXERCISE_BY_ID[id]?.name ?? id, changePct: first.bestE1rm > 0 ? Math.round(((last.bestE1rm - first.bestE1rm) / first.bestE1rm) * 1000) / 10 : null, first: first.bestE1rm, current: last.bestE1rm });
    }
  }
  progression.sort((a, b) => (b.changePct ?? -999) - (a.changePct ?? -999));

  const wIn = weights.filter((w) => within(parseDay(w.date))).sort((a, b) => a.date.localeCompare(b.date));
  const weightStartKg = wIn[0]?.weightKg ?? null; const weightEndKg = wIn.length ? wIn[wIn.length - 1].weightKg : null;
  const weightChangeKg = weightStartKg !== null && weightEndKg !== null ? Math.round((weightEndKg - weightStartKg) * 10) / 10 : null;

  const nIn = nutrition.filter((n) => within(parseDay(n.date)));
  const nDays = new Set(nIn.map((n) => n.date));
  const avgCalories = nIn.length ? Math.round(nIn.reduce((t, n) => t + n.calories, 0) / nDays.size) : null;
  const avgProtein = nIn.length ? Math.round(nIn.reduce((t, n) => t + n.proteinG, 0) / nDays.size) : null;
  const targetCalories = calorieTarget(profile);
  const adherencePct = targetCalories && avgCalories ? Math.round(Math.max(0, 100 - Math.abs(avgCalories - targetCalories) / targetCalories * 100)) : null;

  const rIn = recoveryLogs.filter((r) => within(parseDay(r.date)));
  const rScores = rIn.map(recoveryScore).filter((x): x is number => x !== null);
  const sleepVals = rIn.map((r) => r.sleepHours).filter((x): x is number => typeof x === 'number');
  const avgScore = rScores.length ? Math.round(rScores.reduce((a, b) => a + b, 0) / rScores.length) : null;

  const prevDuration = prevInRange.reduce((t, s) => t + (s.durationMin ?? 0), 0);
  const prevVolume = prevInRange.reduce((t, s) => t + sessionVolume(s), 0);
  const prevPlanned = plannedDatesBetween(program, prevFrom, from < addDays(todayStart, 1) ? from : addDays(todayStart, 1));
  const prevDenom = Math.max(1, prevPlanned.filter((p) => p.date < from).length);
  const prevConsistentPct = prevInRange.length === 0 && prevPlanned.length === 0 ? 0 : Math.min(100, Math.round((prevInRange.length / prevDenom) * 100));

  // Analysis lines
  const analysis: AnalysisLine[] = [];
  const totalPlanned = plannedAll.length;
  if (!program) analysis.push({ kind: 'info', title: 'No active plan', detail: 'Create a workout plan to compare planned and completed sessions.' });
  if (inRange.length === 0) analysis.push({ kind: 'info', title: 'No workouts in this period yet', detail: 'Your analysis starts when you save your first workout.' });
  const dominant = [...dayBreakdown].filter((d) => d.completed > 0).sort((a, b) => b.completed - a.completed)[0];
  const missedDays = dayBreakdown.filter((d) => d.missed > 0);
  for (const md of missedDays) {
    const dName = md.group === 'other' ? md.name : `${md.group === 'upper' || md.group === 'lower' || md.group === 'full' ? md.group + ' body' : md.group}`;
    // Find a dominant group with more sessions for a comparative explanation.
    if (dominant && dominant.group !== md.group && dominant.completed > 0) {
      const domLabel = dominant.group === 'other' ? dominant.name : dominant.group;
      analysis.push({
        kind: 'warn', title: `${md.missed} ${dName} session(s) missed`,
        detail: `You completed ${dominant.completed} ${domLabel} session(s)${dominant.completed >= 2 ? ' this period' : ''} but missed ${md.missed} planned ${dName} session(s). Your training distribution differs from your intended routine. Prioritize your next ${dName} workout to improve adherence to your plan.`,
      });
    } else {
      analysis.push({ kind: 'warn', title: `${md.missed} ${dName} session(s) missed`, detail: `You did not complete ${md.missed} planned ${dName} session(s). Move it to the next free day if possible.` });
    }
  }
  for (const n of neglected.slice(0, 4)) {
    analysis.push({ kind: 'warn', title: `${n.common}: neglected`, detail: n.reason });
  }
  if (missed === 0 && elapsedPlanned.length > 0 && program) analysis.push({ kind: 'good', title: 'All elapsed planned sessions completed', detail: `You completed ${completedOnPlan} of ${elapsedPlanned.length} planned session(s) so far this period.` });
  if (prs.length > 0) analysis.push({ kind: 'good', title: `${prs.length} new personal record(s)`, detail: prs.slice(0, 4).map((p) => `${p.name}: ${p.weightKg} kg × ${p.reps}`).join('; ') + (prs.length > 4 ? `; and ${prs.length - 4} more.` : '.') });
  const plateauItems = inRange.length > 0 ? [] : [];
  void plateauItems;
  if (neglected.length > 0 && program) {
    analysis.push({ kind: 'info', title: 'Suggested plan change', detail: `Add or keep ${neglected.slice(0, 3).map((n) => n.common).join(', ')} in your next sessions. Open the Coach tab to apply a suggested change.` });
  }

  return {
    label, fromKey: dayKey(from), toKey: dayKey(addDays(toExclusive, -1)),
    planned: totalPlanned, completed, missed, consistentPct, restDays: (program?.restDays ?? []).length,
    durationMin, volumeKg: Math.round(volumeKg), totalSets, dayBreakdown,
    topMuscles, neglected, prs, progression,
    weightChangeKg, weightStartKg, weightEndKg,
    nutrition: { daysLogged: nDays.size, avgCalories, targetCalories, adherencePct, avgProtein },
    recovery: { avgScore, avgSleep: sleepVals.length ? Math.round((sleepVals.reduce((a, b) => a + b, 0) / sleepVals.length) * 10) / 10 : null, entries: rIn.length },
    analysis,
    comparison: { completed, volumeKg: Math.round(volumeKg), consistentPct, durationMin, prevCompleted: prevInRange.length, prevVolumeKg: Math.round(prevVolume), prevConsistentPct },
    records: [...inRange].sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
    heatmap: buildHeatmap(opts.period === 'week' ? 'weekly' : 'monthly', sessions, profile, program, now),
  };
}

/** Daily calorie target midpoint (from the Mifflin–St Jeor estimate in fitness.ts). */
export function calorieTarget(p: Profile | null): number | null {
  if (!p || !p.weightKg || !p.heightCm || !p.age || !p.gender) return null;
  const sexConst = p.gender === 'male' ? 5 : p.gender === 'female' ? -161 : -78;
  const bmr = 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + sexConst;
  const days = p.daysPerWeek;
  const base = days <= 2 ? 1.3 : days <= 3 ? 1.45 : days <= 4 ? 1.55 : days <= 5 ? 1.65 : 1.725;
  const tdee = bmr * base;
  const g = p.primaryGoal;
  let adj = 0;
  if (g === 'muscle-gain') adj = 0.115; else if (g === 'lean-bulk' || g === 'recomposition') adj = 0.055; else if (g === 'fat-loss') adj = -0.16; else if (g === 'weight-loss') adj = -0.185; else if (g === 'strength' || g === 'athletic') adj = 0.06;
  return Math.round((tdee * (1 + adj)) / 10) * 10;
}
export function proteinTarget(p: Profile | null): number | null {
  if (!p?.weightKg) return null;
  const g = p.primaryGoal;
  return Math.round(p.weightKg * (g === 'fat-loss' || g === 'weight-loss' ? 1.9 : 1.6));
}

// ---------------------------------------------------------------------------
// Body weight trend
// ---------------------------------------------------------------------------
export interface WeightTrend {
  startKg: number | null; latestKg: number | null; changeKg: number | null; weeklyRateKg: number | null; weeklyAvgKg: number | null; weeklyAvgPrevKg: number | null;
  targetKg: number | null; toGoKg: number | null; goalPct: number | null; series: { date: string; weightKg: number }[]; weeklySeries: { label: string; avgKg: number | null }[];
  projectionWeeks: number | null;
}
export function weightTrend(weights: BodyWeightLog[], profile: Profile | null, now = new Date()): WeightTrend {
  const sorted = [...weights].sort((a, b) => a.date.localeCompare(b.date));
  const series = sorted.map((w) => ({ date: w.date, weightKg: w.weightKg }));
  const latest = sorted[sorted.length - 1] ?? null;
  const first = sorted[0] ?? null;
  const ws = startOfWeek(now);
  const thisWeek = sorted.filter((w) => parseDay(w.date) >= ws);
  const prevWeek = sorted.filter((w) => parseDay(w.date) >= addDays(ws, -7) && parseDay(w.date) < ws);
  const avg = (list: BodyWeightLog[]) => (list.length ? Math.round((list.reduce((t, w) => t + w.weightKg, 0) / list.length) * 100) / 100 : null);
  const weeklyAvgKg = avg(thisWeek); const weeklyAvgPrevKg = avg(prevWeek);
  const changeKg = first && latest ? Math.round((latest.weightKg - first.weightKg) * 10) / 10 : null;
  let weeklyRateKg: number | null = null;
  if (sorted.length >= 2) {
    const firstDate = parseDay(sorted[0].date); const lastDate = parseDay(sorted[sorted.length - 1].date);
    const spanDays = Math.max(1, daysBetweenKeys(sorted[0].date, sorted[sorted.length - 1].date));
    void firstDate; void lastDate;
    if (spanDays >= 5) weeklyRateKg = Math.round((((latest!.weightKg - first!.weightKg) / spanDays) * 7) * 100) / 100;
  }
  const weeklySeries: { label: string; avgKg: number | null }[] = [];
  for (let i = 7; i >= 0; i--) {
    const w0 = addDays(ws, -7 * i); const w1 = addDays(w0, 7);
    weeklySeries.push({ label: dayKey(w0).slice(5), avgKg: avg(sorted.filter((w) => parseDay(w.date) >= w0 && parseDay(w.date) < w1)) });
  }
  const targetKg = profile?.targetWeightKg ?? null;
  const toGoKg = targetKg !== null && latest ? Math.round((targetKg - latest.weightKg) * 10) / 10 : null;
  let goalPct: number | null = null;
  if (targetKg !== null && latest && first && targetKg !== first.weightKg) {
    const total = targetKg - first.weightKg; const done = latest.weightKg - first.weightKg;
    goalPct = Math.max(0, Math.min(100, Math.round((done / total) * 100)));
  }
  let projectionWeeks: number | null = null;
  if (weeklyRateKg !== null && Math.abs(weeklyRateKg) > 0.05 && toGoKg !== null) {
    // Only project if the current direction moves toward the target.
    if ((toGoKg > 0 && weeklyRateKg > 0) || (toGoKg < 0 && weeklyRateKg < 0)) projectionWeeks = Math.round(Math.abs(toGoKg / weeklyRateKg) * 10) / 10;
  }
  return { startKg: first?.weightKg ?? null, latestKg: latest?.weightKg ?? null, changeKg, weeklyRateKg, weeklyAvgKg, weeklyAvgPrevKg, targetKg, toGoKg, goalPct, series, weeklySeries, projectionWeeks };
}

// ---------------------------------------------------------------------------
// Misc
// ---------------------------------------------------------------------------
export function goalLabel(id: string): string { return GOALS.find((g) => g.id === id)?.label ?? id; }
export function muscleName(id: string): string { return MUSCLE_BY_ID[id]?.common ?? id.replace(/_/g, ' '); }
export function todayNutritionTotals(nutrition: NutritionLog[], key: string) {
  const list = nutrition.filter((n) => n.date === key);
  return {
    calories: Math.round(list.reduce((t, n) => t + n.calories, 0)), proteinG: Math.round(list.reduce((t, n) => t + n.proteinG, 0)),
    carbsG: Math.round(list.reduce((t, n) => t + n.carbsG, 0)), fatG: Math.round(list.reduce((t, n) => t + n.fatG, 0)),
    costInr: Math.round(list.reduce((t, n) => t + (n.costInr ?? 0), 0)), count: list.length,
  };
}
