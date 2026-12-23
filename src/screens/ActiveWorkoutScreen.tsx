import { useEffect, useMemo, useRef, useState } from 'react';
import type { Exercise } from '../types';
import ExerciseViewer from '../components/ExerciseViewer';
import { Btn, Card, Chip, Field, inputCls, Notice, Sheet, Stat } from '../components/ui';
import { EXERCISES, EXERCISE_BY_ID, SKIP_REASONS, expandMuscle } from '../data/metadata';
import { isFlagged as flagCheck, formatWeight, kgToLb, lbToKg } from '../lib/fitness';
import { getState, setState, useApp } from '../lib/store';

function restBetween(programDayId: string | undefined, exerciseId: string): number {
  const st = getState();
  const day = st.program?.days.find((d) => d.id === programDayId);
  const pe = day?.exercises.find((x) => x.exerciseId === exerciseId);
  const def = EXERCISE_BY_ID[exerciseId];
  return pe?.restSec ?? (def?.rest.includes('2') ? 120 : def?.rest.includes('90') ? 90 : 60);
}


export default function ActiveWorkoutScreen({ onExit }: { onExit: () => void }) {
  const s = useApp();
  const session = s.activeSession;
  const p = s.profile;
  const units = p?.units ?? 'metric';
  const [idx, setIdx] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [paused, setPaused] = useState(false);
  const [showDemo, setShowDemo] = useState(true);
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [skipOpen, setSkipOpen] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [rpe, setRpe] = useState(7);
  const [notes, setNotes] = useState('');
  const beeped = useRef(false);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!session) return;
    const last = session.exercises.length;
    setIdx((i) => Math.min(i, Math.max(0, last - 1)));
  }, [session?.exercises.length]);

  const restActive = !!session?.restEndsAt && session.restEndsAt > now;
  useEffect(() => {
    if (session?.restEndsAt && session.restEndsAt <= now && !beeped.current) {
      beeped.current = true;
      try { navigator.vibrate?.(200); } catch { /* not supported */ }
      try {
        const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (Ctx) {
          const ctx = new Ctx();
          const osc = ctx.createOscillator(); const gain = ctx.createGain();
          osc.frequency.value = 660; gain.gain.value = 0.05;
          osc.connect(gain); gain.connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + 0.18);
        }
      } catch { /* no audio */ }
      setState((st) => st.activeSession ? { activeSession: { ...st.activeSession, restEndsAt: undefined } } : {});
    }
    if (session?.restEndsAt && session.restEndsAt > now) beeped.current = false;
  }, [now, session?.restEndsAt]);

  if (!session) return <div className="p-6"><Notice>No active session. Start a workout from Train.</Notice><Btn className="mt-3" onClick={onExit}>Back</Btn></div>;
  if (paused) {
    return (
      <div className="safe-top mx-auto flex min-h-[80vh] w-full max-w-lg flex-col items-center justify-center px-6 text-center">
        <h1 className="font-display text-3xl font-bold uppercase text-bone">Workout paused</h1>
        <p className="mt-2 text-sm text-silver">Your session is saved. Rest timer is on hold until you resume.</p>
        <Btn className="mt-5 w-full" onClick={() => { setPaused(false); setState((st) => ({ activeSession: st.activeSession ? { ...st.activeSession, restEndsAt: st.activeSession.restEndsAt ? st.activeSession.restEndsAt + (Date.now() - now) : undefined } : null })); }}>Resume workout</Btn>
        <Btn variant="outline" className="mt-2 w-full" onClick={() => setPaused(false)}>Back to session</Btn>
      </div>
    );
  }

  const cur = session.exercises[Math.min(idx, session.exercises.length - 1)];
  const ex: Exercise | undefined = cur ? EXERCISE_BY_ID[cur.exerciseId] : undefined;
  const restSec = cur ? restBetween(session.programDayId, cur.exerciseId) : 90;
  const elapsed = Math.max(0, Math.floor((now - new Date(session.startedAt).getTime()) / 1000));
  const mm = String(Math.floor(elapsed / 60)).padStart(2, '0');
  const ss = String(elapsed % 60).padStart(2, '0');
  const doneSets = session.exercises.reduce((t, e) => t + e.sets.filter((x) => x.done).length, 0);
  const totalSets = session.exercises.reduce((t, e) => t + e.sets.length, 0);
  const restLeft = session.restEndsAt ? Math.max(0, Math.ceil((session.restEndsAt - now) / 1000)) : 0;

  const patchExercise = (i: number, fn: (e: NonNullable<typeof cur>) => NonNullable<typeof cur>) => {
    setState((st) => {
      if (!st.activeSession) return {};
      const list = [...st.activeSession.exercises];
      list[i] = fn(list[i]);
      return { activeSession: { ...st.activeSession, exercises: list } };
    });
  };

  const toggleSet = (i: number, si: number) => {
    if (!cur) return;
    const set = cur.sets[si];
    const willDone = !set.done;
    patchExercise(i, (e) => ({ ...e, sets: e.sets.map((x, j) => j === si ? { ...x, done: willDone } : x) }));
    if (willDone) {
      setState((st) => st.activeSession ? { activeSession: { ...st.activeSession, restEndsAt: Date.now() + restSec * 1000, restSec } } : {});
    }
  };

  const addSet = () => {
    if (!cur) return;
    const lastSet = cur.sets[cur.sets.length - 1];
    patchExercise(idx, (e) => ({ ...e, sets: [...e.sets, { weightKg: lastSet?.weightKg ?? 0, reps: lastSet?.reps ?? 10, done: false }] }));
  };

  const prevPerformance = useMemo(() => {
    if (!ex) return null;
    const prev = [...s.history].sort((a, b) => b.startedAt.localeCompare(a.startedAt)).find((h) => h.exercises.some((e) => e.exerciseId === ex.id && e.sets.some((x) => x.done)));
    const entry = prev?.exercises.find((e) => e.exerciseId === ex.id);
    if (!entry) return null;
    return entry.sets.filter((x) => x.done).map((x) => `${formatWeight(x.weightKg, units)} × ${x.reps}`).join(', ');
  }, [ex, s.history, units]);

  const alternatives = useMemo(() => {
    if (!ex || !p) return [];
    const targets = ex.primary.flatMap((m) => expandMuscle(m));
    const currentFlag = flagCheck(ex, p.limitations);
    return EXERCISES.filter((c) => {
      if (c.id === ex.id) return false;
      if (!c.equipment.every((eq) => c.equipment.includes('bodyweight') || p.equipment.includes(eq))) return false;
      const hits = [...c.primary, ...c.secondary].some((m) => expandMuscle(m).some((x) => targets.includes(x)));
      if (!hits) return false;
      return currentFlag ? !flagCheck(c, p.limitations) : true;
    }).slice(0, 12);
  }, [ex, p]);

  const finish = () => {
    setState((st) => {
      if (!st.activeSession) return {};
      const finishedAt = new Date().toISOString();
      const record = { ...st.activeSession, finishedAt, rpe, notes: notes || undefined, restEndsAt: undefined, restSec: undefined };
      return { activeSession: null, history: [record, ...st.history] };
    });
    setFinishOpen(false);
    onExit();
  };

  const cancelWithReason = (reason: string) => {
    setState((st) => ({ skips: [{ id: `skip-${Date.now()}`, date: new Date().toISOString(), reason }, ...st.skips], activeSession: null }));
    setSkipOpen(false);
    onExit();
  };

  if (!cur || !ex) {
    return <div className="p-6"><Notice>This session has no exercises.</Notice><Btn className="mt-3" onClick={() => setState({ activeSession: null })}>Close</Btn></div>;
  }

  const exIdx = Math.min(idx, session.exercises.length - 1);

  return (
    <div className="safe-top mx-auto w-full max-w-2xl px-4 pb-8 pt-3">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-widest text-lime">Active workout</p>
          <h1 className="font-display text-2xl font-bold uppercase leading-tight text-bone">{session.name}</h1>
          <p className="tnum text-xs text-steel">{mm}:{ss} elapsed · {doneSets}/{totalSets} sets done</p>
        </div>
        <div className="flex gap-1.5">
          <Btn variant="outline" className="px-3 py-2 text-xs" onClick={() => setPaused(true)}>Pause</Btn>
          <Btn className="px-3 py-2 text-xs" onClick={() => setFinishOpen(true)}>Finish</Btn>
        </div>
      </div>

      {restActive && (
        <div className="mb-3 rounded-xl border border-lime/40 bg-lime/10 p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-widest text-lime">Rest timer</p>
              <p className="tnum text-2xl font-bold text-bone">{Math.floor(restLeft / 60)}:{String(restLeft % 60).padStart(2, '0')}</p>
            </div>
            <div className="flex gap-1.5">
              <button className="rounded-md border border-line px-2.5 py-1.5 text-xs text-bone" onClick={() => setState((st) => st.activeSession ? { activeSession: { ...st.activeSession, restEndsAt: (st.activeSession.restEndsAt ?? Date.now()) - 15000 } } : {})}>−15s</button>
              <button className="rounded-md border border-line px-2.5 py-1.5 text-xs text-bone" onClick={() => setState((st) => st.activeSession ? { activeSession: { ...st.activeSession, restEndsAt: (st.activeSession.restEndsAt ?? Date.now()) + 15000 } } : {})}>+15s</button>
              <button className="rounded-md bg-lime px-2.5 py-1.5 text-xs font-bold text-ink" onClick={() => setState((st) => st.activeSession ? { activeSession: { ...st.activeSession, restEndsAt: undefined } } : {})}>Skip rest</button>
            </div>
          </div>
        </div>
      )}

      <div className="mb-2 flex gap-1.5 overflow-x-auto no-scrollbar">
        {session.exercises.map((e, i) => {
          const d = e.sets.filter((x) => x.done).length;
          const complete = d >= e.sets.length && e.sets.length > 0;
          return (
            <button key={i} onClick={() => setIdx(i)} className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-semibold ${i === exIdx ? 'bg-lime text-ink' : complete ? 'bg-accent/30 text-bone' : 'bg-graphite text-silver'}`}>
              {i + 1}. {(EXERCISE_BY_ID[e.exerciseId]?.name ?? 'Exercise').split(' ').slice(0, 2).join(' ')}
            </button>
          );
        })}
      </div>

      <Card>
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[10px] uppercase tracking-wide text-steel">Exercise {exIdx + 1} of {session.exercises.length}</p>
            <h2 className="font-display text-xl font-bold uppercase text-bone">{ex.name}</h2>
            <p className="text-[11px] text-steel">{ex.setsReps} · rest {ex.rest}</p>
          </div>
          <button className="shrink-0 text-[11px] text-lime underline" onClick={() => setShowDemo((x) => !x)}>{showDemo ? 'Hide demo' : 'Show demo'}</button>
        </div>
        {p && flagCheck(ex, p.limitations) && (
          <div className="mt-2"><Notice tone="warn">This exercise may need extra care for your reported area. Use a comfortable range and lighter load, or replace it. Stop for sharp or worsening pain.</Notice></div>
        )}
        {showDemo && (
          <div className="mt-3">
            <ExerciseViewer exercise={ex} gender={p?.anatomyModel ?? 'male'} heightClass="h-[300px] min-h-[300px]" showControls={false} />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[...new Set([...ex.primary, ...ex.secondary])].flatMap((m) => expandMuscle(m)).slice(0, 6).map((m) => (
                <span key={m} className="rounded-full bg-carbon px-2 py-0.5 text-[10px] text-silver">{MUSCLE_NAMES[m] ?? m}</span>
              ))}
            </div>
          </div>
        )}

        {prevPerformance && <p className="mt-3 text-[11px] text-steel">Last time: <span className="text-silver">{prevPerformance}</span>. Try to match it or do a little more with good form.</p>}

        <div className="mt-3 space-y-1.5">
          {cur.sets.map((set, si) => (
            <div key={si} className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 ${set.done ? 'border-accent/50 bg-accent/10' : 'border-line bg-carbon'}`}>
              <span className="tnum w-6 text-center text-xs text-steel">{si + 1}</span>
              <input aria-label={`Set ${si + 1} weight (${units === 'metric' ? 'kg' : 'lb'})`} type="number" inputMode="decimal" step="0.5" className="tnum w-20 rounded border border-line bg-graphite px-2 py-1.5 text-sm text-bone"
                value={units === 'metric' ? (set.weightKg || '') : (set.weightKg ? Math.round(kgToLb(set.weightKg) * 10) / 10 : '')}
                placeholder={units === 'metric' ? 'kg' : 'lb'}
                onChange={(e) => { const v = Number(e.target.value) || 0; patchExercise(exIdx, (ent) => ({ ...ent, sets: ent.sets.map((x, j) => j === si ? { ...x, weightKg: units === 'metric' ? v : lbToKg(v) } : x) })); }} />
              <span className="text-[10px] text-steel">×</span>
              <input aria-label={`Set ${si + 1} reps`} type="number" inputMode="numeric" className="tnum w-16 rounded border border-line bg-graphite px-2 py-1.5 text-sm text-bone"
                value={set.reps || ''} placeholder="reps"
                onChange={(e) => { const v = Math.max(0, Number(e.target.value) || 0); patchExercise(exIdx, (ent) => ({ ...ent, sets: ent.sets.map((x, j) => j === si ? { ...x, reps: v } : x) })); }} />
              <button onClick={() => toggleSet(exIdx, si)} className={`ml-auto rounded-md px-3 py-1.5 text-xs font-bold ${set.done ? 'bg-accent/40 text-bone' : 'bg-lime text-ink'}`}>
                {set.done ? 'Done ✓' : 'Complete set'}
              </button>
            </div>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <Btn variant="outline" className="px-3 py-2 text-xs" onClick={addSet}>+ Add set</Btn>
          <Btn variant="outline" className="px-3 py-2 text-xs" onClick={() => patchExercise(exIdx, (e) => ({ ...e, sets: e.sets.slice(0, -1) }))} disabled={cur.sets.length <= 1}>Remove last set</Btn>
          <Btn variant="outline" className="px-3 py-2 text-xs" onClick={() => setReplaceOpen(true)}>Replace exercise</Btn>
          <Btn variant="ghost" className="px-3 py-2 text-xs" onClick={() => patchExercise(exIdx, (e) => ({ ...e, skipped: true }))}>{cur.skipped ? 'Marked skipped' : 'Skip exercise'}</Btn>
        </div>
        <p className="mt-2 text-[10px] leading-relaxed text-steel">Enter the weight you used. Use 0 for bodyweight exercises. “Complete set” starts your rest timer automatically.</p>
      </Card>

      <div className="mt-3 flex gap-2">
        <Btn variant="outline" className="flex-1" disabled={exIdx === 0} onClick={() => setIdx((i) => Math.max(0, i - 1))}>Previous</Btn>
        {exIdx < session.exercises.length - 1
          ? <Btn className="flex-1" onClick={() => setIdx((i) => Math.min(session.exercises.length - 1, i + 1))}>Next exercise</Btn>
          : <Btn className="flex-1" onClick={() => setFinishOpen(true)}>Finish workout</Btn>}
      </div>
      <div className="mt-2 text-center">
        <button className="text-xs text-steel underline" onClick={() => setSkipOpen(true)}>Skip this workout</button>
      </div>

      <Sheet open={replaceOpen} onClose={() => setReplaceOpen(false)} title="Replace exercise">
        <p className="mb-2 text-xs text-steel">Alternatives that train the same main muscles with your equipment{p?.limitations.length ? ', avoiding flagged areas where possible' : ''}. Your planned sets stay the same.</p>
        <div className="space-y-1.5">
          {alternatives.length === 0 && <Notice>No alternative matches your equipment and muscles. Keep the exercise with a lighter load, or use the library to choose a different movement.</Notice>}
          {alternatives.map((alt) => (
            <button key={alt.id} className="flex w-full items-center justify-between rounded-lg border border-line bg-carbon px-3 py-2.5 text-left" onClick={() => { patchExercise(exIdx, (e) => ({ ...e, exerciseId: alt.id, skipped: false })); setReplaceOpen(false); }}>
              <span className="text-xs text-bone">{alt.name}</span>
              <span className="text-[10px] text-lime">Use this →</span>
            </button>
          ))}
        </div>
      </Sheet>

      <Sheet open={skipOpen} onClose={() => setSkipOpen(false)} title="Skip this workout?">
        <p className="mb-2 text-xs text-steel">Tell STRIVE what got in the way. It uses the reason to suggest a better plan. No shame, no guilt.</p>
        <div className="space-y-1.5">
          {SKIP_REASONS.map((r) => (
            <button key={r.id} className="w-full rounded-lg border border-line bg-carbon px-3 py-2.5 text-left text-xs text-bone" onClick={() => cancelWithReason(r.id)}>{r.label}</button>
          ))}
        </div>
      </Sheet>

      <Sheet open={finishOpen} onClose={() => setFinishOpen(false)} title="Finish workout">
        <p className="text-xs leading-relaxed text-silver">You completed {doneSets} of {totalSets} sets in {mm}:{ss}.</p>
        <div className="mt-3">
          <Field label={`How hard did the workout feel? RPE ${rpe}/10`} hint="1 is very easy. 10 is the hardest effort you could give.">
            <input type="range" min={1} max={10} value={rpe} onChange={(e) => setRpe(Number(e.target.value))} className="w-full accent-[#C8F04B]" />
          </Field>
        </div>
        <div className="mt-2"><Field label="Session notes (optional)"><input className={inputCls} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Any notes about today" /></Field></div>
        <div className="mt-3 flex gap-2">
          <Btn className="flex-1" onClick={finish}>Save workout</Btn>
          <Btn variant="outline" onClick={() => setFinishOpen(false)}>Keep training</Btn>
        </div>
        <p className="mt-2 text-[10px] text-steel">If you leave before saving, your session stays as in-progress and can be resumed.</p>
      </Sheet>
    </div>
  );
}

const MUSCLE_NAMES: Record<string, string> = {
  rectus_femoris: 'Rectus femoris', vastus_lateralis: 'Vastus lateralis', vastus_medialis: 'Vastus medialis', vastus_intermedius: 'Vastus intermedius',
  gluteus_maximus: 'Gluteus maximus', gluteus_medius: 'Gluteus medius', biceps_femoris: 'Biceps femoris', semitendinosus: 'Semitendinosus', semimembranosus: 'Semimembranosus',
  pectoralis_major: 'Pectoralis major', pectoralis_minor: 'Pectoralis minor', serratus_anterior: 'Serratus anterior', latissimus_dorsi: 'Latissimus dorsi',
  deltoid_anterior: 'Front deltoid', deltoid_lateral: 'Side deltoid', deltoid_posterior: 'Rear deltoid', triceps_brachii: 'Triceps', biceps_brachii: 'Biceps',
  trapezius: 'Trapezius', rhomboid_major: 'Rhomboids', erector_spinae: 'Erector spinae', rectus_abdominis: 'Rectus abdominis', external_oblique: 'External oblique',
  transversus_abdominis: 'Transversus abdominis', gastrocnemius_medial: 'Calf (inner)', gastrocnemius_lateral: 'Calf (outer)', soleus: 'Soleus',
  tibialis_anterior: 'Tibialis anterior', iliopsoas: 'Hip flexors', hip_adductors: 'Hip adductors', infraspinatus: 'Infraspinatus', supraspinatus: 'Supraspinatus',
};
