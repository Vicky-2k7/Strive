import { describe, expect, test } from 'bun:test';
import { NOW, FULL_PROFILE, pplScenario, sessionFromDay } from './scenario';
import {
  buildHeatmap, buildReport, buildStrength, calorieTarget, currentStreak, dayKey, heatStatusForStat, HEAT_COLORS, HEAT_LEGEND,
  muscleStats, plannedDatesBetween, proteinTarget, recoveryScore, todayNutritionTotals, weekConsistency, weekPlan, weightTrend, weeklyTargets,
} from '../src/lib/analytics';
import { generateProgram } from '../src/lib/fitness';

describe('mandatory scenario: 6-day PPL, chest 3x, pull skipped', () => {
  const { program, sessions } = pplScenario();

  test('program is a 6-day PPL with pull days in the plan', () => {
    expect(program.split).toBe('ppl');
    expect(program.days.length).toBe(6);
    expect(program.name.toLowerCase()).toContain('push / pull / legs');
    expect(program.days.filter((d) => d.name.startsWith('Pull')).length).toBe(2);
    expect(program.days.filter((d) => d.name.startsWith('Push')).length).toBe(2);
  });

  test('chest is trained 3 different days and back is neglected', () => {
    const ms = muscleStats(sessions, FULL_PROFILE, program, { now: NOW, rangeDays: 7 });
    const chest = ms.byId.pectoralis_major;
    expect(chest.frequency).toBe(3);
    expect(chest.effective).toBeGreaterThan(0);
    expect(chest.status).not.toBe('neglected');
    const lat = ms.byId.latissimus_dorsi;
    expect(lat.planned).toBe(true);
    expect(lat.effective).toBeLessThan(lat.target * 0.6);
    expect(lat.status).toBe('neglected');
    expect(lat.reason).toMatch(/no working sets are recorded|only \d+(\.\d+)? effective set\(s\)/);
  });

  test('heatmap uses the documented colours from recorded data', () => {
    expect(HEAT_COLORS).toEqual({ none: '#6b7280', neglected: '#dc4c4c', below: '#d7a531', onTarget: '#3fae6a', above: '#9b6ee0' });
    expect(HEAT_LEGEND.map((l) => l.status)).toEqual(['none', 'neglected', 'below', 'onTarget', 'above']);
    const heat = buildHeatmap('weekly', sessions, FULL_PROFILE, program, NOW);
    expect(heat.colors.latissimus_dorsi).toBe('neglected');
    expect(['below', 'onTarget', 'above']).toContain(heat.colors.pectoralis_major);
    const ms = muscleStats(sessions, FULL_PROFILE, program, { now: NOW, rangeDays: 7 });
    const untrainedUnplanned = ms.stats.find((s) => !s.planned && s.effective === 0);
    expect(untrainedUnplanned).toBeDefined();
    expect(heat.colors[untrainedUnplanned!.id]).toBe('none');
    const neg = buildHeatmap('neglected', sessions, FULL_PROFILE, program, NOW);
    expect(neg.colors.latissimus_dorsi).toBe('neglected');
    expect(neg.colors.pectoralis_major).toBe('onTarget');
    // Every colour comes with a legend entry.
    expect(heat.legend.length).toBe(5);
    expect(heatStatusForStat('weekly', ms.byId.latissimus_dorsi, sessions)).toBe('neglected');
  });

  test('weekly report explains the missed pull days and recommends pull next', () => {
    const report = buildReport(sessions, FULL_PROFILE, program, { now: NOW, period: 'week' });
    expect(report.planned).toBe(6);
    expect(report.completed).toBe(4);
    expect(report.missed).toBe(2);
    const pullMissed = report.analysis.find((a) => /pull session\(s\) missed/i.test(a.title));
    expect(pullMissed).toBeDefined();
    expect(pullMissed!.kind).toBe('warn');
    expect(pullMissed!.detail).toMatch(/completed \d+ push session\(s\)/i);
    expect(pullMissed!.detail).toMatch(/Prioritize your next pull workout/i);
    const pullRow = report.dayBreakdown.find((d) => d.group === 'pull');
    expect(pullRow?.planned).toBe(2);
    expect(pullRow?.missed).toBe(2);
    expect(pullRow?.completed).toBe(0);
    expect(report.neglected.some((m) => m.id === 'latissimus_dorsi')).toBe(true);
    expect(report.neglected.some((m) => m.id === 'pectoralis_major')).toBe(false);
    expect(report.heatmap.colors.latissimus_dorsi).toBe('neglected');
  });
});

