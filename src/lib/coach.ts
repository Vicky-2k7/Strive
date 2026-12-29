// STRIVE adaptive coach: deterministic, explainable rules over the user's data.
import type { NutritionLog, NutritionTargets, Profile, Program, ProgramDay, ProgramExercise, RecoveryLog, SessionDoc } from '../types';
import { EXERCISE_BY_ID, EXERCISES, SAFE_ALTERNATIVES, expandMuscle, LIMITATION_MUSCLES } from '../data/metadata';
import {
  addDays, buildStrength, dayKey, muscleStats, parseDay, plannedDatesBetween, todayPlan, weekPlan, weightTrend, dayKey as dk,
} from './analytics';
import { hasEquipment, isFlagged as flaggedEx } from './fitness';
import { DIET_PREFERENCES, dailyHistory, dayTotals, effectiveTargets, totalsForLogs } from './nutrition';

export type CoachActionKind = 'swap-days' | 'trim-plan' | 'replace-exercise' | 'add-exercise' | 'change-reps' | 'reduce-sets' | 'swap-exercise';

export interface CoachAction {
  label: string;
  kind: CoachActionKind;
  payload: Record<string, unknown>;
}
export interface CoachItem {
  id: string;
  severity: 'info' | 'warn' | 'good' | 'safety';
  title: string;
  detail: string;
  actions: CoachAction[];
}

export interface CoachInput {
  profile: Profile | null;
  program: Program | null;
  sessions: SessionDoc[];
  recovery?: RecoveryLog[];
  weights?: import('../types').BodyWeightLog[];
  nutrition?: NutritionLog[];
  nutritionTargets?: NutritionTargets | null;
  now?: Date;
}

/** Find a replacement exercise that trains the same main muscle and uses available equipment. */
export function findReplacement(exerciseId: string, program: Program, profile: Profile | null, opts: { avoid?: string[] } = {}): string | null {
  const def = EXERCISE_BY_ID[exerciseId];
  if (!def) return null;
  const used = new Set([...program.days.flatMap((d) => d.exercises.map((e) => e.exerciseId)), ...(opts.avoid ?? [])]);
  const equipment = profile?.equipment?.length ? profile.equipment : (['bodyweight', 'dumbbell'] as Profile['equipment']);
  const primary = new Set(def.primary.flatMap((m) => expandMuscle(m)));
  const maxDiff = profile?.experience === 'never' || profile?.experience === 'under6m' ? 2 : 3;
  if (def.substitution && EXERCISE_BY_ID[def.substitution] && !used.has(def.substitution)) return def.substitution;
  const candidates = EXERCISES.filter((e) => e.id !== exerciseId && !used.has(e.id) && e.category !== 'cardio' && e.category !== 'mobility' && e.difficulty <= maxDiff && hasEquipment(e, equipment) && !flaggedEx(e, profile?.limitations ?? []) && e.primary.some((m) => expandMuscle(m).some((id) => primary.has(id))));
  candidates.sort((a, b) => {
    const aP = a.primary.some((m) => expandMuscle(m).some((id) => primary.has(id))) ? 0 : 1;
    const bP = b.primary.some((m) => expandMuscle(m).some((id) => primary.has(id))) ? 0 : 1;
    return aP - bP || (a.pattern === def.pattern ? -1 : 0) - (b.pattern === def.pattern ? -1 : 0);
  });
  return candidates[0]?.id ?? null;
}

function clone(plan: Program): Program {
  return JSON.parse(JSON.stringify(plan)) as Program;
}

