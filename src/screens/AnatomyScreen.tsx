import { useMemo, useState } from 'react';
import type { Muscle } from '../types';
import AnatomyViewer, { type AnatomyMode } from '../components/AnatomyViewer';
import { Btn, Card, Chip, Notice, Sheet } from '../components/ui';
import { MUSCLES, MUSCLE_BY_ID, REGION_LABELS, TERMS } from '../data/muscles';
import { LIMITATION_MUSCLES, exercisesForMuscle } from '../data/metadata';
import {
  ANATOMY_MODEL_ASSETS,
  ANATOMY_STRUCTURE_BY_KEY,
  anatomyGroupsForMuscle,
  anatomyMuscleIdsForGroup,
} from '../data/visualAssets';
import type { AnatomyStructure } from 'open-anatomy-3d';
import { setState, useApp } from '../lib/store';
import { BODY_JOURNEY_PART_BY_KEY } from '../lib/detailedAnatomy';

const MODES: { id: AnatomyMode; label: string; hint: string }[] = [
  { id: 'muscles', label: 'Muscular anatomy', hint: 'Reference model with 362 separately meshed muscles in educational colours.' },
  { id: 'skeleton', label: 'Skeleton', hint: 'Reference skeleton with separate bones.' },
  { id: 'combined', label: 'Combined', hint: 'Muscles shown over the skeleton.' },
  { id: 'xray', label: 'X-ray', hint: 'Muscles become transparent over the skeleton.' },
  { id: 'isolation', label: 'Isolate muscle', hint: 'Show only the selected muscle parts.' },
  { id: 'joints', label: 'Joint points', hint: 'Skeleton with catalog joint locations.' },
];

