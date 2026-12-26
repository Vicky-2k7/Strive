import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Go } from '../App';
import type { ExerciseStatus, ProgramDay, SessionDoc, SessionExerciseDoc } from '../types';
import { Badge, Btn, Card, Chip, Empty, Field, Icon, Notice, Sheet, inputCls } from '../components/ui';
import { EXERCISE_BY_ID, EXERCISES, SKIP_REASONS, expandMuscle } from '../data/metadata';
import { formatWeight, hasEquipment, kgToLb, lbToKg } from '../lib/fitness';
import { doneSets, exerciseStatusOf, latestPerformance } from '../lib/analytics';
import { ACTIVE_KEY, loadDraft, newSession, parseReps, saveDraft } from '../lib/session';
import { ApiError, newId, saveSession, toast, useApp, type AppState } from '../lib/store';
import type { ProgramExercise } from '../types';

const STATUS_BADGE: Record<ExerciseStatus, { label: string; tone: 'neutral' | 'good' | 'warn' | 'bad' | 'pro' }> = {
  completed: { label: 'Completed', tone: 'good' }, partial: { label: 'Part done', tone: 'warn' }, skipped: { label: 'Skipped', tone: 'bad' }, replaced: { label: 'Replaced', tone: 'pro' }, pending: { label: 'Not started', tone: 'neutral' },
};

function targetFor(s: AppState, doc: SessionDoc, exerciseId: string): ProgramExercise | null {
  return s.program?.days.find((d) => d.id === doc.programDayId)?.exercises.find((e) => e.exerciseId === exerciseId) ?? null;
}

function setStatus(doc: SessionDoc, exIdx: number): SessionDoc {
  return { ...doc, exercises: doc.exercises.map((e, i) => (i === exIdx ? { ...e, status: exerciseStatusOf(e) === 'pending' && e.status !== 'pending' && e.status !== 'skipped' && e.status !== 'replaced' ? 'partial' : exerciseStatusOf(e) } : e)) };
}

