import { useMemo, useState } from 'react';
import type { Go } from '../App';
import type { Equipment } from '../types';
import { Badge, Card, Chip, Empty, Icon, PageHeader, inputCls } from '../components/ui';
import { EQUIPMENT_OPTIONS, EXERCISES, GOALS, expandMuscle, filterExercises } from '../data/metadata';
import { MUSCLES, REGION_LABELS } from '../data/muscles';
import { useApp } from '../lib/store';

const MUSCLE_GROUPS: { id: string; label: string }[] = [
  { id: 'pectoralis_major', label: 'Chest' }, { id: 'latissimus_dorsi', label: 'Lats' }, { id: 'trapezius', label: 'Trapezius' },
  { id: 'rhomboid_major', label: 'Rhomboids' }, { id: 'deltoid_anterior', label: 'Front delts' }, { id: 'deltoid_lateral', label: 'Side delts' },
  { id: 'deltoid_posterior', label: 'Rear delts' }, { id: 'biceps_brachii', label: 'Biceps' }, { id: 'triceps_brachii', label: 'Triceps' },
  { id: 'forearm_flexors', label: 'Forearms' }, { id: 'rectus_abdominis', label: 'Abs' }, { id: 'external_oblique', label: 'Obliques' },
  { id: 'quadriceps', label: 'Quadriceps' }, { id: 'hamstrings', label: 'Hamstrings' }, { id: 'gluteus_maximus', label: 'Glutes' },
  { id: 'gastrocnemius_medial', label: 'Calves' }, { id: 'erector_spinae', label: 'Lower back' },
];

