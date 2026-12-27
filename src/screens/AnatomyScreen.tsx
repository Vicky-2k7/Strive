import { useMemo, useState } from 'react';
import type { Go } from '../App';
import type { Muscle } from '../types';
import AnatomyViewer, { type AnatomyMode } from '../components/AnatomyViewer';
import { Badge, Btn, Card, Chip, Icon, PageHeader, Notice, Sheet, Stat } from '../components/ui';
import { MUSCLES, MUSCLE_BY_ID, REGION_LABELS } from '../data/muscles';
import { LIMITATION_MUSCLES, exercisesForMuscle } from '../data/metadata';
import { anatomyGroupsForMuscle } from '../data/visualAssets';
import { BODY_JOURNEY_PART_BY_KEY } from '../lib/detailedAnatomy';
import {
  HEAT_COLORS, HEATMAP_MODES, buildHeatmap, buildStrength, dayKey, muscleStats, recoveryScore, type HeatmapMode,
} from '../lib/analytics';
import { hasFeature, saveProfile, useApp } from '../lib/store';
import { EXERCISE_BY_ID } from '../data/metadata';

const ANATOMY_MODES: { id: AnatomyMode; label: string }[] = [
  { id: 'combined', label: 'Combined' }, { id: 'muscles', label: 'Muscles' }, { id: 'skeleton', label: 'Skeleton' },
  { id: 'xray', label: 'X-ray' }, { id: 'isolation', label: 'Isolate' }, { id: 'joints', label: 'Joints' },
];

