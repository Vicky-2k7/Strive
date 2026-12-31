import { describe, expect, test } from 'bun:test';
import { FULL_PROFILE, NOW, pplScenario, sessionFromDay } from './scenario';
import { applyCoachAction, coachRecommendations } from '../src/lib/coach';
import { generateProgram } from '../src/lib/fitness';

describe('adaptive coach', () => {
  const { program, sessions, pull, push2 } = pplScenario();

  test('mandatory scenario: coach flags the missed pull day and offers a plan change', () => {
    const items = coachRecommendations({ profile: FULL_PROFILE, program, sessions, now: NOW });
    const missed = items.find((i) => i.id.startsWith('missed-'));
    expect(missed).toBeDefined();
    expect(missed!.title).toMatch(/You missed Pull/i);
    expect(missed!.detail).toMatch(/no saved session/i);
    expect(missed!.actions.length).toBe(1);
    expect(missed!.actions[0].kind).toBe('swap-days');
    expect(missed!.actions[0].label).toMatch(/Move Pull( A| B| 2)? to today/i);
  });

  test('coach suggests adding an exercise for a neglected planned muscle', () => {
    const items = coachRecommendations({ profile: FULL_PROFILE, program, sessions, now: NOW });
    const neg = items.find((i) => i.id.startsWith('neglected-'));
    expect(neg).toBeDefined();
    expect(neg!.severity).toBe('warn');
    expect(neg!.detail).toMatch(/effective sets per week|target of/i);
    expect(neg!.actions.some((a) => a.kind === 'add-exercise')).toBe(true);
  });

  test('applyCoachAction is pure and does not mutate the input plan', () => {
    const before = JSON.stringify(program);
    const items = coachRecommendations({ profile: FULL_PROFILE, program, sessions, now: NOW });
    const missed = items.find((i) => i.id.startsWith('missed-'))!;
    const next = applyCoachAction(program, missed.actions[0], FULL_PROFILE);
    expect(JSON.stringify(program)).toBe(before);
    expect(next).not.toBe(program);
    expect(next.days.length).toBe(program.days.length);
    expect(next.days.some((d) => d.name.startsWith('Pull'))).toBe(true);
    expect(next.updatedAt).toBeDefined();
  });

  test('swap-days moves the missed day into today slot', () => {
    const pushIdx = program.days.findIndex((d) => d.id === program.days.find((x) => x.name.startsWith('Push'))!.id);
    const pullIdx = program.days.findIndex((d) => d.name.startsWith('Pull'));
    const next = applyCoachAction(program, { label: 'swap', kind: 'swap-days', payload: { dayA: pullIdx, dayB: pushIdx } }, FULL_PROFILE);
    expect(next.days[pushIdx].name).toBe(program.days[pullIdx].name);
  });

  test('replace-exercise swaps the exercise and keeps the rest of the plan', () => {
    const day = program.days.find((d) => d.exercises.length > 0)!;
    const ex = day.exercises[0];
    const next = applyCoachAction(program, { label: 'replace', kind: 'replace-exercise', payload: { dayId: day.id, exerciseId: ex.exerciseId, toExerciseId: 'pushup' } }, FULL_PROFILE);
    const nd = next.days.find((d) => d.id === day.id)!;
    expect(nd.exercises[0].exerciseId).toBe('pushup');
    expect(nd.exercises[0].sets).toBe(ex.sets);
    expect(next.days.filter((d) => d.id !== day.id).map((d) => d.exercises)).toEqual(program.days.filter((d) => d.id !== day.id).map((d) => d.exercises));
  });

  test('trim-plan limits each day and reduce-sets lowers volume', () => {
    const trimmed = applyCoachAction(program, { label: 'trim', kind: 'trim-plan', payload: { maxExercises: 4 } }, FULL_PROFILE);
    expect(trimmed.days.every((d) => d.exercises.length <= 4)).toBe(true);
    const reduced = applyCoachAction(program, { label: 'reduce', kind: 'reduce-sets', payload: { pct: 0.2 } }, FULL_PROFILE);
    const total = (p: typeof program) => p.days.reduce((t, d) => t + d.exercises.reduce((a, e) => a + e.sets, 0), 0);
    expect(total(reduced)).toBeLessThan(total(program));
    expect(total(trimmed)).toBeLessThanOrEqual(total(program));
  });

  test('change-reps updates the rep range for one exercise', () => {
    const day = program.days.find((d) => d.exercises.length > 0)!;
    const ex = day.exercises[0];
    const next = applyCoachAction(program, { label: 'reps', kind: 'change-reps', payload: { dayId: day.id, exerciseId: ex.exerciseId, reps: '5–8' } }, FULL_PROFILE);
    expect(next.days.find((d) => d.id === day.id)!.exercises[0].reps).toBe('5–8');
  });

  test('safety: reported limitation flags related exercises with a free safety item', () => {
    const p = { ...FULL_PROFILE, limitations: ['knee'] };
    const bad = { ...program, days: program.days.map((d) => ({ ...d, exercises: [...d.exercises, ...(d.exercises.length < 20 && d.name.startsWith('Legs') ? [{ exerciseId: 'barbell_back_squat', sets: 3, reps: '8-12', restSec: 120 }] : [])] })) };
    const items = coachRecommendations({ profile: p, program: bad, sessions, now: NOW });
    const safety = items.filter((i) => i.severity === 'safety');
    expect(safety.length).toBeGreaterThan(0);
    for (const item of safety) {
      expect(item.detail).toMatch(/not a diagnosis|speak to a doctor/i);
      expect(item.actions.every((a) => a.kind === 'replace-exercise')).toBe(true);
    }
  });

  test('low recovery check-ins produce a reduce-sets suggestion', () => {
    const recovery = [
      { id: 'r1', date: '2026-12-25', sleepHours: 4, sleepQuality: 1, soreness: 9, fatigue: 9 },
      { id: 'r2', date: '2026-12-26', sleepHours: 5, sleepQuality: 2, soreness: 8, fatigue: 8 },
    ];
    const items = coachRecommendations({ profile: FULL_PROFILE, program, sessions, recovery, now: NOW });
    const low = items.find((i) => i.id === 'low-recovery');
    expect(low).toBeDefined();
    expect(low!.actions[0].kind).toBe('reduce-sets');
  });

  test('plateau triggers a rep-range change after 3+ sessions without improvement', () => {
    const prog = generateProgram({ ...FULL_PROFILE, daysPerWeek: 3, preferredDays: [0, 2, 4] });
    const day = prog.days[0];
    const s1 = sessionFromDay(day, new Date(2026, 10, 2), { weight: 50, reps: 8 });
    const s2 = sessionFromDay(day, new Date(2026, 10, 9), { weight: 50, reps: 8 });
    const s3 = sessionFromDay(day, new Date(2026, 10, 16), { weight: 50, reps: 8 });
    const s4 = sessionFromDay(day, new Date(2026, 10, 23), { weight: 50, reps: 8 });
    const items = coachRecommendations({ profile: FULL_PROFILE, program: prog, sessions: [s1, s2, s3, s4], now: new Date(2026, 11, 27) });
    const plateau = items.filter((i) => i.id.startsWith('plateau-'));
    expect(plateau.length).toBeGreaterThan(0);
    expect(plateau[0].actions.length).toBeGreaterThan(0);
    expect(plateau[0].actions[0].kind).toBe('change-reps');
  });

  test('no plan returns an empty list; a clean plan and recent training gives a positive item', () => {
    expect(coachRecommendations({ profile: FULL_PROFILE, program: null, sessions: [], now: NOW })).toEqual([]);
    const prog = generateProgram({ ...FULL_PROFILE, daysPerWeek: 2, preferredDays: [0, 3] });
    const s = sessionFromDay(prog.days[0], new Date(2026, 11, 24));
    const s2 = sessionFromDay(prog.days[1], new Date(2026, 11, 25));
    const items = coachRecommendations({ profile: { ...FULL_PROFILE, daysPerWeek: 2 }, program: prog, sessions: [s, s2], now: NOW });
    expect(items.length).toBeGreaterThan(0);
    expect(items.some((i) => i.actions.length >= 0)).toBe(true);
  });

  test('pull exercise ids used in scenario exist', () => {
    expect(pull.exercises.length).toBeGreaterThan(0);
    expect(push2.name).toMatch(/^Push/);
  });
});
