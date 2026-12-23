import { useMemo, useState } from 'react';
import type { Exercise } from '../types';
import AnatomyViewer from '../components/AnatomyViewer';
import ExerciseViewer from '../components/ExerciseViewer';
import { Btn, Card, Notice, SectionTitle, Sheet, Stat } from '../components/ui';
import { EXERCISE_BY_ID, expandMuscle } from '../data/metadata';
import { MUSCLE_BY_ID } from '../data/muscles';
import { ANATOMY_MODEL_ASSETS } from '../data/visualAssets';
import { isFlagged } from '../lib/fitness';
import { setState, uid, useApp } from '../lib/store';

export default function ExerciseDetailScreen({ id, onBack }: { id: string; onBack: () => void }) {
  const s = useApp();
  const p = s.profile;
  const anatomyAvailable = ANATOMY_MODEL_ASSETS[p?.anatomyModel ?? 'male'].assetStatus !== 'missing';
  const ex = EXERCISE_BY_ID[id];
  const [showActivation, setShowActivation] = useState(false);
  const [model, setModel] = useState<'male' | 'female'>(p?.anatomyModel ?? 'male');
  const [addOpen, setAddOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const saved = s.savedExercises.includes(id);
  if (!ex) {
    return <div className="p-6"><Notice tone="error">This exercise could not be found in the catalogue.</Notice><Btn className="mt-3" onClick={onBack}>Back</Btn></div>;
  }
  const flagged = p ? isFlagged(ex, p.limitations) : false;
  const flagLimitations = p ? p.limitations.filter((l) => [...ex.primary, ...ex.secondary].some((m) => expandMuscle(m).some((x) => (LIMPLEX[l] ?? []).includes(x)))) : [];

  const toggleSave = () => {
    setState((st) => ({ savedExercises: st.savedExercises.includes(id) ? st.savedExercises.filter((x) => x !== id) : [...st.savedExercises, id] }));
    setMsg(saved ? 'Removed from saved exercises.' : 'Saved to your exercises.');
  };

  const startSingle = () => {
    setState({
      activeSession: {
        id: uid('sess'), name: ex.name, startedAt: new Date().toISOString(),
        exercises: [{ exerciseId: id, sets: [{ weightKg: 0, reps: parseReps(ex.setsReps), done: false }, { weightKg: 0, reps: parseReps(ex.setsReps), done: false }, { weightKg: 0, reps: parseReps(ex.setsReps), done: false }] }],
      },
    });
    setMsg('Single-exercise session created. Open Train to start it.');
  };

  return (
    <div className="safe-top mx-auto w-full max-w-2xl px-4 pb-10 pt-3">
      <button className="mb-2 text-xs text-steel" onClick={onBack}>← Back</button>
      <p className="text-[10px] font-semibold uppercase tracking-widest text-lime">{ex.category} · {ex.difficulty === 1 ? 'Beginner' : ex.difficulty === 2 ? 'Intermediate' : 'Advanced'}</p>
      <h1 className="font-display text-3xl font-bold uppercase leading-tight tracking-wide text-bone">{ex.name}</h1>
      <p className="mt-1 text-xs text-steel">{ex.equipment.map((e) => e.replace('-', ' ')).join(' · ')} · {ex.location.join(', ')}</p>
      {flagged && (
        <div className="mt-2"><Notice tone="warn">Possible caution for your reported area ({flagLimitations.join(', ')}). STRIVE does not diagnose. Use a comfortable range, reduce the load, or choose an alternative. Stop for sharp or worsening pain and ask a doctor or physiotherapist.</Notice></div>
      )}

      <div className="mt-3">
        <ExerciseViewer exercise={ex} gender={model} />
        <div className="mt-1.5 flex items-center gap-1.5 text-[10px] text-steel">
          <span>Model:</span>
          {(['male', 'female'] as const).map((g) => (
            <button key={g} className={`rounded-md border px-2 py-1 text-[10px] font-semibold ${model === g ? 'border-lime text-lime' : 'border-line bg-graphite text-silver'}`} onClick={() => setModel(g)}>
              {g === 'male' ? 'Male' : 'Female'}
            </button>
          ))}
          <span className="ml-auto">Switch the model without leaving this page.</span>
        </div>
      </div>

      <div className="mt-4 space-y-4">
        <Card>
          <p className="text-sm leading-relaxed text-silver">{ex.description}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Stat label="Suggested sets & reps" value={ex.setsReps} />
            <Stat label="Rest between sets" value={ex.rest} />
          </div>
        </Card>

        <Card>
          <SectionTitle action={anatomyAvailable ? <button className="text-xs text-lime" onClick={() => setShowActivation((x) => !x)}>{showActivation ? 'Hide' : 'Show'} muscle view</button> : undefined}>Muscles worked</SectionTitle>
          <div className="space-y-1.5 text-xs">
            <MuscleLine label="Main target" color="#4F9568" ids={ex.primary} />
            <MuscleLine label="Secondary" color="#6687A3" ids={ex.secondary} />
            {ex.stabilizers && ex.stabilizers.length > 0 && <MuscleLine label="Stabilisers" color="#B39A62" ids={ex.stabilizers} />}
          </div>
          {showActivation && anatomyAvailable && (
            <div className="mt-3">
              <AnatomyViewer gender={p?.anatomyModel ?? 'male'} selected={null} onSelect={() => undefined} mode="muscles" showSoftTissue={false}
                activation={{ primary: ex.primary, secondary: ex.secondary, stabilizers: ex.stabilizers ?? [] }} heightClass="h-64" />
              <p className="mt-1 text-[10px] text-steel">Illustrative muscle emphasis for this exercise, not measured muscle activity (EMG).</p>
            </div>
          )}
          {!anatomyAvailable && <p className="mt-3 text-[11px] text-steel">A mapped 3D anatomy model is not installed yet, so the visual muscle overlay is unavailable.</p>}
        </Card>

        <Card>
          <SectionTitle>Step by step</SectionTitle>
          <ol className="space-y-2.5">
            {ex.phases.map((ph, i) => (
              <li key={i} className="flex gap-2.5">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-charcoal text-[10px] font-bold text-lime">{i + 1}</span>
                <span className="text-xs leading-relaxed text-silver">{ph}</span>
              </li>
            ))}
          </ol>
          <div className="mt-3 space-y-2 text-xs leading-relaxed text-silver">
            <p><span className="font-semibold text-bone">Setup: </span>{ex.setup}</p>
            <p><span className="font-semibold text-bone">Execution: </span>{ex.execution}</p>
            <p><span className="font-semibold text-bone">Breathing: </span>{ex.breathing}</p>
          </div>
          <details className="mt-3 rounded-lg border border-line bg-carbon px-3 py-2">
            <summary className="cursor-pointer text-xs font-semibold text-bone">Common mistakes</summary>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-silver">{ex.mistakes.map((m) => <li key={m}>{m}</li>)}</ul>
          </details>
          <details className="mt-2 rounded-lg border border-line bg-carbon px-3 py-2">
            <summary className="cursor-pointer text-xs font-semibold text-bone">Safety notes</summary>
            <p className="mt-2 text-xs leading-relaxed text-silver">{ex.safety}</p>
          </details>
          <details className="mt-2 rounded-lg border border-line bg-carbon px-3 py-2">
            <summary className="cursor-pointer text-xs font-semibold text-bone">Variations & alternatives</summary>
            <div className="mt-2 space-y-1 text-xs text-silver">
              {ex.beginnerAlt && <p><span className="text-bone">Easier: </span>{ex.beginnerAlt}</p>}
              {ex.advancedAlt && <p><span className="text-bone">Harder: </span>{ex.advancedAlt}</p>}
              {ex.substitution && <p><span className="text-bone">Equipment swap: </span>{ex.substitution}</p>}
              {!ex.beginnerAlt && !ex.advancedAlt && !ex.substitution && <p>No listed variations yet.</p>}
            </div>
          </details>
        </Card>

        <div className="flex flex-wrap gap-2">
          <Btn className="flex-1" onClick={() => setAddOpen(true)}>Add to workout</Btn>
          <Btn variant="outline" onClick={toggleSave}>{saved ? 'Saved ✓' : 'Save exercise'}</Btn>
        </div>
        {msg && <p className="text-xs text-lime">{msg}</p>}
        {flagged && p && (
          <Notice>Gentler options for your reported area are available. Try: {ex.beginnerAlt ?? ex.substitution ?? 'a machine or seated version'}.</Notice>
        )}
      </div>

      <Sheet open={addOpen} onClose={() => setAddOpen(false)} title="Add to workout">
        <div className="space-y-2">
          <Btn variant="outline" className="w-full" onClick={() => { startSingle(); setAddOpen(false); }}>Start a single-exercise session</Btn>
          <p className="pt-2 text-[11px] font-semibold uppercase tracking-wide text-steel">Custom workouts</p>
          {s.customWorkouts.length === 0 && <p className="text-xs text-steel">No custom workouts yet. Create one in Train → Custom.</p>}
          {s.customWorkouts.map((w) => (
            <button key={w.id} className="w-full rounded-lg border border-line bg-carbon px-3 py-2 text-left text-xs text-bone" onClick={() => { addToCustom(w.id, id); setAddOpen(false); setMsg(`Added to ${w.name}.`); }}>
              {w.name} <span className="text-steel">({w.exercises.length} exercises)</span>
            </button>
          ))}
          {s.program?.days.map((d) => (
            <button key={d.id} className="w-full rounded-lg border border-line bg-carbon px-3 py-2 text-left text-xs text-bone" onClick={() => { addToProgramDay(d.id, id); setAddOpen(false); setMsg(`Added to ${d.name}.`); }}>
              Program day: {d.name} <span className="text-steel">({d.exercises.length})</span>
            </button>
          ))}
        </div>
      </Sheet>
    </div>
  );
}

const LIMPLEX: Record<string, string[]> = {
  shoulder: ['deltoid_anterior', 'deltoid_lateral', 'deltoid_posterior', 'supraspinatus', 'infraspinatus', 'pectoralis_major'],
  elbow: ['biceps_brachii', 'brachialis', 'triceps_brachii', 'brachioradialis'],
  wrist: ['forearm_flexors', 'forearm_extensors', 'brachioradialis'],
  neck: ['sternocleidomastoid', 'levator_scapulae', 'trapezius'],
  'upper-back': ['rhomboid_major', 'trapezius', 'latissimus_dorsi'],
  'lower-back': ['erector_spinae', 'quadratus_lumborum', 'gluteus_maximus', 'biceps_femoris'],
  hip: ['iliopsoas', 'gluteus_medius', 'gluteus_maximus', 'hip_adductors', 'piriformis'],
  knee: ['rectus_femoris', 'vastus_lateralis', 'vastus_medialis', 'vastus_intermedius', 'biceps_femoris', 'semitendinosus', 'semimembranosus', 'gastrocnemius_medial'],
  ankle: ['gastrocnemius_medial', 'gastrocnemius_lateral', 'soleus', 'tibialis_anterior'],
};

function parseReps(setsReps: string): number {
  const m = setsReps.match(/(\d+)\s*[–-]\s*(\d+)/);
  if (m) return Math.round((Number(m[1]) + Number(m[2])) / 2);
  return 10;
}

function addToCustom(workoutId: string, exerciseId: string) {
  setState((st) => ({
    customWorkouts: st.customWorkouts.map((w) => w.id === workoutId ? { ...w, exercises: [...w.exercises, { exerciseId, sets: 3, reps: '8–12', restSec: 90 }] } : w),
  }));
}

function addToProgramDay(dayId: string, exerciseId: string) {
  setState((st) => {
    if (!st.program) return {};
    return { program: { ...st.program, days: st.program.days.map((d) => d.id === dayId ? { ...d, exercises: [...d.exercises, { exerciseId, sets: 3, reps: '8–12', restSec: 90 }] } : d) } };
  });
}

function MuscleLine({ label, color, ids }: { label: string; color: string; ids: string[] }) {
  const names = useMemo(() => {
    const set = new Set<string>();
    ids.forEach((m) => expandMuscle(m).forEach((x) => set.add(MUSCLE_BY_ID[x]?.name ?? x)));
    return Array.from(set);
  }, [ids]);
  if (names.length === 0) return null;
  return (
    <p className="flex gap-2">
      <span className="mt-1 inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />
      <span><span className="font-semibold text-bone">{label}: </span><span className="text-silver">{names.join(', ')}</span></span>
    </p>
  );
}