export default function AnatomyScreen({ go }: { go: Go }) {
  const s = useApp();
  const p = s.profile;
  const [gender, setGender] = useState<'male' | 'female'>(p?.anatomyModel ?? 'male');
  const [anatomyMode, setAnatomyMode] = useState<AnatomyMode>('combined');
  const [heatMode, setHeatMode] = useState<HeatmapMode>('weekly');
  const [selected, setSelected] = useState<string | null>(null);
  const [selectedGroupKey, setSelectedGroupKey] = useState<string | null>(null);
  const [selectedPartKey, setSelectedPartKey] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [showDeep, setShowDeep] = useState(true);
  const [showSoftTissue, setShowSoftTissue] = useState(true);
  const [naturalColors, setNaturalColors] = useState(false);
  const [demo, setDemo] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);

  const now = useMemo(() => new Date(), []);
  const heat = useMemo(() => buildHeatmap(heatMode, s.sessions, p, s.program, now), [heatMode, s.sessions, p, s.program, now]);
  const heatAllowed = hasFeature('advanced_heatmap');
  const heatColors = useMemo(() => {
    if (heatMode === 'explore' || !heatAllowed) return null;
    const out: Record<string, string> = {};
    for (const [id, st] of Object.entries(heat.colors)) out[id] = HEAT_COLORS[st];
    return out;
  }, [heat, heatMode, heatAllowed]);
  const ms = useMemo(() => muscleStats(s.sessions, p, s.program, { now, rangeDays: heatMode === 'monthly' ? 30 : 7 }), [s.sessions, p, s.program, now, heatMode]);
  const strength = useMemo(() => buildStrength(s.sessions), [s.sessions]);

  const muscle: Muscle | null = selected ? MUSCLE_BY_ID[selected] ?? null : null;
  const selectedPartName = selectedPartKey ? BODY_JOURNEY_PART_BY_KEY.get(selectedPartKey)?.name ?? null : null;
  const selectedGroups = useMemo(() => {
    if (selectedGroupKey) return [selectedGroupKey];
    if (selected) return anatomyGroupsForMuscle(selected).map((g) => g.key);
    return [];
  }, [selected, selectedGroupKey]);
  const discomfortIds = useMemo(() => {
    const out = new Set<string>();
    (p?.limitations ?? []).forEach((l) => (LIMITATION_MUSCLES[l] ?? []).forEach((m) => out.add(m)));
    return Array.from(out);
  }, [p?.limitations]);
  const results = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return MUSCLES.filter((m) => m.name.toLowerCase().includes(q) || m.common.toLowerCase().includes(q) || REGION_LABELS[m.region].toLowerCase().includes(q)).slice(0, 10);
  }, [search]);

  const stat = muscle ? ms.byId[muscle.id] : null;
  const heatStatus = muscle ? heat.colors[muscle.id] : null;
  const muscleExercises = useMemo(() => muscle ? exercisesForMuscle(muscle.id).filter((x) => x.role === 'primary').slice(0, 12) : [], [muscle]);
  const history = useMemo(() => {
    if (!muscle) return [];
    return [...s.sessions].filter((x) => x.status !== 'abandoned' && x.exercises.some((e) => {
      const d = EXERCISE_BY_ID[e.exerciseId];
      return d && e.sets.some((st) => st.done) && [...d.primary, ...d.secondary].some((m) => m === muscle.id);
    })).sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 5);
  }, [muscle, s.sessions]);
  const strengthRows = useMemo(() => {
    if (!muscle) return [];
    return Object.values(strength).filter((st) => {
      const d = EXERCISE_BY_ID[st.exerciseId];
      return d && [...d.primary, ...d.secondary].includes(muscle.id);
    }).sort((a, b) => b.totalVolume - a.totalVolume).slice(0, 4);
  }, [muscle, strength]);

  const selectMuscle = (id: string | null, groupKey: string | null = null, partKey: string | null = null) => {
    const same = id !== null && selected === id && selectedGroupKey === groupKey && selectedPartKey === partKey;
    setSelected(same ? null : id);
    setSelectedGroupKey(same ? null : groupKey);
    setSelectedPartKey(same ? null : partKey);
  };
  const switchGender = (g: 'male' | 'female') => {
    setGender(g); setSelected(null); setSelectedGroupKey(null); setSelectedPartKey(null);
    if (p) void saveProfile({ anatomyModel: g }).catch(() => undefined);
  };
  const lockPro = (label: string) => (
    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-steel"><Icon name="lock" size={11} /> {label} is Pro</span>
  );

  return (
    <div className="space-y-4">
      <PageHeader title="3D Anatomy & Heatmap" sub="Explore the male and female muscular anatomy. Select a muscle for your own training history, or switch to a heatmap to see coverage from real workout records."
        action={<div className="flex gap-1.5"><Btn variant={gender === 'male' ? 'primary' : 'outline'} className="px-3 py-2 text-xs" onClick={() => switchGender('male')}>Male</Btn><Btn variant={gender === 'female' ? 'primary' : 'outline'} className="px-3 py-2 text-xs" onClick={() => switchGender('female')}>Female</Btn></div>} />

      <Card className="p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="no-scrollbar flex gap-1 overflow-x-auto">
            {HEATMAP_MODES.map((m) => {
              const locked = m.id !== 'explore' && !heatAllowed;
              return (
                <button key={m.id} onClick={() => { setHeatMode(m.id); if (m.id !== 'explore') setLegendOpen(true); }} aria-pressed={heatMode === m.id}
                  className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold ${heatMode === m.id ? 'bg-lime text-ink' : 'bg-carbon text-silver'}`}>
                  {locked && <Icon name="lock" size={11} />}{m.label}
                </button>
              );
            })}
          </div>
          {heat.legend.length > 0 && <button className="text-[11px] font-semibold text-lime" onClick={() => setLegendOpen(true)}>Colour legend</button>}
        </div>
        {heatMode !== 'explore' && !heatAllowed ? (
          <div className="rounded-xl border border-lime/30 bg-lime/5 p-4 text-center">
            <p className="font-display text-lg font-bold uppercase tracking-wide">3D training heatmaps are part of STRIVE Pro</p>
            <p className="mx-auto mt-1 max-w-lg text-xs leading-relaxed text-silver">See weekly and monthly muscle coverage, frequency, volume, neglected muscles, strength trends and estimated recovery directly on the 3D model. Anatomy exploration and muscle details stay free.</p>
            <Btn className="mt-3" onClick={() => go('subscription')}>See Pro plans</Btn>
          </div>
        ) : (
          <p className="text-[11px] leading-relaxed text-steel">{heat.hint} {heatMode !== 'explore' && 'All colours are calculated from your saved workout records and your plan.'}</p>
        )}
        <AnatomyViewer
          gender={gender}
          selected={selected}
          selectedGroups={selectedGroups}
          selectedPartKey={selectedPartKey}
          onSelect={(id, group, part) => selectMuscle(id, group, part ?? null)}
          mode={anatomyMode}
          showDeep={showDeep}
          naturalColors={naturalColors}
          demo={demo}
          showSoftTissue={gender === 'female' && showSoftTissue}
          heatColors={heatMode !== 'explore' && heatAllowed ? heatColors : null}
          discomfortIds={heatMode === 'explore' ? discomfortIds : []}
          heightClass="h-[52vh] min-h-[340px] lg:h-[62vh]"
        />
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {ANATOMY_MODES.map((m) => <Chip key={m.id} active={anatomyMode === m.id} onClick={() => setAnatomyMode(m.id)}>{m.label}</Chip>)}
          <span className="mx-1 h-4 w-px bg-line" />
          <Chip active={showDeep} onClick={() => setShowDeep((v) => !v)}>Deep layer</Chip>
          {gender === 'female' && <Chip active={showSoftTissue} onClick={() => setShowSoftTissue((v) => !v)}>Breast tissue</Chip>}
          <Chip active={naturalColors} onClick={() => setNaturalColors((v) => !v)}>Natural colours</Chip>
          <Chip active={demo} onClick={() => { setDemo((v) => { if (!v && (selected || selectedGroupKey)) setAnatomyMode('isolation'); else if (v && anatomyMode === 'isolation') setAnatomyMode('combined'); return !v; }); }}>Turntable</Chip>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-steel">Find a muscle</p>
          <div className="flex items-center gap-2 rounded-xl border border-line bg-carbon px-3">
            <Icon name="search" size={15} className="text-steel" />
            <input className="w-full bg-transparent py-2 text-sm outline-none placeholder:text-steel" placeholder="Chest, lats, quadriceps…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search muscles" />
          </div>
          {results.length > 0 && (
            <div className="mt-2 space-y-1">
              {results.map((m) => (
                <button key={m.id} className="flex w-full items-center justify-between rounded-lg bg-carbon px-2.5 py-1.5 text-left" onClick={() => { selectMuscle(m.id); setSearch(''); }}>
                  <span className="text-xs font-semibold">{m.common}</span><span className="text-[10px] text-steel">{REGION_LABELS[m.region]}</span>
                </button>
              ))}
            </div>
          )}
          <p className="mt-3 mb-1.5 text-xs font-semibold uppercase tracking-wide text-steel">Heatmap legend</p>
          {heat.legend.length === 0
            ? <p className="text-[11px] text-steel">Choose a heatmap mode above to colour muscles by training status. Switch to Explore for natural muscle colours.</p>
            : <ul className="space-y-1.5">{heat.legend.map((l, i) => (
              <li key={i} className="flex items-start gap-2 text-[11px] text-silver"><span className="mt-0.5 h-3 w-3 shrink-0 rounded-sm" style={{ background: l.color }} />{l.label}</li>
            ))}</ul>}
          {heatMode === 'recovery' && <p className="mt-2 text-[10px] text-steel">Recovery colours are estimates from time since training and sets done. They are not a medical measurement.</p>}
        </Card>

        <Card className="lg:col-span-2">
          {!muscle && !selectedGroupKey && (
            <div className="flex h-full flex-col items-center justify-center py-8 text-center">
              <Icon name="anatomy" size={30} className="text-steel" />
              <p className="mt-2 font-display text-xl font-bold uppercase tracking-wide">Select a muscle on the model</p>
              <p className="mt-1 max-w-md text-xs leading-relaxed text-steel">Tap a muscle or use the search. You will see its function, your weekly frequency, recorded sets, strength progression, estimated recovery, exercises that train it and your last sessions. {selectedPartName && `Selected part: ${selectedPartName}.`}</p>
            </div>
          )}
          {muscle && stat && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-lime">{REGION_LABELS[muscle.region]}</p>
                  <h2 className="font-display text-3xl font-extrabold uppercase tracking-wide">{muscle.common}</h2>
                  <p className="text-xs text-steel">{muscle.name} · {muscle.layer} layer{muscle.bilateral ? ' · both sides' : ''}{selectedPartName ? ` · part: ${selectedPartName}` : ''}</p>
                </div>
                {heatStatus && <span className="flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-[11px] font-semibold"><span className="h-2.5 w-2.5 rounded-full" style={{ background: HEAT_COLORS[heatStatus] }} />{heatMode.replace('-', ' ')}</span>}
              </div>
              {heat.legend.length > 0 && (
                <Notice tone={heatStatus === 'neglected' ? 'warn' : heatStatus === 'onTarget' ? 'success' : 'info'}>
                  <strong>Why this colour:</strong> {stat.reason}
                </Notice>
              )}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Stat label="Effective sets (7d)" value={`${stat.effective}`} sub={`Target ${stat.target}`} tone={stat.status === 'onTarget' ? 'good' : stat.status === 'neglected' ? 'bad' : stat.status === 'above' ? 'warn' : undefined} />
                <Stat label="Training days (7d)" value={`${stat.frequency}`} sub="Different days trained" />
                <Stat label="Direct / indirect" value={`${stat.direct} / ${stat.indirect}`} sub="Sets (direct = 1.0, indirect = 0.5)" />
                <Stat label="Volume (7d)" value={`${stat.volume.toLocaleString('en-IN')} kg`} sub="Load × reps for this muscle" />
                <Stat label="Last trained" value={stat.lastTrained ? `${Math.round((stat.hoursSince ?? 0))}h ago` : 'Never'} sub={stat.lastTrained ? dayKey(stat.lastTrained) : 'No recorded sets'} />
                <Stat label="Est. recovery" value={`${stat.recoveryPct}%`} sub="Estimate only, not a medical value" tone={stat.recoveryPct >= 80 ? 'good' : stat.recoveryPct >= 45 ? 'warn' : 'bad'} />
                <Stat label="vs previous 7d" value={stat.trendPct === null ? '—' : `${stat.trendPct > 0 ? '+' : ''}${stat.trendPct}%`} sub={`${stat.prevEffective} effective sets before`} />
                <Stat label="In your plan" value={stat.planned ? 'Yes' : 'No'} sub={stat.planned ? 'Planned directly' : 'Not a direct plan target'} />
              </div>
              <div className="rounded-xl bg-carbon p-3">
                <p className="text-xs font-semibold text-bone">{muscle.common}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-silver">{muscle.simple}</p>
                <div className="mt-2 grid gap-2 text-[11px] text-steel sm:grid-cols-2">
                  <p><span className="font-semibold text-silver">Origin:</span> {muscle.origin}</p>
                  <p><span className="font-semibold text-silver">Insertion:</span> {muscle.insertion}</p>
                  <p><span className="font-semibold text-silver">Main actions:</span> {muscle.actions.join('; ')}</p>
                  <p><span className="font-semibold text-silver">Works with:</span> {muscle.synergists.map((x) => x.replace(/_/g, ' ')).join(', ') || '—'}</p>
                </div>
                <p className="mt-2 text-[11px] text-silver"><span className="font-semibold">In daily life:</span> {muscle.everyday}</p>
              </div>

              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-steel">Exercises for {muscle.common}</p>
                {muscleExercises.length === 0 ? <p className="text-xs text-steel">No primary exercise is linked to this muscle yet. Nearby muscles cover related movements.</p> : (
                  <div className="grid gap-1.5 sm:grid-cols-2">{muscleExercises.map(({ exercise }) => (
                    <button key={exercise.id} onClick={() => go(`exercise/${exercise.id}`)} className="flex items-center justify-between rounded-lg bg-carbon px-2.5 py-2 text-left hover:bg-charcoal">
                      <div><p className="text-xs font-semibold">{exercise.name}</p><p className="text-[10px] text-steel">{exercise.setsReps} · {exercise.equipment.join(', ')}</p></div>
                      <Icon name="right" size={14} className="text-steel" />
                    </button>
                  ))}</div>
                )}
              </div>

              {strengthRows.length > 0 && (
                <div>
                  <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-steel">Strength progression on these exercises</p>
                  <div className="space-y-1.5">{strengthRows.map((st) => (
                    <button key={st.exerciseId} onClick={() => go(`exercise/${st.exerciseId}`)} className="flex w-full items-center justify-between rounded-lg bg-carbon px-2.5 py-2 text-left">
                      <span className="text-xs font-semibold">{EXERCISE_BY_ID[st.exerciseId]?.name}</span>
                      <span className="tnum text-[11px] text-silver">{st.firstE1rm} → {st.bestE1rm} kg e1RM <span className={(st.changePct ?? 0) > 0 ? 'text-success' : 'text-steel'}>({st.changePct !== null ? `${st.changePct > 0 ? '+' : ''}${st.changePct}%` : '—'})</span></span>
                    </button>
                  ))}</div>
                </div>
              )}

              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-steel">Your recent training for {muscle.common}</p>
                {history.length === 0 ? <p className="text-xs text-steel">No saved sets for this muscle yet.</p> : (
                  <div className="space-y-1.5">{history.map((h) => (
                    <div key={h.id} className="rounded-lg bg-carbon px-2.5 py-2">
                      <div className="flex justify-between"><span className="text-xs font-semibold">{h.name}</span><span className="text-[10px] text-steel">{dayKey(h.startedAt)}</span></div>
                      <p className="text-[11px] text-steel">{h.exercises.filter((e) => { const d = EXERCISE_BY_ID[e.exerciseId]; return d && [...d.primary, ...d.secondary].includes(muscle.id) && e.sets.some((x) => x.done); }).map((e) => `${EXERCISE_BY_ID[e.exerciseId]?.name} (${e.sets.filter((x) => x.done).length} sets)`).join(' · ')}</p>
                    </div>
                  ))}</div>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <Btn variant="outline" className="px-3 py-2 text-xs" onClick={() => go('muscle-intel')}>Muscle intelligence</Btn>
                <Btn variant="subtle" className="px-3 py-2 text-xs" onClick={() => go('coach')}>Get a coach suggestion</Btn>
                {stat.status === 'neglected' && <Badge tone="bad">Neglected</Badge>}
              </div>
            </div>
          )}
          {selectedGroupKey && !muscle && (
            <div>
              <p className="text-xs text-steel">Selected region</p>
              <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide">{selectedPartName ?? selectedGroupKey.replace(/_/g, ' ')}</h2>
              <p className="mt-1 text-xs text-silver">This region is not linked to a single STRIVE muscle record. Use the search to pick one of its muscles: {selectedGroupKey.replace(/_/g, ' ')}.</p>
            </div>
          )}
        </Card>
      </div>

      {s.recovery.length > 0 && (
        <p className="text-[11px] text-steel">Recovery note: your latest self-reported recovery score is {recoveryScore([...s.recovery].sort((a, b) => b.date.localeCompare(a.date))[0]) ?? '—'}/100 (estimate from sleep, soreness and fatigue). Recent workout load is calculated separately per muscle.</p>
      )}

      <Sheet open={legendOpen} onClose={() => setLegendOpen(false)} title="Heatmap colour legend">
        <p className="mb-3 text-xs text-steel">{heat.hint}</p>
        <ul className="space-y-2">{heat.legend.map((l, i) => (
          <li key={i} className="flex items-center gap-3 rounded-xl bg-carbon px-3 py-2 text-xs text-silver"><span className="h-5 w-5 shrink-0 rounded-md" style={{ background: l.color }} />{l.label}</li>
        ))}</ul>
        <p className="mt-3 text-[11px] leading-relaxed text-steel">Colours use your saved workouts, your plan and your profile targets. Targets scale with your experience, goal and muscle size. A high number of sets is not automatically labelled overtraining.</p>
        <div className="mt-3 flex justify-end"><Btn onClick={() => setLegendOpen(false)}>Close</Btn></div>
      </Sheet>
    </div>
  );
}
