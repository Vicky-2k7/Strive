// The mandatory scenario: 6-day Push/Pull/Legs plan, chest trained 3 times in the week,
// and both planned pull days skipped.
import type { ProgramDay, SessionDoc } from '../src/types';
import type { Profile } from '../src/types';
import { generateProgram } from '../src/lib/fitness';

export const FULL_PROFILE: Profile = {
  name: 'Scenario Athlete', age: 22, gender: 'male', anatomyModel: 'male', heightCm: 175, weightKg: 72, targetWeightKg: 78, units: 'metric',
  experience: '1to2y', primaryGoal: 'muscle-gain', secondaryGoals: [], environment: 'gym',
  equipment: ['bodyweight', 'dumbbell', 'barbell', 'ez-bar', 'plates', 'bench', 'cable', 'machine', 'pullup-bar', 'leg-press', 'kettlebell'],
  daysPerWeek: 6, sessionMinutes: 60, preferredDays: [0, 1, 3, 4, 5, 6], preferredTime: 'evening', limitations: [],
  dietPreference: 'nonveg', foodRestrictions: [], nutritionBudgetInr: 3000, cookingEquipment: 'induction', hostelMeals: false, gymPreference: 'gym', onboarded: true,
};

// Sunday 27 December 2026, 12:00 local time. The week starts on Monday 21 December 2026.
export const NOW = new Date(2026, 11, 27, 12, 0, 0);

function at(y: number, m: number, d: number, hour = 18): Date {
  return new Date(y, m, d, hour, 0, 0);
}

export function sessionFromDay(day: ProgramDay, startedAt: Date, opts: { weight?: number; reps?: number; name?: string } = {}): SessionDoc {
  const weight = opts.weight ?? 40;
  const reps = opts.reps ?? 10;
  const id = `sess-${day.id}-${startedAt.getTime()}`;
  return {
    id, programDayId: day.id, name: opts.name ?? day.name,
    startedAt: startedAt.toISOString(), finishedAt: new Date(startedAt.getTime() + 45 * 60000).toISOString(), durationMin: 45,
    status: 'completed',
    exercises: day.exercises.map((pe, i) => ({
      id: `${id}-e${i}`, exerciseId: pe.exerciseId, position: i, status: 'completed' as const,
      sets: Array.from({ length: pe.sets }, (_, k) => ({ id: `${id}-e${i}-s${k}`, setIndex: k, weightKg: weight, reps, rpe: 8, done: true })),
    })),
  };
}

export function pplScenario() {
  const program = generateProgram(FULL_PROFILE);
  // Schedule (preferred days Mon, Tue, Thu, Fri, Sat, Sun) maps to:
  // Mon Push, Tue Pull, Thu Legs, Fri Push 2, Sat Pull 2, Sun Legs 2.
  const [push, , legs, push2] = program.days;
  const sessions: SessionDoc[] = [
    sessionFromDay(push, at(2026, 11, 21)), // Monday: Push (chest 1)
    sessionFromDay(push, at(2026, 11, 23), { weight: 42.5, name: 'Push (extra chest day)' }), // Wednesday (no planned session): chest 2
    sessionFromDay(legs, at(2026, 11, 24)), // Thursday: Legs
    sessionFromDay(push2, at(2026, 11, 25), { weight: 45 }), // Friday: Push 2 (chest 3)
  ];
  return { program, sessions, push, pull: program.days[1], push2, pull2: program.days[4] };
}