export default function AnatomyScreen({ openExercise }: { openExercise: (id: string) => void }) {
  const s = useApp();
  const p = s.profile;
  const [gender, setGender] = useState<'male' | 'female'>(p?.anatomyModel ?? 'male');
  // Combined view (muscles over the skeleton) is the default.
  const [mode, setMode] = useState<AnatomyMode>('combined');
  const [selected, setSelected] = useState<string | null>(null);
  const [selectedGroupKey, setSelectedGroupKey] = useState<string | null>(null);
  const [selectedPartKey, setSelectedPartKey] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [showSoftTissue, setShowSoftTissue] = useState(true);
  const [showDeep, setShowDeep] = useState(true);
  const [naturalColors, setNaturalColors] = useState(false);
  const [demo, setDemo] = useState(false);
  const [opacity, setOpacity] = useState(1);
  const [panelOpen, setPanelOpen] = useState(false);
  const [showList, setShowList] = useState(false);
  const [layerOpen, setLayerOpen] = useState(false);
  const [modeOpen, setModeOpen] = useState(false);
  const [exerciseListOpen, setExerciseListOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [depth, setDepth] = useState<'beginner' | 'advanced'>(s.settings.depth);

  const muscle: Muscle | null = selected ? MUSCLE_BY_ID[selected] ?? null : null;
  const selectedPartName = selectedPartKey ? BODY_JOURNEY_PART_BY_KEY.get(selectedPartKey)?.name ?? null : null;
  const selectedStructure = selectedGroupKey ? ANATOMY_STRUCTURE_BY_KEY.get(selectedGroupKey) ?? null : null;
  const visualizationAvailable = ANATOMY_MODEL_ASSETS[gender].assetStatus !== 'missing';
  const selectedGroups = useMemo(() => {
    if (selectedGroupKey) return [selectedGroupKey];
    if (selected) return anatomyGroupsForMuscle(selected).map((structure) => structure.key);
    return [];
  }, [selected, selectedGroupKey]);
  const mappedGroups = useMemo(() => muscle ? anatomyGroupsForMuscle(muscle.id) : [], [muscle]);
  const mappedMuscles = useMemo(() => {
    const ids = new Set(mappedGroups.flatMap((group) => anatomyMuscleIdsForGroup(group.key)));
    return Array.from(ids).map((id) => MUSCLE_BY_ID[id]).filter((entry): entry is Muscle => !!entry);
  }, [mappedGroups]);
  const activeGroupMuscles = useMemo(() => selectedStructure
    ? anatomyMuscleIdsForGroup(selectedStructure.key).map((id) => MUSCLE_BY_ID[id]).filter((entry): entry is Muscle => !!entry)
    : [], [selectedStructure]);

  const discomfortIds = useMemo(() => {
    const out = new Set<string>();
    (p?.limitations ?? []).forEach((l) => (LIMITATION_MUSCLES[l] ?? []).forEach((m) => out.add(m)));
    return Array.from(out);
  }, [p?.limitations]);

  const results = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return MUSCLES.filter((m) => m.name.toLowerCase().includes(q) || m.common.toLowerCase().includes(q) || REGION_LABELS[m.region].toLowerCase().includes(q)).slice(0, 12);
  }, [search]);

  const selectMuscle = (id: string | null, groupKey: string | null = null, partKey: string | null = null) => {
    setSelected(id);
    setSelectedGroupKey(groupKey);
    setSelectedPartKey(partKey);
    if (id) {
      const m = MUSCLE_BY_ID[id];
      if (m) {
        if (mode === 'skeleton' || mode === 'joints') setMode('muscles');
      }
      setPanelOpen(true);
      setDetailsOpen(false);
      setExerciseListOpen(false);
    } else if (groupKey) {
      if (mode === 'skeleton' || mode === 'joints') setMode('muscles');
      setPanelOpen(true);
      setDetailsOpen(false);
      setExerciseListOpen(false);
    } else {
      setPanelOpen(false);
    }
  };

  const switchGender = (g: 'male' | 'female') => {
    setGender(g);
    setShowSoftTissue(false);
    setSelected(null);
    setSelectedGroupKey(null);
    setSelectedPartKey(null);
    setDemo(false);
    if (p) setState({ profile: { ...p, anatomyModel: g } });
  };

  const toggleDemo = () => {
    setDemo((current) => {
      const next = !current;
      if (next) {
        if (selected || selectedGroupKey) setMode('isolation');
      } else if (mode === 'isolation') {
        setMode('muscles');
      }
      return next;
    });
  };

  const exercises = muscle ? exercisesForMuscle(muscle.id) : [];
  const primaryEx = exercises.filter((e) => e.role === 'primary');
  const secondaryEx = exercises.filter((e) => e.role === 'secondary');
  const stabEx = exercises.filter((e) => e.role === 'stabilizer');

  return (
    <div className="mx-auto w-full max-w-5xl px-3 pb-6 pt-3">
      <div className="mb-2 flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold uppercase tracking-wide text-bone">Anatomy</h1>
          <p className="text-[11px] text-steel">{visualizationAvailable ? 'Tap a muscle or search for a STRIVE muscle record. Drag to rotate; pinch or scroll to zoom.' : 'Search for a muscle to read about its function and linked exercises.'}</p>
        </div>
        <div className="flex rounded-lg border border-line bg-carbon p-0.5">
          <button className={`rounded-md px-3 py-1.5 text-xs font-semibold ${gender === 'male' ? 'bg-lime text-ink' : 'text-silver'}`} onClick={() => switchGender('male')}>Male</button>
          <button className={`rounded-md px-3 py-1.5 text-xs font-semibold ${gender === 'female' ? 'bg-lime text-ink' : 'text-silver'}`} onClick={() => switchGender('female')}>Female</button>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-[1fr_340px]">
        <div>
          <div className="relative">
            <AnatomyViewer
              gender={gender}
              selected={selected}
              selectedGroups={selectedGroups}
              selectedPartKey={selectedPartKey}
              onSelect={selectMuscle}
              mode={mode}
              showSkeleton={showSkeleton}
              showSoftTissue={showSoftTissue}
              showDeep={showDeep}
              naturalColors={naturalColors}
              demo={demo}
              opacity={opacity}
              discomfortIds={discomfortIds}
              heightClass="h-[52vh] min-h-[330px] md:h-[70vh]"
            />
            {muscle && !panelOpen && (
              <button onClick={() => setPanelOpen(true)} className="absolute bottom-8 left-2 right-2 rounded-lg border border-lime/40 bg-graphite/95 px-3 py-2 text-left">
                <p className="text-[10px] uppercase tracking-wide text-lime">{REGION_LABELS[muscle.region]}</p>
                <p className="text-sm font-semibold text-bone">{muscle.name}</p>
              </button>
            )}
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {visualizationAvailable && <>
              <button className="rounded-md border border-line bg-graphite px-3 py-1.5 text-xs font-semibold text-bone" onClick={() => setModeOpen(true)}>
                View: {MODES.find((m) => m.id === mode)?.label}
              </button>
              <button className="rounded-md border border-line bg-graphite px-3 py-1.5 text-xs font-semibold text-bone" onClick={() => setLayerOpen(true)}>Layers</button>
            </>}
            {muscle && visualizationAvailable && (
              <Chip active={mode === 'isolation'} onClick={() => setMode(mode === 'isolation' ? 'muscles' : 'isolation')}>Isolate {muscle.common}</Chip>
            )}
            {visualizationAvailable && (
              <Chip active={demo} onClick={toggleDemo}>3D demo</Chip>
            )}
            {discomfortIds.length > 0 && <span className="ml-auto flex items-center gap-1 text-[10px] text-steel"><span className="inline-block h-2 w-2 rounded-full bg-[#B96363]" />Reported discomfort area</span>}
          </div>

          <div className="mt-2">
            <label className="relative block">
              <span className="sr-only">Search muscles</span>
              <input value={search} onChange={(e) => { setSearch(e.target.value); setShowList(true); }} onFocus={() => setShowList(true)}
                placeholder="Search muscles (for example: biceps, soleus, rotator cuff)"
                className="w-full rounded-lg border border-line bg-carbon px-3 py-2.5 text-sm text-bone placeholder-steel" />
            </label>
            {showList && search.trim() && (
              <div className="mt-1 max-h-56 overflow-y-auto rounded-lg border border-line bg-graphite">
                {results.length === 0 && <p className="px-3 py-2 text-xs text-steel">No muscle matches “{search}”.</p>}
                {results.map((m) => (
                  <button key={m.id} className="flex w-full items-center justify-between px-3 py-2 text-left active:bg-charcoal" onClick={() => { selectMuscle(m.id); setShowList(false); setSearch(''); }}>
                    <span className="text-xs text-bone">{m.name}{m.layer === 'deep' ? <span className="ml-1 text-[10px] text-steel">deep</span> : null}</span>
                    <span className="text-[10px] text-steel">{REGION_LABELS[m.region]}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          {visualizationAvailable && <div className="mt-2"><Notice>{gender === 'male'
            ? 'Male muscular anatomy: 362 separately meshed muscles (203 superficial, 159 deep) with the study\u2019s colour separation and a separate skeleton. Tap any muscle to focus it.'
            : 'Female muscular anatomy: separately meshed female-proportioned muscles (203 superficial, 159 deep) with the study\u2019s colour separation. Breast tissue is a separate soft-tissue layer, not muscle.'}</Notice></div>}
          {!visualizationAvailable && <div className="mt-2"><Notice>The {gender} 3D model is not installed. Search and select a muscle below to read about it and open its linked exercises.</Notice></div>}
        </div>

        {/* Desktop side panel */}
        <div className="hidden md:block">
          <Card className="sticky top-3 max-h-[80vh] overflow-y-auto">
            {muscle ? <MusclePanel muscle={muscle} selectedPartName={selectedPartName} depth={depth} setDepth={setDepth} visualizationAvailable={visualizationAvailable} mappedGroups={mappedGroups} mappedMuscles={mappedMuscles} onSelectMapped={(id) => selectMuscle(id)} exercises={{ primaryEx, secondaryEx, stabEx, total: exercises.length }}
              openExercise={openExercise} onIsolate={() => setMode(mode === 'isolation' ? 'muscles' : 'isolation')} isolated={mode === 'isolation'} />
              : selectedStructure ? <GroupPanel structure={selectedStructure} selectedPartName={selectedPartName} muscles={activeGroupMuscles} onSelectMuscle={(id) => selectMuscle(id, selectedStructure.key)} />
              : <div className="py-8 text-center">
                  <p className="font-display text-xl font-bold uppercase text-silver">Select a muscle</p>
                  <p className="mt-2 text-xs leading-relaxed text-steel">{visualizationAvailable ? `Tap the model or use search to choose any of the ${MUSCLES.length} muscles in the STRIVE registry.` : `Search the ${MUSCLES.length} muscles in the STRIVE registry to read about function and linked exercises.`} You will see what it does and which exercises train it.</p>
                </div>}
          </Card>
        </div>
      </div>

      {/* Mobile bottom sheet */}
      <Sheet open={!!(muscle || selectedStructure) && panelOpen} onClose={() => setPanelOpen(false)} title={muscle?.name ?? selectedStructure?.label}>
        {muscle && <MusclePanel muscle={muscle} selectedPartName={selectedPartName} depth={depth} setDepth={setDepth} visualizationAvailable={visualizationAvailable} mappedGroups={mappedGroups} mappedMuscles={mappedMuscles} onSelectMapped={(id) => selectMuscle(id)} exercises={{ primaryEx, secondaryEx, stabEx, total: exercises.length }}
          openExercise={(id) => { setPanelOpen(false); openExercise(id); }} onIsolate={() => { setMode(mode === 'isolation' ? 'muscles' : 'isolation'); setPanelOpen(false); }} isolated={mode === 'isolation'} />}
        {!muscle && selectedStructure && <GroupPanel structure={selectedStructure} selectedPartName={selectedPartName} muscles={activeGroupMuscles} onSelectMuscle={(id) => selectMuscle(id, selectedStructure.key)} />}
      </Sheet>

      <Sheet open={modeOpen} onClose={() => setModeOpen(false)} title="Viewing mode">
        <div className="space-y-2">
          {MODES.map((m) => (
            <button key={m.id} onClick={() => { setMode(m.id); setModeOpen(false); }}
              className={`w-full rounded-lg border px-3 py-2.5 text-left ${mode === m.id ? 'border-lime bg-lime/10' : 'border-line bg-carbon'}`}>
              <p className="text-sm font-semibold text-bone">{m.label}{m.id === 'isolation' && !selected && !selectedGroupKey ? ' (select a group first)' : ''}</p>
              <p className="text-[11px] leading-snug text-steel">{m.hint}</p>
            </button>
          ))}
        </div>
        <p className="mt-3 text-[11px] text-steel">Muscles and skeleton come from the exported reference anatomy study for the selected gender. Breast soft tissue comes from the licensed female body model.</p>
      </Sheet>

      <Sheet open={layerOpen} onClose={() => setLayerOpen(false)} title="Layers">
        <div className="space-y-2.5">
          <Toggle label="Show skeleton with muscles" on={showSkeleton} set={setShowSkeleton} />
          <Toggle label="Deep muscles (159 deep parts)" on={showDeep} set={setShowDeep} />
          <Toggle label="Natural muscle colour" on={naturalColors} set={setNaturalColors} />
          {gender === 'female' && <Toggle label="Breast tissue (soft tissue, not muscle)" on={showSoftTissue} set={setShowSoftTissue} />}
          <div>
            <p className="mb-1 text-xs text-silver">Muscle opacity: {Math.round(opacity * 100)}%</p>
            <input type="range" min={20} max={100} value={Math.round(opacity * 100)} onChange={(e) => setOpacity(Number(e.target.value) / 100)} className="w-full accent-[#C8F04B]" />
          </div>
          <Notice>Turn off deep muscles or switch to natural colour to study the superficial layer. Turn on 3D demo to rotate the selected muscle so you can see it from all sides.</Notice>
        </div>
      </Sheet>
    </div>
  );
}

function Toggle({ label, on, set }: { label: string; on: boolean; set: (b: boolean) => void }) {
  return (
    <button onClick={() => set(!on)} className="flex w-full items-center justify-between rounded-lg border border-line bg-carbon px-3 py-2.5 text-left">
      <span className="text-sm text-bone">{label}</span>
      <span className={`relative h-6 w-11 rounded-full ${on ? 'bg-lime' : 'bg-charcoal'}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-ink transition-all ${on ? 'left-[22px]' : 'left-0.5'}`} />
      </span>
    </button>
  );
}

function MusclePanel({
  muscle, selectedPartName, depth, setDepth, exercises, openExercise, onIsolate, isolated, visualizationAvailable,
  mappedGroups, mappedMuscles, onSelectMapped,
}: {
  muscle: Muscle; depth: 'beginner' | 'advanced'; setDepth: (d: 'beginner' | 'advanced') => void;
  selectedPartName: string | null;
  mappedGroups: AnatomyStructure[]; mappedMuscles: Muscle[]; onSelectMapped: (id: string) => void;
  exercises: { primaryEx: { exercise: import('../types').Exercise }[]; secondaryEx: { exercise: import('../types').Exercise }[]; stabEx: { exercise: import('../types').Exercise }[]; total: number };
  openExercise: (id: string) => void; onIsolate: () => void; isolated: boolean;
  visualizationAvailable: boolean;
}) {
  const [tab, setTab] = useState<'about' | 'exercises' | 'details'>('about');
  const [term, setTerm] = useState<string | null>(null);
  const ex = exercises;

  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-widest text-lime">{REGION_LABELS[muscle.region]} · {muscle.group} · {muscle.layer === 'deep' ? 'Deep layer' : 'Superficial layer'}</p>
      <h2 className="mt-0.5 font-display text-2xl font-bold uppercase text-bone">{muscle.name}</h2>
      <p className="text-xs text-steel">Common name: {muscle.common}{muscle.bilateral ? ' · both sides' : ''}</p>
      {selectedPartName && <p className="mt-1 text-[11px] text-lime">Selected anatomical part: {selectedPartName}</p>}

      {visualizationAvailable && <details className="mt-2 rounded-lg border border-line bg-carbon px-3 py-2">
        <summary className="cursor-pointer text-xs font-semibold text-bone">3D mesh coverage</summary>
        {mappedGroups.length > 0 ? <>
          <p className="mt-2 text-[11px] leading-relaxed text-silver">The detailed anatomy layer contains separately selectable muscle parts. This STRIVE record also maps to the broader regions {mappedGroups.map((group) => group.label).join('; ')}.</p>
          {mappedMuscles.length > 1 && <div className="mt-2 flex flex-wrap gap-1.5">
            {mappedMuscles.map((entry) => <button key={entry.id} className={`rounded-full border px-2 py-1 text-[10px] ${entry.id === muscle.id ? 'border-lime text-lime' : 'border-line text-silver'}`} onClick={() => onSelectMapped(entry.id)}>{entry.name}</button>)}
          </div>}
        </> : <p className="mt-2 text-[11px] text-silver">This STRIVE registry record has no direct mesh mapping in the bundled 3D model.</p>}
      </details>}

      <div className="mt-3 flex rounded-lg border border-line bg-carbon p-0.5">
        {(['about', 'exercises', 'details'] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`flex-1 rounded-md px-2 py-1.5 text-[11px] font-semibold capitalize ${tab === t ? 'bg-lime text-ink' : 'text-silver'}`}>
            {t === 'about' ? 'About' : t === 'exercises' ? `Exercises (${ex.total})` : 'Details'}
          </button>
        ))}
      </div>

      {tab === 'about' && (
        <div className="mt-3 space-y-3">
          <div className="flex gap-1.5">
            <button onClick={() => setDepth('beginner')} className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${depth === 'beginner' ? 'bg-charcoal text-bone' : 'text-steel'}`}>Beginner</button>
            <button onClick={() => setDepth(depth === 'advanced' ? 'beginner' : 'advanced')} className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${depth === 'advanced' ? 'bg-charcoal text-bone' : 'text-steel'}`}>Advanced</button>
          </div>
          <p className="text-sm leading-relaxed text-bone">{muscle.simple}</p>
          {depth === 'advanced' && (
            <p className="text-xs leading-relaxed text-silver">
              <span className="font-semibold text-bone">Primary actions: </span>{muscle.actions.join('; ')}.{' '}
              <span className="font-semibold text-bone">Joints crossed: </span>{muscle.joints.join(', ')}.
              {muscle.innervation ? <><br /><span className="font-semibold text-bone">Nerve supply: </span>{muscle.innervation}.</> : null}
            </p>
          )}
          <div className="flex flex-wrap gap-1.5">
            {['Flexion', 'Extension', 'Abduction', 'Adduction', 'Supination', 'Pronation'].map((t) => (
              <button key={t} className="rounded-full border border-line px-2.5 py-1 text-[10px] text-silver underline-offset-2 hover:text-lime" onClick={() => setTerm(term === t ? null : t)}>{t}</button>
            ))}
          </div>
          {term && <p className="rounded-lg bg-carbon px-3 py-2 text-xs leading-relaxed text-silver"><span className="font-semibold text-lime">{term}: </span>{TERMS[term]}</p>}
          <Btn className="w-full" onClick={() => setTab('exercises')}>Show exercises for {muscle.common}</Btn>
          <div className="flex gap-2">
            {visualizationAvailable && <Btn variant="outline" className="flex-1" onClick={onIsolate}>{isolated ? 'Restore full body' : 'Isolate muscle'}</Btn>}
            <Btn variant="subtle" className="flex-1" onClick={() => setTab('details')}>Detailed anatomy</Btn>
          </div>
        </div>
      )}

      {tab === 'exercises' && (
        <div className="mt-3 space-y-3">
          {ex.total === 0 && <Notice>This muscle has no direct gym exercise in the catalogue. It still works during other movements. See the Details tab for where it is involved.</Notice>}
          {ex.primaryEx.length > 0 && (
            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#659477]">Main target</p>
              <ExList items={ex.primaryEx} openExercise={openExercise} />
            </div>
          )}
          {ex.secondaryEx.length > 0 && (
            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#6687A3]">Secondary role</p>
              <ExList items={ex.secondaryEx} openExercise={openExercise} />
            </div>
          )}
          {ex.stabEx.length > 0 && (
            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#B39A62]">Stabilising role</p>
              <ExList items={ex.stabEx} openExercise={openExercise} />
            </div>
          )}
          <div className="flex flex-wrap gap-2 pt-1 text-[10px] text-steel">
            <span className="flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-full bg-[#4F9568]" />Main target</span>
            <span className="flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-full bg-[#6687A3]" />Secondary</span>
            <span className="flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-full bg-[#B39A62]" />Stabiliser</span>
          </div>
        </div>
      )}

      {tab === 'details' && (
        <div className="mt-3 space-y-3 text-xs leading-relaxed text-silver">
          <p><span className="font-semibold text-bone">Origin: </span>{muscle.origin}</p>
          <p><span className="font-semibold text-bone">Insertion: </span>{muscle.insertion}</p>
          <div><p className="font-semibold text-bone">Actions</p><ul className="mt-1 list-disc space-y-0.5 pl-4">{muscle.actions.map((a) => <li key={a}>{a}</li>)}</ul></div>
          <p><span className="font-semibold text-bone">Joints: </span>{muscle.joints.join(', ')}</p>
          {muscle.innervation && <p><span className="font-semibold text-bone">Nerve supply: </span>{muscle.innervation}</p>}
          <p><span className="font-semibold text-bone">Works with: </span>{muscle.synergists.map((x) => MUSCLE_BY_ID[x]?.name ?? x).join(', ')}</p>
          <p><span className="font-semibold text-bone">Opposite to: </span>{muscle.antagonists.map((x) => MUSCLE_BY_ID[x]?.name ?? x).join(', ')}</p>
          <p><span className="font-semibold text-bone">In daily life: </span>{muscle.everyday}</p>
          <div><p className="font-semibold text-bone">Training notes</p><ul className="mt-1 list-disc space-y-0.5 pl-4">{muscle.mistakes.map((a) => <li key={a}>{a}</li>)}</ul></div>
          <Notice>Anatomy text is general education. It is not medical advice and is not a diagnosis. Check with a qualified professional for personal health questions.</Notice>
        </div>
      )}
    </div>
  );
}

