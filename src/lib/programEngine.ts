// Programme generation engine: reads the profile, selects a compatible methodology,
// builds Week A and Week B, resolves equipment and limitations, and sets prescriptions.
import type { Exercise, Profile, Program, ProgramDay, ProgramExercise, SessionDoc } from '../types';
import { EXERCISES, EXERCISE_BY_ID, expandMuscle, LIMITATION_MUSCLES } from '../data/metadata';
import { METHODOLOGIES, METHODOLOGY_BY_ID, OBJECTIVE_BY_ID, methodologiesForDays, sessionsForDays, type MethodologyDef, type SessionTemplate } from '../data/programCatalog';

function hasEquipment(ex: Exercise, equipment: string[]): boolean {
  if (ex.equipment.includes('bodyweight')) return true;
  return ex.equipment.every((eq) => equipment.includes(eq));
}
function flaggedMuscles(limitations: string[]): Set<string> {
  const set = new Set<string>();
  for (const l of limitations) for (const m of LIMITATION_MUSCLES[l] ?? []) expandMuscle(m).forEach((x) => set.add(x));
  return set;
}

export type ObjectiveKind = 'hypertrophy' | 'strength' | 'power' | 'endurance' | 'general' | 'mobility' | 'cardio';

export function objectiveKind(p: Profile): ObjectiveKind {
  const id = p.objectiveId || '';
  const goal = p.primaryGoal;
  if (['mobility-flexibility', 'return-to-exercise'].includes(id) || goal === 'mobility') return id === 'return-to-exercise' ? 'general' : 'mobility';
  if (['strength-development', 'powerlifting', 'powerbuilding'].includes(id) || goal === 'strength') return 'strength';
  if (id === 'bodybuilding' || id === 'muscle-building' || id === 'body-recomposition') return 'hypertrophy';
  if (id === 'explosive-power' || id === 'athletic-performance' || goal === 'athletic') return 'power';
  if (id === 'muscular-endurance' || id === 'cardiovascular-fitness' || id === 'running-performance' || goal === 'endurance') return 'endurance';
  if (id === 'weight-loss' || id === 'fat-loss-muscle' || goal === 'fat-loss' || goal === 'weight-loss') return 'general';
  return 'general';
}

const isBeginner = (p: Profile) => p.experience === 'never' || p.experience === 'under6m' || p.objectiveId === 'return-to-exercise';

/** Resolve one template exercise id to an exercise the user can do safely with their equipment. */
function resolveExercise(exId: string, p: Profile, flagged: Set<string>, disliked: Set<string>): Exercise | null {
  const equipment = p.equipment?.length ? p.equipment : ['bodyweight'];
  const allowed = (ex: Exercise | undefined): boolean => {
    if (!ex) return false;
    if (!hasEquipment(ex, equipment)) return false;
    if (disliked.has(ex.id)) return false;
    if (ex.primary.some((m) => expandMuscle(m).some((x) => flagged.has(x)))) return false;
    return true;
  };
  const ref = (EXERCISE_BY_ID as Record<string, Exercise | undefined>)[exId];
  if (ref && allowed(ref)) return ref;
  const pool: Exercise[] = EXERCISES.filter((ex) => allowed(ex) && (!ref || ex.category === ref.category));
  if (ref) {
    const samePattern = pool.filter((ex) => ex.pattern === ref.pattern);
    if (samePattern.length) return samePattern.sort((a, b) => a.difficulty - b.difficulty)[0];
    const primary = new Set(ref.primary.flatMap((m) => expandMuscle(m)));
    const sameMuscle = pool.filter((ex) => ex.primary.some((m) => expandMuscle(m).some((x) => primary.has(x))));
    if (sameMuscle.length) return sameMuscle.sort((a, b) => a.difficulty - b.difficulty)[0];
  }
  const any = pool.filter((ex) => ex.category !== 'mobility').sort((a, b) => a.difficulty - b.difficulty);
  return any[0] ?? pool[0] ?? null;
}

