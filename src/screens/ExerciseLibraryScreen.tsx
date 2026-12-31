import { useEffect, useMemo, useState } from 'react';
import type { Go } from '../App';
import type { Equipment } from '../types';
import { Badge, Card, Chip, Empty, Icon, PageHeader, inputCls } from '../components/ui';
import { EQUIPMENT_OPTIONS, EXERCISES, GOALS, expandMuscle, filterExercises } from '../data/metadata';
import { hasEquipment } from '../lib/fitness';
import { MUSCLES, REGION_LABELS } from '../data/muscles';
import { METHODOLOGIES, METHODOLOGY_BY_ID } from '../data/programCatalog';
import { exerciseMethodologyMap } from '../lib/programEngine';
import { useApp } from '../lib/store';

const FAV_KEY = 'strive_exercise_favorites_v1';
function readFavs(): string[] {
  try { const raw = localStorage.getItem(FAV_KEY); const list = raw ? JSON.parse(raw) : []; return Array.isArray(list) ? list : []; } catch { return []; }
}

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
  const [pattern, setPattern] = useState<string>('');
  const [methodology, setMethodology] = useState<string>('');
  const [mode, setMode] = useState<'all' | 'recommended' | 'recent' | 'favourites'>('all');
  const [favs, setFavs] = useState<string[]>(() => readFavs());
  const [limit, setLimit] = useState(24);
  useEffect(() => { try { localStorage.setItem(FAV_KEY, JSON.stringify(favs)); } catch { /* ignore */ } }, [favs]);
  const methodMap = useMemo(() => exerciseMethodologyMap(), []);
  const patterns = useMemo(() => [...new Set(EXERCISES.map((e) => e.pattern))].sort(), []);
  const recentIds = useMemo(() => {
    const out: string[] = [];
    for (const sess of [...s.sessions].sort((a, b) => b.startedAt.localeCompare(a.startedAt))) {
      for (const ex of sess.exercises) if (ex.status !== 'skipped' && !out.includes(ex.exerciseId)) out.push(ex.exerciseId);
      if (out.length >= 40) break;
    }
    return out;
  }, [s.sessions]);
  const recommendedIds = useMemo(() => {
    const p = s.profile;
    return EXERCISES.filter((e) => {
      if (p && !hasEquipment(e, p.equipment?.length ? p.equipment : ['bodyweight'])) return false;
      if (p?.dislikedExercises?.includes(e.id)) return false;
      if (pattern && e.pattern !== pattern) return false;
      const priority = p?.priorityMuscles?.length ? e.primary.some((m) => expandMuscle(m).some((x) => p.priorityMuscles!.includes(x))) : false;
      const method = p?.methodologyId ? (methodMap[e.id] ?? []).includes(p.methodologyId) : false;
      const goal = p?.objectiveId ? (e.objectives ?? []).includes(p.objectiveId) || (e.objectives ?? []).includes(p.primaryGoal) : true;
      return (priority || method || !p?.methodologyId) && goal;
    }).sort((a, b) => (b.difficulty - a.difficulty)).map((e) => e.id);
  }, [s.profile, methodMap, pattern]);
  const toggleFav = (id: string) => setFavs((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  const results = useMemo(() => {
    let list = filterExercises({ q, muscle: muscle || undefined, equipment: equipment.length ? equipment : undefined, difficulty: difficulty || undefined, category: category || undefined });
    if (location) list = list.filter((e) => e.location.includes(location as 'gym' | 'home' | 'outdoor'));
    if (pattern) list = list.filter((e) => e.pattern === pattern);
    if (methodology) list = list.filter((e) => (methodMap[e.id] ?? []).includes(methodology));
    if (mode === 'recent') { const set = new Set(recentIds); list = list.filter((e) => set.has(e.id)).sort((a, b) => recentIds.indexOf(a.id) - recentIds.indexOf(b.id)); }
    if (mode === 'favourites') list = list.filter((e) => favs.includes(e.id));
    if (mode === 'recommended') { const set = new Set(recommendedIds); list = list.filter((e) => set.has(e.id)); }
    if (goal) {
      const g = list;
      if (goal === 'strength') list = g.filter((e) => e.category === 'compound' && e.difficulty >= 2);
      else if (goal === 'muscle-gain') list = g.filter((e) => e.category !== 'cardio' && e.category !== 'mobility');
      else if (goal === 'endurance' || goal === 'fat-loss') list = g.filter((e) => e.category === 'cardio' || e.category === 'compound' || /\d+–1[2-9]/.test(e.setsReps));
      else if (goal === 'general-fitness' || goal === 'recomposition') list = g.filter((e) => e.difficulty <= 2);
      else if (goal === 'mobility') list = g.filter((e) => e.category === 'mobility' || e.category === 'cardio');
    }
    return list;
  }, [q, muscle, equipment, difficulty, location, goal, category, pattern, methodology, mode, favs, recentIds, recommendedIds, methodMap]);
  const shown = results.slice(0, limit);
  const toggleEq = (eq: Equipment) => setEquipment((cur) => (cur.includes(eq) ? cur.filter((x) => x !== eq) : [...cur, eq]));

  return (
    <div className="space-y-4">
      <PageHeader title="Exercise Library" sub={`${EXERCISES.length} exercises with step-by-step technique, breathing, mistakes, safety notes and cheaper alternatives. Tap any exercise for your own history.`}
        action={<button className="text-xs font-semibold text-lime" onClick={() => go('academy')}>Technique lessons →</button>} />
      <Card>
        <div className="flex items-center gap-2 rounded-xl border border-line bg-carbon px-3">
          <Icon name="search" size={16} className="text-steel" />
          <input className="w-full bg-transparent py-2.5 text-sm outline-none placeholder:text-steel" placeholder="Search exercise" value={q} onChange={(e) => { setQ(e.target.value); setLimit(24); }} aria-label="Search exercises" />
          {q && <button aria-label="Clear search" onClick={() => setQ('')} className="text-steel"><Icon name="x" size={15} /></button>}
        </div>
        <p className="mb-1.5 mt-3 text-[10px] font-bold uppercase tracking-wider text-steel">Discover</p>
        <div className="mb-2 flex flex-wrap gap-1.5">
          {([['all', 'All exercises'], ['recommended', 'Recommended'], ['recent', `Recently performed${recentIds.length ? ` (${recentIds.length})` : ''}`], ['favourites', `Favourites (${favs.length})`]] as const).map(([k, label]) => (
            <Chip key={k} active={mode === k} onClick={() => { setMode(k); setLimit(24); }}>{label}</Chip>
          ))}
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
              <label className="block"><span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-steel">Movement pattern</span><select className={inputCls} value={pattern} onChange={(e) => setPattern(e.target.value)}><option value="">Any pattern</option>{patterns.map((p) => <option key={p} value={p}>{p.replace(/_/g, ' ')}</option>)}</select></label>
              <label className="block"><span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-steel">Training methodology</span><select className={inputCls} value={methodology} onChange={(e) => setMethodology(e.target.value)}><option value="">Any programme</option>{METHODOLOGIES.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>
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
              <p className="mt-1 text-[11px] text-steel">{e.equipment.map((eq) => EQUIPMENT_OPTIONS.find((o) => o.id === eq)?.label ?? eq).join(', ')}{e.unilateral ? ' · one side at a time' : ''}</p>
              {(methodMap[e.id]?.length ?? 0) > 0 && <p className="mt-1 text-[10px] text-steel">Programmes: {methodMap[e.id].slice(0, 3).map((id) => METHODOLOGY_BY_ID[id]?.label ?? id).join(', ')}{methodMap[e.id].length > 3 ? ` +${methodMap[e.id].length - 3}` : ''}</p>}
              <span role="button" tabIndex={0} aria-label={favs.includes(e.id) ? 'Remove from favourite exercises' : 'Add to favourite exercises'} className="mt-2 inline-block text-xs text-lime" onClick={(ev) => { ev.stopPropagation(); toggleFav(e.id); }} onKeyDown={(ev) => { if (ev.key === 'Enter') { ev.stopPropagation(); toggleFav(e.id); } }}>{favs.includes(e.id) ? '★ Favourite' : '☆ Add to favourites'}</span>
            </button>
          ))}
        </div>
      )}
      {results.length > shown.length && <div className="text-center"><button className="rounded-xl border border-line px-4 py-2 text-xs font-semibold text-silver" onClick={() => setLimit((l) => l + 24)}>Show more ({results.length - shown.length} left)</button></div>}
      {REGION_LABELS && null}
    </div>
  );
}