function GroupPanel({ structure, muscles, onSelectMuscle, selectedPartName }: { structure: AnatomyStructure; muscles: Muscle[]; onSelectMuscle: (id: string) => void; selectedPartName: string | null }) {
  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-widest text-lime">Selectable source mesh</p>
      <h2 className="mt-0.5 font-display text-2xl font-bold uppercase text-bone">{structure.label}</h2>
      {selectedPartName
        ? <p className="mt-2 text-sm leading-relaxed text-silver">Selected part: <span className="font-semibold text-bone">{selectedPartName}</span></p>
        : <p className="mt-2 text-sm leading-relaxed text-silver">Choose an individually separated muscle part in this region to see its mapped STRIVE record.</p>}
      <p className="mt-3 text-[11px] font-semibold uppercase tracking-wide text-steel">Mapped STRIVE records</p>
      {muscles.length > 0 ? <div className="mt-2 space-y-1.5">
        {muscles.map((muscle) => <button key={muscle.id} onClick={() => onSelectMuscle(muscle.id)} className="flex w-full items-center justify-between rounded-lg border border-line bg-carbon px-3 py-2 text-left active:bg-charcoal">
          <span><span className="block text-xs font-semibold text-bone">{muscle.name}</span><span className="block text-[10px] text-steel">{muscle.common}</span></span>
          <span className="text-[10px] text-lime">Open record →</span>
        </button>)}
      </div> : <Notice>No individual STRIVE muscle record is mapped to this source group yet.</Notice>}
    </div>
  );
}

function ExList({ items, openExercise }: { items: { exercise: import('../types').Exercise }[]; openExercise: (id: string) => void }) {
  return (
    <div className="space-y-1.5">
      {items.map(({ exercise }) => (
        <button key={exercise.id} onClick={() => openExercise(exercise.id)} className="flex w-full items-center justify-between rounded-lg border border-line bg-carbon px-3 py-2 text-left active:bg-charcoal">
          <span>
            <span className="block text-xs font-semibold text-bone">{exercise.name}</span>
            <span className="block text-[10px] text-steel">{exercise.category === 'compound' ? 'Compound' : exercise.category === 'isolation' ? 'Isolation' : exercise.category} · {exercise.equipment.join(', ')}</span>
          </span>
          <span className="text-[10px] text-lime">View →</span>
        </button>
      ))}
    </div>
  );
}