function prescriptionFor(ex: Exercise, p: Profile, exerciseIndex: number): ProgramExercise {
  const kind = objectiveKind(p);
  const beginner = isBeginner(p);
  const flagged = false;
  const advanced = p.experience === '2to5y' || p.experience === '5plus';
  let sets = 3; let reps = '8–12'; let restSec = 90; let intensity = 'RPE 7–8 · 2–3 reps in reserve'; let measure: ProgramExercise['measure'] = 'reps'; let progression = 'Add one rep per set. When you reach the top of the range on every set, add the smallest weight increase.';

  if (ex.category === 'cardio') {
    const mins = kind === 'endurance' ? 30 : p.objectiveId === 'cardiovascular-fitness' ? 25 : 20;
    return { exerciseId: ex.id, sets: 1, reps: String(mins), restSec: 60, intensity: 'Easy to moderate: you can talk in short sentences (RPE 4–6).', measure: 'minutes', progression: 'Add 5 minutes every 1–2 weeks while the effort stays easy.' };
  }
  if (ex.category === 'mobility') {
    sets = 2; reps = ex.id.includes('stretch') || ex.id === 'childs_pose' ? '1' : '8'; restSec = 20;
    intensity = ex.id.includes('stretch') || ex.id === 'childs_pose' ? 'Hold 30 seconds in a gentle range.' : 'Slow and controlled, no pain.';
    measure = ex.id.includes('stretch') || ex.id === 'childs_pose' ? 'minutes' : 'reps';
    if (measure === 'minutes') reps = '1';
    progression = 'Move a little further only when the range feels easy and pain-free.';
  } else if (kind === 'strength') {
    if (ex.category === 'compound') { sets = beginner ? 2 : advanced ? 5 : 4; reps = beginner ? '5–8' : '3–6'; restSec = 150; intensity = beginner ? 'RPE 6–7 · 3–4 reps in reserve' : 'RPE 7–8 · 2–3 reps in reserve'; progression = 'Add 2.5 kg (or the smallest step) when you complete all sets at the top of the range with good form. Never grind a failed rep.'; }
    else { sets = beginner ? 2 : 3; reps = '8–12'; restSec = 90; intensity = 'RPE 7–8 · 2 reps in reserve'; }
    if (beginner) progression = 'Learn the movement first. Add reps slowly before adding weight.';
  } else if (kind === 'power') {
    if (ex.category === 'compound' && ['jump', 'agility', 'medicine_ball', 'kettlebell_swing'].includes(ex.pattern)) { sets = beginner ? 2 : 4; reps = '3–5'; restSec = 90; intensity = 'Move fast, land soft, stop when speed drops.'; progression = 'Add one rep or a small height only when every rep is fast and controlled.'; }
    else if (ex.category === 'compound') { sets = beginner ? 2 : 4; reps = '4–6'; restSec = 120; intensity = 'RPE 7–8, bar speed fast.'; progression = 'Add weight only when every rep is fast and technical.'; }
    else { sets = beginner ? 2 : 3; reps = '8–12'; restSec = 75; intensity = 'RPE 7–8 · 2 reps in reserve'; }
  } else if (kind === 'endurance') {
    if (ex.category === 'compound') { sets = beginner ? 2 : 3; reps = '12–15'; restSec = 75; intensity = 'RPE 6–7 · 3 reps in reserve'; progression = 'Add reps up to 15–20, then add a small weight increase.'; }
    else { sets = beginner ? 2 : 3; reps = '15–20'; restSec = 60; intensity = 'RPE 6–7 · 3 reps in reserve'; progression = 'Add reps each week until the top of the range, then add weight.'; }
  } else if (kind === 'mobility') {
    sets = 2; reps = '8'; restSec = 30; intensity = 'Gentle range, no pain.'; progression = 'Add range or time slowly.';
  } else {
    if (ex.category === 'compound') { sets = beginner ? 2 : 3; reps = beginner ? '8–10' : '6–12'; restSec = 90; intensity = beginner ? 'RPE 6–7 · 3–4 reps in reserve' : 'RPE 7–8 · 2–3 reps in reserve'; progression = 'Use double progression: add reps within the range, then add the smallest weight increase and return to the bottom of the range.'; }
    else { sets = beginner ? 2 : 3; reps = '10–15'; restSec = 60; intensity = 'RPE 7–8 · 2 reps in reserve'; }
  }
  // Short sessions reduce sets slightly; priority muscles get one extra set on their first exercise.
  if ((p.sessionMinutes || 45) < 35 && sets > 2) sets -= 1;
  if (exerciseIndex === 0 && p.priorityMuscles?.length && ex.primary.some((m) => p.priorityMuscles!.includes(m)) && sets < 5) sets += 1;
  return { exerciseId: ex.id, sets, reps, restSec, intensity, measure, progression, flagged: flagged ? true : undefined };
}

