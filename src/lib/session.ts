import type { ProgramDay, SessionDoc, SessionExerciseDoc, SetLog } from '../types';
import { newId } from './store';

export const ACTIVE_KEY = 'strive-active-v2';

export function parseReps(reps: string): number {
  const m = reps.match(/\d+/);
  return m ? Number(m[0]) : 10;
}

export function newSession(day: ProgramDay | null, name?: string): SessionDoc {
  const id = newId('sess');
  const exercises: SessionExerciseDoc[] = (day?.exercises ?? []).map((pe, i) => {
    const target = parseReps(pe.reps);
    const sets: SetLog[] = Array.from({ length: Math.max(1, pe.sets) }, (_, k) => ({
      id: `${id}-e${i}-s${k}`, setIndex: k, weightKg: 0, reps: target, rpe: null, done: false,
    }));
    return { id: `${id}-e${i}`, exerciseId: pe.exerciseId, position: i, status: 'pending' as const, sets };
  });
  return {
    id, programDayId: day?.id, name: name ?? day?.name ?? 'Workout', startedAt: new Date().toISOString(), notes: '', exercises,
    status: 'completed',
  };
}

export function loadDraft(): SessionDoc | null {
  try { const raw = localStorage.getItem(ACTIVE_KEY); return raw ? JSON.parse(raw) : null; } catch { return null; }
}
export function saveDraft(doc: SessionDoc | null) {
  try { if (doc) localStorage.setItem(ACTIVE_KEY, JSON.stringify(doc)); else localStorage.removeItem(ACTIVE_KEY); } catch { /* ignore */ }
}
