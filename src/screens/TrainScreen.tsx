import { useMemo, useState } from 'react';
import type { Go } from '../App';
import type { ProgramDay, ProgramExercise, SessionDoc } from '../types';
import { Badge, Btn, Card, Chip, Empty, Field, Icon, Notice, PageHeader, SectionTitle, Sheet, inputCls } from '../components/ui';
import { useApp, savePlan, saveSession, deleteSession, toast, ApiError, isPro } from '../lib/store';
import { EXERCISE_BY_ID, EXERCISES, expandMuscle, exercisesForMuscle } from '../data/metadata';
import { generateProgram, hasEquipment, validateProgram } from '../lib/fitness';
import { progressionSuggestions } from '../lib/programEngine';
import { METHODOLOGY_BY_ID } from '../data/programCatalog';
import { WEEKDAY_NAMES, dayKey, sessionKey } from '../lib/analytics';
import { startWorkout, startCustomWorkout } from './workoutStart';
import { isFlagged } from '../lib/fitness';

export default function TrainScreen({ go }: { go: Go }) {
  const s = useApp();
  const [editDay, setEditDay] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [addQuery, setAddQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [editSession, setEditSession] = useState<SessionDoc | null>(null);
  const plan = s.program;
  const activeWeek: 'A' | 'B' = plan?.week === 'B' ? 'B' : 'A';
  const planWarnings = useMemo(() => (plan ? validateProgram(plan).warnings : []), [plan]);
  const suggestions = useMemo(() => progressionSuggestions(plan, s.sessions), [plan, s.sessions]);
  const day = plan?.days.find((d) => d.id === editDay) ?? null;
  const schedule = plan?.schedule ?? [];
  const todayKey = dayKey(new Date());
  const todayIndex = schedule.indexOf((new Date().getDay() + 6) % 7);
  const todayDay = todayIndex >= 0 && plan?.days.length ? plan.days[todayIndex % plan.days.length] : null;
  const history = [...s.sessions].sort((a, b) => b.startedAt.localeCompare(a.startedAt));

  const save = async (next: typeof plan) => {
    if (!next) return;
    setBusy(true);
    try { await savePlan({ ...next, updatedAt: new Date().toISOString() }); } catch (err) { toast(err instanceof ApiError || err instanceof Error ? err.message : 'Could not save the plan.'); } finally { setBusy(false); }
  };
  const mutateDay = (dayId: string, fn: (d: ProgramDay) => ProgramDay) => {
    if (!plan) return;
    const nextDays = plan.days.map((d) => (d.id === dayId ? fn(d) : d));
    const nextWeeks = plan.weeks ? { ...plan.weeks, [activeWeek]: nextDays } : plan.weeks;
    void save({ ...plan, days: nextWeeks ? nextWeeks[activeWeek] : nextDays, weeks: nextWeeks });
  };
  const switchWeek = (w: 'A' | 'B') => {
    if (!plan || !plan.weeks) return;
    void save({ ...plan, week: w, days: plan.weeks[w] });
  };
  const regenerate = async () => {
    if (!s.profile) return;
    if (!window.confirm('Rebuild your plan from your current profile and equipment? Your logged workouts stay.')) return;
    setBusy(true);
    try {
      const cap = s.entitlement.limits?.routines ?? 7;
      const capped = s.profile.daysPerWeek > cap;
      const profileForPlan = capped ? { ...s.profile, daysPerWeek: cap, preferredDays: s.profile.preferredDays.slice(0, cap) } : s.profile;
      await savePlan(generateProgram(profileForPlan));
      toast(capped ? `Free plan includes up to ${cap} routines. New ${cap}-day plan generated; STRIVE Pro unlocks up to 7.` : 'New plan generated from your profile.');
    } catch (err) { toast(err instanceof Error ? err.message : 'Could not generate a plan.'); } finally { setBusy(false); }
  };
  const editExercise = (dayId: string, idx: number, patch: Partial<ProgramExercise>) => {
    mutateDay(dayId, (d) => ({ ...d, exercises: d.exercises.map((e, i) => (i === idx ? { ...e, ...patch } : e)) }));
  };
  const removeExercise = (dayId: string, idx: number) => mutateDay(dayId, (d) => ({ ...d, exercises: d.exercises.filter((_, i) => i !== idx) }));
  const move = (dayId: string, idx: number, dir: -1 | 1) => mutateDay(dayId, (d) => {
    const ex = [...d.exercises]; const j = idx + dir; if (j < 0 || j >= ex.length) return d;
    [ex[idx], ex[j]] = [ex[j], ex[idx]]; return { ...d, exercises: ex };
  });
  const replace = (dayId: string, idx: number) => {
    const ex = day?.exercises[idx]; if (!ex) return;
    const def = EXERCISE_BY_ID[ex.exerciseId]; if (!def) return;
    const used = new Set((plan?.days ?? []).flatMap((d) => d.exercises.map((e) => e.exerciseId)));
    const candidates = EXERCISES.filter((e) => e.id !== ex.exerciseId && !used.has(e.id) && e.category !== 'cardio' && e.category !== 'mobility' && hasEquipment(e, s.profile?.equipment?.length ? s.profile.equipment : ['bodyweight']) && e.primary.some((m) => expandMuscle(m).some((id) => new Set(def.primary.flatMap((pm) => expandMuscle(pm))).has(id))));
    const pick = candidates[0];
    if (!pick) { toast('No substitute exercise found for your equipment.'); return; }
    editExercise(dayId, idx, { exerciseId: pick.id, flagged: isFlagged(pick, s.profile?.limitations ?? []) ? true : undefined });
    toast(`Replaced with ${pick.name}.`);
  };
  const addCandidates = useMemo(() => {
    if (!day) return [];
    const q = addQuery.trim().toLowerCase();
    const used = new Set(day.exercises.map((e) => e.exerciseId));
    return EXERCISES.filter((e) => e.category !== 'cardio' && !used.has(e.id) && hasEquipment(e, s.profile?.equipment?.length ? s.profile.equipment : ['bodyweight']) && (!q || e.name.toLowerCase().includes(q))).slice(0, 12);
  }, [day, addQuery, s.profile?.equipment]);

  return (
    <div className="space-y-5">
      <PageHeader title="Workout Planner" sub="Your weekly plan, exercises, sets and reps. Change anything here; every change is saved to your account."
        action={<div className="flex gap-2"><Btn variant="outline" onClick={() => go('exercises')}>Exercise library</Btn><Btn onClick={() => startWorkout(s, todayDay?.id, go)}><Icon name="play" size={15} /> Start today's workout</Btn></div>} />
      {!isPro() && <Notice tone="info">STRIVE Free includes up to {s.entitlement.limits?.routines ?? 3} routines and 1 Gym Bro. STRIVE Pro unlocks more.</Notice>}

      {!plan ? (
        <Empty title="No plan yet" text="Create your profile to build a plan, or generate one from your current profile settings." action={<Btn onClick={() => void regenerate()} disabled={busy}>{busy ? 'Generating…' : 'Generate my plan'}</Btn>} />
      ) : (
        <>
          <Card>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide">{plan.name}</h2>
                <p className="text-sm text-silver">{plan.days.length} training day(s) per week · Objective: {String(plan.objectiveId ?? plan.goal).replace(/-/g, ' ')}</p>
                {plan.methodologyId && METHODOLOGY_BY_ID[plan.methodologyId] && <p className="text-xs text-steel">Methodology: {METHODOLOGY_BY_ID[plan.methodologyId].label} · {METHODOLOGY_BY_ID[plan.methodologyId].focus}</p>}
                {plan.weeks && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-steel">Programme week:</span>
                    <button type="button" onClick={() => switchWeek('A')} disabled={busy} className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${activeWeek === 'A' ? 'border-lime bg-lime/15 text-lime' : 'border-line bg-carbon text-silver'}`}>Week 1 · Programme A</button>
                    <button type="button" onClick={() => switchWeek('B')} disabled={busy} className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${activeWeek === 'B' ? 'border-lime bg-lime/15 text-lime' : 'border-line bg-carbon text-silver'}`}>Week 2 · Programme B</button>
                    <span className="text-[10px] text-steel">Switch each week. Week 2 changes accessories and angles but keeps the main lifts.</span>
                  </div>
                )}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {[0, 1, 2, 3, 4, 5, 6].map((wd) => {
                    const idx = schedule.indexOf(wd);
                    const d = idx >= 0 ? plan.days[idx % plan.days.length] : null;
                    return <span key={wd} className={`rounded-lg px-2 py-1 text-[10px] font-semibold ${d ? 'bg-lime/15 text-lime' : 'bg-carbon text-steel'}`}>{WEEKDAY_NAMES[wd].slice(0, 3)}{d ? ` · ${d.name}` : ''}</span>;
                  })}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Btn variant="outline" onClick={() => go('onboarding')}>Edit profile & days</Btn>
                <Btn variant="subtle" onClick={() => void regenerate()} disabled={busy}>Rebuild plan</Btn>
              </div>
            </div>
            {planWarnings.length > 0 && (
              <div className="mt-3 space-y-1.5">
                <Notice tone="warn"><strong>Plan check:</strong> {planWarnings.length} point(s) need your attention. {planWarnings[0]}</Notice>
                {planWarnings.length > 1 && <details className="rounded-xl border border-warn/40 bg-warn/10 px-3 py-2 text-xs text-warn"><summary className="cursor-pointer font-semibold">Show all {planWarnings.length} points</summary><ul className="mt-1.5 list-disc space-y-1 pl-4">{planWarnings.map((w, i) => <li key={i}>{w}</li>)}</ul></details>}
              </div>
            )}
            <p className="mt-3 text-[11px] leading-relaxed text-steel">Worked muscles count as effective sets: primary muscle 1.0 per completed set, secondary muscle 0.5, stabiliser 0.25. Skipped exercises add nothing to any muscle.</p>
          </Card>

          {suggestions.length > 0 && (
            <Card>
              <SectionTitle>Next-session suggestions</SectionTitle>
              <p className="mb-2 text-[11px] text-steel">Based only on your completed sets in the last 3 weeks. You choose the load; STRIVE never adds weight automatically.</p>
              <ul className="space-y-1.5">{suggestions.map((sg) => (
                <li key={sg.exerciseId} className="rounded-lg bg-carbon px-3 py-2 text-xs"><span className="font-semibold text-bone">{sg.name}:</span> <span className="text-silver">{sg.advice}</span></li>
              ))}</ul>
            </Card>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            {plan.days.map((d, di) => {
              const wd = schedule[di];
              const isToday = wd !== undefined && wd === ((new Date().getDay() + 6) % 7);
              const doneToday = history.some((h) => h.programDayId === d.id && sessionKey(h) === todayKey);
              return (
                <Card key={d.id} className={isToday ? 'border-lime/50' : ''}>
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-display text-xl font-bold uppercase tracking-wide">{d.name}</h3>
                        {(d.warmup?.length || d.cooldown?.length) ? (
                          <details className="text-[11px] text-steel">
                            <summary className="cursor-pointer font-semibold text-lime">Warm-up and cool-down</summary>
                            {d.warmup?.length ? <div className="mt-1"><span className="font-semibold text-silver">Warm-up:</span> {d.warmup.join(' · ')}</div> : null}
                            {d.cooldown?.length ? <div className="mt-1"><span className="font-semibold text-silver">Cool-down:</span> {d.cooldown.join(' · ')}</div> : null}
                          </details>
                        ) : null}
                        {isToday && <Badge tone="pro">Today</Badge>}
                        {doneToday && <Badge tone="good">Done</Badge>}
                      </div>
                      <p className="text-[11px] text-steel">{d.focus}{wd !== undefined ? ` · ${WEEKDAY_NAMES[wd]}` : ''}</p>
                    </div>
                    <button className="rounded-lg bg-charcoal px-2.5 py-1 text-[11px] font-semibold text-silver" onClick={() => setEditDay(editDay === d.id ? null : d.id)}>{editDay === d.id ? 'Close' : 'Edit'}</button>
                  </div>
                  <ul className="space-y-1.5">
                    {d.exercises.map((pe, i) => {
                      const def = EXERCISE_BY_ID[pe.exerciseId];
                      if (!def) return null;
                      return (
                        <li key={`${pe.exerciseId}-${i}`} className="rounded-lg bg-carbon px-2.5 py-2">
                          <div className="flex items-center justify-between gap-2">
                            <button className="min-w-0 text-left" onClick={() => go(`exercise/${pe.exerciseId}`)}>
                              <p className="truncate text-sm font-semibold">{def.name} {pe.flagged && <span className="ml-1 text-[9px] font-bold text-warn">CARE</span>}</p>
                              <p className="text-[11px] text-steel">{pe.sets} sets × {pe.reps} reps · rest {pe.restSec}s</p>
                            </button>
                            {editDay !== d.id && <Icon name="right" size={14} className="shrink-0 text-steel" />}
                          </div>
                          {editDay === d.id && (
                            <div className="mt-2 flex flex-wrap items-center gap-1.5">
                              <input aria-label="Sets" type="number" min={1} max={8} value={pe.sets} onChange={(e) => editExercise(d.id, i, { sets: Math.max(1, Math.min(8, Number(e.target.value) || 1)) })} className="w-14 rounded-md border border-line bg-graphite px-2 py-1 text-xs" />
                              <span className="text-[10px] text-steel">sets ×</span>
                              <input aria-label="Reps" value={pe.reps} onChange={(e) => editExercise(d.id, i, { reps: e.target.value.slice(0, 10) })} className="w-16 rounded-md border border-line bg-graphite px-2 py-1 text-xs" />
                              <button className="rounded-md bg-charcoal px-2 py-1 text-[10px] font-semibold" onClick={() => move(d.id, i, -1)} aria-label="Move up">↑</button>
                              <button className="rounded-md bg-charcoal px-2 py-1 text-[10px] font-semibold" onClick={() => move(d.id, i, 1)} aria-label="Move down">↓</button>
                              <button className="rounded-md bg-charcoal px-2 py-1 text-[10px] font-semibold" onClick={() => replace(d.id, i)}>Replace</button>
                              <button className="rounded-md bg-charcoal px-2 py-1 text-[10px] font-semibold text-error" onClick={() => removeExercise(d.id, i)}>Remove</button>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                  {d.exercises.length === 0 && <p className="text-xs text-steel">No exercises. Add some from the edit panel.</p>}
                  <div className="mt-3 flex gap-2">
                    <Btn className="flex-1 py-2 text-xs" onClick={() => startWorkout(s, d.id, go)} disabled={busy}><Icon name="play" size={14} /> {isToday ? 'Start today' : `Start ${d.name}`}</Btn>
                    {editDay === d.id && <Btn variant="subtle" className="py-2 text-xs" onClick={() => setAddOpen(true)} disabled={busy}><Icon name="plus" size={14} /> Add exercise</Btn>}
                  </div>
                  {editDay === d.id && <p className="mt-1.5 text-[10px] text-steel">Changes save automatically. Rebuilding the plan or editing sets does not change past workout records.</p>}
                </Card>
              );
            })}
          </div>
        </>
      )}

      <Card>
        <SectionTitle action={<Btn variant="subtle" className="px-3 py-1.5 text-xs" onClick={() => startCustomWorkout(go)}><Icon name="plus" size={14} /> Custom workout</Btn>}>Workout history</SectionTitle>
        <p className="mb-3 text-[11px] text-steel">Every saved workout updates muscle analytics, strength charts, heatmap colours, reports and challenge scores. Delete a session to recalculate everything.</p>
        {history.length === 0
          ? <Empty title="No workouts saved yet" text="Start today's workout, mark your sets and finish. The record appears here and in all analytics." />
          : <div className="space-y-2">{history.slice(0, 15).map((h) => {
            const sets = h.exercises.reduce((t, e) => t + (e.status === 'skipped' ? 0 : e.sets.filter((x) => x.done).length), 0);
            const skipped = h.exercises.filter((e) => e.status === 'skipped').length;
            return (
              <div key={h.id} className="flex items-center justify-between gap-2 rounded-xl bg-carbon px-3 py-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{h.name} <span className="text-[10px] font-normal text-steel">{new Date(h.startedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span></p>
                  <p className="text-[11px] text-steel">{sets} set(s) done{skipped ? ` · ${skipped} skipped` : ''}{h.durationMin ? ` · ${h.durationMin} min` : ''}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button aria-label={`Edit ${h.name} workout`} className="rounded-lg bg-charcoal px-2.5 py-1.5 text-[11px] font-semibold text-silver hover:text-bone" onClick={() => setEditSession(h)}>Edit</button>
                  <button aria-label={`Delete ${h.name} workout`} className="rounded-lg p-2 text-steel hover:text-error" onClick={() => { if (window.confirm('Delete this workout? Analytics will be recalculated.')) void deleteSession(h.id).then(() => toast('Workout deleted and analytics recalculated.')).catch(() => toast('Could not delete. Try again.')); }}><Icon name="trash" size={15} /></button>
                </div>
              </div>
            );
          })}</div>}
      </Card>

      {editSession && <EditSessionSheet doc={editSession} onClose={() => setEditSession(null)} />}

      <Sheet open={addOpen && !!day} onClose={() => setAddOpen(false)} title={`Add exercise to ${day?.name ?? ''}`}>
        <Field label="Search"><input className={inputCls} value={addQuery} onChange={(e) => setAddQuery(e.target.value)} placeholder="Exercise name" /></Field>
        <div className="mt-3 space-y-2">
          {addCandidates.map((e) => (
            <button key={e.id} className="flex w-full items-center justify-between rounded-xl bg-carbon px-3 py-2 text-left" onClick={() => {
              if (!day) return;
              mutateDay(day.id, (d) => ({ ...d, exercises: [...d.exercises, { exerciseId: e.id, sets: 3, reps: e.setsReps.split(' ')[0] || '10–12', restSec: 90 }] }));
              setAddOpen(false); setAddQuery(''); toast(`${e.name} added.`);
            }}>
              <div><p className="text-sm font-semibold">{e.name}</p><p className="text-[11px] text-steel">{e.setsReps} · {e.equipment.join(', ')}</p></div>
              <Icon name="plus" size={15} className="text-lime" />
            </button>
          ))}
          {addCandidates.length === 0 && <p className="text-xs text-steel">No more matching exercises for your equipment.</p>}
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">{['Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps', 'Quadriceps', 'Hamstrings', 'Glutes', 'Core'].map((m) => (
          <Chip key={m} active={addQuery === m.toLowerCase()} onClick={() => setAddQuery(m.toLowerCase())}>{m}</Chip>
        ))}</div>
        <Notice tone="info"><span className="mt-2 block">Tip: the library shows which muscles each exercise trains. A muscle id filter such as "pectoralis_major" works too.</span></Notice>
      </Sheet>
    </div>
  );
}

/** Edit a saved workout: change weight and reps of each set, mark sets done or skipped, or remove an exercise. */
function EditSessionSheet({ doc, onClose }: { doc: SessionDoc; onClose: () => void }) {
  const [draft, setDraft] = useState<SessionDoc>(() => JSON.parse(JSON.stringify(doc)) as SessionDoc);
  const [busy, setBusy] = useState(false);
  const updateSet = (exId: string, setId: string, patch: { weightKg?: number; reps?: number; done?: boolean }) => {
    setDraft((cur) => ({ ...cur, exercises: cur.exercises.map((e) => (e.id !== exId ? e : {
      ...e,
      sets: e.sets.map((st) => (st.id === setId ? { ...st, ...patch } : st)),
    })) }));
  };
  const removeExercise = (exId: string) => {
    setDraft((cur) => ({ ...cur, exercises: cur.exercises.filter((e) => e.id !== exId) }));
  };
  const save = async () => {
    const hasDone = draft.exercises.some((e) => e.status !== 'skipped' && e.sets.some((st) => st.done));
    if (!hasDone) { toast('Keep at least one completed set, or delete the workout instead.'); return; }
    setBusy(true);
    try {
      await saveSession({ ...draft, status: draft.status === 'abandoned' ? 'partial' : draft.status });
      toast('Workout updated. Analytics recalculated.');
      onClose();
    } catch (err) { toast(err instanceof Error ? err.message : 'Could not save the workout.'); }
    finally { setBusy(false); }
  };
  return (
    <Sheet open onClose={onClose} title="Edit workout">
      <p className="mb-3 text-[11px] leading-relaxed text-steel">Fix a wrong weight or rep count, or mark a set as not done. Changes recalculate strength, records and heatmap.</p>
      <div className="space-y-2.5">
        {draft.exercises.map((ex) => {
          const def = EXERCISE_BY_ID[ex.exerciseId];
          return (
            <div key={ex.id} className="rounded-xl border border-line/70 bg-carbon p-2.5">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <p className="min-w-0 truncate text-xs font-semibold text-bone">{def?.name ?? ex.exerciseId}</p>
                <button type="button" className="shrink-0 text-[10px] font-semibold text-error" onClick={() => removeExercise(ex.id)}>Remove</button>
              </div>
              <div className="space-y-1.5">
                {ex.sets.map((st, i) => (
                  <div key={st.id} className="flex items-center gap-1.5 text-[11px]">
                    <span className="w-8 shrink-0 text-steel">Set {i + 1}</span>
                    <label className="flex items-center gap-1 text-steel">kg
                      <input aria-label={`Set ${i + 1} weight`} type="number" inputMode="decimal" min="0" step="0.5" className="w-16 rounded-md border border-line bg-graphite px-1.5 py-1 text-xs text-bone" value={st.weightKg} onChange={(e) => updateSet(ex.id, st.id, { weightKg: Math.max(0, Number(e.target.value) || 0) })} />
                    </label>
                    <label className="flex items-center gap-1 text-steel">reps
                      <input aria-label={`Set ${i + 1} reps`} type="number" inputMode="numeric" min="0" step="1" className="w-14 rounded-md border border-line bg-graphite px-1.5 py-1 text-xs text-bone" value={st.reps} onChange={(e) => updateSet(ex.id, st.id, { reps: Math.max(0, Math.round(Number(e.target.value) || 0)) })} />
                    </label>
                    <button type="button" aria-pressed={st.done} className={`ml-auto shrink-0 rounded-md px-2 py-1 text-[10px] font-semibold ${st.done ? 'bg-lime text-ink' : 'bg-graphite text-steel'}`} onClick={() => updateSet(ex.id, st.id, { done: !st.done })}>{st.done ? 'Done' : 'Not done'}</button>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Btn onClick={() => void save()} disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</Btn>
        <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
      </div>
    </Sheet>
  );
}