function buildSession(tpl: SessionTemplate, id: string, p: Profile, flagged: Set<string>, disliked: Set<string>, cap: number): ProgramDay {
  const picked: ProgramExercise[] = [];
  const used = new Set<string>();
  for (const exId of tpl.exercises) {
    if (picked.length >= cap) break;
    const ex = resolveExercise(exId, p, flagged, disliked);
    if (!ex || used.has(ex.id)) continue;
    used.add(ex.id);
    picked.push(prescriptionFor(ex, p, picked.length));
  }
  // Ensure a useful minimum: fill from safe exercises for the same muscles.
  if (picked.length < Math.min(3, cap) && tpl.exercises.length >= 3) {
    for (const ex of EXERCISES) {
      if (picked.length >= Math.min(3, cap)) break;
      if (ex.category === 'cardio' || ex.category === 'mobility' || used.has(ex.id)) continue;
      const equipment = p.equipment?.length ? p.equipment : ['bodyweight'];
      if (!hasEquipment(ex, equipment)) continue;
      if (ex.primary.some((m) => expandMuscle(m).some((x) => flagged.has(x))) || disliked.has(ex.id)) continue;
      used.add(ex.id); picked.push(prescriptionFor(ex, p, picked.length));
    }
  }
  const trained = [...new Set(picked.flatMap((pe) => EXERCISE_BY_ID[pe.exerciseId]?.primary ?? []))].map((m) => m.replace(/_/g, ' '));
  const light = picked.some((pe) => ['cardio', 'mobility'].includes(EXERCISE_BY_ID[pe.exerciseId]?.category ?? ''));
  const warmup = light
    ? ['2–3 minutes easy movement at low effort', 'Move each joint through a smooth, pain-free range']
    : ['4–6 minutes light cardio (walk, bike or row) to raise body temperature', 'Dynamic mobility for the session muscles: 8–10 controlled reps each', trained.length ? `First exercise: 1–2 lighter warm-up sets before working sets` : '1–2 lighter warm-up sets before working sets'];
  const cooldown = light
    ? ['2 minutes slow breathing and easy walking', 'Hold any stretch that felt tight for 20–30 seconds']
    : ['2–3 minutes easy walking while breathing slows', trained.length ? `20–30 second static stretch for: ${trained.slice(0, 4).join(', ')}` : '20–30 second static stretch for the muscles you trained', 'Slow nasal breathing for 1 minute'];
  return { id, name: tpl.name, focus: tpl.focus, exercises: picked, warmup, cooldown };
}

