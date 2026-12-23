import { useMemo, useState } from 'react';
import type { CardioSession, ProgramDay, Region } from '../types';
import { REGIONS, REGION_LABELS, musclesByRegion } from '../data/muscles';
import { Btn, Card, Chip, Empty, Field, inputCls, Notice, SectionTitle, Sheet, Stat } from '../components/ui';
import { EXERCISES, EXERCISE_BY_ID, filterExercises } from '../data/metadata';
import { estimateCardioCalories, generateCooldown, generateProgram, generateWarmup } from '../lib/fitness';
import { setState, uid, useApp } from '../lib/store';

type Sub = 'program' | 'library' | 'custom' | 'cardio' | 'history';

export default function TrainScreen({ openExercise }: { openExercise: (id: string) => void }) {
  const s = useApp();
  const p = s.profile;
  const [sub, setSub] = useState<Sub>('program');

  const tabs: { id: Sub; label: string }[] = [
    { id: 'program', label: 'Program' }, { id: 'library', label: 'Exercises' }, { id: 'custom', label: 'Custom' }, { id: 'cardio', label: 'Cardio' }, { id: 'history', label: 'History' },
  ];

  const startSession = (name: string, exercises: { exerciseId: string; sets: number; reps: string }[], programDayId?: string) => {
    if (s.activeSession) {
      const resume = window.confirm('You have a session in progress. Continue it instead of starting a new one?');
      if (resume) return;
    }
    setState({
      activeSession: {
        id: uid('sess'), programDayId, name, startedAt: new Date().toISOString(),
        exercises: exercises.map((e) => ({
          exerciseId: e.exerciseId,
          sets: Array.from({ length: e.sets }, () => ({ weightKg: 0, reps: parseRepTarget(e.reps), done: false })),
        })),
      },
    });
  };

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-6 pt-3">
      <h1 className="font-display text-2xl font-bold uppercase tracking-wide text-bone">Train</h1>
      <div className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto pb-1">
        {tabs.map((t) => (
          <button key={t.id} onClick={() => setSub(t.id)} className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold ${sub === t.id ? 'bg-lime text-ink' : 'bg-graphite text-silver'}`}>{t.label}</button>
        ))}
      </div>

      <div className="mt-4">
        {sub === 'program' && (
          <div className="space-y-3">
            {p && s.program ? (
              <>
                <Card>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-widest text-lime">Your program</p>
                      <h2 className="font-display text-2xl font-bold uppercase text-bone">{s.program.name}</h2>
                      <p className="mt-1 text-xs leading-relaxed text-steel">Goal: {p.primaryGoal.replace('-', ' ')} · {p.daysPerWeek} planned days · about {p.sessionMinutes} min per session</p>
                    </div>
                    <Btn variant="outline" className="shrink-0 px-3 py-1.5 text-xs" onClick={() => {
                      const next = generateProgram(p);
                      setState({ program: next, selectedDayId: null });
                    }}>Rebuild</Btn>
                  </div>
                  <div className="mt-3 flex items-center gap-2 text-[11px] text-steel">
                    <span className="inline-block h-2 w-2 rounded-full bg-lime" />Training day
                    <span className="ml-2 inline-block h-2 w-2 rounded-full bg-charcoal" />Rest day
                  </div>
                  <div className="mt-2 grid grid-cols-7 gap-1">
                    {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d, i) => {
                      const rest = s.program!.restDays.includes(i);
                      const day = s.program!.days[i % Math.max(1, s.program!.days.length)];
                      return (
                        <button key={d} onClick={() => !rest && setState({ selectedDayId: day.id })} className={`rounded-lg border px-1 py-2 text-center ${rest ? 'border-line/50 bg-carbon text-steel' : 'border-lime/40 bg-lime/10 text-bone'}`}>
                          <span className="block text-[10px] uppercase">{d}</span>
                          <span className="mt-0.5 block truncate text-[9px] text-steel">{rest ? 'Rest' : day.name.split(' ')[0]}</span>
                        </button>
                      );
                    })}
                  </div>
                </Card>

                <SectionTitle>Program days</SectionTitle>
                {s.program.days.map((d) => (
                  <DayCard key={d.id} day={d} onStart={() => startSession(d.name, d.exercises, d.id)} openExercise={openExercise} flaggedIds={flaggedInDay(d, p.limitations)} />
                ))}
                <WarmCool day={s.program.days[0] ?? null} />
                <Notice>Exercise selection respects your equipment and limitations. Flagged exercises may need extra care for your reported areas. You can replace or skip any exercise during the session.</Notice>
              </>
            ) : (
              <Card>
                <p className="text-sm text-silver">You do not have a program yet.</p>
                <Btn className="mt-3" onClick={() => {
                  const prof = p ?? { name: 'Guest', age: undefined, gender: undefined, anatomyModel: 'male' as const, heightCm: undefined, weightKg: undefined, units: 'metric' as const, experience: 'never' as const, primaryGoal: 'muscle-gain', secondaryGoals: [], environment: 'commercial-gym' as const, equipment: ['bodyweight' as const], daysPerWeek: 3, sessionMinutes: 45, preferredTime: 'evening' as const, cardioPreference: 'walking', limitations: [], skipFrequency: 'sometimes' as const, skipCauses: [], motivationStyle: 'firm' as const, preferredSplit: 'auto' };
                  setState({ program: generateProgram(prof) });
                }}>Generate a starter program</Btn>
              </Card>
            )}
          </div>
        )}
        {sub === 'library' && <Library openExercise={openExercise} />}
        {sub === 'custom' && <CustomWorkouts openExercise={openExercise} startSession={startSession} />}
        {sub === 'cardio' && <Cardio />}
        {sub === 'history' && <History />}
      </div>
    </div>
  );
}

function parseRepTarget(reps: string) {
  const m = reps.match(/(\d+)\s*[–-]\s*(\d+)/);
  return m ? Math.round((Number(m[1]) + Number(m[2])) / 2) : 10;
}

function flaggedInDay(day: ProgramDay, limitations: string[]) {
  if (limitations.length === 0) return new Set<string>();
  const set = new Set<string>();
  day.exercises.forEach((pe) => { if (pe.flagged) set.add(pe.exerciseId); });
  return set;
}

function DayCard({ day, onStart, openExercise, flaggedIds }: { day: ProgramDay; onStart: () => void; openExercise: (id: string) => void; flaggedIds: Set<string> }) {
  const [open, setOpen] = useState(false);
  return (
    <Card className="mb-2">
      <div className="flex items-center justify-between gap-2">
        <button className="text-left" onClick={() => setOpen((x) => !x)}>
          <p className="font-display text-lg font-bold uppercase text-bone">{day.name}</p>
          <p className="text-[11px] text-steel">{day.focus} · {day.exercises.length} exercises</p>
        </button>
        <Btn className="shrink-0 px-3 py-2 text-xs" onClick={onStart}>Start</Btn>
      </div>
      {open && (
        <div className="mt-3 space-y-1.5">
          {day.exercises.map((pe) => {
            const ex = EXERCISE_BY_ID[pe.exerciseId];
            if (!ex) return null;
            return (
              <button key={pe.exerciseId} onClick={() => openExercise(pe.exerciseId)} className="flex w-full items-center justify-between rounded-lg border border-line bg-carbon px-3 py-2 text-left">
                <span>
                  <span className="block text-xs font-semibold text-bone">{ex.name}{flaggedIds.has(pe.exerciseId) ? ' ⚠' : ''}</span>
                  <span className="block text-[10px] text-steel">{pe.sets} sets × {pe.reps} · rest {Math.round(pe.restSec / 60 * 10) / 10} min</span>
                </span>
                <span className="text-[10px] text-lime">Demo →</span>
              </button>
            );
          })}
          {day.exercises.length === 0 && <p className="text-xs text-steel">No exercises in this day yet.</p>}
        </div>
      )}
    </Card>
  );
}

function WarmCool({ day }: { day: ProgramDay | null }) {
  const s = useApp();
  const [which, setWhich] = useState<'warmup' | 'cooldown' | null>(null);
  const items = useMemo(() => which === 'warmup' ? generateWarmup(day, s.profile) : which === 'cooldown' ? generateCooldown(day) : [], [which, day, s.profile]);
  return (
    <>
      <div className="flex gap-2">
        <Btn variant="outline" className="flex-1" onClick={() => setWhich('warmup')}>Warm-up</Btn>
        <Btn variant="outline" className="flex-1" onClick={() => setWhich('cooldown')}>Cooldown</Btn>
      </div>
      <Sheet open={which !== null} onClose={() => setWhich(null)} title={which === 'warmup' ? 'Warm-up for your session' : 'Cooldown'}>
        <div className="space-y-2">
          {items.map((it) => (
            <div key={it.name} className="rounded-lg border border-line bg-carbon px-3 py-2.5">
              <p className="text-xs font-semibold text-bone">{it.name}{it.minutes ? ` · ${it.minutes} min` : ''}</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-silver">{it.how}</p>
            </div>
          ))}
          <p className="text-[10px] leading-relaxed text-steel">A warm-up raises body temperature and prepares your joints. A cooldown helps you slow down. Neither one guarantees that you will avoid soreness or injury.</p>
        </div>
      </Sheet>
    </>
  );
}

function Library({ openExercise }: { openExercise: (id: string) => void }) {
  const s = useApp();
  const [q, setQ] = useState('');
  const [category, setCategory] = useState<string>('');
  const [difficulty, setDifficulty] = useState<number>(0);
  const [onlySaved, setOnlySaved] = useState(false);
  const [muscle, setMuscle] = useState('');
  const [specific, setSpecific] = useState('');
  const activeMuscle = specific || muscle || undefined;
  const list = useMemo(() => filterExercises({ q, category: category || undefined, difficulty: difficulty || undefined, muscle: activeMuscle, saved: onlySaved, savedIds: s.savedExercises }), [q, category, difficulty, activeMuscle, onlySaved, s.savedExercises]);
  const groups: Region[] = ['chest', 'back', 'shoulders', 'upper-arms', 'forearms', 'core', 'hips-glutes', 'quadriceps', 'hamstrings', 'lower-legs'];
  return (
    <div>
      <input className={inputCls} placeholder="Search exercise name" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto pb-1">
        <Chip active={category === ''} onClick={() => setCategory('')}>All</Chip>
        {['compound', 'isolation', 'mobility'].map((c) => <Chip key={c} active={category === c} onClick={() => setCategory(category === c ? '' : c)}>{c}</Chip>)}
        <Chip active={difficulty === 1} onClick={() => setDifficulty(difficulty === 1 ? 0 : 1)}>Beginner</Chip>
        <Chip active={difficulty === 2} onClick={() => setDifficulty(difficulty === 2 ? 0 : 2)}>Up to intermediate</Chip>
        <Chip active={onlySaved} onClick={() => setOnlySaved((x) => !x)}>Saved</Chip>
      </div>
      <div className="no-scrollbar mt-1.5 flex gap-1.5 overflow-x-auto pb-1">
        <Chip active={muscle === '' && specific === ''} onClick={() => { setMuscle(''); setSpecific(''); }}>Any muscle</Chip>
        {groups.map((g) => <Chip key={g} active={muscle === g && specific === ''} onClick={() => { setMuscle(muscle === g && specific === '' ? '' : g); setSpecific(''); }}>{REGION_LABELS[g]}</Chip>)}
      </div>
      <label className="mt-2 flex items-center gap-2 text-[11px] text-steel">
        <span className="shrink-0">Specific muscle</span>
        <select
          aria-label="Filter by one muscle"
          className="min-w-0 flex-1 rounded-lg border border-line bg-carbon px-2 py-1.5 text-xs text-bone"
          value={specific}
          onChange={(e) => { setSpecific(e.target.value); if (e.target.value) setMuscle(''); }}
        >
          <option value="">All muscles</option>
          {REGIONS.map((r) => (
            <optgroup key={r} label={REGION_LABELS[r]}>
              {musclesByRegion(r).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </optgroup>
          ))}
        </select>
      </label>
      <p className="mt-2 text-[11px] text-steel">{list.length} of {EXERCISES.length} exercises</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {list.map((e) => (
          <button key={e.id} onClick={() => openExercise(e.id)} className="flex items-center justify-between rounded-xl border border-line bg-graphite px-3 py-2.5 text-left active:bg-charcoal">
            <span>
              <span className="block text-sm font-semibold text-bone">{e.name}</span>
              <span className="block text-[10px] text-steel">{e.category} · {e.difficulty === 1 ? 'Beginner' : e.difficulty === 2 ? 'Intermediate' : 'Advanced'} · {e.equipment.slice(0, 2).join(', ')}</span>
            </span>
            <span className="text-[10px] text-lime">3D →</span>
          </button>
        ))}
      </div>
      {list.length === 0 && <div className="mt-3"><Empty title="No exercises match" text="Clear a filter or search for a different name." /></div>}
    </div>
  );
}

function CustomWorkouts({ openExercise, startSession }: { openExercise: (id: string) => void; startSession: (name: string, exercises: { exerciseId: string; sets: number; reps: string }[]) => void }) {
  const s = useApp();
  const [editing, setEditing] = useState<{ id: string; name: string; exercises: { exerciseId: string; sets: number; reps: string }[] } | null>(null);
  const [pickOpen, setPickOpen] = useState(false);
  const [q, setQ] = useState('');

  const createNew = () => setEditing({ id: uid('cw'), name: 'My workout', exercises: [] });
  const save = () => {
    if (!editing || editing.exercises.length === 0) return;
    setState((st) => ({ customWorkouts: [...st.customWorkouts.filter((w) => w.id !== editing.id), { id: editing.id, name: editing.name.trim() || 'My workout', exercises: editing.exercises }] }));
    setEditing(null);
  };
  const quickAdd = (exerciseId: string) => {
    if (!editing) return;
    setEditing({ ...editing, exercises: [...editing.exercises, { exerciseId, sets: 3, reps: '8–12' }] });
  };

  if (editing) {
    return (
      <div className="space-y-3">
        <Field label="Workout name"><input className={inputCls} value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} /></Field>
        <SectionTitle action={<Btn variant="outline" className="px-3 py-1.5 text-xs" onClick={() => setPickOpen(true)}>+ Add exercise</Btn>}>Exercises ({editing.exercises.length})</SectionTitle>
        {editing.exercises.length === 0 && <Empty title="No exercises yet" text="Press “Add exercise” to choose from the catalogue." />}
        {editing.exercises.map((pe, i) => {
          const ex = EXERCISE_BY_ID[pe.exerciseId];
          return (
            <div key={i} className="rounded-lg border border-line bg-carbon px-3 py-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-bone">{ex?.name ?? pe.exerciseId}</p>
                <div className="flex gap-1">
                  <button className="rounded bg-charcoal px-2 py-1 text-[10px] text-silver" disabled={i === 0} onClick={() => { const a = [...editing.exercises]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; setEditing({ ...editing, exercises: a }); }}>↑</button>
                  <button className="rounded bg-charcoal px-2 py-1 text-[10px] text-silver" disabled={i === editing.exercises.length - 1} onClick={() => { const a = [...editing.exercises]; [a[i + 1], a[i]] = [a[i], a[i + 1]]; setEditing({ ...editing, exercises: a }); }}>↓</button>
                  <button className="rounded bg-charcoal px-2 py-1 text-[10px] text-error" onClick={() => setEditing({ ...editing, exercises: editing.exercises.filter((_, j) => j !== i) })}>Remove</button>
                </div>
              </div>
              <div className="mt-2 flex gap-2">
                <label className="flex-1 text-[10px] text-steel">Sets<input type="number" min={1} max={10} className="mt-0.5 w-full rounded border border-line bg-graphite px-2 py-1 text-xs text-bone" value={pe.sets} onChange={(e) => { const a = [...editing.exercises]; a[i] = { ...pe, sets: Math.max(1, Number(e.target.value) || 1) }; setEditing({ ...editing, exercises: a }); }} /></label>
                <label className="flex-1 text-[10px] text-steel">Reps<input className="mt-0.5 w-full rounded border border-line bg-graphite px-2 py-1 text-xs text-bone" value={pe.reps} onChange={(e) => { const a = [...editing.exercises]; a[i] = { ...pe, reps: e.target.value }; setEditing({ ...editing, exercises: a }); }} /></label>
                <button className="self-end rounded bg-charcoal px-2 py-1 text-[10px] text-lime" onClick={() => openExercise(pe.exerciseId)}>Demo</button>
              </div>
            </div>
          );
        })}
        <div className="flex gap-2">
          <Btn className="flex-1" onClick={save} disabled={editing.exercises.length === 0}>Save workout</Btn>
          <Btn variant="outline" onClick={() => setEditing(null)}>Cancel</Btn>
        </div>
        <Sheet open={pickOpen} onClose={() => setPickOpen(false)} title="Add exercise">
          <input className={inputCls} placeholder="Search exercises" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="mt-2 max-h-[50vh] space-y-1.5 overflow-y-auto">
            {filterExercises({ q }).slice(0, 40).map((ex) => (
              <button key={ex.id} className="flex w-full items-center justify-between rounded-lg border border-line bg-carbon px-3 py-2 text-left" onClick={() => quickAdd(ex.id)}>
                <span className="text-xs text-bone">{ex.name}</span><span className="text-[10px] text-lime">+ Add</span>
              </button>
            ))}
          </div>
          <Btn className="mt-3 w-full" onClick={() => setPickOpen(false)}>Done</Btn>
        </Sheet>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <Btn className="w-full" onClick={createNew}>+ Create custom workout</Btn>
      {s.customWorkouts.length === 0 && <Empty title="No custom workouts" text="Build your own workout from any exercise in the library or from the anatomy screen." />}
      {s.customWorkouts.map((w) => (
        <Card key={w.id}>
          <p className="text-sm font-semibold text-bone">{w.name}</p>
          <p className="text-[11px] text-steel">{w.exercises.length} exercises</p>
          <div className="mt-2 flex gap-2">
            <Btn className="flex-1 px-3 py-2 text-xs" onClick={() => startSession(w.name, w.exercises)}>Start</Btn>
            <Btn variant="outline" className="px-3 py-2 text-xs" onClick={() => setEditing({ ...w })}>Edit</Btn>
            <Btn variant="danger" className="px-3 py-2 text-xs" onClick={() => setState((st) => ({ customWorkouts: st.customWorkouts.filter((x) => x.id !== w.id) }))}>Delete</Btn>
          </div>
        </Card>
      ))}
    </div>
  );
}

function Cardio() {
  const s = useApp();
  const [type, setType] = useState<CardioSession['type']>('treadmill-walk');
  const [minutes, setMinutes] = useState(20);
  const [distance, setDistance] = useState('');
  const [incline, setIncline] = useState('');
  const [speed, setSpeed] = useState('');
  const [resistance, setResistance] = useState('');
  const [effort, setEffort] = useState(5);
  const [hr, setHr] = useState('');
  const [notes, setNotes] = useState('');
  const [saved, setSaved] = useState(false);
  const isTreadmill = type.startsWith('treadmill') || type === 'incline-walk';
  const isBike = type === 'cycling';
  const est = estimateCardioCalories(type, minutes, s.profile?.weightKg);
  const save = () => {
    const item: CardioSession = {
      id: uid('cardio'), type, minutes, date: new Date().toISOString(),
      distanceKm: distance ? Number(distance) : undefined, speed: speed ? Number(speed) : undefined,
      incline: incline ? Number(incline) : undefined, resistance: resistance ? Number(resistance) : undefined,
      effort, heartRate: hr ? Number(hr) : undefined, notes: notes || undefined,
    };
    setState((st) => ({ cardio: [item, ...st.cardio] }));
    setSaved(true); setDistance(''); setIncline(''); setSpeed(''); setResistance(''); setHr(''); setNotes('');
  };
  return (
    <div className="space-y-3">
      <Card>
        <SectionTitle>Log a cardio session</SectionTitle>
        <div className="grid grid-cols-2 gap-2.5">
          <Field label="Activity">
            <select className={inputCls} value={type} onChange={(e) => { setType(e.target.value as CardioSession['type']); setSaved(false); }}>
              <option value="treadmill-walk">Treadmill walking</option>
              <option value="treadmill-jog">Treadmill jogging</option>
              <option value="treadmill-run">Treadmill running</option>
              <option value="incline-walk">Incline walking</option>
              <option value="cycling">Stationary cycling</option>
              <option value="outdoor-walk">Outdoor walking</option>
              <option value="outdoor-run">Outdoor running</option>
            </select>
          </Field>
          <Field label="Duration (minutes)"><input className={inputCls} type="number" min={1} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} /></Field>
          {(isTreadmill || type.startsWith('outdoor')) && <Field label="Distance (km)"><input className={inputCls} type="number" step="0.01" value={distance} onChange={(e) => setDistance(e.target.value)} /></Field>}
          {isTreadmill && <Field label="Incline (%)"><input className={inputCls} type="number" step="0.5" value={incline} onChange={(e) => setIncline(e.target.value)} /></Field>}
          {isTreadmill && <Field label="Speed (km/h)"><input className={inputCls} type="number" step="0.1" value={speed} onChange={(e) => setSpeed(e.target.value)} /></Field>}
          {isBike && <Field label="Resistance level"><input className={inputCls} type="number" value={resistance} onChange={(e) => setResistance(e.target.value)} /></Field>}
          <Field label="Heart rate (bpm, optional)"><input className={inputCls} type="number" value={hr} onChange={(e) => setHr(e.target.value)} /></Field>
          <Field label={`Effort: ${effort}/10`}><input type="range" min={1} max={10} value={effort} onChange={(e) => setEffort(Number(e.target.value))} className="w-full accent-[#C8F04B]" /></Field>
        </div>
        <Field label="Notes (optional)"><input className={inputCls} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="How did it feel?" /></Field>
        <p className="mt-2 text-[11px] text-steel">{est !== null ? `Estimated energy use: about ${est} kcal. This is an estimate, not a measured value.` : 'Add your weight in Profile to see an estimated energy use. The estimate is not a measured value.'}</p>
        <Btn className="mt-3 w-full" onClick={save}>Save cardio session</Btn>
        {saved && <p className="mt-2 text-xs text-lime">Cardio session saved.</p>}
      </Card>
      <Card>
        <SectionTitle>Cardio guidance</SectionTitle>
        <p className="text-xs leading-relaxed text-silver">For general health, start with 2–3 easy sessions a week of 20–30 minutes. Easy means you can still talk in short sentences. If your goal is fat loss, keep resistance training and add walking or cycling you can repeat. Do not add hard cardio every day. Persistent or unexplained breathlessness or chest pain needs medical advice.</p>
      </Card>
      {s.cardio.length > 0 && (
        <div>
          <SectionTitle>Recent cardio</SectionTitle>
          <div className="space-y-1.5">
            {s.cardio.slice(0, 8).map((c) => (
              <div key={c.id} className="flex items-center justify-between rounded-lg border border-line bg-graphite px-3 py-2 text-xs">
                <span className="text-bone">{c.type.replace(/-/g, ' ')}</span>
                <span className="text-steel">{new Date(c.date).toLocaleDateString()} · {c.minutes} min{est !== null ? '' : ''}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function History() {
  const s = useApp();
  if (s.history.length === 0) return <Empty title="No workouts yet" text="Finish a workout and it will show up here with sets, reps, weights and duration." />;
  return (
    <div className="space-y-2">
      {[...s.history].sort((a, b) => b.startedAt.localeCompare(a.startedAt)).map((h) => {
        const dur = h.finishedAt ? Math.max(1, Math.round((new Date(h.finishedAt).getTime() - new Date(h.startedAt).getTime()) / 60000)) : 0;
        const vol = h.exercises.reduce((t, e) => t + e.sets.filter((x) => x.done).reduce((a, x) => a + x.weightKg * x.reps, 0), 0);
        const doneSets = h.exercises.reduce((t, e) => t + e.sets.filter((x) => x.done).length, 0);
        return (
          <Card key={h.id}>
            <div className="flex justify-between">
              <p className="text-sm font-semibold text-bone">{h.name}</p>
              <p className="text-[11px] text-steel">{new Date(h.startedAt).toLocaleDateString()}</p>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              <Stat label="Duration" value={`${dur} min`} />
              <Stat label="Sets done" value={`${doneSets}`} />
              <Stat label="Volume" value={`${Math.round(vol)} kg`} />
            </div>
            <div className="mt-2 space-y-1">
              {h.exercises.map((e, i) => {
                const ex = EXERCISE_BY_ID[e.exerciseId];
                return <p key={i} className="text-[11px] text-silver">{ex?.name ?? e.exerciseId}: {e.skipped ? 'skipped' : e.sets.filter((x) => x.done).map((x) => `${x.weightKg}kg×${x.reps}`).join(', ') || 'not done'}</p>;
              })}
            </div>
            {h.notes && <p className="mt-2 text-[11px] italic text-steel">Note: {h.notes}</p>}
          </Card>
        );
      })}
    </div>
  );
}