/** Pure: apply one coach action to a copy of the program. Returns the new program. */
export function applyCoachAction(plan: Program, action: CoachAction, profile: Profile | null): Program {
  const next = clone(plan);
  const p = action.payload as Record<string, unknown>;
  switch (action.kind) {
    case 'swap-days': {
      const a = Number(p.dayA); const b = Number(p.dayB);
      if (a >= 0 && b >= 0 && a < next.days.length && b < next.days.length) {
        // Move the missed day's session to today's slot.
        const [moved] = next.days.splice(a, 1);
        next.days.splice(b, 0, moved);
      }
      break;
    }
    case 'trim-plan': {
      const max = Number(p.maxExercises ?? 4);
      next.days = next.days.map((d) => ({ ...d, exercises: d.exercises.slice(0, max) }));
      break;
    }
    case 'replace-exercise':
    case 'swap-exercise': {
      const day = next.days.find((d) => d.id === p.dayId);
      if (day) {
        const idx = day.exercises.findIndex((e) => e.exerciseId === p.exerciseId);
        if (idx >= 0) {
          const to = String(p.toExerciseId ?? '');
          if (EXERCISE_BY_ID[to]) day.exercises[idx] = { ...day.exercises[idx], exerciseId: to, flagged: undefined };
        }
      }
      break;
    }
    case 'add-exercise': {
      const day = next.days.find((d) => d.id === p.dayId) ?? next.days[0];
      const exId = String(p.exerciseId ?? '');
      if (day && EXERCISE_BY_ID[exId] && !day.exercises.some((e) => e.exerciseId === exId)) {
        const pe: ProgramExercise = { exerciseId: exId, sets: Number(p.sets ?? 3), reps: String(p.reps ?? '10–12'), restSec: 90 };
        day.exercises.push(pe);
      }
      break;
    }
    case 'change-reps': {
      const day = next.days.find((d) => d.id === p.dayId);
      const ex = day?.exercises.find((e) => e.exerciseId === p.exerciseId);
      if (ex) ex.reps = String(p.reps ?? '8–12');
      break;
    }
    case 'reduce-sets': {
      const pct = Number(p.pct ?? 0.2);
      next.days = next.days.map((d) => ({ ...d, exercises: d.exercises.map((e) => ({ ...e, sets: Math.max(1, Math.round(e.sets * (1 - pct))) })) }));
      break;
    }
  }
  next.updatedAt = new Date().toISOString();
  void profile;
  return next;
}