export default function LiveWorkoutScreen({ go }: { go: Go }) {
  const s = useApp();
  const [doc, setDoc] = useState<SessionDoc | null>(() => loadDraft());
  const [activeIdx, setActiveIdx] = useState(0);
  const [sheet, setSheet] = useState<'skip' | 'replace' | 'add' | 'finish' | 'notes' | null>(null);
  const [pickDay, setPickDay] = useState(false);
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState<{ doc: SessionDoc; offline: boolean; newPRs: AppState['lastNewPRs'] } | null>(null);
  const [now, setNow] = useState(Date.now());
  const [rest, setRest] = useState<{ remaining: number; total: number; label: string } | null>(null);
  const restRef = useRef<number | null>(null);
  const units = s.profile?.units ?? 'metric';

  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(t); }, []);
  useEffect(() => { if (doc) saveDraft(doc); }, [doc]);

  // Rest timer countdown
  useEffect(() => {
    if (!rest) return;
    if (rest.remaining <= 0) { setRest(null); return; }
    const t = window.setTimeout(() => setRest((r) => (r ? { ...r, remaining: r.remaining - 1 } : r)), 1000);
    return () => window.clearTimeout(t);
  }, [rest]);
  useEffect(() => () => { if (restRef.current) window.clearTimeout(restRef.current); }, []);

  const update = useCallback((fn: (d: SessionDoc) => SessionDoc) => {
    setDoc((cur) => {
      if (!cur) return cur;
      const next = fn(cur);
      return { ...next, exercises: next.exercises.map((e) => ({ ...e, status: exerciseStatusOf(e) })) };
    });
  }, []);

  const ex: SessionExerciseDoc | undefined = doc?.exercises[activeIdx];
  const def = ex ? EXERCISE_BY_ID[ex.exerciseId] : undefined;
  const target = doc && ex ? targetFor(s, doc, ex.exerciseId) : null;
  const prev = useMemo(() => (doc && ex ? latestPerformance(s.sessions, ex.exerciseId, doc.id) : null), [s.sessions, doc, ex]);
  const restFor = target?.restSec ?? 90;
  const elapsedMin = doc ? Math.max(0, Math.floor((now - new Date(doc.startedAt).getTime()) / 60000)) : 0;
  // Start a routine straight from the picker. Going to the same #/workout route does not
  // remount this screen, so set the new draft in state directly.
  const startPicked = (day: ProgramDay | null, name?: string) => {
    const next = newSession(day, name);
    saveDraft(next);
    setDoc(next);
    setActiveIdx(0);
    setRest(null);
    setSheet(null);
    setSummary(null);
  };

  if (summary) {
    const d = summary.doc;
    const doneSetsCount = d.exercises.reduce((t, e) => t + doneSets(e).length, 0);
    const volume = d.exercises.reduce((t, e) => t + doneSets(e).reduce((a, x) => a + x.weightKg * x.reps, 0), 0);
    const skipped = d.exercises.filter((e) => e.status === 'skipped').length;
    return (
      <div className="space-y-4">
        <div className="text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-lime">Workout saved</p>
          <h1 className="font-display text-4xl font-extrabold uppercase tracking-wide">{d.name}</h1>
          {summary.offline && <div className="mx-auto mt-2 max-w-md"><Notice tone="warn">You are offline. This workout is saved on this device and will sync automatically, once, when the connection returns.</Notice></div>}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Card className="text-center"><p className="text-[10px] uppercase text-steel">Duration</p><p className="tnum text-xl font-bold">{d.durationMin} min</p></Card>
          <Card className="text-center"><p className="text-[10px] uppercase text-steel">Sets done</p><p className="tnum text-xl font-bold">{doneSetsCount}</p></Card>
          <Card className="text-center"><p className="text-[10px] uppercase text-steel">Volume</p><p className="tnum text-xl font-bold">{Math.round(volume).toLocaleString('en-IN')} kg</p></Card>
          <Card className="text-center"><p className="text-[10px] uppercase text-steel">Skipped</p><p className="tnum text-xl font-bold">{skipped}</p></Card>
        </div>
        <Card>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-steel">Exercises</p>
          <div className="space-y-1.5">
            {d.exercises.map((e) => (
              <div key={e.id} className="flex items-center justify-between gap-2 rounded-lg bg-carbon px-3 py-2">
                <div><p className="text-sm font-semibold">{EXERCISE_BY_ID[e.exerciseId]?.name ?? e.exerciseId}</p><p className="text-[11px] text-steel">{doneSets(e).map((x) => `${formatWeight(x.weightKg, units)}×${x.reps}`).join('  ') || (e.skipReason || 'No sets recorded')}</p></div>
                <Badge tone={STATUS_BADGE[e.status].tone}>{STATUS_BADGE[e.status].label}</Badge>
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-steel">Personal records detected</p>
          {summary.offline ? <p className="text-xs text-steel">Records will be checked on the server when this workout syncs.</p>
            : summary.newPRs.length === 0 ? <p className="text-xs text-steel">No new personal records this session. Consistency still counts.</p>
              : <ul className="space-y-1">{summary.newPRs.map((p, i) => <li key={i} className="flex justify-between rounded-lg bg-lime/10 px-3 py-1.5 text-xs"><span className="font-semibold">{EXERCISE_BY_ID[p.exerciseId]?.name ?? p.exerciseId}</span><span className="tnum text-lime">{p.kind === 'weight' ? `${p.weightKg} kg × ${p.reps}` : p.kind === 'e1rm' ? `e1RM ${p.value} kg` : `${p.value} reps`}</span></li>)}</ul>}
        </Card>
        <div className="flex flex-wrap justify-center gap-2">
          <Btn onClick={() => go('home')}>Back to dashboard</Btn>
          <Btn variant="outline" onClick={() => go('reports')}>Weekly report</Btn>
          <Btn variant="ghost" onClick={() => go('anatomy')}>See muscle heatmap</Btn>
        </div>
      </div>
    );
  }

  if (!doc) {
    return (
      <div className="space-y-4">
        <h1 className="font-display text-3xl font-extrabold uppercase tracking-wide">Live Workout</h1>
        {!s.program?.days.length ? <Empty title="No plan yet" text="Create a plan in the Planner first, or start an empty custom workout and add exercises." action={<Btn onClick={() => startPicked(null, 'Custom workout')}>Start custom workout</Btn>} /> : (
          <>
            <Card>
              <p className="mb-2 text-sm font-semibold">Choose a workout from your plan</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {s.program.days.map((d) => (
                  <button key={d.id} className="rounded-xl bg-carbon px-3 py-2.5 text-left hover:bg-charcoal" onClick={() => startPicked(d)}>
                    <p className="text-sm font-semibold">{d.name}</p><p className="text-[11px] text-steel">{d.focus} · {d.exercises.length} exercises</p>
                  </button>
                ))}
              </div>
            </Card>
            <Btn variant="outline" onClick={() => startPicked(null, 'Custom workout')}><Icon name="plus" size={15} /> Start custom workout</Btn>
          </>
        )}
      </div>
    );
  }

  const started = doc.exercises.some((e) => doneSets(e).length > 0);

  const setField = (exIdx: number, setIdx: number, patch: { weight?: string; reps?: string; rpe?: string }) => {
    update((d) => {
      const exs = d.exercises.map((e, i) => {
        if (i !== exIdx) return e;
        const sets = e.sets.map((st, k) => {
          if (k !== setIdx) return st;
          const next = { ...st };
          if (patch.weight !== undefined) {
            const num = patch.weight === '' ? 0 : Number(patch.weight);
            next.weightKg = Number.isFinite(num) ? (units === 'imperial' ? Math.round(lbToKg(num) * 100) / 100 : num) : st.weightKg;
          }
          if (patch.reps !== undefined) next.reps = Math.max(0, Math.round(Number(patch.reps) || 0));
          if (patch.rpe !== undefined) next.rpe = patch.rpe === '' ? null : Math.max(1, Math.min(10, Number(patch.rpe)));
          return next;
        });
        return { ...e, sets };
      });
      return { ...d, exercises: exs };
    });
  };
  const toggleSet = (exIdx: number, setIdx: number) => {
    const current = doc.exercises[exIdx].sets[setIdx];
    if (!current.done && current.reps <= 0) {
      update((d) => ({ ...d, exercises: d.exercises.map((e, i) => (i === exIdx ? { ...e, sets: e.sets.map((st, k) => (k === setIdx ? { ...st, reps: target ? parseReps(target.reps) : 8 } : st)) } : e)) }));
    }
    update((d) => ({ ...d, exercises: d.exercises.map((e, i) => (i === exIdx ? { ...e, sets: e.sets.map((st, k) => (k === setIdx ? { ...st, done: !st.done } : st)) } : e)) }));
    if (!current.done) {
      const label = EXERCISE_BY_ID[doc.exercises[exIdx].exerciseId]?.name ?? 'Next set';
      setRest({ remaining: restFor, total: restFor, label });
    }
  };
  const addSet = (exIdx: number) => update((d) => ({ ...d, exercises: d.exercises.map((e, i) => {
    if (i !== exIdx) return e;
    const last = e.sets[e.sets.length - 1];
    const idx = e.sets.length;
    return { ...e, sets: [...e.sets, { id: `${e.id}-s${idx}-${Math.random().toString(36).slice(2, 6)}`, setIndex: idx, weightKg: last?.weightKg ?? 0, reps: last?.reps ?? (target ? parseReps(target.reps) : 8), rpe: null, done: false }] };
  }) }));
  const removeSet = (exIdx: number, setIdx: number) => update((d) => ({ ...d, exercises: d.exercises.map((e, i) => (i === exIdx && e.sets.length > 1 ? { ...e, sets: e.sets.filter((_, k) => k !== setIdx).map((st, k) => ({ ...st, setIndex: k })) } : e)) }));
  const skipExercise = (reason: string) => {
    update((d) => ({ ...d, exercises: d.exercises.map((e, i) => (i === activeIdx ? { ...e, status: 'skipped', skipReason: reason, sets: e.sets.map((st) => ({ ...st, done: false })) } : e)) }));
    setSheet(null); toast('Exercise skipped. Add the reason in your notes if you want more detail.');
  };
  const unskip = () => update((d) => ({ ...d, exercises: d.exercises.map((e, i) => (i === activeIdx ? { ...e, status: 'pending', skipReason: undefined } : e)) }));
  const replaceExercise = (newId: string) => {
    update((d) => ({ ...d, exercises: d.exercises.map((e, i) => {
      if (i !== activeIdx) return e;
      const defNew = EXERCISE_BY_ID[newId];
      const setsCount = target?.sets ?? e.sets.length;
      const reps = parseReps(defNew?.setsReps.split(' ')[0] ?? '10');
      return { ...e, exerciseId: newId, replacedFrom: e.exerciseId, status: 'pending', skipReason: undefined, sets: Array.from({ length: setsCount }, (_, k) => ({ id: `${e.id}-r${k}-${Math.random().toString(36).slice(2, 6)}`, setIndex: k, weightKg: 0, reps, rpe: null, done: false })) };
    }) }));
    setSheet(null); toast('Exercise replaced.');
  };
  const addExercise = (newId: string) => {
    update((d) => ({ ...d, exercises: [...d.exercises, { id: newId0(d), exerciseId: newId, position: d.exercises.length, status: 'pending', sets: Array.from({ length: 3 }, (_, k) => ({ id: `${newId0(d)}-s${k}`, setIndex: k, weightKg: 0, reps: parseReps(EXERCISE_BY_ID[newId]?.setsReps ?? '10'), rpe: null, done: false })) }] }));
    setSheet(null); toast(`${EXERCISE_BY_ID[newId]?.name} added.`);
  };
  const finish = async () => {
    if (!doc) return;
    if (!started && !doc.exercises.some((e) => e.status === 'skipped')) { toast('Record at least one set or skip exercises before finishing.'); return; }
    setBusy(true);
    const finishedAt = new Date().toISOString();
    const finalDoc: SessionDoc = {
      ...doc, finishedAt, durationMin: Math.max(1, Math.round((+new Date(finishedAt) - +new Date(doc.startedAt)) / 60000)),
      exercises: doc.exercises.map((e) => ({ ...e, status: exerciseStatusOf(e) })),
      status: doc.exercises.some((e) => doneSets(e).length > 0) ? 'completed' : 'partial',
    };
    try {
      const res = await saveSession(finalDoc);
      saveDraft(null); setDoc(null); setRest(null);
      setSummary({ doc: finalDoc, offline: res.offline, newPRs: res.newPRs });
    } catch (err) {
      toast(err instanceof ApiError || err instanceof Error ? err.message : 'Could not save the workout. Your draft is safe on this device.');
    } finally { setBusy(false); }
  };
  const discard = () => {
    if (!window.confirm('Discard this workout draft? Completed sets in it will be lost.')) return;
    saveDraft(null); setDoc(null); setActiveIdx(0); go('train');
  };

  const candidates = def ? EXERCISES.filter((e) => e.id !== def.id && e.category !== 'cardio' && hasEquipment(e, s.profile?.equipment?.length ? s.profile.equipment : ['bodyweight']) && e.primary.some((m) => expandMuscle(m).some((id) => new Set(def.primary.flatMap((p) => expandMuscle(p))).has(id)))).slice(0, 12) : [];
  const allCandidates = EXERCISES.filter((e) => e.category !== 'cardio' && hasEquipment(e, s.profile?.equipment?.length ? s.profile.equipment : ['bodyweight']) && !doc.exercises.some((x) => x.exerciseId === e.id)).slice(0, 14);

  return (
    <div className="space-y-4">
      {/* Sticky session bar */}
      <div className="sticky top-[52px] z-20 -mx-4 border-b border-line/60 bg-ink/95 px-4 py-2.5 backdrop-blur lg:-mx-8 lg:px-8">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate font-display text-xl font-extrabold uppercase tracking-wide">{doc.name}</p>
            <p className="tnum text-[11px] text-steel"><Icon name="clock" size={11} className="mr-1 inline" />{String(Math.floor(elapsedMin / 60)).padStart(2, '0')}:{String(elapsedMin % 60).padStart(2, '0')} elapsed · {doc.exercises.filter((e) => exerciseStatusOf(e) === 'completed').length}/{doc.exercises.length} exercises complete</p>
          </div>
          <div className="flex shrink-0 gap-1.5">
            <Btn variant="subtle" className="px-3 py-2 text-xs" onClick={() => setSheet('add')}>+ Exercise</Btn>
            <Btn className="px-3.5 py-2 text-xs" onClick={() => setSheet('finish')} disabled={busy}>Finish</Btn>
          </div>
        </div>
        {rest && (
          <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-lime/40 bg-lime/10 px-3 py-2">
            <div className="min-w-0"><p className="truncate text-[11px] font-semibold text-lime">Rest · next: {rest.label}</p><p className="tnum text-lg font-bold text-bone">{Math.floor(rest.remaining / 60)}:{String(rest.remaining % 60).padStart(2, '0')}</p></div>
            <div className="flex gap-1.5">
              <Btn variant="subtle" className="px-3 py-1.5 text-xs" onClick={() => setRest((r) => (r ? { ...r, remaining: r.remaining + 20 } : r))}>+20s</Btn>
              <Btn variant="subtle" className="px-3 py-1.5 text-xs" onClick={() => setRest(null)}>Skip rest</Btn>
            </div>
          </div>
        )}
      </div>

      {/* Exercise chips */}
      <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {doc.exercises.map((e, i) => {
          const st = exerciseStatusOf(e);
          const cls = i === activeIdx ? 'border-lime bg-lime/15 text-lime' : st === 'completed' ? 'border-success/50 bg-success/10 text-success' : st === 'skipped' ? 'border-error/40 bg-error/10 text-error' : 'border-line bg-carbon text-silver';
          return (
            <button key={e.id} onClick={() => setActiveIdx(i)} className={`shrink-0 rounded-xl border px-3 py-1.5 text-xs font-semibold ${cls}`}>
              {i + 1}. {EXERCISE_BY_ID[e.exerciseId]?.name ?? e.exerciseId}
            </button>
          );
        })}
      </div>

      {!ex || !def ? <Empty title="No exercises" text="Add an exercise to begin your workout." action={<Btn onClick={() => setSheet('add')}>Add exercise</Btn>} /> : (
        <>
          <Card>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-steel">Exercise {activeIdx + 1} of {doc.exercises.length}</p>
                <h2 className="font-display text-3xl font-extrabold uppercase leading-tight tracking-wide">{def.name}</h2>
                <p className="mt-0.5 text-xs text-silver">{def.primary.map((m) => m.replace(/_/g, ' ')).join(', ')} · {def.equipment.join(', ')}</p>
              </div>
              <Badge tone={STATUS_BADGE[exerciseStatusOf(ex)].tone}>{STATUS_BADGE[exerciseStatusOf(ex)].label}</Badge>
            </div>
            {prev ? (
              <div className="mt-3 rounded-xl bg-carbon px-3 py-2">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-steel">Previous session · {prev.date}</p>
                <p className="tnum mt-0.5 text-sm font-semibold text-bone">{formatWeight(prev.topWeightKg, units)} × {prev.topReps} <span className="font-normal text-steel">top set · best e1RM {formatWeight(prev.bestE1rm, units)} · {prev.sets} sets</span></p>
                <button className="mt-1 text-[11px] font-semibold text-lime" onClick={() => { update((d) => ({ ...d, exercises: d.exercises.map((e, i) => (i === activeIdx ? { ...e, sets: e.sets.map((st, k) => ({ ...st, weightKg: prev.topWeightKg, reps: k < e.sets.length ? st.reps : prev.topReps })) } : e)) })); toast('Previous weight filled into this exercise.'); }}>Use previous weight</button>
              </div>
            ) : <p className="mt-3 text-[11px] text-steel">No previous performance for this exercise yet. Enter the weight you use today (0 for bodyweight).</p>}
          </Card>

          {ex.status === 'skipped' ? (
            <Card className="border-error/40">
              <p className="text-sm font-semibold text-error">You skipped this exercise{ex.skipReason ? `: ${ex.skipReason}` : '.'}</p>
              <p className="mt-1 text-xs text-steel">Skipped exercises do not add to muscle analytics. You can resume if you change your mind.</p>
              <div className="mt-3 flex gap-2"><Btn variant="outline" onClick={unskip}>Resume exercise</Btn><Btn variant="ghost" onClick={() => setSheet('replace')}>Replace instead</Btn></div>
            </Card>
          ) : (
            <Card>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-steel">Target: {target ? `${target.sets} sets × ${target.reps} reps` : def.setsReps} · rest {restFor}s</p>
                <div className="flex gap-1.5">
                  <button className="rounded-lg bg-charcoal px-2.5 py-1 text-[11px] font-semibold text-silver" onClick={() => setSheet('replace')}>Replace</button>
                  <button className="rounded-lg bg-charcoal px-2.5 py-1 text-[11px] font-semibold text-warn" onClick={() => setSheet('skip')}>Skip</button>
                </div>
              </div>
              <div className="space-y-2">
                {ex.sets.map((st, k) => {
                  const shown = units === 'imperial' ? Math.round(kgToLb(st.weightKg) * 10) / 10 : st.weightKg;
                  return (
                    <div key={st.id} className={`grid grid-cols-[28px_1fr_1fr_28px_52px] items-center gap-1.5 rounded-xl border px-2 py-2 sm:grid-cols-[32px_1fr_1fr_60px_84px_32px] ${st.done ? 'border-success/50 bg-success/10' : 'border-line/60 bg-carbon'}`}>
                      <span className="text-center text-xs font-bold text-steel">{k + 1}</span>
                      <label className="flex items-center gap-1 rounded-lg bg-graphite px-2 py-1.5">
                        <input aria-label={`Set ${k + 1} weight in ${units === 'imperial' ? 'pounds' : 'kilograms'}`} type="number" inputMode="decimal" min={0} step={units === 'imperial' ? 2.5 : 0.5} value={shown === 0 ? '' : shown} placeholder="0" onChange={(e) => setField(activeIdx, k, { weight: e.target.value })} disabled={st.done}
                          className="tnum w-full min-w-0 bg-transparent text-center text-lg font-bold text-bone outline-none placeholder:text-steel" />
                        <span className="text-[10px] font-semibold text-steel">{units === 'imperial' ? 'lb' : 'kg'}</span>
                      </label>
                      <label className="flex items-center gap-1 rounded-lg bg-graphite px-2 py-1.5">
                        <input aria-label={`Set ${k + 1} repetitions`} type="number" inputMode="numeric" min={0} max={200} value={st.reps === 0 ? '' : st.reps} placeholder="reps" onChange={(e) => setField(activeIdx, k, { reps: e.target.value })} disabled={st.done}
                          className="tnum w-full min-w-0 bg-transparent text-center text-lg font-bold text-bone outline-none placeholder:text-xs placeholder:font-normal placeholder:text-steel" />
                        <span className="text-[10px] font-semibold text-steel">reps</span>
                      </label>
                      <input aria-label={`Set ${k + 1} perceived effort`} type="number" min={1} max={10} placeholder="RPE" value={st.rpe ?? ''} onChange={(e) => setField(activeIdx, k, { rpe: e.target.value })} disabled={st.done} className="tnum hidden h-full w-full rounded-lg bg-graphite px-2 py-1.5 text-center text-xs text-silver outline-none placeholder:text-steel sm:block" />
                      <button aria-label={`Mark set ${k + 1} ${st.done ? 'not done' : 'done'}`} onClick={() => toggleSet(activeIdx, k)}
                        className={`flex h-11 items-center justify-center rounded-xl text-xs font-bold transition-colors ${st.done ? 'bg-success text-white' : 'bg-charcoal text-bone hover:bg-lime hover:text-ink'}`}>
                        {st.done ? 'Undo' : 'Done'}
                      </button>
                      <button aria-label={`Remove set ${k + 1}`} onClick={() => removeSet(activeIdx, k)} className="hidden rounded-lg p-1.5 text-steel hover:text-error sm:block" disabled={ex.sets.length <= 1}><Icon name="x" size={14} /></button>
                    </div>
                  );
                })}
              </div>
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                <Btn variant="subtle" className="px-3 py-2 text-xs" onClick={() => addSet(activeIdx)}><Icon name="plus" size={14} /> Add set</Btn>
                <div className="flex gap-1.5">
                  <Btn variant="outline" className="px-3 py-2 text-xs" disabled={activeIdx === 0} onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}>← Previous</Btn>
                  <Btn variant="outline" className="px-3 py-2 text-xs" disabled={activeIdx >= doc.exercises.length - 1} onClick={() => setActiveIdx((i) => Math.min(doc.exercises.length - 1, i + 1))}>Next →</Btn>
                </div>
              </div>
            </Card>
          )}

          <Card>
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-steel">How to do it</p>
            <ol className="list-decimal space-y-1 pl-4 text-xs leading-relaxed text-silver">
              <li>{def.setup}</li><li>{def.execution}</li><li>Breathing: {def.breathing}</li>
            </ol>
            <p className="mt-2 text-[11px] leading-relaxed text-warn">Safety: {def.safety}</p>
            {def.mistakes?.length > 0 && <p className="mt-1.5 text-[11px] text-steel">Common mistakes: {def.mistakes.slice(0, 2).join(' ')}</p>}
            <button className="mt-2 text-[11px] font-semibold text-lime" onClick={() => go(`exercise/${def.id}`)}>Full technique, alternatives and history →</button>
          </Card>

          <Card>
            <Field label="Workout notes"><textarea className={`${inputCls} min-h-[64px]`} value={doc.notes ?? ''} placeholder="How did it feel? Any discomfort, form notes, or equipment changes?" onChange={(e) => update((d) => ({ ...d, notes: e.target.value.slice(0, 600) }))} /></Field>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[10px] text-steel">Saved on this device as you type. Finishing syncs to your account.</p>
              <div className="flex gap-2">
                <Btn variant="ghost" className="px-3 py-1.5 text-xs text-error" onClick={discard}>Discard draft</Btn>
                <Btn className="px-4 py-2 text-xs" onClick={() => setSheet('finish')} disabled={busy}>Finish workout</Btn>
              </div>
            </div>
          </Card>
        </>
      )}

      {/* Sheets */}
      <Sheet open={sheet === 'skip'} onClose={() => setSheet(null)} title="Why are you skipping this exercise?">
        <p className="mb-2 text-xs text-steel">The exercise is marked skipped and adds nothing to muscle analytics. Your reason is stored with the session.</p>
        <div className="flex flex-wrap gap-1.5">{SKIP_REASONS.map((r) => <Chip key={r.id} onClick={() => skipExercise(r.label)}>{r.label}</Chip>)}</div>
      </Sheet>
      <Sheet open={sheet === 'replace'} onClose={() => setSheet(null)} title="Replace with an alternative">
        <p className="mb-2 text-xs text-steel">Suggestions train the same main muscles with your equipment.</p>
        <div className="space-y-2">{candidates.map((e) => (
          <button key={e.id} className="flex w-full items-center justify-between rounded-xl bg-carbon px-3 py-2 text-left" onClick={() => replaceExercise(e.id)}>
            <div><p className="text-sm font-semibold">{e.name}</p><p className="text-[11px] text-steel">{e.setsReps} · {e.equipment.join(', ')}</p></div><Icon name="right" size={15} className="text-steel" />
          </button>
        ))}
          {candidates.length === 0 && <p className="text-xs text-steel">No alternatives found for your equipment. You can add any exercise from the + Exercise button instead.</p>}
        </div>
      </Sheet>
      <Sheet open={sheet === 'add'} onClose={() => setSheet(null)} title="Add an exercise">
        <div className="space-y-2">{allCandidates.map((e) => (
          <button key={e.id} className="flex w-full items-center justify-between rounded-xl bg-carbon px-3 py-2 text-left" onClick={() => addExercise(e.id)}>
            <div><p className="text-sm font-semibold">{e.name}</p><p className="text-[11px] text-steel">{e.setsReps} · {e.primary.map((m) => m.replace(/_/g, ' ')).join(', ')}</p></div><Icon name="plus" size={15} className="text-lime" />
          </button>
        ))}</div>
      </Sheet>
      <Sheet open={sheet === 'finish'} onClose={() => setSheet(null)} title="Finish workout?">
        <div className="space-y-2 text-xs text-silver">
          <p>{doc.exercises.filter((e) => doneSets(e).length > 0).length} of {doc.exercises.length} exercise(s) have completed sets. {doc.exercises.filter((e) => exerciseStatusOf(e) === 'pending').length} not attempted, {doc.exercises.filter((e) => e.status === 'skipped').length} skipped.</p>
          <p className="text-steel">Not attempting every exercise is normal. Muscle coverage uses the workload you actually recorded, your effort and your plan.</p>
          <div className="flex gap-2 pt-2"><Btn className="flex-1" onClick={() => void finish()} disabled={busy}>{busy ? 'Saving…' : 'Save workout'}</Btn><Btn variant="outline" onClick={() => setSheet(null)}>Keep training</Btn></div>
        </div>
      </Sheet>
    </div>
  );
}

function newId0(d: SessionDoc) { return newId(`ex${d.exercises.length}`); }

// Re-export for tests that need the draft key.
export { ACTIVE_KEY };