describe('weekly plan, consistency and dates', () => {
  const { program, sessions } = pplScenario();
  test('weekPlan marks rest days and completed days', () => {
    const week = weekPlan(program, sessions, NOW);
    expect(week.length).toBe(7);
    expect(week[0].done).toBe(true); // Monday push done
    expect(week[1].done).toBe(false); // Tuesday pull missed
    expect(week[2].isRest).toBe(true); // Wednesday is a rest day
    expect(program.restDays).toEqual([2]);
  });
  test('consistency counts elapsed planned sessions only, rest days are never missed', () => {
    const c = weekConsistency(program, sessions, NOW);
    expect(c.plannedTotal).toBe(6);
    expect(c.completed).toBeGreaterThanOrEqual(3);
    expect(c.missed).toBe(2);
    expect(c.consistencyPct).toBeGreaterThan(0);
    expect(c.consistencyPct).toBeLessThanOrEqual(100);
  });
  test('plannedDatesBetween skips rest days', () => {
    const from = new Date(2026, 11, 21); const to = new Date(2026, 11, 28);
    const planned = plannedDatesBetween(program, from, to);
    expect(planned.length).toBe(6);
    expect(planned.some((p) => dayKey(p.date) === '2026-12-23')).toBe(false);
  });
  test('a missed planned training day resets the streak; a session today starts it again', () => {
    // Saturday (Pull 2) was planned and skipped, so the streak is broken.
    expect(currentStreak(program, sessions, NOW)).toBe(0);
    const withToday = [...sessions, sessionFromDay(program.days[5], NOW)];
    expect(currentStreak(program, withToday, NOW)).toBeGreaterThanOrEqual(1);
  });
});

describe('profile defaults and scaling', () => {
  test('skip defaults: 6 days, muscle-gain, no limitations; workload scales with experience', () => {
    const base = { ...FULL_PROFILE, daysPerWeek: 6, primaryGoal: 'muscle-gain', limitations: [], preferredDays: [0, 1, 2, 3, 4, 5] };
    const never = generateProgram({ ...base, experience: 'never' });
    const exp = generateProgram({ ...base, experience: '2to5y' });
    expect(never.days.length).toBe(6);
    expect(exp.days.length).toBe(6);
    const neverId = never.days[0].id; const expId = exp.days[0].id;
    if (neverId.slice(0, 3) === 'ppl' && expId.slice(0, 3) === 'ppl') {
      // Experienced lifters get the PPL split; beginners get a scaled full-body plan.
    }
    expect(exp.split).toBe('ppl');
    expect(never.split).not.toBe('ppl');
    const setsOf = (p: typeof never) => p.days.reduce((t, d) => t + d.exercises.reduce((a, e) => a + e.sets, 0), 0);
    expect(setsOf(never)).toBeLessThanOrEqual(setsOf(exp));
    // Weekly target rises with experience.
    expect(weeklyTargets({ ...base, experience: '2to5y' }).pectoralis_major).toBeGreaterThan(weeklyTargets({ ...base, experience: 'never' }).pectoralis_major);
  });
  test('calorie and protein targets come from profile data', () => {
    const cal = calorieTarget(FULL_PROFILE);
    expect(cal).toBeGreaterThan(2000);
    expect(cal).toBeLessThan(3500);
    expect(proteinTarget(FULL_PROFILE)).toBeGreaterThanOrEqual(100);
    expect(calorieTarget({ ...FULL_PROFILE, weightKg: null })).toBeNull();
  });
});

describe('strength, weight, recovery and nutrition analytics', () => {
  const { sessions } = pplScenario();
  test('strength engine detects progression and PRs', () => {
    const st = buildStrength(sessions);
    const chestEx = Object.values(st).find((x) => x.sessionCount >= 2);
    expect(chestEx).toBeDefined();
    expect(chestEx!.prs.length).toBeGreaterThanOrEqual(1);
    expect(chestEx!.bestE1rm).toBeGreaterThan(0);
    expect(chestEx!.prs[chestEx!.prs.length - 1].e1rm).toBeGreaterThanOrEqual(chestEx!.prs[0].e1rm);
  });
  test('weight trend computes change and weekly rate', () => {
    const weights = [
      { id: 'w1', date: '2026-12-01', weightKg: 72 }, { id: 'w2', date: '2026-12-08', weightKg: 72.4 },
      { id: 'w3', date: '2026-12-15', weightKg: 72.8 }, { id: 'w4', date: '2026-12-22', weightKg: 73.2 },
    ];
    const t = weightTrend(weights, FULL_PROFILE, NOW);
    expect(t.latestKg).toBe(73.2);
    expect(t.changeKg).toBeCloseTo(1.2, 5);
    expect(t.weeklyRateKg).not.toBeNull();
    expect(t.weeklyRateKg!).toBeGreaterThan(0.2);
    expect(t.toGoKg).toBeCloseTo(4.8, 5);
  });
  test('recovery score uses reported inputs only', () => {
    expect(recoveryScore({ id: 'r', date: '2026-12-26', sleepHours: 8, sleepQuality: 5, soreness: 0, fatigue: 0 })).toBe(100);
    expect(recoveryScore({ id: 'r', date: '2026-12-26', sleepHours: 4, sleepQuality: 1, soreness: 10, fatigue: 10 })).toBeLessThan(30);
    expect(recoveryScore({ id: 'r', date: '2026-12-26' })).toBeNull();
  });
  test('nutrition totals add up for the day', () => {
    const logs = [
      { id: 'n1', date: '2026-12-27', meal: 'Breakfast', name: 'Egg', qty: 2, calories: 144, proteinG: 12.6, carbsG: 0.8, fatG: 9.6, costInr: 14 },
      { id: 'n2', date: '2026-12-26', meal: 'Dinner', name: 'Dal', qty: 1, calories: 175, proteinG: 12, carbsG: 30, fatG: 1, costInr: 9 },
    ];
    const t = todayNutritionTotals(logs, '2026-12-27');
    expect(t.calories).toBe(144);
    expect(t.proteinG).toBe(13);
    expect(t.costInr).toBe(14);
    expect(t.count).toBe(1);
  });
});