export function coachRecommendations(input: CoachInput): CoachItem[] {
  const { profile, program, sessions } = input;
  const recovery = input.recovery ?? [];
  const now = input.now ?? new Date();
  const weights = input.weights ?? [];
  const items: CoachItem[] = [];
  if (!program || !profile) return items;
  const todayKey = dayKey(now);
  const today = todayPlan(program, sessions, now);
  const strength = buildStrength(sessions);
  const ms = muscleStats(sessions, profile, program, { now, rangeDays: 7 });
  const flags = profile.limitations ?? [];

  // 1. Missed session: a planned training day earlier this week that has no session.
  const week = weekPlan(program, sessions, now);
  const missed = week.filter((d) => !d.isRest && !d.done && d.dateKey < todayKey).pop();
  if (missed && today && !today.isRest && !today.done && missed.programDayId !== today.programDayId) {
    const mi = program.days.findIndex((d) => d.id === missed.programDayId);
    const ti = program.days.findIndex((d) => d.id === today.programDayId);
    const missedName = missed.name; const todayName = today.name;
    items.push({
      id: `missed-${missed.dateKey}`, severity: 'warn',
      title: `You missed ${missedName}`,
      detail: `Your plan had ${missedName} on ${missed.date.toLocaleDateString('en-IN', { weekday: 'long' })} with no saved session. Today is ${todayName}. You can move ${missedName} to today and shift ${todayName} to the next training day, or keep today's session and do ${missedName} next.`,
      actions: mi >= 0 && ti >= 0 && mi !== ti ? [{ label: `Move ${missedName} to today`, kind: 'swap-days', payload: { dayA: mi, dayB: ti } }] : [],
    });
  } else if (missed && today?.isRest) {
    items.push({
      id: `missed-${missed.dateKey}`, severity: 'warn', title: `You missed ${missed.name}`,
      detail: `Today is a rest day. An easy extra session is optional. Do not train through strong soreness or pain.`, actions: [],
    });
  }

  // 2. Short session: only 30 minutes today.
  if (profile.sessionMinutes <= 30) {
    const tooLong = program.days.some((d) => d.exercises.length > 4);
    if (tooLong) items.push({
      id: 'short-session', severity: 'info', title: 'Short on time?',
      detail: `Your profile says ${profile.sessionMinutes} minutes per session. Some days have more than 4 exercises. Keep the first 4 (the main compound lifts and one accessory move) and skip the rest.`,
      actions: [{ label: 'Limit all days to 4 exercises', kind: 'trim-plan', payload: { maxExercises: 4 } }],
    });
  }

  // 3. Equipment: plan exercises that need equipment you do not have.
  for (const day of program.days) {
    for (const pe of day.exercises) {
      const def = EXERCISE_BY_ID[pe.exerciseId];
      if (!def) continue;
      if (!hasEquipment(def, profile.equipment.length ? profile.equipment : ['bodyweight'])) {
        const to = findReplacement(pe.exerciseId, program, profile);
        if (to) items.push({
          id: `equip-${day.id}-${pe.exerciseId}`, severity: 'info', title: `${def.name} needs equipment you do not have`,
          detail: `${day.name} includes ${def.name} (${def.equipment.join(', ')}). ${EXERCISE_BY_ID[to].name} trains the same main muscles with your equipment.`,
          actions: [{ label: `Replace with ${EXERCISE_BY_ID[to].name}`, kind: 'replace-exercise', payload: { dayId: day.id, exerciseId: pe.exerciseId, toExerciseId: to } }],
        });
      }
    }
  }
  // 4. Flagged exercises from reported limitations.
  for (const day of program.days) {
    for (const pe of day.exercises) {
      const def = EXERCISE_BY_ID[pe.exerciseId];
      if (!def) continue;
      if (flaggedEx(def, flags) || pe.flagged) {
        const lim = flags.find((f) => (LIMITATION_MUSCLES[f] ?? []).some((m) => expandMuscle(m).some((id) => [...def.primary, ...def.secondary].some((x) => expandMuscle(x).includes(id))))) ?? flags[0];
        const safe = (SAFE_ALTERNATIVES[lim] ?? []).map((id) => EXERCISE_BY_ID[id]).filter((e) => e && hasEquipment(e, profile.equipment.length ? profile.equipment : ['bodyweight']));
        const alt = safe.find((e) => !day.exercises.some((x) => x.exerciseId === e.id)) ?? null;
        if (alt) items.push({
          id: `limit-${day.id}-${pe.exerciseId}`, severity: 'safety', title: `${def.name} may aggravate your reported ${lim.replace('-', ' ')} discomfort`,
          detail: `You reported ${lim.replace('-', ' ')} discomfort. ${alt.name} is a lower-risk option for ${day.name}. If pain continues, stop the exercise and speak to a doctor or physiotherapist. This is general guidance, not a diagnosis.`,
          actions: [{ label: `Use ${alt.name} instead`, kind: 'replace-exercise', payload: { dayId: day.id, exerciseId: pe.exerciseId, toExerciseId: alt.id } }],
        });
      }
    }
  }

  // 5. Neglected muscles: add an exercise to the day that trains a similar area, or the first day.
  if (today && !today.isRest) {
    for (const n of ms.stats.filter((x) => x.status === 'neglected' && x.planned).slice(0, 2)) {
      const day = program.days.find((d) => d.id === today.programDayId) ?? program.days[0];
      if (!day) continue;
      const candidate = EXERCISES.find((e) => e.category !== 'cardio' && e.category !== 'mobility' && e.primary.some((m) => expandMuscle(m).includes(n.id)) && hasEquipment(e, profile.equipment.length ? profile.equipment : ['bodyweight']) && !flaggedEx(e, flags) && !program.days.some((d) => d.exercises.some((x) => x.exerciseId === e.id)) && (profile.experience !== 'never' || e.difficulty <= 1));
      if (!candidate) continue;
      items.push({
        id: `neglected-${n.id}`, severity: 'warn', title: `${n.common} is neglected this week`,
        detail: `${n.reason} Add ${candidate.name} (${candidate.setsReps}) to your next ${day.name} session to bring ${n.common} back toward its target of ${n.target} effective sets per week.`,
        actions: [{ label: `Add ${candidate.name} to ${day.name}`, kind: 'add-exercise', payload: { dayId: day.id, exerciseId: candidate.id, sets: 3, reps: candidate.setsReps.split(' ')[0] || '10–12' } }],
      });
    }
  }

  // 6. Plateau: no estimated 1RM improvement for 3+ sessions and 14+ days.
  for (const [exId, st] of Object.entries(strength)) {
    if (!st.plateau) continue;
    const def = EXERCISE_BY_ID[exId];
    if (!def) continue;
    const day = program.days.find((d) => d.exercises.some((e) => e.exerciseId === exId));
    if (!day) continue;
    const current = day.exercises.find((e) => e.exerciseId === exId)!;
    const nextReps = def.category === 'compound' ? '5–8' : '12–15';
    items.push({
      id: `plateau-${exId}`, severity: 'info', title: `${def.name} has stopped progressing`,
      detail: `Your best estimated 1-rep max on ${def.name} (${st.bestE1rm} kg) has not improved for at least 3 sessions. Try a different repetition range (${nextReps}) for 3 weeks, add one rep at the same weight, or take a lighter week. A plateau is normal and is not a failure.`,
      actions: current.reps !== nextReps ? [{ label: `Change ${def.name} to ${nextReps} reps`, kind: 'change-reps', payload: { dayId: day.id, exerciseId: exId, reps: nextReps } }] : [],
    });
  }

  // 7. Recovery: low estimated recovery score, high soreness.
  const last7 = recovery.filter((r) => r.date >= dayKey(addDays(now, -7)) && r.date <= todayKey);
  const scores = last7.map((r) => r).filter((r) => typeof r.soreness === 'number' || typeof r.fatigue === 'number');
  const lowRec = scores.filter((r) => (r.soreness ?? 0) >= 7 || (r.fatigue ?? 0) >= 7);
  if (lowRec.length >= 2) {
    items.push({
      id: 'low-recovery', severity: 'warn', title: 'Your check-ins show high soreness or fatigue',
      detail: `You reported soreness or fatigue of 7 or higher on ${lowRec.length} days in the last week. Consider reducing sets by about 20% this week and protecting sleep. If soreness is sharp, local or lasts more than a few days, get advice from a health professional.`,
      actions: [{ label: 'Reduce sets by 20% this week', kind: 'reduce-sets', payload: { pct: 0.2 } }],
    });
  }

  // 8. Body weight direction vs goal.
  const wt = weightTrend(weights, profile, now);
  if (wt.weeklyRateKg !== null) {
    const goal = profile.primaryGoal;
    if ((goal === 'muscle-gain' || goal === 'lean-bulk') && wt.weeklyRateKg < -0.1) {
      items.push({ id: 'weight-drop', severity: 'info', title: 'Body weight is going down while your goal is muscle gain', detail: `Your weight changed by ${wt.weeklyRateKg} kg per week recently. Check that you eat enough protein and calories. Add about 200 kcal per day to your target if this continues for 2 more weeks.`, actions: [] });
    } else if ((goal === 'fat-loss' || goal === 'weight-loss') && wt.weeklyRateKg > 0.1 && wt.series.length >= 3) {
      items.push({ id: 'weight-up', severity: 'info', title: 'Body weight is going up while your goal is fat loss', detail: `Your weight changed by +${wt.weeklyRateKg} kg per week recently. Review portion sizes and logged meals before cutting calories further.`, actions: [] });
    } else if ((goal === 'fat-loss' || goal === 'weight-loss') && wt.weeklyRateKg < -0.9) {
      items.push({ id: 'weight-fast', severity: 'info', title: 'You are losing weight quickly', detail: `A rate above about 0.9 kg per week can cost muscle and energy. A rate of 0.3–0.7 kg per week is easier to keep.`, actions: [] });
    }
  }

  // 9. Consistency:
  const done28 = sessions.filter((s) => s.status !== 'abandoned' && +new Date(s.startedAt) >= +addDays(now, -28));
  const planned28 = plannedDatesBetween(program, addDays(now, -28), addDays(now, 1));
  const pct = planned28.length >= 6 ? Math.round((done28.length / planned28.length) * 100) : null;
  if (pct !== null && pct < 50) {
    items.push({ id: 'low-consistency', severity: 'info', title: `Consistency is ${pct}% over the last 4 weeks`, detail: `You completed ${done28.length} sessions against ${planned28.length} planned. If ${profile.daysPerWeek} days is hard to keep, reduce to ${Math.max(2, profile.daysPerWeek - 1)} days in Settings and update your profile to rebuild the plan. Fewer sessions that you finish beat more sessions that you skip.`, actions: [] });
  }

  // 10. Nutrition: protein below target over recent logged days, matched to the user's diet and budget.
  const foodLogs = input.nutrition ?? [];
  if (foodLogs.length > 0) {
    const targets = effectiveTargets(profile, input.nutritionTargets ?? null);
    const hist = dailyHistory(foodLogs, todayKey, 7).filter((h) => h.logged);
    const proteinTarget = targets.proteinG;
    if (proteinTarget && hist.length >= 2) {
      const avgProtein = Math.round((hist.reduce((t, h) => t + h.proteinG, 0) / hist.length) * 10) / 10;
      if (avgProtein < proteinTarget * 0.85) {
        const diet = profile.dietPreference ?? 'veg';
        const suggestions: Record<string, string> = {
          vegan: 'tofu, tempeh, soya chunks, dal, chickpeas or a plant protein shake',
          veg: 'paneer, curd, dal, rajma, chana, milk or soya chunks',
          eggetarian: 'boiled eggs, curd, paneer, dal or milk',
          nonveg: 'eggs, chicken, fish, curd, paneer or dal',
        };
        const dietLabel = DIET_PREFERENCES.find((d) => d.id === diet)?.label ?? diet;
        const budget = profile.nutritionBudgetInr ? ` Your monthly food budget is ₹${profile.nutritionBudgetInr}; cheap options such as dal, soya chunks, eggs and curd give the most protein per rupee.` : '';
        items.push({
          id: 'protein-low', severity: 'info', title: `Protein is below target on ${hist.length} logged day(s)`,
          detail: `Your average logged protein is ${avgProtein} g per day against an estimated target of ${proteinTarget} g. With your ${dietLabel} preference, add a protein-rich portion to one or two meals: ${suggestions[diet] ?? suggestions.veg}.${budget} Totals use only the days you logged, so log full days for a better average.`,
          actions: [],
        });
      }
    }
    const anyCalories = totalsForLogs(foodLogs.filter((l) => l.date >= dayKey(addDays(now, -6)))).calories;
    if (targets.calories && hist.length >= 2 && anyCalories > 0) {
      const avgCal = Math.round(hist.reduce((t, h) => t + h.calories, 0) / hist.length);
      if ((profile.primaryGoal === 'muscle-gain' || profile.primaryGoal === 'lean-bulk') && avgCal < targets.calories * 0.8) {
        items.push({ id: 'calories-low', severity: 'info', title: 'Calories look low for a muscle-gain goal', detail: `Your average logged intake is ${avgCal} kcal against an estimated target of ${targets.calories} kcal. Add a calorie-dense snack such as banana with peanut butter, milk, or an extra roti portion. Check that you log full days before you change your target.`, actions: [] });
      }
      const loggedToday = dayTotals(foodLogs, todayKey).count;
      if (loggedToday === 0 && hist.length >= 3) {
        items.push({ id: 'food-not-logged-today', severity: 'info', title: 'No food logged today yet', detail: 'Log your meals in the Diet Diary to keep your weekly nutrition average accurate. Search the food database or use a manual calorie entry for food you cannot find.' , actions: [] });
      }
    }
  }

  if (items.length === 0) {
    items.push({ id: 'all-good', severity: 'good', title: 'No changes needed right now', detail: 'Your plan matches your equipment, your reported limitations and your recent training. Keep logging workouts so the coach can spot changes early.', actions: [] });
  }
  return items;
}

/** Preview text for the next session, e.g. "Upper A – 5 exercises, about 45 min". */
export function daySummary(day: ProgramDay): string {
  const sets = day.exercises.reduce((t, e) => t + e.sets, 0);
  const est = day.exercises.reduce((t, e) => t + e.sets * ((e.restSec ?? 90) + 45), 0);
  return `${day.exercises.length} exercises · ${sets} sets · about ${Math.max(15, Math.round(est / 300) * 5)} min`;
}
export function startOfNextDay(offset: number, now = new Date()) { return parseDay(dk(addDays(now, offset))); }