/** Pick the methodology: explicit choice when valid, otherwise a sensible default for the profile. */
export function chooseMethodology(p: Profile): MethodologyDef {
  const days = Math.max(1, Math.min(7, p.daysPerWeek || 3));
  if (p.methodologyId && METHODOLOGY_BY_ID[p.methodologyId] && days >= METHODOLOGY_BY_ID[p.methodologyId].minDays && days <= METHODOLOGY_BY_ID[p.methodologyId].maxDays) return METHODOLOGY_BY_ID[p.methodologyId];
  const dayOptions = methodologiesForDays(days).filter((m) => m.id !== 'custom_programme');
  const pick = (id: string) => dayOptions.find((m) => m.id === id);
  const goal = p.objectiveId || p.primaryGoal;
  if (goal === 'powerlifting' && pick('powerlifting')) return pick('powerlifting')!;
  if (goal === 'bodybuilding' && pick('bro_split')) return pick('bro_split')!;
  if (goal === 'powerbuilding' && pick('powerbuilding')) return pick('powerbuilding')!;
  if (goal === 'calisthenics' && pick('calisthenics')) return pick('calisthenics')!;
  if ((goal === 'mobility-flexibility' || p.primaryGoal === 'mobility') && pick('mobility_flexibility')) return pick('mobility_flexibility')!;
  if (goal === 'combat-conditioning' && pick('combat_conditioning')) return pick('combat_conditioning')!;
  if (goal === 'running-performance' && pick('running')) return pick('running')!;
  if (goal === 'cardiovascular-fitness' && pick('cardiovascular_training')) return pick('cardiovascular_training')!;
  if ((goal === 'functional-fitness' || goal === 'athletic-performance') && pick('functional_fitness')) return pick('functional_fitness')!;
  if (p.experience === 'never' && pick('beginner_foundation')) return pick('beginner_foundation')!;
  // Beginners with 5+ days get a balanced upper/lower plan instead of a demanding PPL rotation.
  if (isBeginner(p) && pick('upper_lower')) return pick('upper_lower')!;
  const nonBeginner = !isBeginner(p);
  if (days >= 5 && days <= 6 && nonBeginner && pick('ppl')) return pick('ppl')!;
  if (days === 4 && pick('upper_lower')) return pick('upper_lower')!;
  if (pick('full_body')) return pick('full_body')!;
  return dayOptions[0] ?? METHODOLOGIES[0];
}

export function generateCatalogueProgram(p: Profile): Program {
  const days = Math.max(1, Math.min(7, p.daysPerWeek || 3));
  const methodology = chooseMethodology(p);
  const flagged = flaggedMuscles(p.limitations ?? []);
  const disliked = new Set(p.dislikedExercises ?? []);
  const equipment = p.equipment?.length ? p.equipment : ['bodyweight'];
  const mins = p.sessionMinutes || 45;
  const baseCap = mins < 35 ? 5 : mins < 50 ? 6 : 8;

  const buildWeek = (templates: SessionTemplate[], weekKey: 'A' | 'B'): ProgramDay[] => {
    const chosen = sessionsForDays(templates, days);
    return chosen.map((tpl, i) => {
      const isCardioOrMobility = ['cardio', 'mobility'].includes(methodology.category);
      const exCats = tpl.exercises.map((id) => EXERCISE_BY_ID[id]?.category).filter(Boolean);
      const onlyBodyweightish = exCats.every((c) => c === 'cardio' || c === 'mobility');
      const cap = isCardioOrMobility || onlyBodyweightish ? Math.max(3, tpl.exercises.length) : Math.min(baseCap, Math.max(4, Math.round(mins / 9)));
      return buildSession(tpl, `${methodology.id}-${weekKey}-${i}`, p, flagged, disliked, cap);
    });
  };

  const weekA = buildWeek(methodology.weekA, 'A');
  const weekB = buildWeek(methodology.weekB, 'B');
  const count = weekA.length;

  // Training weekdays (0 = Monday ... 6 = Sunday). Prefer the user's days when they fit.
  const preferred = [...new Set((p.preferredDays ?? []).filter((d) => d >= 0 && d <= 6))].sort((a, b) => a - b);
  const defaults: Record<number, number[]> = { 1: [0], 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5], 7: [0, 1, 2, 3, 4, 5, 6] };
  // Rest sides: take user's preferred days first, but for days >= 6 prefer the standard pattern with a mid-week rest unless the user picked specific days.
  let schedule = preferred.length >= count ? preferred.slice(0, count) : defaults[count] ?? defaults[3];
  if (count === 6 && preferred.length > count) schedule = preferred.slice(0, 6);
  schedule = schedule.slice(0, count);
  // Keep at least one rest day when 7 days are available? Programmes may train daily only if the methodology allows it.
  const restDays = [0, 1, 2, 3, 4, 5, 6].filter((d) => !schedule.includes(d));
  const objective = p.objectiveId && OBJECTIVE_BY_ID[p.objectiveId] ? p.objectiveId : (p.primaryGoal || 'general-fitness');

  const displayName = methodology.id === 'ppl' ? 'Push / Pull / Legs' : methodology.label;
  return {
    id: `prog-${Date.now()}`,
    name: `${count}-day ${displayName} programme`,
    split: methodology.id,
    goal: objective,
    methodologyId: methodology.id,
    objectiveId: objective,
    week: 'A',
    weeks: { A: weekA, B: weekB },
    days: weekA,
    createdAt: new Date().toISOString(),
    schedule,
    restDays,
  };
}