export default function ExerciseLibraryScreen({ go }: { go: Go }) {
  const s = useApp();
  const [q, setQ] = useState('');
  const [muscle, setMuscle] = useState<string>('');
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [difficulty, setDifficulty] = useState<number>(0);
  const [location, setLocation] = useState<string>('');
  const [goal, setGoal] = useState<string>('');
  const [category, setCategory] = useState<string>('');
  const [limit, setLimit] = useState(24);

  const results = useMemo(() => {
    let list = filterExercises({ q, muscle: muscle || undefined, equipment: equipment.length ? equipment : undefined, difficulty: difficulty || undefined, category: category || undefined });
    if (location) list = list.filter((e) => e.location.includes(location as 'gym' | 'home' | 'outdoor'));
    if (goal) {
      const g = list;
      if (goal === 'strength') list = g.filter((e) => e.category === 'compound' && e.difficulty >= 2);
      else if (goal === 'muscle-gain') list = g.filter((e) => e.category !== 'cardio' && e.category !== 'mobility');
      else if (goal === 'endurance' || goal === 'fat-loss') list = g.filter((e) => e.category === 'cardio' || e.category === 'compound' || /\d+–1[2-9]/.test(e.setsReps));
      else if (goal === 'general-fitness' || goal === 'recomposition') list = g.filter((e) => e.difficulty <= 2);
      else if (goal === 'mobility') list = g.filter((e) => e.category === 'mobility' || e.category === 'cardio');
    }
    return list;
  }, [q, muscle, equipment, difficulty, location, goal, category]);
  const shown = results.slice(0, limit);
  const toggleEq = (eq: Equipment) => setEquipment((cur) => (cur.includes(eq) ? cur.filter((x) => x !== eq) : [...cur, eq]));

  return (
    <div className="space-y-4">
      <PageHeader title="Exercise Library" sub={`${EXERCISES.length} exercises with step-by-step technique, breathing, mistakes, safety notes and cheaper alternatives. Tap any exercise for your own history.`}
        action={<button className="text-xs font-semibold text-lime" onClick={() => go('academy')}>Technique lessons →</button>} />
      <Card>
        <div className="flex items-center gap-2 rounded-xl border border-line bg-carbon px-3">
          <Icon name="search" size={16} className="text-steel" />
          <input className="w-full bg-transparent py-2.5 text-sm outline-none placeholder:text-steel" placeholder="Search exercise, e.g. bench press, squat, curl" value={q} onChange={(e) => { setQ(e.target.value); setLimit(24); }} aria-label="Search exercises" />
          {q && <button aria-label="Clear search" onClick={() => setQ('')} className="text-steel"><Icon name="x" size={15} /></button>}
        </div>
        <p className="mb-1.5 mt-3 text-[10px] font-bold uppercase tracking-wider text-steel">Muscle</p>
        <div className="flex flex-wrap gap-1.5">
          <Chip active={!muscle} onClick={() => { setMuscle(''); setLimit(24); }}>All</Chip>
          {MUSCLE_GROUPS.map((m) => <Chip key={m.id} active={muscle === m.id} onClick={() => { setMuscle(muscle === m.id ? '' : m.id); setLimit(24); }}>{m.label}</Chip>)}
        </div>
        <details className="mt-2">
          <summary className="cursor-pointer text-[11px] font-semibold text-lime">More filters: equipment, level, place, goal {muscle && `· ${muscle.replace(/_/g, ' ')}`}</summary>
          <div className="mt-3 space-y-2.5">
            <div>
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-steel">Equipment available</p>
              <div className="flex flex-wrap gap-1.5">{EQUIPMENT_OPTIONS.map((eq) => <Chip key={eq.id} active={equipment.includes(eq.id)} onClick={() => { toggleEq(eq.id); setLimit(24); }}>{eq.label}</Chip>)}</div>
            </div>
            <div className="grid gap-3 sm:grid-cols-4">
              <label className="block"><span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-steel">Level</span><select className={inputCls} value={difficulty} onChange={(e) => setDifficulty(Number(e.target.value))}><option value={0}>Any level</option><option value={1}>Beginner</option><option value={2}>Intermediate</option><option value={3}>Advanced</option></select></label>
              <label className="block"><span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-steel">Location</span><select className={inputCls} value={location} onChange={(e) => setLocation(e.target.value)}><option value="">Anywhere</option><option value="gym">Gym</option><option value="home">Home</option><option value="outdoor">Outdoor</option></select></label>
              <label className="block"><span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-steel">Goal</span><select className={inputCls} value={goal} onChange={(e) => setGoal(e.target.value)}><option value="">Any goal</option>{GOALS.filter((g) => ['muscle-gain', 'fat-loss', 'strength', 'endurance', 'general-fitness', 'recomposition', 'mobility'].includes(g.id)).map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}</select></label>
              <label className="block"><span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-steel">Type</span><select className={inputCls} value={category} onChange={(e) => setCategory(e.target.value)}><option value="">All types</option><option value="compound">Compound</option><option value="isolation">Isolation</option><option value="cardio">Cardio</option><option value="mobility">Mobility</option></select></label>
            </div>
            {s.profile?.equipment?.length ? <button className="text-[11px] font-semibold text-lime" onClick={() => setEquipment(s.profile?.equipment ?? [])}>Use my profile equipment</button> : null}
          </div>
        </details>
        {muscle && (
          <p className="mt-2 text-[11px] text-steel">Showing exercises that train <strong className="text-silver">{MUSCLES.find((m) => m.id === muscle)?.common ?? muscle}</strong> directly or as a helper muscle. {expandMuscle(muscle).length > 1 ? `Group expands to ${expandMuscle(muscle).map((id) => MUSCLES.find((m) => m.id === id)?.common ?? id).join(', ')}.` : ''}</p>
        )}
      </Card>

      {shown.length === 0 ? <Empty title="No exercises match these filters" text="Clear a filter or search for a simpler name. For example, search “press” instead of “barbell flat bench press”." /> : (
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((e) => (
            <button key={e.id} onClick={() => go(`exercise/${e.id}`)} className="rounded-2xl border border-line/70 bg-graphite p-3.5 text-left transition-colors hover:border-accent/60">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold leading-snug text-bone">{e.name}</p>
                <Badge tone={e.difficulty === 1 ? 'good' : e.difficulty === 2 ? 'warn' : 'bad'}>{e.difficulty === 1 ? 'Easy' : e.difficulty === 2 ? 'Medium' : 'Hard'}</Badge>
              </div>
              <p className="mt-1 text-[11px] text-steel">{e.primary.map((m) => MUSCLES.find((x) => x.id === m)?.common ?? m.replace(/_/g, ' ')).join(', ')}</p>
              <p className="mt-1.5 text-[11px] text-silver">{e.setsReps} · {e.category} · {e.location.join('/')}</p>
              <p className="mt-1 text-[11px] text-steel">{e.equipment.map((eq) => EQUIPMENT_OPTIONS.find((o) => o.id === eq)?.label ?? eq).join(', ')}</p>
            </button>
          ))}
        </div>
      )}
      {results.length > shown.length && <div className="text-center"><button className="rounded-xl border border-line px-4 py-2 text-xs font-semibold text-silver" onClick={() => setLimit((l) => l + 24)}>Show more ({results.length - shown.length} left)</button></div>}
      {REGION_LABELS && null}
    </div>
  );
}
