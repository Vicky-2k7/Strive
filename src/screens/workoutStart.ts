import type { Go } from '../App';
import type { AppState } from '../lib/store';
import { loadDraft, newSession, saveDraft } from '../lib/session';

/** Start a workout: resume an existing draft, or create one from the selected program day. */
export function startWorkout(s: AppState, programDayId: string | undefined, go: Go) {
  const existing = loadDraft();
  if (existing && (!programDayId || existing.programDayId === programDayId)) { go('workout'); return; }
  if (!programDayId) {
    // No routine was selected (for example a rest day): open the workout picker
    // instead of creating an empty session.
    go('workout');
    return;
  }
  const day = s.program?.days.find((d) => d.id === programDayId) ?? null;
  saveDraft(newSession(day));
  go('workout');
}
export function startCustomWorkout(go: Go) {
  const existing = loadDraft();
  if (existing) { go('workout'); return; }
  saveDraft(newSession(null, 'Custom workout'));
  go('workout');
}