/** Map each exercise id to the methodology ids that use it in a template. */
export function exerciseMethodologyMap(): Record<string, string[]> {
  const map: Record<string, Set<string>> = {};
  for (const m of METHODOLOGIES) {
    for (const tpl of [...m.weekA, ...m.weekB]) {
      for (const id of tpl.exercises) (map[id] ??= new Set()).add(m.id);
    }
  }
  return Object.fromEntries(Object.entries(map).map(([id, set]) => [id, [...set]]));
}

/** Automated audit of the catalogue. Returns a list of problems (empty = clean). */
export function auditCatalogue(): { problems: string[]; sessionCount: number; weekCount: number } {
  const problems: string[] = [];
  let sessionCount = 0; let weekCount = 0;
  for (const m of METHODOLOGIES) {
    if (!m.weekA.length || !m.weekB.length) problems.push(`${m.id}: missing Week A or Week B`);
    weekCount += 2;
    for (const [key, week] of [['A', m.weekA], ['B', m.weekB]] as const) {
      if (week.length < m.minDays) problems.push(`${m.id} Week ${key}: only ${week.length} sessions for minimum ${m.minDays} days`);
      for (const tpl of week) {
        sessionCount += 1;
        if (!tpl.exercises.length) problems.push(`${m.id} Week ${key} ${tpl.name}: no exercises`);
        for (const id of tpl.exercises) if (!EXERCISE_BY_ID[id]) problems.push(`${m.id} Week ${key} ${tpl.name}: unknown exercise ${id}`);
      }
    }
    for (const id of ['weekA', 'weekB'] as const) {
      const names = m[id].map((t) => t.name);
      if (new Set(names).size !== names.length) problems.push(`${m.id} ${id}: duplicate session names`);
    }
  }
  return { problems, sessionCount, weekCount };
}

/** Fatigue-aware next-session suggestions from completed history. */
export function progressionSuggestions(program: Program | null, sessions: SessionDoc[]): { exerciseId: string; name: string; advice: string }[] {
  if (!program) return [];
  const out: { exerciseId: string; name: string; advice: string }[] = [];
  const cutoff = Date.now() - 21 * 86400000;
  const recent = sessions.filter((s) => s.status !== 'abandoned' && +new Date(s.finishedAt ?? s.startedAt) >= cutoff);
  const seen = new Set<string>();
  for (const day of program.days) {
    for (const pe of day.exercises) {
      if (seen.has(pe.exerciseId)) continue;
      const ex = EXERCISE_BY_ID[pe.exerciseId];
      if (!ex || ex.category === 'cardio' || ex.category === 'mobility') continue;
      const sets = recent.flatMap((s) => s.exercises.filter((e) => e.exerciseId === pe.exerciseId && e.status !== 'skipped').flatMap((e) => e.sets.filter((x) => x.done)));
      if (sets.length === 0) continue;
      seen.add(pe.exerciseId);
      const last = sets[sets.length - 1];
      const high = Number(String(pe.reps).split(/[–-]/).pop()) || 12;
      if (sets.length >= pe.sets && sets.slice(-pe.sets).every((x) => x.reps >= high)) out.push({ exerciseId: pe.exerciseId, name: ex.name, advice: `You reached ${high} reps on all sets last time. Add a small weight increase and work back up the rep range.` });
      else if (sets.some((x) => (x.rpe ?? 0) >= 9.5) && sets.slice(-3).every((x) => (x.rpe ?? 0) >= 9)) out.push({ exerciseId: pe.exerciseId, name: ex.name, advice: 'Recent sets were very hard. Keep the weight or reduce one set, and consider a lighter deload week if fatigue stays high.' });
      else if (ex.loggingType === 'reps' || ex.loggingType === 'weight_reps') out.push({ exerciseId: pe.exerciseId, name: ex.name, advice: `Last time: ${last.weightKg > 0 ? `${last.weightKg} kg × ` : ''}${last.reps} reps. Try to add one rep per set with the same form.` });
    }
  }
  return out.slice(0, 6);
}
